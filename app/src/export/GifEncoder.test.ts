import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHTMLTextImage } from '../parser/HTMLImageParser';
import {
  GifEncoder,
  buildGifPalette,
  quantizeRgbaToIndices,
} from './GifEncoder';
import { computeExportDimensions, detectVideoExportSupport } from './MediaExporters';

function loadSample(name: string): string {
  return readFileSync(
    resolve(__dirname, '../../public/samples', name),
    'utf-8'
  );
}

describe('GifEncoder & Export utilities', () => {
  it('builds exact grayscale palette for index.html and RGB palette for multi-color HTML', () => {
    const s1 = parseHTMLTextImage(loadSample('index.html'));
    const p1 = buildGifPalette(s1);
    expect(p1.mode).toBe('grayscale');
    expect(p1.colors.length).toBe(768);

    const rgbSource = parseHTMLTextImage(
      '<pre style="background-color:#000000"><b style="color:#ff0000">R</b><b style="color:#00ff00">G</b><b style="color:#0000ff">B</b></pre>'
    );
    const pRgb = buildGifPalette(rgbSource);
    expect(pRgb.mode).toBe('exact');
    expect(pRgb.exactLookup?.has(0xff0000)).toBe(true);
    expect(pRgb.exactLookup?.has(0x00ff00)).toBe(true);
  });

  it('produces valid GIF89a binary bytes and benchmarks multi-frame quantization + LZW encoding', async () => {
    const s2 = parseHTMLTextImage(loadSample('index2.html'));
    const dims = computeExportDimensions(s2, 640);
    expect(dims.width).toBe(640);
    expect(dims.width % 2).toBe(0);
    expect(dims.height % 2).toBe(0);

    const palette = buildGifPalette(s2);
    const encoder = new GifEncoder(dims.width, dims.height, palette);
    const rgba = new Uint8ClampedArray(dims.width * dims.height * 4);
    const indices = new Uint8Array(dims.width * dims.height);

    // Populate synthetic pattern pixels representing bright characters on black
    for (let i = 0; i < rgba.length; i += 4) {
      const v = (i >> 2) % 9 === 0 ? 220 : 0;
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }

    const t0 = performance.now();
    const frameCount = 15;
    for (let f = 0; f < frameCount; f++) {
      quantizeRgbaToIndices(rgba, palette, indices);
      encoder.addFrame(indices, 7);
    }
    const bytes = encoder.finishBytes();
    const elapsedMs = performance.now() - t0;

    const header = String.fromCharCode(...bytes.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(bytes[bytes.length - 1]).toBe(0x3b); // GIF trailer

    console.info(
      `[EXPORT BENCHMARK] GIF89a ${dims.width}x${dims.height} (${frameCount} frames) encode+LZW=${elapsedMs.toFixed(2)}ms (${(elapsedMs / frameCount).toFixed(2)}ms/frame, ${(bytes.length / 1024).toFixed(1)} KB)`
    );
  });

  it('gracefully detects WebM support in non-browser test environments without throwing', () => {
    const support = detectVideoExportSupport();
    expect(support.supported).toBe(false);
    expect(support.reason).toBeTruthy();
  });
});
