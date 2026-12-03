import type { VisualEffectsConfig } from '../types/animation';
import type { Particle } from '../types/particle';
import type {
  LayoutMetrics,
  ParsedCharacter,
  ParsedSourceImage,
  SourceMetadata,
} from '../types/source';
import { buildCanvasFont } from '../utils/canvasUtils';
import { clamp01, easeOutCubic } from '../utils/easing';
import { getCellTargetCoordinates } from '../utils/fontMetrics';

export interface StaticRenderOptions {
  includeInvisibleCharacters: boolean;
  globalOpacity?: number;
}

interface ColorBatch {
  color: string;
  opacity: number;
  items: { char: string; x: number; y: number }[];
}

/**
 * Renders parsed characters and animated particles onto a 2D Canvas.
 * Uses an offscreen static layer for permanently landed particles so
 * large compositions (20,000+ chars) do not redraw stationary glyphs every frame.
 */
export class CanvasRenderer {
  private cachedSource: ParsedSourceImage | null = null;
  private cachedLayoutKey = '';
  private cachedIncludeInvisible = false;
  private cachedBatches: ColorBatch[] = [];

  private landedCanvas: HTMLCanvasElement | null = null;
  private landedCtx: CanvasRenderingContext2D | null = null;
  private landedMarks = new Uint8Array(0);
  private landedCacheKey = '';
  private cachedLandedCount = 0;

  public clear(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    backgroundColor = '#000000'
  ): void {
    ctx.globalAlpha = 1;
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  public invalidateLandedCache(): void {
    this.cachedLandedCount = 0;
    if (this.landedMarks.length > 0) {
      this.landedMarks.fill(0);
    }
    if (this.landedCtx && this.landedCanvas) {
      this.landedCtx.save();
      this.landedCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.landedCtx.clearRect(
        0,
        0,
        this.landedCanvas.width,
        this.landedCanvas.height
      );
      this.landedCtx.restore();
    }
  }

  public dispose(): void {
    this.landedCanvas = null;
    this.landedCtx = null;
    this.landedMarks = new Uint8Array(0);
    this.cachedBatches = [];
    this.cachedSource = null;
  }

  public renderStatic(
    ctx: CanvasRenderingContext2D,
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    options: StaticRenderOptions
  ): number {
    const { includeInvisibleCharacters, globalOpacity = 1 } = options;
    const { metadata } = source;

    this.clear(
      ctx,
      layout.viewportWidth,
      layout.viewportHeight,
      metadata.backgroundColor
    );

    const layoutKey = this.makeLayoutKey(layout);

    if (
      this.cachedSource !== source ||
      this.cachedLayoutKey !== layoutKey ||
      this.cachedIncludeInvisible !== includeInvisibleCharacters
    ) {
      this.rebuildStaticBatches(source, layout, includeInvisibleCharacters);
      this.cachedSource = source;
      this.cachedLayoutKey = layoutKey;
      this.cachedIncludeInvisible = includeInvisibleCharacters;
    }

    ctx.font = buildCanvasFont(
      metadata.fontWeight,
      layout.scaledFontSize,
      metadata.fontFamily
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let drawnCount = 0;
    for (let b = 0; b < this.cachedBatches.length; b++) {
      const batch = this.cachedBatches[b];
      ctx.fillStyle = batch.color;
      ctx.globalAlpha = batch.opacity * globalOpacity;
      const items = batch.items;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        ctx.fillText(item.char, item.x, item.y);
      }
      drawnCount += items.length;
    }

    ctx.globalAlpha = 1;
    return drawnCount;
  }

  public renderParticles(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    metadata: SourceMetadata,
    layout: LayoutMetrics,
    effects?: VisualEffectsConfig
  ): number {
    this.clear(
      ctx,
      layout.viewportWidth,
      layout.viewportHeight,
      metadata.backgroundColor
    );

    if (particles.length === 0) {
      return 0;
    }

    const fontString = buildCanvasFont(
      metadata.fontWeight,
      layout.scaledFontSize,
      metadata.fontFamily
    );

    const minY = -layout.lineHeight;
    const maxY = layout.viewportHeight + layout.lineHeight;
    const minX = -layout.charWidth;
    const maxX = layout.viewportWidth + layout.charWidth;

    const trailsEnabled = effects?.motionTrails ?? false;
    const velocityOpacityEnabled = effects?.velocityOpacity ?? false;
    const landingHighlightsEnabled = effects?.landingHighlights ?? false;

    const cacheReady = this.ensureLandedCache(
      ctx,
      particles,
      layout,
      fontString
    );

    let drawnCount = 0;

    if (cacheReady && this.landedCtx && this.landedCanvas) {
      // Check if any cached particle un-landed (e.g. reverse playback or seek backward)
      let needsRebuild = false;
      for (let i = 0; i < particles.length; i++) {
        if (this.landedMarks[i] === 1 && particles[i].state !== 'landed') {
          needsRebuild = true;
          break;
        }
      }
      if (needsRebuild) {
        this.invalidateLandedCache();
      }

      // Stamp any newly permanently-landed particles (landFlash finished) onto offscreen layer
      const lCtx = this.landedCtx;
      let lColor = '';
      let lAlpha = -1;
      for (let i = 0; i < particles.length; i++) {
        if (this.landedMarks[i] === 1) continue;
        const p = particles[i];
        if (p.state !== 'landed' || p.landFlash > 0.01) continue;

        if (
          p.currentY >= minY &&
          p.currentY <= maxY &&
          p.currentX >= minX &&
          p.currentX <= maxX
        ) {
          if (p.color !== lColor) {
            lColor = p.color;
            lCtx.fillStyle = lColor;
          }
          if (p.opacity !== lAlpha) {
            lAlpha = p.opacity;
            lCtx.globalAlpha = lAlpha;
          }
          lCtx.fillText(p.character, p.currentX, p.currentY);
        }
        this.landedMarks[i] = 1;
        this.cachedLandedCount++;
      }

      if (this.cachedLandedCount > 0) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.drawImage(this.landedCanvas, 0, 0);
        ctx.restore();
        drawnCount += this.cachedLandedCount;
      }
    }

    ctx.font = fontString;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let lastColor = '';
    let lastAlpha = -1;

    for (let i = 0; i < particles.length; i++) {
      if (cacheReady && this.landedMarks[i] === 1) continue;
      const p = particles[i];
      if (p.state === 'waiting') continue;
      if (
        p.currentY < minY ||
        p.currentY > maxY ||
        p.currentX < minX ||
        p.currentX > maxX
      ) {
        continue;
      }

      if (p.color !== lastColor) {
        lastColor = p.color;
        ctx.fillStyle = lastColor;
      }

      if (
        trailsEnabled &&
        p.state === 'falling' &&
        Math.abs(p.velocityY) > 220
      ) {
        const trailDist = Math.min(
          18,
          Math.max(3, Math.abs(p.velocityY) * 0.012)
        );
        const dirY = p.velocityY >= 0 ? -1 : 1;

        const trailAlpha1 = p.opacity * 0.16;
        if (trailAlpha1 !== lastAlpha) {
          lastAlpha = trailAlpha1;
          ctx.globalAlpha = trailAlpha1;
        }
        ctx.fillText(p.character, p.currentX, p.currentY + dirY * trailDist);

        const trailAlpha2 = p.opacity * 0.07;
        lastAlpha = trailAlpha2;
        ctx.globalAlpha = trailAlpha2;
        ctx.fillText(
          p.character,
          p.currentX,
          p.currentY + dirY * trailDist * 1.9
        );
      }

      const targetAlpha =
        velocityOpacityEnabled && p.state !== 'landed'
          ? p.opacity * (0.6 + 0.4 * easeOutCubic(clamp01(p.progress)))
          : p.opacity;

      if (targetAlpha !== lastAlpha) {
        lastAlpha = targetAlpha;
        ctx.globalAlpha = targetAlpha;
      }

      ctx.fillText(p.character, p.currentX, p.currentY);

      if (
        landingHighlightsEnabled &&
        p.state === 'landed' &&
        p.landFlash > 0.01
      ) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = p.landFlash * 0.28 * p.opacity;
        ctx.fillText(p.character, p.currentX, p.currentY);
        ctx.fillStyle = lastColor;
        lastAlpha = -1;
      }

      drawnCount++;
    }

    ctx.globalAlpha = 1;
    return drawnCount;
  }

  private ensureLandedCache(
    mainCtx: CanvasRenderingContext2D,
    particles: Particle[],
    layout: LayoutMetrics,
    fontString: string
  ): boolean {
    if (typeof document === 'undefined' || !mainCtx.canvas) {
      return false;
    }

    const w = mainCtx.canvas.width;
    const h = mainCtx.canvas.height;
    if (w <= 0 || h <= 0) return false;

    if (!this.landedCanvas) {
      this.landedCanvas = document.createElement('canvas');
      this.landedCtx = this.landedCanvas.getContext('2d');
    }

    if (!this.landedCanvas || !this.landedCtx) {
      return false;
    }

    const dpr = w / Math.max(1, layout.viewportWidth);
    const cacheKey = `${w}x${h}|${particles.length}|${this.makeLayoutKey(layout)}`;

    if (
      this.landedCanvas.width !== w ||
      this.landedCanvas.height !== h ||
      this.landedMarks.length !== particles.length ||
      this.landedCacheKey !== cacheKey
    ) {
      this.landedCanvas.width = w;
      this.landedCanvas.height = h;
      this.landedMarks = new Uint8Array(particles.length);
      this.landedCacheKey = cacheKey;
      this.cachedLandedCount = 0;
    }

    this.landedCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.landedCtx.font = fontString;
    this.landedCtx.textAlign = 'center';
    this.landedCtx.textBaseline = 'middle';

    return true;
  }

  private makeLayoutKey(layout: LayoutMetrics): string {
    return `${layout.viewportWidth}x${layout.viewportHeight}|${layout.offsetX.toFixed(
      2
    )},${layout.offsetY.toFixed(2)}|${layout.charWidth.toFixed(
      4
    )}x${layout.lineHeight.toFixed(4)}`;
  }

  private rebuildStaticBatches(
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    includeInvisibleCharacters: boolean
  ): void {
    const map = new Map<string, ColorBatch>();

    const chars: ParsedCharacter[] = source.characters;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch.isWhitespace) continue;
      if (!includeInvisibleCharacters && ch.isInvisible) continue;

      const { x, y } = getCellTargetCoordinates(ch.row, ch.col, layout);
      const key = `${ch.color}|${ch.opacity.toFixed(3)}`;
      let batch = map.get(key);
      if (!batch) {
        batch = {
          color: ch.color,
          opacity: ch.opacity,
          items: [],
        };
        map.set(key, batch);
      }
      batch.items.push({ char: ch.char, x, y });
    }

    this.cachedBatches = Array.from(map.values());
  }
}
