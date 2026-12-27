import { placeResult } from '../src/ui/scanner/result-panel';
import { describe, expect, it } from 'vitest';
import {
  adjustSelection,
  centeredSelection,
  clampPoint,
  expandPixelCrop,
  isUsableSelection,
  rectFromPoints,
  toPixelCrop,
} from '../src/core/selection';

describe('selection geometry', () => {
  it('normalizes a drag in any direction', () => {
    expect(rectFromPoints({ x: 90, y: 70 }, { x: 20, y: 10 })).toEqual({
      x: 20,
      y: 10,
      width: 70,
      height: 60,
    });
  });

  it('clamps pointer coordinates to the viewport', () => {
    expect(clampPoint({ x: -4, y: 140 }, 100, 100)).toEqual({ x: 0, y: 100 });
  });

  it('rejects accidental clicks and tiny drags', () => {
    expect(isUsableSelection({ x: 0, y: 0, width: 19, height: 80 })).toBe(false);
    expect(isUsableSelection({ x: 0, y: 0, width: 20, height: 20 })).toBe(true);
  });

  it('maps CSS viewport coordinates to screenshot pixels', () => {
    expect(toPixelCrop(
      { x: 100, y: 50, width: 200, height: 100 },
      { width: 1000, height: 500 },
      { width: 2000, height: 1000 },
    )).toEqual({ sx: 200, sy: 100, sw: 400, sh: 200 });
  });

  it('keeps a crop inside the screenshot bounds', () => {
    expect(toPixelCrop(
      { x: 95, y: 95, width: 20, height: 20 },
      { width: 100, height: 100 },
      { width: 200, height: 200 },
    )).toEqual({ sx: 190, sy: 190, sw: 10, sh: 10 });
  });

  it('clamps a selection left outside the viewport after resizing', () => {
    expect(toPixelCrop(
      { x: 300, y: 200, width: 20, height: 20 },
      { width: 100, height: 80 },
      { width: 200, height: 160 },
    )).toEqual({ sx: 199, sy: 159, sw: 1, sh: 1 });
  });

  it('expands a decode crop enough to recover a tightly clipped QR edge', () => {
    expect(expandPixelCrop(
      { sx: 271, sy: 325, sw: 450, sh: 462 },
      { width: 960, height: 960 },
    )).toEqual({ sx: 214, sy: 267, sw: 564, sh: 578 });
  });

  it('clamps expanded decode crops to the screenshot bounds', () => {
    expect(expandPixelCrop(
      { sx: 0, sy: 5, sw: 100, sh: 80 },
      { width: 120, height: 100 },
    )).toEqual({ sx: 0, sy: 0, sw: 116, sh: 100 });
  });

  it('creates a centered keyboard selection within small and large viewports', () => {
    expect(centeredSelection({ width: 1000, height: 800 })).toEqual({ x: 380, y: 280, width: 240, height: 240 });
    expect(centeredSelection({ width: 120, height: 80 })).toEqual({ x: 0, y: 0, width: 120, height: 80 });
  });

  it('moves keyboard selections without crossing viewport bounds', () => {
    expect(adjustSelection(
      { x: 4, y: 80, width: 40, height: 40 },
      { axis: 'x', delta: -32, resize: false },
      { width: 100, height: 100 },
    )).toEqual({ x: 0, y: 60, width: 40, height: 40 });
  });

  it('resizes keyboard selections within minimum size and viewport bounds', () => {
    const bounds = { width: 100, height: 100 };
    expect(adjustSelection(
      { x: 20, y: 20, width: 20, height: 40 },
      { axis: 'x', delta: -32, resize: true },
      bounds,
    )).toEqual({ x: 20, y: 20, width: 20, height: 40 });
    expect(adjustSelection(
      { x: 20, y: 20, width: 60, height: 40 },
      { axis: 'x', delta: 32, resize: true },
      bounds,
    )).toEqual({ x: 20, y: 20, width: 80, height: 40 });
  });

});

describe('result placement', () => {
  const viewport = { width: 1000, height: 700 };
  const card = { width: 500, height: 180 };
  const place = (x: number, y: number) => placeResult({ x, y, width: 140, height: 140 }, card, viewport);
  it('keeps edge scans visible and the panel inside the viewport', () => {
    expect(place(0, 0)).toEqual({ x: 164, y: 12 });
    expect(place(860, 560)).toEqual({ x: 336, y: 508 });
    expect(place(430, 0)).toEqual({ x: 250, y: 164 });
    expect(place(430, 560)).toEqual({ x: 250, y: 356 });
  });
  it('centers when no edge has room', () => {
    expect(placeResult({ x: 10, y: 10, width: 980, height: 680 }, card, viewport)).toEqual({ x: 250, y: 260 });
  });
  it('holds the original top when details open and clamps at the bottom edge', () => {
    const rect = { x: 30, y: 200, width: 140, height: 140 };
    expect(placeResult(rect, { ...card, height: 360 }, viewport, card.height)).toEqual(place(30, 200));
    expect(placeResult(rect, { ...card, height: 550 }, viewport, card.height).y).toBe(138);
  });
  it('keeps the panel on the same side as details change', () => {
    const rect = { x: 430, y: 340, width: 140, height: 140 };
    expect(placeResult(rect, card, viewport).y).toBe(136);
    expect(placeResult(rect, { ...card, height: 240 }, viewport, 180).y).toBe(76);
  });
});
