import type {
  AppearanceConfig,
  BackgroundConfig,
  VisualEffectsConfig,
} from '../types/animation';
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
  transparentBackground?: boolean;
  appearance?: AppearanceConfig;
}

export interface ParticleRenderOptions {
  effects?: VisualEffectsConfig;
  appearance?: AppearanceConfig;
  background?: BackgroundConfig;
  elapsedTime?: number;
  progress?: number;
  inspectedCell?: { row: number; col: number } | null;
}

interface ColorBatch {
  color: string;
  opacity: number;
  items: { char: string; x: number; y: number }[];
}

const AMBIENT_COUNT = 28;

/**
 * Renders parsed characters and animated particles onto a 2D Canvas.
 * Uses an offscreen static layer for permanently landed particles so
 * large compositions (20,000+ chars) do not redraw stationary glyphs every frame.
 */
export class CanvasRenderer {
  private cachedSource: ParsedSourceImage | null = null;
  private cachedLayoutKey = '';
  private cachedIncludeInvisible = false;
  private cachedOpacityScale = 1;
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
    backgroundColor = '#000000',
    transparent = false,
    background?: BackgroundConfig,
    progress = 1
  ): void {
    ctx.globalAlpha = 1;
    if (transparent) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    if (background?.style === 'fade-in') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      const targetBg = backgroundColor === '#000000' ? '#07090e' : backgroundColor;
      ctx.globalAlpha = clamp01(progress);
      ctx.fillStyle = targetBg;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
      return;
    }

    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);

    if (background?.style === 'gradient') {
      const cx = width * 0.5;
      const cy = height * 0.45;
      const r = Math.max(width, height) * 0.72;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, 'rgba(26, 30, 42, 0.34)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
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

  private resolveEffectiveBg(
    metadata: SourceMetadata,
    appearance?: AppearanceConfig
  ): string {
    if (appearance && appearance.backgroundColor !== 'source') {
      return appearance.backgroundColor;
    }
    return metadata.backgroundColor;
  }

  private resolveEffectiveFontFamily(
    metadata: SourceMetadata,
    appearance?: AppearanceConfig
  ): string {
    if (appearance && appearance.fontFamily !== 'source') {
      return appearance.fontFamily;
    }
    return metadata.fontFamily;
  }

  public renderStatic(
    ctx: CanvasRenderingContext2D,
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    options: StaticRenderOptions
  ): number {
    const {
      includeInvisibleCharacters,
      globalOpacity = 1,
      transparentBackground = false,
      appearance,
    } = options;
    const { metadata } = source;
    const effectiveBg = this.resolveEffectiveBg(metadata, appearance);
    const effectiveFont = this.resolveEffectiveFontFamily(metadata, appearance);
    const opacityScale = appearance?.opacityScale ?? 1;

    this.clear(
      ctx,
      layout.viewportWidth,
      layout.viewportHeight,
      effectiveBg,
      transparentBackground
    );

    const layoutKey = this.makeLayoutKey(layout);

    if (
      this.cachedSource !== source ||
      this.cachedLayoutKey !== layoutKey ||
      this.cachedIncludeInvisible !== includeInvisibleCharacters ||
      this.cachedOpacityScale !== opacityScale
    ) {
      this.rebuildStaticBatches(
        source,
        layout,
        includeInvisibleCharacters,
        opacityScale
      );
      this.cachedSource = source;
      this.cachedLayoutKey = layoutKey;
      this.cachedIncludeInvisible = includeInvisibleCharacters;
      this.cachedOpacityScale = opacityScale;
    }

    ctx.font = buildCanvasFont(
      metadata.fontWeight,
      layout.scaledFontSize,
      effectiveFont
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
    options?: ParticleRenderOptions
  ): number {
    const effects = options?.effects;
    const appearance = options?.appearance;
    const background = options?.background;
    const elapsedTime = options?.elapsedTime ?? 0;
    const progress = options?.progress ?? 1;
    const inspectedCell = options?.inspectedCell ?? null;

    const effectiveBg = this.resolveEffectiveBg(metadata, appearance);
    const effectiveFont = this.resolveEffectiveFontFamily(metadata, appearance);
    const opacityScale = appearance?.opacityScale ?? 1;

    this.clear(
      ctx,
      layout.viewportWidth,
      layout.viewportHeight,
      effectiveBg,
      false,
      background,
      progress
    );

    if (background?.ambientParticles) {
      this.drawAmbientParticles(
        ctx,
        layout.viewportWidth,
        layout.viewportHeight,
        elapsedTime
      );
    }

    if (particles.length === 0) {
      return 0;
    }

    const fontString = buildCanvasFont(
      metadata.fontWeight,
      layout.scaledFontSize,
      effectiveFont
    );

    const minY = -layout.lineHeight;
    const maxY = layout.viewportHeight + layout.lineHeight;
    const minX = -layout.charWidth;
    const maxX = layout.viewportWidth + layout.charWidth;

    const trailsEnabled = effects?.motionTrails ?? false;
    const velocityOpacityEnabled = effects?.velocityOpacity ?? false;
    const landingHighlightsEnabled = effects?.landingHighlights ?? false;
    const charGlow = appearance?.characterGlow ?? false;
    const arrivalGlow = background?.arrivalGlow ?? false;

    const cacheReady = this.ensureLandedCache(
      ctx,
      particles,
      layout,
      fontString,
      opacityScale,
      charGlow
    );

    let drawnCount = 0;

    if (cacheReady && this.landedCtx && this.landedCanvas) {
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
          const alpha = p.opacity * opacityScale;
          if (charGlow && alpha > 0.05) {
            lCtx.fillStyle = p.color;
            lCtx.globalAlpha = alpha * 0.18;
            lCtx.fillText(p.character, p.currentX + 0.6, p.currentY);
            lCtx.fillText(p.character, p.currentX - 0.6, p.currentY);
            lAlpha = -1;
          }
          if (p.color !== lColor) {
            lColor = p.color;
            lCtx.fillStyle = lColor;
          }
          if (alpha !== lAlpha) {
            lAlpha = alpha;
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

      const baseAlpha = p.renderOpacity;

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

        const trailAlpha1 = baseAlpha * 0.16;
        if (trailAlpha1 !== lastAlpha) {
          lastAlpha = trailAlpha1;
          ctx.globalAlpha = trailAlpha1;
        }
        ctx.fillText(p.character, p.currentX, p.currentY + dirY * trailDist);

        const trailAlpha2 = baseAlpha * 0.07;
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
          ? baseAlpha * (0.6 + 0.4 * easeOutCubic(clamp01(p.progress)))
          : baseAlpha;

      if ((charGlow || (arrivalGlow && p.state === 'settling')) && targetAlpha > 0.05) {
        ctx.globalAlpha = targetAlpha * 0.22;
        ctx.fillText(p.character, p.currentX + 0.7, p.currentY);
        ctx.fillText(p.character, p.currentX - 0.7, p.currentY);
        lastAlpha = -1;
      }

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
        ctx.globalAlpha = p.landFlash * 0.28 * baseAlpha;
        ctx.fillText(p.character, p.currentX, p.currentY);
        ctx.fillStyle = lastColor;
        lastAlpha = -1;
      }

      drawnCount++;
    }

    if (inspectedCell) {
      const target = getCellTargetCoordinates(
        inspectedCell.row,
        inspectedCell.col,
        layout
      );
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        target.x - layout.charWidth * 0.5 - 1,
        target.y - layout.lineHeight * 0.5 - 1,
        layout.charWidth + 2,
        layout.lineHeight + 2
      );
    }

    ctx.globalAlpha = 1;
    return drawnCount;
  }

  private drawAmbientParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsedTime: number
  ): void {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const seedA = ((i * 73 + 19) % 97) / 97;
      const seedB = ((i * 41 + 7) % 89) / 89;
      const x = ((seedA * width + elapsedTime * (4 + (i % 5) * 2)) % width);
      const y = ((seedB * height + elapsedTime * (7 + (i % 4) * 3)) % height);
      ctx.globalAlpha = 0.04 + (i % 3) * 0.02;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  private ensureLandedCache(
    mainCtx: CanvasRenderingContext2D,
    particles: Particle[],
    layout: LayoutMetrics,
    fontString: string,
    opacityScale: number,
    charGlow: boolean
  ): boolean {
    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    if (typeof document === 'undefined' || isJsdom || !mainCtx.canvas) {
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
    const cacheKey = `${w}x${h}|${particles.length}|${opacityScale.toFixed(
      2
    )}|${charGlow ? 1 : 0}|${fontString}|${this.makeLayoutKey(layout)}`;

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
    )}x${layout.lineHeight.toFixed(4)}|${layout.scaledFontSize.toFixed(3)}`;
  }

  private rebuildStaticBatches(
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    includeInvisibleCharacters: boolean,
    opacityScale: number
  ): void {
    const map = new Map<string, ColorBatch>();

    const chars: ParsedCharacter[] = source.characters;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch.isWhitespace) continue;
      if (!includeInvisibleCharacters && ch.isInvisible) continue;

      const { x, y } = getCellTargetCoordinates(ch.row, ch.col, layout);
      const effOpacity = ch.opacity * opacityScale;
      const key = `${ch.color}|${effOpacity.toFixed(3)}`;
      let batch = map.get(key);
      if (!batch) {
        batch = {
          color: ch.color,
          opacity: effOpacity,
          items: [],
        };
        map.set(key, batch);
      }
      batch.items.push({ char: ch.char, x, y });
    }

    this.cachedBatches = Array.from(map.values());
  }
}
