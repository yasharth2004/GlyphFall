export interface CanvasSizeResult {
  width: number;
  height: number;
  dpr: number;
}

/**
 * Configures a Canvas element for crisp rendering at the current devicePixelRatio.
 */
export function configureHiDPICanvas(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number
): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context from canvas.');
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const safeW = Math.max(1, Math.floor(cssWidth));
  const safeH = Math.max(1, Math.floor(cssHeight));

  const targetW = Math.round(safeW * dpr);
  const targetH = Math.round(safeH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  canvas.style.width = `${safeW}px`;
  canvas.style.height = `${safeH}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export function buildCanvasFont(
  fontWeight: string,
  fontSizePx: number,
  fontFamily: string
): string {
  const safeWeight = fontWeight.trim() || 'normal';
  const safeFamily = fontFamily.trim() || 'monospace';
  const safeSize = Math.max(1, fontSizePx);
  return `${safeWeight} ${safeSize.toFixed(3)}px ${safeFamily}`;
}
