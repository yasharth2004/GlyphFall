export type SourceStructureType =
  | 'pre-styled'
  | 'pre-plain'
  | 'html-elements'
  | 'canvas-only';

export interface ParsedPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface InheritedStyle {
  color: string;
  opacity: number;
  fontSize: number;
  fontWeight: string;
  fontFamily: string;
  preserveWhitespace: boolean;
}

export interface ParsedCharacter {
  char: string;
  row: number;
  col: number;
  color: string;
  opacity: number;
  fontSize: number;
  fontWeight: string;
  fontFamily: string;
  isWhitespace: boolean;
  isInvisible: boolean;
}

export interface SourceMetadata {
  backgroundColor: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  padding: ParsedPadding;
  rows: number;
  cols: number;
  totalCharacters: number;
  visibleCharacters: number;
  invisibleColorCharacters: number;
  whitespaceCharacters: number;
  uniqueCharacters: string[];
  uniqueColors: number;
  sourceType: SourceStructureType;
  elementId?: string;
}

export interface ParsedSourceImage {
  characters: ParsedCharacter[];
  lines: ParsedCharacter[][];
  metadata: SourceMetadata;
  rawHtml: string;
}

export interface FontMetrics {
  charWidth: number;
  lineHeight: number;
  ascent: number;
  descent: number;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
}

export interface LayoutMetrics {
  viewportWidth: number;
  viewportHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  contentWidth: number;
  contentHeight: number;
  naturalWidth: number;
  naturalHeight: number;
  charWidth: number;
  lineHeight: number;
  scaledFontSize: number;
  padding: ParsedPadding;
  baseMetrics: FontMetrics;
}
