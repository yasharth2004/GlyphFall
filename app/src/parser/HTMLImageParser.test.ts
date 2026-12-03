import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HTMLParseError, parseHTMLTextImage } from './HTMLImageParser';

function loadSample(name: string): string {
  return readFileSync(
    resolve(__dirname, '../../public/samples', name),
    'utf-8'
  );
}

describe('HTMLImageParser', () => {
  it('accurately parses index.html (63x125)', () => {
    const raw = loadSample('index.html');
    const parsed = parseHTMLTextImage(raw);

    expect(parsed.metadata.rows).toBe(63);
    expect(parsed.metadata.cols).toBe(125);
    expect(parsed.metadata.totalCharacters).toBe(7875);
    expect(parsed.metadata.invisibleColorCharacters).toBe(3983);
    expect(parsed.metadata.visibleCharacters).toBe(3892);
    expect(parsed.metadata.uniqueColors).toBe(259);
    expect(parsed.metadata.fontSize).toBe(9);
    expect(parsed.metadata.fontWeight).toBe('bold');
    expect(parsed.metadata.backgroundColor).toBe('#000000');
    expect(parsed.metadata.uniqueCharacters.sort()).toEqual(['0', '1']);

    // Verify first 10 chars and row/col coordinates on line 0
    const row0Prefix = parsed.lines[0]
      .slice(0, 10)
      .map((c) => c.char)
      .join('');
    expect(row0Prefix).toBe('1100010101');
    expect(parsed.lines[0][0].row).toBe(0);
    expect(parsed.lines[0][0].col).toBe(0);
    expect(parsed.lines[0][0].color).toBe('#000000');
    expect(parsed.lines[0][0].isInvisible).toBe(true);

    // Verify a bright character on line 9 (0-indexed) preserves color
    const brightChar = parsed.lines[9].find((c) => c.color === '#a0a0a0');
    expect(brightChar).toBeDefined();
    expect(brightChar?.isInvisible).toBe(false);
  });

  it('accurately parses index2.html (100x200)', () => {
    const raw = loadSample('index2.html');
    const parsed = parseHTMLTextImage(raw);

    expect(parsed.metadata.rows).toBe(100);
    expect(parsed.metadata.cols).toBe(200);
    expect(parsed.metadata.totalCharacters).toBe(20000);
    expect(parsed.metadata.invisibleColorCharacters).toBe(9732);
    expect(parsed.metadata.visibleCharacters).toBe(10268);
    expect(parsed.metadata.uniqueColors).toBe(286);
    expect(parsed.metadata.uniqueCharacters.sort()).toEqual(['0', '1']);
  });

  it('preserves spaces, line breaks, and nested span styles inside <pre>', () => {
    const html = `<pre style="font-size: 12px; background-color: #000000;">  <span style="color: #ff0000; opacity: 0.5">A B</span>\n<span style="color: rgba(0, 255, 0, 0.8)"> C </span></pre>`;
    const parsed = parseHTMLTextImage(html);

    expect(parsed.metadata.rows).toBe(2);
    expect(parsed.metadata.cols).toBe(5);
    expect(parsed.lines[0].map((c) => c.char).join('')).toBe('  A B');
    expect(parsed.lines[1].map((c) => c.char).join('')).toBe(' C ');
    expect(parsed.lines[0][2].color).toBe('#ff0000');
    expect(parsed.lines[0][2].opacity).toBeCloseTo(0.5);
    expect(parsed.lines[1][1].color).toBe('#00ff00');
    expect(parsed.lines[1][1].opacity).toBeCloseTo(0.8);
    expect(parsed.lines[0][0].isWhitespace).toBe(true);
  });

  it('handles <br> line breaks in non-<pre> element structures', () => {
    const html = `<div><span style="color:#ffffff">XY</span><br><span style="color:#cccccc">ZW</span></div>`;
    const parsed = parseHTMLTextImage(html);

    expect(parsed.metadata.rows).toBe(2);
    expect(parsed.lines[0].map((c) => c.char).join('')).toBe('XY');
    expect(parsed.lines[1].map((c) => c.char).join('')).toBe('ZW');
  });

  it('throws clear errors on empty or canvas-only HTML', () => {
    expect(() => parseHTMLTextImage('')).toThrow(HTMLParseError);
    expect(() => parseHTMLTextImage('<div>   </div>')).toThrow(HTMLParseError);
    expect(() =>
      parseHTMLTextImage('<div><canvas width="100" height="100"></canvas></div>')
    ).toThrow(/canvas/i);
  });
});
