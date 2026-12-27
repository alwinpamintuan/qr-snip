import { describe, expect, it } from 'vitest';
import { adjustSelection, centeredSelection, expandPixelCrop, fitSelection, toPixelCrop } from '../src/core/selection';
import { placeResult } from '../src/ui/scanner/result-panel';

describe('screenshot coordinates', () => {
  it('rounds fractional crops outward using the scale of each axis', () => {
    expect(toPixelCrop(
      { x: 1, y: 3, width: 20, height: 22 },
      { width: 100, height: 100 },
      { width: 150, height: 125 },
    )).toEqual({ sx: 1, sy: 3, sw: 31, sh: 29 });
  });

  it('keeps at least one valid pixel when a selection moves offscreen', () => {
    expect(toPixelCrop(
      { x: 300, y: 200, width: 20, height: 20 },
      { width: 100, height: 80 },
      { width: 200, height: 160 },
    )).toEqual({ sx: 199, sy: 159, sw: 1, sh: 1 });
  });

  it('clips the minimum retry padding at image edges', () => {
    expect(expandPixelCrop(
      { sx: 0, sy: 5, sw: 100, sh: 80 },
      { width: 120, height: 100 },
    )).toEqual({ sx: 0, sy: 0, sw: 116, sh: 100 });
  });
});

describe('keyboard selection', () => {
  it('fits an existing box after the viewport shrinks and clamps movement', () => {
    const bounds = { width: 300, height: 120 };
    const previous = centeredSelection({ width: 1000, height: 800 });
    const fitted = fitSelection(previous, bounds);
    expect(fitted).toEqual({ x: 60, y: 0, width: 240, height: 120 });
    expect(adjustSelection(fitted, { axis: 'x', delta: -100, resize: false }, bounds).x).toBe(0);
  });

  it('resizes from the anchored corner without growing past a narrow viewport', () => {
    const rect = { x: 20, y: 10, width: 40, height: 40 };
    const bounds = { width: 80, height: 80 };
    expect(adjustSelection(rect, { axis: 'x', delta: 32, resize: true }, bounds)).toEqual({ ...rect, width: 60 });
    expect(adjustSelection(rect, { axis: 'y', delta: -32, resize: true }, bounds)).toEqual({ ...rect, height: 20 });
    const tiny = { width: 12, height: 80 };
    expect(adjustSelection(centeredSelection(tiny), { axis: 'x', delta: 8, resize: true }, tiny).width).toBe(12);
  });
});

describe('result placement', () => {
  const viewport = { width: 1000, height: 700 };
  const card = { width: 500, height: 180 };

  it('keeps edge scans uncovered and the card inside the viewport', () => {
    for (const [x, y] of [[0, 0], [860, 560], [430, 0], [430, 560]] as const) {
      const rect = { x, y, width: 140, height: 140 };
      const pos = placeResult(rect, card, viewport);
      expect(pos.x).toBeGreaterThanOrEqual(0);
      expect(pos.y).toBeGreaterThanOrEqual(0);
      expect(pos.x + card.width).toBeLessThanOrEqual(viewport.width);
      expect(pos.y + card.height).toBeLessThanOrEqual(viewport.height);
      expect(pos.x >= x + rect.width || pos.x + card.width <= x
        || pos.y >= y + rect.height || pos.y + card.height <= y).toBe(true);
    }
  });

  it('keeps the card above the scan when opening details', () => {
    const rect = { x: 430, y: 340, width: 140, height: 140 };
    const expanded = { ...card, height: 240 };
    const before = placeResult(rect, card, viewport);
    const after = placeResult(rect, expanded, viewport, card.height);
    expect(before.y + card.height).toBeLessThanOrEqual(rect.y);
    expect(after.y + expanded.height).toBe(before.y + card.height);
  });
});
