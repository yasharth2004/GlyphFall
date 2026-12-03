import { describe, expect, it } from 'vitest';
import type { SourceMetadata } from '../types/source';
import {
  computeLayoutMetrics,
  getCellTargetCoordinates,
} from './fontMetrics';

const MOCK_META: SourceMetadata = {
  backgroundColor: '#000000',
  fontFamily: 'monospace',
  fontSize: 9,
  fontWeight: 'bold',
  padding: { top: 4, right: 5, bottom: 4, left: 5 },
  rows: 63,
  cols: 125,
  totalCharacters: 7875,
  visibleCharacters: 3892,
  invisibleColorCharacters: 3983,
  whitespaceCharacters: 0,
  uniqueCharacters: ['0', '1'],
  uniqueColors: 259,
  sourceType: 'pre-styled',
};

describe('fontMetrics & layout', () => {
  it('preserves aspect ratio and centers content across viewports', () => {
    const desktop = computeLayoutMetrics(MOCK_META, 1440, 900);
    const mobile = computeLayoutMetrics(MOCK_META, 390, 844);

    const desktopAspect = desktop.contentWidth / desktop.contentHeight;
    const mobileAspect = mobile.contentWidth / mobile.contentHeight;
    const naturalAspect = desktop.naturalWidth / desktop.naturalHeight;

    expect(desktopAspect).toBeCloseTo(naturalAspect, 5);
    expect(mobileAspect).toBeCloseTo(naturalAspect, 5);
    expect(mobile.contentWidth).toBeLessThanOrEqual(390);
    expect(desktop.contentHeight).toBeLessThanOrEqual(900);
  });

  it('computes deterministic monotonically increasing target coordinates', () => {
    const layout = computeLayoutMetrics(MOCK_META, 1280, 720);
    const p00 = getCellTargetCoordinates(0, 0, layout);
    const p01 = getCellTargetCoordinates(0, 1, layout);
    const p10 = getCellTargetCoordinates(1, 0, layout);

    expect(p01.x - p00.x).toBeCloseTo(layout.charWidth, 5);
    expect(p01.y).toBeCloseTo(p00.y, 5);
    expect(p10.x).toBeCloseTo(p00.x, 5);
    expect(p10.y - p00.y).toBeCloseTo(layout.lineHeight, 5);
  });
});
