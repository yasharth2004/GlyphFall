import type {
  InheritedStyle,
  ParsedCharacter,
  ParsedSourceImage,
  SourceMetadata,
  SourceStructureType,
} from '../types/source';
import {
  extractCharactersFromRoot,
  normalizeColor,
  parseInlineStyle,
  parsePadding,
} from './CharacterExtractor';

export class HTMLParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HTMLParseError';
  }
}

const MAX_CHARACTER_LIMIT = 500_000;
const MAX_HTML_BYTES = 10 * 1024 * 1024;

function findPrimaryContainer(doc: Document): Element {
  const tiResult = doc.getElementById('tiresult');
  if (tiResult) return tiResult;

  const pre = doc.querySelector('pre');
  if (pre) return pre;

  if (doc.body) return doc.body;

  throw new HTMLParseError('Invalid HTML document: missing root body element.');
}

function detectBackgroundColor(container: Element, doc: Document): string {
  const containerStyle = parseInlineStyle(container.getAttribute('style'));
  if (containerStyle['background-color']) {
    const norm = normalizeColor(containerStyle['background-color']);
    if (norm && norm.alpha > 0) return norm.hex;
  }
  if (containerStyle['background']) {
    const norm = normalizeColor(containerStyle['background']);
    if (norm && norm.alpha > 0) return norm.hex;
  }

  if (doc.body) {
    const bodyStyle = parseInlineStyle(doc.body.getAttribute('style'));
    if (bodyStyle['background-color']) {
      const norm = normalizeColor(bodyStyle['background-color']);
      if (norm && norm.alpha > 0) return norm.hex;
    }
  }

  return '#000000';
}

export function parseHTMLTextImage(rawHtml: string): ParsedSourceImage {
  if (typeof rawHtml !== 'string' || rawHtml.trim().length === 0) {
    throw new HTMLParseError('The supplied HTML input is empty.');
  }

  if (rawHtml.length > MAX_HTML_BYTES) {
    throw new HTMLParseError(
      'HTML file exceeds the 10 MB maximum supported size.'
    );
  }

  if (rawHtml.includes('\u0000')) {
    throw new HTMLParseError(
      'Unsupported binary file detected. Please provide a valid text/HTML document.'
    );
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new HTMLParseError(
      `Failed to parse HTML: ${parserError.textContent?.trim() || 'malformed markup'}`
    );
  }

  const container = findPrimaryContainer(doc);
  const canvasOnly =
    container.querySelectorAll('canvas').length > 0 &&
    (container.textContent?.trim().length ?? 0) === 0;

  if (canvasOnly) {
    throw new HTMLParseError(
      'Unsupported source structure: this HTML renders into a <canvas> element without extractable text characters.'
    );
  }

  const containerStyle = parseInlineStyle(container.getAttribute('style'));
  const backgroundColor = detectBackgroundColor(container, doc);

  const fontSizeRaw = parseFloat(containerStyle['font-size'] ?? '');
  const fontSize =
    Number.isFinite(fontSizeRaw) && fontSizeRaw > 0 ? fontSizeRaw : 9;

  const fontWeight = containerStyle['font-weight'] || 'normal';
  const fontFamily = containerStyle['font-family'] || 'monospace';
  const padding = parsePadding(containerStyle['padding']);

  const defaultColor =
    normalizeColor(containerStyle['color'] ?? '')?.hex ?? '#ffffff';

  const defaultStyle: InheritedStyle = {
    color: defaultColor,
    opacity: 1,
    fontSize,
    fontWeight,
    fontFamily,
    preserveWhitespace: container.tagName.toUpperCase() === 'PRE',
  };

  const { lines, hasStyledElements, hasPreContainer } =
    extractCharactersFromRoot(container, {
      backgroundColor,
      defaultStyle,
    });

  const nonEmptyContent = lines.some((line) => line.length > 0);
  if (!nonEmptyContent) {
    throw new HTMLParseError(
      'No characters could be extracted from the supplied HTML file.'
    );
  }

  const characters: ParsedCharacter[] = [];
  const uniqueCharsSet = new Set<string>();
  const uniqueColorsSet = new Set<string>();

  let maxCols = 0;
  let visibleCharacters = 0;
  let invisibleColorCharacters = 0;
  let whitespaceCharacters = 0;

  for (const line of lines) {
    if (line.length > maxCols) {
      maxCols = line.length;
    }
    for (const item of line) {
      characters.push(item);
      uniqueCharsSet.add(item.char);
      uniqueColorsSet.add(item.color.toLowerCase());

      if (item.isWhitespace) {
        whitespaceCharacters++;
      } else if (item.isInvisible) {
        invisibleColorCharacters++;
      } else {
        visibleCharacters++;
      }

      if (characters.length > MAX_CHARACTER_LIMIT) {
        throw new HTMLParseError(
          `Character count exceeds the safety limit of ${MAX_CHARACTER_LIMIT.toLocaleString()} characters.`
        );
      }
    }
  }

  let sourceType: SourceStructureType = 'html-elements';
  if (hasPreContainer) {
    sourceType = hasStyledElements ? 'pre-styled' : 'pre-plain';
  }

  const metadata: SourceMetadata = {
    backgroundColor,
    fontFamily,
    fontSize,
    fontWeight,
    padding,
    rows: lines.length,
    cols: maxCols,
    totalCharacters: characters.length,
    visibleCharacters,
    invisibleColorCharacters,
    whitespaceCharacters,
    uniqueCharacters: Array.from(uniqueCharsSet),
    uniqueColors: uniqueColorsSet.size,
    sourceType,
    elementId: container.id || undefined,
  };

  return {
    characters,
    lines,
    metadata,
    rawHtml,
  };
}
