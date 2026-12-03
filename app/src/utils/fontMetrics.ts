import type { AppearanceConfig } from '../types/animation';
import type {
  FontMetrics,
  LayoutMetrics,
  ParsedPadding,
  SourceMetadata,
} from '../types/source';

const metricsCache = new Map<string, FontMetrics>();

function makeFontString(
  fontWeight: string,
  fontSize: number,
  fontFamily: string
): string {
  const safeFamily = fontFamily.trim() || 'monospace';
  const safeWeight = fontWeight.trim() || 'normal';
  return `${safeWeight} ${fontSize}px ${safeFamily}`;
}

/**
 * Measures the exact monospace cell width and line height matching how the
 * browser renders a `<pre>` element with the source's typography.
 */
export function measureSourceFontMetrics(
  fontFamily: string,
  fontSize: number,
  fontWeight: string
): FontMetrics {
  const safeFontSize = Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 9;
  const safeWeight = fontWeight.trim() || 'normal';
  const safeFamily = fontFamily.trim() || 'monospace';
  const cacheKey = `${safeWeight}|${safeFontSize}|${safeFamily}`;

  const cached = metricsCache.get(cacheKey);
  if (cached) return cached;

  let charWidth = 0;
  let lineHeight = 0;
  let ascent = safeFontSize * 0.85;
  let descent = safeFontSize * 0.2;

  // 1. Measure exact <pre> box dimensions in DOM when available (browser runtime)
  if (typeof document !== 'undefined' && document.body) {
    const probe = document.createElement('pre');
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    probe.style.top = '-9999px';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.margin = '0';
    probe.style.padding = '0';
    probe.style.border = '0';
    probe.style.whiteSpace = 'pre';
    probe.style.fontFamily = safeFamily;
    probe.style.fontSize = `${safeFontSize}px`;
    probe.style.fontWeight = safeWeight;
    probe.style.lineHeight = 'normal';

    const sampleCols = 100;
    const sampleRows = 20;
    const rowStr = '0101010101'.repeat(10);
    probe.textContent = Array.from({ length: sampleRows }, () => rowStr).join(
      '\n'
    );

    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    document.body.removeChild(probe);

    if (rect.width > 0 && rect.height > 0) {
      charWidth = rect.width / sampleCols;
      lineHeight = rect.height / sampleRows;
    }
  }

  // 2. Measure Canvas 2D glyph advance width & ascent/descent
  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  if (typeof document !== 'undefined' && !isJsdom) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = makeFontString(safeWeight, safeFontSize, safeFamily);
      const sample = '01010101010101010101';
      const measured = ctx.measureText(sample);
      if (charWidth <= 0 && measured.width > 0) {
        charWidth = measured.width / sample.length;
      }
      if (
        typeof measured.fontBoundingBoxAscent === 'number' &&
        typeof measured.fontBoundingBoxDescent === 'number' &&
        measured.fontBoundingBoxAscent > 0
      ) {
        ascent = measured.fontBoundingBoxAscent;
        descent = measured.fontBoundingBoxDescent;
        if (lineHeight <= 0) {
          lineHeight = ascent + descent;
        }
      }
    }
  }

  // 3. Deterministic fallback for non-layout test environments (e.g. jsdom)
  if (charWidth <= 0 || !Number.isFinite(charWidth)) {
    charWidth = safeFontSize * 0.6001;
  }
  if (lineHeight <= 0 || !Number.isFinite(lineHeight)) {
    lineHeight = safeFontSize * 1.2;
  }

  const metrics: FontMetrics = {
    charWidth,
    lineHeight,
    ascent,
    descent,
    fontFamily: safeFamily,
    fontSize: safeFontSize,
    fontWeight: safeWeight,
  };

  metricsCache.set(cacheKey, metrics);
  return metrics;
}

/**
 * Computes proportional scaling and centered target layout metrics for a
 * given viewport size without distorting the source aspect ratio.
 */
export function computeLayoutMetrics(
  metadata: SourceMetadata,
  viewportWidth: number,
  viewportHeight: number,
  viewportMargin = 24,
  appearance?: AppearanceConfig
): LayoutMetrics {
  const effectiveFontFamily =
    appearance && appearance.fontFamily !== 'source'
      ? appearance.fontFamily
      : metadata.fontFamily;
  const baseMetrics = measureSourceFontMetrics(
    effectiveFontFamily,
    metadata.fontSize,
    metadata.fontWeight
  );

  const safeViewportW = Math.max(1, viewportWidth);
  const safeViewportH = Math.max(1, viewportHeight);

  const spacingScale = appearance?.spacingScale ?? 1;
  const sizeScale = appearance?.sizeScale ?? 1;

  const pad: ParsedPadding = metadata.padding;
  const gridWidth = metadata.cols * baseMetrics.charWidth * spacingScale;
  const gridHeight = metadata.rows * baseMetrics.lineHeight * spacingScale;

  const naturalWidth = Math.max(1, gridWidth + pad.left + pad.right);
  const naturalHeight = Math.max(1, gridHeight + pad.top + pad.bottom);

  const availWidth = Math.max(1, safeViewportW - viewportMargin * 2);
  const availHeight = Math.max(1, safeViewportH - viewportMargin * 2);

  const scale = Math.min(availWidth / naturalWidth, availHeight / naturalHeight);

  const contentWidth = naturalWidth * scale;
  const contentHeight = naturalHeight * scale;

  const offsetX =
    (safeViewportW - contentWidth) / 2 + pad.left * scale;
  const offsetY =
    (safeViewportH - contentHeight) / 2 + pad.top * scale;

  return {
    viewportWidth: safeViewportW,
    viewportHeight: safeViewportH,
    scale,
    offsetX,
    offsetY,
    contentWidth,
    contentHeight,
    naturalWidth,
    naturalHeight,
    charWidth: baseMetrics.charWidth * spacingScale * scale,
    lineHeight: baseMetrics.lineHeight * spacingScale * scale,
    scaledFontSize: baseMetrics.fontSize * sizeScale * scale,
    padding: {
      top: pad.top * scale,
      right: pad.right * scale,
      bottom: pad.bottom * scale,
      left: pad.left * scale,
    },
    baseMetrics,
  };
}

/**
 * Deterministic cell center coordinates for a character at (row, col).
 */
export function getCellTargetCoordinates(
  row: number,
  col: number,
  layout: LayoutMetrics
): { x: number; y: number } {
  return {
    x: layout.offsetX + (col + 0.5) * layout.charWidth,
    y: layout.offsetY + (row + 0.5) * layout.lineHeight,
  };
}
