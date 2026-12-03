import type {
  InheritedStyle,
  ParsedCharacter,
  ParsedPadding,
} from '../types/source';

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  transparent: 'transparent',
};

const BLOCK_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'DIV',
  'DL',
  'DT',
  'DD',
  'FIELDSET',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'FORM',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'HR',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'PRE',
  'SECTION',
  'TABLE',
  'TR',
  'UL',
]);

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'HEAD',
  'META',
  'LINK',
  'TITLE',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
]);

export interface NormalizedColor {
  hex: string;
  alpha: number;
}

export function normalizeColor(raw: string): NormalizedColor | null {
  const value = raw.trim().toLowerCase();
  if (!value) return null;

  if (value in NAMED_COLORS) {
    const mapped = NAMED_COLORS[value];
    if (mapped === 'transparent') {
      return { hex: '#000000', alpha: 0 };
    }
    return { hex: mapped, alpha: 1 };
  }

  const hex3 = /^#([0-9a-f]{3})$/i.exec(value);
  if (hex3) {
    const [r, g, b] = hex3[1].split('');
    return { hex: `#${r}${r}${g}${g}${b}${b}`, alpha: 1 };
  }

  const hex6 = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex6) {
    return { hex: `#${hex6[1].toLowerCase()}`, alpha: 1 };
  }

  const hex8 = /^#([0-9a-f]{8})$/i.exec(value);
  if (hex8) {
    const alpha = parseInt(hex8[1].slice(6, 8), 16) / 255;
    return { hex: `#${hex8[1].slice(0, 6).toLowerCase()}`, alpha };
  }

  const rgbMatch =
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(
      value
    );
  if (rgbMatch) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Math.round(Number(n))))
        .toString(16)
        .padStart(2, '0');
    let alpha = 1;
    if (rgbMatch[4] !== undefined) {
      alpha = rgbMatch[4].endsWith('%')
        ? parseFloat(rgbMatch[4]) / 100
        : parseFloat(rgbMatch[4]);
      alpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
    }
    return {
      hex: `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`,
      alpha,
    };
  }

  return null;
}

export function parseInlineStyle(styleAttr: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!styleAttr) return result;

  const declarations = styleAttr.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (prop && val) {
      result[prop] = val;
    }
  }
  return result;
}

export function parsePadding(paddingValue: string | undefined): ParsedPadding {
  if (!paddingValue) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const nums = paddingValue
    .trim()
    .split(/\s+/)
    .map((part) => parseFloat(part))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0));

  if (nums.length === 1) {
    return { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] };
  }
  if (nums.length === 2) {
    return { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] };
  }
  if (nums.length === 3) {
    return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] };
  }
  if (nums.length >= 4) {
    return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[3] };
  }
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

function resolveElementStyle(
  el: Element,
  parentStyle: InheritedStyle
): InheritedStyle {
  const inline = parseInlineStyle(el.getAttribute('style'));
  const tag = el.tagName.toUpperCase();

  let color = parentStyle.color;
  let opacity = parentStyle.opacity;
  let fontSize = parentStyle.fontSize;
  let fontWeight = parentStyle.fontWeight;
  let fontFamily = parentStyle.fontFamily;
  let preserveWhitespace = parentStyle.preserveWhitespace;

  // Legacy <font color="..."> support
  const attrColor = el.getAttribute('color');
  if (attrColor) {
    const norm = normalizeColor(attrColor);
    if (norm) {
      color = norm.hex;
      opacity *= norm.alpha;
    }
  }

  if (inline['color']) {
    const norm = normalizeColor(inline['color']);
    if (norm) {
      color = norm.hex;
      opacity *= norm.alpha;
    }
  }

  if (inline['opacity']) {
    const parsedOpacity = parseFloat(inline['opacity']);
    if (Number.isFinite(parsedOpacity)) {
      opacity *= Math.max(0, Math.min(1, parsedOpacity));
    }
  }

  if (inline['font-size']) {
    const parsedSize = parseFloat(inline['font-size']);
    if (Number.isFinite(parsedSize) && parsedSize > 0) {
      fontSize = parsedSize;
    }
  }

  if (tag === 'B' || tag === 'STRONG') {
    fontWeight = 'bold';
  }
  if (inline['font-weight']) {
    fontWeight = inline['font-weight'];
  }

  if (inline['font-family']) {
    fontFamily = inline['font-family'];
  }

  if (tag === 'PRE') {
    preserveWhitespace = true;
  }
  if (inline['white-space']) {
    const ws = inline['white-space'].toLowerCase();
    preserveWhitespace = ws === 'pre' || ws === 'pre-wrap' || ws === 'pre-line';
  }

  return {
    color,
    opacity,
    fontSize,
    fontWeight,
    fontFamily,
    preserveWhitespace,
  };
}

export interface ExtractionContext {
  backgroundColor: string;
  defaultStyle: InheritedStyle;
}

export interface ExtractionResult {
  lines: ParsedCharacter[][];
  hasStyledElements: boolean;
  hasPreContainer: boolean;
}

export function extractCharactersFromRoot(
  root: Element,
  ctx: ExtractionContext
): ExtractionResult {
  const lines: ParsedCharacter[][] = [[]];
  let hasStyledElements = false;
  let hasPreContainer = root.tagName.toUpperCase() === 'PRE';

  const bgNorm = normalizeColor(ctx.backgroundColor)?.hex ?? '#000000';

  const currentLine = (): ParsedCharacter[] => lines[lines.length - 1];

  const pushNewline = () => {
    lines.push([]);
  };

  const pushChar = (ch: string, style: InheritedStyle) => {
    const line = currentLine();
    const row = lines.length - 1;
    const col = line.length;
    const isWhitespace = ch === ' ' || ch === '\t';
    const normColor = normalizeColor(style.color)?.hex ?? style.color;
    const isInvisible =
      style.opacity <= 0.001 ||
      (!isWhitespace && normColor.toLowerCase() === bgNorm.toLowerCase());

    line.push({
      char: ch,
      row,
      col,
      color: normColor,
      opacity: style.opacity,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontFamily: style.fontFamily,
      isWhitespace,
      isInvisible,
    });
  };

  const walk = (node: Node, inherited: InheritedStyle) => {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      let text = node.textContent ?? '';
      if (!text) return;

      text = text.replace(/\r\n?/g, '\n');

      if (!inherited.preserveWhitespace) {
        // Outside <pre>, HTML collapses newlines and consecutive spaces into single spaces,
        // unless preserved by CSS white-space.
        const collapsed = text.replace(/[\n\t ]+/g, ' ');
        if (collapsed === ' ' && currentLine().length === 0) {
          return;
        }
        text = collapsed;
      }

      for (const ch of text) {
        if (ch === '\n') {
          pushNewline();
        } else {
          pushChar(ch, inherited);
        }
      }
      return;
    }

    if (node.nodeType !== 1 /* ELEMENT_NODE */) {
      return;
    }

    const el = node as Element;
    const tag = el.tagName.toUpperCase();

    if (SKIP_TAGS.has(tag)) {
      return;
    }

    if (tag === 'PRE') {
      hasPreContainer = true;
    }

    if (tag === 'BR') {
      pushNewline();
      return;
    }

    const elStyle = resolveElementStyle(el, inherited);
    if (
      el.hasAttribute('style') ||
      el.hasAttribute('color') ||
      tag === 'B' ||
      tag === 'SPAN' ||
      tag === 'FONT'
    ) {
      hasStyledElements = true;
    }

    const isBlock = BLOCK_TAGS.has(tag) && el !== root;
    if (isBlock && currentLine().length > 0) {
      pushNewline();
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], elStyle);
    }

    if (isBlock && currentLine().length > 0) {
      pushNewline();
    }
  };

  const rootStyle = resolveElementStyle(root, ctx.defaultStyle);
  for (let i = 0; i < root.childNodes.length; i++) {
    walk(root.childNodes[i], rootStyle);
  }

  // In HTML <pre>, a single trailing newline right before </pre> leaves an empty final slot.
  // Remove only a single trailing empty line if there is at least one populated line before it.
  if (lines.length > 1 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }

  // Re-index rows cleanly in case leading empty block line was avoided/kept
  for (let r = 0; r < lines.length; r++) {
    const row = lines[r];
    for (let c = 0; c < row.length; c++) {
      row[c].row = r;
      row[c].col = c;
    }
  }

  return { lines, hasStyledElements, hasPreContainer };
}
