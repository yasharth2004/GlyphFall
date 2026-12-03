import type { ParsedSourceImage } from '../types/source';

export interface GifPalette {
  colors: Uint8Array; // 256 * 3 RGB bytes
  colorCount: number;
  mode: 'grayscale' | 'exact' | 'rgb-cube';
  exactLookup?: Map<number, number>;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return [0, 0, 0];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

/**
 * Builds an optimal 256-color GIF palette tailored to the parsed ASCII source.
 * Keeps exact source colors (by frequency when >255) for high visual fidelity.
 */
export function buildGifPalette(source: ParsedSourceImage): GifPalette {
  const colors = new Uint8Array(256 * 3);
  let allNearGrayscale = true;
  const colorFreq = new Map<number, { rgb: [number, number, number]; count: number }>();

  const bg = parseHexRgb(source.metadata.backgroundColor);
  const bgKey = (bg[0] << 16) | (bg[1] << 8) | bg[2];
  colorFreq.set(bgKey, { rgb: bg, count: 1_000_000 });
  if (Math.max(bg[0], bg[1], bg[2]) - Math.min(bg[0], bg[1], bg[2]) > 8) {
    allNearGrayscale = false;
  }

  for (let i = 0; i < source.characters.length; i++) {
    const ch = source.characters[i];
    if (ch.isWhitespace) continue;
    const [r, g, b] = parseHexRgb(ch.color);
    if (Math.max(r, g, b) - Math.min(r, g, b) > 8) {
      allNearGrayscale = false;
    }
    const key = (r << 16) | (g << 8) | b;
    const existing = colorFreq.get(key);
    if (existing) {
      existing.count++;
    } else {
      colorFreq.set(key, { rgb: [r, g, b], count: 1 });
    }
  }

  if (allNearGrayscale) {
    for (let i = 0; i < 256; i++) {
      colors[i * 3] = i;
      colors[i * 3 + 1] = i;
      colors[i * 3 + 2] = i;
    }
    return { colors, colorCount: 256, mode: 'grayscale' };
  }

  if (colorFreq.size <= 512) {
    // Sort by frequency and keep top 224 exact colors + 32 grayscale entries
    const sorted = Array.from(colorFreq.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 224);

    const exactLookup = new Map<number, number>();
    let idx = 0;
    for (const [key, entry] of sorted) {
      colors[idx * 3] = entry.rgb[0];
      colors[idx * 3 + 1] = entry.rgb[1];
      colors[idx * 3 + 2] = entry.rgb[2];
      exactLookup.set(key, idx);
      idx++;
    }
    while (idx < 256) {
      const gray = Math.round(((idx - sorted.length) / Math.max(1, 255 - sorted.length)) * 255);
      colors[idx * 3] = gray;
      colors[idx * 3 + 1] = gray;
      colors[idx * 3 + 2] = gray;
      idx++;
    }
    return { colors, colorCount: 256, mode: 'exact', exactLookup };
  }

  // Fallback for huge multi-color images: 6x6x6 RGB cube (216) + 40-step grayscale
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        colors[idx * 3] = Math.round((r / 5) * 255);
        colors[idx * 3 + 1] = Math.round((g / 5) * 255);
        colors[idx * 3 + 2] = Math.round((b / 5) * 255);
        idx++;
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    colors[idx * 3] = v;
    colors[idx * 3 + 1] = v;
    colors[idx * 3 + 2] = v;
    idx++;
  }
  return { colors, colorCount: 256, mode: 'rgb-cube' };
}

export function quantizeRgbaToIndices(
  rgba: Uint8ClampedArray,
  palette: GifPalette,
  outIndices: Uint8Array
): void {
  const pixelCount = outIndices.length;

  if (palette.mode === 'grayscale') {
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      // Fast luminance approximation (exact when R=G=B)
      outIndices[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
    }
    return;
  }

  if (palette.mode === 'exact' && palette.exactLookup) {
    const lookup = palette.exactLookup;
    const pal = palette.colors;
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      const key = (r << 16) | (g << 8) | b;
      const hit = lookup.get(key);
      if (hit !== undefined) {
        outIndices[i] = hit;
        continue;
      }
      // Nearest palette entry for antialiased pixels (cached in lookup for speed)
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < 256; c++) {
        const dr = r - pal[c * 3];
        const dg = g - pal[c * 3 + 1];
        const db = b - pal[c * 3 + 2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = c;
          if (dist === 0) break;
        }
      }
      if (lookup.size < 8192) lookup.set(key, bestIdx);
      outIndices[i] = bestIdx;
    }
    return;
  }

  // O(1) 6x6x6 RGB cube + grayscale match
  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    if (Math.abs(r - g) < 6 && Math.abs(g - b) < 6) {
      outIndices[i] = 216 + Math.min(39, Math.round((r / 255) * 39));
    } else {
      const ri = Math.round((r / 255) * 5);
      const gi = Math.round((g / 255) * 5);
      const bi = Math.round((b / 255) * 5);
      outIndices[i] = ri * 36 + gi * 6 + bi;
    }
  }
}

/**
 * Minimal, zero-dependency GIF89a streaming encoder with hash-table LZW compression.
 */
export class GifEncoder {
  private readonly width: number;
  private readonly height: number;
  private readonly chunks: Uint8Array[] = [];

  private readonly hashTable = new Int32Array(8192);
  private readonly codeTable = new Int32Array(8192);

  constructor(width: number, height: number, palette: GifPalette) {
    this.width = width;
    this.height = height;

    // GIF89a Header
    this.writeString('GIF89a');
    // Logical Screen Descriptor
    this.writeUint16(width);
    this.writeUint16(height);
    // Global Color Table Flag (1), Color Res (7), Sort (0), Size of GCT (7 => 256 colors)
    this.writeByte(0xf7);
    this.writeByte(0); // Background color index
    this.writeByte(0); // Pixel aspect ratio
    // Global Color Table (768 bytes)
    this.chunks.push(palette.colors.slice());

    // Netscape 2.0 Application Extension for infinite looping
    this.writeBytes([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ]);
  }

  public addFrame(indexedPixels: Uint8Array, delayCentiseconds: number): void {
    // Graphic Control Extension
    const delay = Math.max(2, Math.round(delayCentiseconds));
    this.writeBytes([0x21, 0xf9, 0x04, 0x00]);
    this.writeUint16(delay);
    this.writeBytes([0x00, 0x00]);

    // Image Descriptor
    this.writeByte(0x2c);
    this.writeUint16(0);
    this.writeUint16(0);
    this.writeUint16(this.width);
    this.writeUint16(this.height);
    this.writeByte(0x00); // No local color table

    // LZW Minimum Code Size = 8
    this.writeByte(8);
    this.encodeLzw(indexedPixels);
    this.writeByte(0x00); // Block terminator
  }

  public finishBytes(): Uint8Array {
    this.writeByte(0x3b); // GIF Trailer
    const totalLen = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  public finish(): Blob {
    const bytes = this.finishBytes();
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
  }

  private encodeLzw(pixels: Uint8Array): void {
    const CLEAR_CODE = 256;
    const EOI_CODE = 257;
    const MAX_CODE = 4096;

    const hashTable = this.hashTable;
    const codeTable = this.codeTable;

    let codeSize = 9;
    let nextCode = 258;
    let maxCodeForSize = 512;

    const subBlock = new Uint8Array(256);
    let subLen = 0;

    let bitBuf = 0;
    let bitCount = 0;

    const flushSubBlock = () => {
      if (subLen > 0) {
        this.writeByte(subLen);
        this.chunks.push(subBlock.slice(0, subLen));
        subLen = 0;
      }
    };

    const emitCode = (code: number) => {
      bitBuf |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        subBlock[subLen++] = bitBuf & 0xff;
        if (subLen === 255) {
          flushSubBlock();
        }
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    const resetTable = () => {
      hashTable.fill(-1);
      nextCode = 258;
      codeSize = 9;
      maxCodeForSize = 512;
    };

    resetTable();
    emitCode(CLEAR_CODE);

    if (pixels.length === 0) {
      emitCode(EOI_CODE);
      if (bitCount > 0) subBlock[subLen++] = bitBuf & 0xff;
      flushSubBlock();
      return;
    }

    let prefix = pixels[0];

    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i];
      const fcode = (k << 12) | prefix;
      let h = ((k << 5) ^ prefix) & 8191;

      let matched = false;
      while (hashTable[h] !== -1) {
        if (hashTable[h] === fcode) {
          prefix = codeTable[h];
          matched = true;
          break;
        }
        h = (h + 1) & 8191;
      }

      if (matched) continue;

      emitCode(prefix);

      if (nextCode < MAX_CODE) {
        hashTable[h] = fcode;
        codeTable[h] = nextCode++;
        if (nextCode > maxCodeForSize && codeSize < 12) {
          codeSize++;
          maxCodeForSize <<= 1;
        }
      } else {
        emitCode(CLEAR_CODE);
        resetTable();
      }

      prefix = k;
    }

    emitCode(prefix);
    emitCode(EOI_CODE);

    if (bitCount > 0) {
      subBlock[subLen++] = bitBuf & 0xff;
    }
    flushSubBlock();
  }

  private writeByte(b: number): void {
    this.chunks.push(new Uint8Array([b & 0xff]));
  }

  private writeBytes(bytes: number[]): void {
    this.chunks.push(new Uint8Array(bytes));
  }

  private writeUint16(val: number): void {
    this.chunks.push(new Uint8Array([val & 0xff, (val >> 8) & 0xff]));
  }

  private writeString(str: string): void {
    const arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      arr[i] = str.charCodeAt(i);
    }
    this.chunks.push(arr);
  }
}
