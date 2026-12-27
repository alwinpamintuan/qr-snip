import type { SelectionRect } from '../../core/selection';

type Size = Readonly<{ width: number; height: number }>;

export function placeResult(rect: SelectionRect | null, card: Size, viewport: Size, initialHeight = card.height) {
  const gap = 24;
  const edge = 12;
  const maxX = viewport.width - card.width - edge;
  const maxY = viewport.height - card.height - edge;
  // Keep the disclosure under the pointer while content grows into available space.
  const anchorY = (center: number) => Math.min(maxY, Math.max(edge, center - initialHeight / 2));
  if (rect) {
    const x = Math.min(maxX, Math.max(edge, rect.x + (rect.width - card.width) / 2));
    const y = anchorY(rect.y + rect.height / 2);
    const right = rect.x + rect.width + gap;
    const left = rect.x - gap - card.width;
    const below = rect.y + rect.height + gap;
    const above = rect.y - gap - initialHeight;
    if (right <= maxX) return { x: right, y };
    if (left >= edge) return { x: left, y };
    // Prefer the side with room to grow, so opening Details never flips the panel.
    const spaceAbove = rect.y - gap - edge;
    const spaceBelow = viewport.height - edge - below;
    if (spaceBelow >= spaceAbove && spaceBelow >= initialHeight) return { x, y: Math.min(below, maxY) };
    if (spaceAbove >= initialHeight) return { x, y: Math.max(edge, Math.min(above, rect.y - gap - card.height)) };
  }
  return { x: (viewport.width - card.width) / 2, y: anchorY(viewport.height / 2) };
}
