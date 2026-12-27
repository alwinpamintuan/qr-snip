import { describe, expect, it } from 'vitest';
import { placeResult } from '../src/ui/scanner/placement';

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
