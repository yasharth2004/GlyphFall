import { CanvasRenderer } from '../engine/CanvasRenderer';
import { ParticleManager } from '../engine/ParticleManager';
import { LAND_FLASH_DURATION, PhysicsEngine } from '../engine/PhysicsEngine';
import type { AnimationConfig, AppearanceConfig } from '../types/animation';
import type { LayoutMetrics, ParsedSourceImage } from '../types/source';
import { computeLayoutMetrics } from '../utils/fontMetrics';
import {
  GifEncoder,
  buildGifPalette,
  quantizeRgbaToIndices,
} from './GifEncoder';

export type PngExportVariant = 'final' | 'static' | 'transparent';

export interface PngExportOptions {
  variant: PngExportVariant;
  width: number;
  includeInvisibleCharacters: boolean;
  appearance?: AppearanceConfig;
}

export interface GifExportOptions {
  width: number;
  fps: 10 | 15 | 24;
  durationSeconds: number;
}

export type VideoQualityTier = 'standard' | 'high' | 'ultra';

export interface VideoExportOptions {
  width: number;
  fps: 24 | 30;
  durationSeconds: number;
  quality: VideoQualityTier;
}

export interface VideoSupportInfo {
  supported: boolean;
  mimeType: string | null;
  reason?: string;
}

const QUALITY_BPS: Record<VideoQualityTier, number> = {
  standard: 2_500_000,
  high: 5_000_000,
  ultra: 10_000_000,
};

/**
 * Computes exact aspect-preserving export dimensions (rounded to even pixels
 * for video codec compatibility) from the source HTML's measured font grid.
 */
export function computeExportDimensions(
  source: ParsedSourceImage,
  targetWidth: number,
  appearance?: AppearanceConfig
): { width: number; height: number; layout: LayoutMetrics } {
  const probe = computeLayoutMetrics(
    source.metadata,
    targetWidth,
    targetWidth * 4,
    0,
    appearance
  );
  const aspect = probe.naturalHeight / Math.max(1, probe.naturalWidth);
  const evenWidth = Math.max(64, Math.round(targetWidth / 2) * 2);
  const evenHeight = Math.max(64, Math.round((evenWidth * aspect) / 2) * 2);
  const layout = computeLayoutMetrics(
    source.metadata,
    evenWidth,
    evenHeight,
    12,
    appearance
  );
  return { width: evenWidth, height: evenHeight, layout };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Failed to encode canvas as ${type}.`));
    }, type);
  });
}

export async function exportStaticPng(
  source: ParsedSourceImage,
  options: PngExportOptions
): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height, layout } = computeExportDimensions(
    source,
    options.width,
    options.appearance
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const isTransparent = options.variant === 'transparent';
  const ctx = canvas.getContext('2d', { alpha: isTransparent });
  if (!ctx) {
    throw new Error('Unable to create offscreen 2D context for PNG export.');
  }

  const renderer = new CanvasRenderer();
  renderer.renderStatic(ctx, source, layout, {
    includeInvisibleCharacters: options.includeInvisibleCharacters,
    transparentBackground: isTransparent,
    appearance: options.appearance,
  });

  const blob = await canvasToBlob(canvas, 'image/png');
  renderer.dispose();
  canvas.width = 0;
  canvas.height = 0;

  return { blob, width, height };
}

export async function exportAnimatedGif(
  source: ParsedSourceImage,
  config: AnimationConfig,
  options: GifExportOptions,
  onProgress: (fraction: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; width: number; height: number; frames: number; durationMs: number }> {
  const tStart = performance.now();
  const { width, height, layout } = computeExportDimensions(
    source,
    options.width,
    config.appearance
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) {
    throw new Error('Unable to acquire 2D context for GIF export.');
  }

  const manager = new ParticleManager();
  const physics = new PhysicsEngine();
  const renderer = new CanvasRenderer();

  const exportConfig: AnimationConfig = {
    ...config,
    totalDuration: Math.max(0.8, options.durationSeconds),
    effects: { ...config.effects },
  };
  const particles = manager.buildParticles(source, layout, exportConfig);
  const activeDur = manager.getActiveTimelineDuration();
  const flashTail = exportConfig.effects.landingHighlights
    ? LAND_FLASH_DURATION
    : 0;

  const palette = buildGifPalette(source);
  const encoder = new GifEncoder(width, height, palette);
  const indices = new Uint8Array(width * height);

  const fps = options.fps;
  const totalAnimSeconds = activeDur + flashTail;
  const animFrames = Math.max(2, Math.round(totalAnimSeconds * fps));
  const holdFrames = Math.max(4, Math.round(fps * 0.8));
  const totalFrames = animFrames + holdFrames;
  const delayCs = Math.max(2, Math.round(100 / fps));

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        throw new DOMException('GIF export cancelled by user.', 'AbortError');
      }

      const isHold = f >= animFrames;
      const t = isHold
        ? activeDur
        : (f / Math.max(1, animFrames - 1)) * totalAnimSeconds;

      if (isHold) {
        physics.snapAll(particles, exportConfig.appearance.opacityScale);
      } else {
        physics.evaluateAt(particles, t, exportConfig);
      }

      renderer.renderParticles(ctx, particles, source.metadata, layout, {
        effects: exportConfig.effects,
        appearance: exportConfig.appearance,
        background: exportConfig.background,
        elapsedTime: t,
        progress: activeDur > 0 ? Math.min(1, t / activeDur) : 1,
      });

      const img = ctx.getImageData(0, 0, width, height);
      quantizeRgbaToIndices(img.data, palette, indices);
      encoder.addFrame(indices, delayCs);

      onProgress(
        (f + 1) / totalFrames,
        `Encoding GIF frame ${f + 1} / ${totalFrames}`
      );

      // Yield periodically so UI & cancel button stay responsive
      if (f % 2 === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    const blob = encoder.finish();
    return {
      blob,
      width,
      height,
      frames: totalFrames,
      durationMs: performance.now() - tStart,
    };
  } finally {
    renderer.dispose();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function detectVideoExportSupport(): VideoSupportInfo {
  if (
    typeof window === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    return {
      supported: false,
      mimeType: null,
      reason:
        'MediaRecorder or canvas.captureStream() is unavailable in this browser. Use GIF or PNG export.',
    };
  }

  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { supported: true, mimeType: mime };
    }
  }

  return {
    supported: false,
    mimeType: null,
    reason:
      'No WebM MediaRecorder codec (VP8/VP9) is supported in this browser.',
  };
}

export async function exportAnimatedWebM(
  source: ParsedSourceImage,
  config: AnimationConfig,
  options: VideoExportOptions,
  onProgress: (fraction: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; width: number; height: number; mimeType: string; durationMs: number }> {
  const support = detectVideoExportSupport();
  if (!support.supported || !support.mimeType) {
    throw new Error(support.reason || 'WebM export is unsupported.');
  }

  const tStart = performance.now();
  const { width, height, layout } = computeExportDimensions(
    source,
    options.width,
    config.appearance
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Unable to acquire 2D context for WebM export.');
  }

  const manager = new ParticleManager();
  const physics = new PhysicsEngine();
  const renderer = new CanvasRenderer();

  const exportConfig: AnimationConfig = {
    ...config,
    totalDuration: Math.max(0.8, options.durationSeconds),
    effects: { ...config.effects },
  };
  const particles = manager.buildParticles(source, layout, exportConfig);
  const activeDur = manager.getActiveTimelineDuration();
  const flashTail = exportConfig.effects.landingHighlights
    ? LAND_FLASH_DURATION
    : 0;

  const stream = canvas.captureStream(options.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: support.mimeType,
    videoBitsPerSecond: QUALITY_BPS[options.quality],
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: support.mimeType! }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder encountered an encoding error.'));
    };
  });

  const totalAnimSeconds = activeDur + flashTail;
  const holdSeconds = 0.75;
  const totalSeconds = totalAnimSeconds + holdSeconds;
  const frameIntervalMs = 1000 / options.fps;

  try {
    // Render frame 0 before starting recorder so no blank lead frame occurs
    physics.evaluateAt(particles, 0, exportConfig, { suppressFlash: true });
    renderer.renderParticles(ctx, particles, source.metadata, layout, {
      effects: exportConfig.effects,
      appearance: exportConfig.appearance,
      background: exportConfig.background,
      elapsedTime: 0,
      progress: 0,
    });

    recorder.start(250);
    const startWall = performance.now();

    await new Promise<void>((resolve, reject) => {
      let lastTick = 0;

      const step = () => {
        if (signal?.aborted) {
          reject(new DOMException('WebM export cancelled by user.', 'AbortError'));
          return;
        }

        const now = performance.now();
        if (now - lastTick < frameIntervalMs * 0.85) {
          requestAnimationFrame(step);
          return;
        }
        lastTick = now;

        const elapsedSec = (now - startWall) / 1000;
        const frac = Math.min(1, elapsedSec / totalSeconds);

        if (elapsedSec >= totalAnimSeconds) {
          physics.snapAll(particles, exportConfig.appearance.opacityScale);
        } else {
          physics.evaluateAt(particles, elapsedSec, exportConfig);
        }

        renderer.renderParticles(ctx, particles, source.metadata, layout, {
          effects: exportConfig.effects,
          appearance: exportConfig.appearance,
          background: exportConfig.background,
          elapsedTime: elapsedSec,
          progress: activeDur > 0 ? Math.min(1, elapsedSec / activeDur) : 1,
        });

        onProgress(frac, `Recording WebM (${Math.round(frac * 100)}%)`);

        if (elapsedSec >= totalSeconds) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };

      requestAnimationFrame(step);
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const blob = await stoppedPromise;
    return {
      blob,
      width,
      height,
      mimeType: support.mimeType,
      durationMs: performance.now() - tStart,
    };
  } finally {
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    stream.getTracks().forEach((track) => track.stop());
    renderer.dispose();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
