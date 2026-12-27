export type Point = Readonly<{ x: number; y: number }>;

export type SelectionRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type PixelCrop = Readonly<{
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}>;

const MIN_SELECTION_SIZE = 20;
const DEFAULT_KEYBOARD_SELECTION_SIZE = 240;
export const KEYBOARD_SELECTION_STEP = 8;
export const KEYBOARD_SELECTION_FAST_STEP = 32;
const DECODE_CROP_PADDING_RATIO = .125;
const MIN_DECODE_CROP_PADDING = 16;

export type SelectionBounds = Readonly<{ width: number; height: number }>;
type SelectionAdjustment = Readonly<{
  axis: 'x' | 'y';
  delta: number;
  resize: boolean;
}>;

export function rectFromPoints(start: Point, end: Point): SelectionRect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

export function clampPoint(point: Point, width: number, height: number): Point {
  return {
    x: Math.min(Math.max(point.x, 0), width),
    y: Math.min(Math.max(point.y, 0), height),
  };
}

export function isUsableSelection(rect: SelectionRect): boolean {
  return rect.width >= MIN_SELECTION_SIZE && rect.height >= MIN_SELECTION_SIZE;
}

export function centeredSelection(bounds: SelectionBounds): SelectionRect {
  const width = Math.min(DEFAULT_KEYBOARD_SELECTION_SIZE, bounds.width);
  const height = Math.min(DEFAULT_KEYBOARD_SELECTION_SIZE, bounds.height);
  return { x: (bounds.width - width) / 2, y: (bounds.height - height) / 2, width, height };
}

export function fitSelection(rect: SelectionRect, bounds: SelectionBounds): SelectionRect {
  const width = Math.min(rect.width, bounds.width);
  const height = Math.min(rect.height, bounds.height);
  const origin = clampPoint(rect, bounds.width - width, bounds.height - height);
  return { ...origin, width, height };
}

export function adjustSelection(
  rect: SelectionRect,
  { axis, delta, resize }: SelectionAdjustment,
  bounds: SelectionBounds,
): SelectionRect {
  if (!resize) return fitSelection({ ...rect, [axis]: rect[axis] + delta }, bounds);

  const size = axis === 'x' ? 'width' : 'height';
  const available = bounds[size] - rect[axis];
  return { ...rect, [size]: Math.min(available, Math.max(MIN_SELECTION_SIZE, rect[size] + delta)) };
}

export function toPixelCrop(
  rect: SelectionRect,
  viewport: SelectionBounds,
  image: SelectionBounds,
): PixelCrop {
  if (viewport.width <= 0 || viewport.height <= 0 || image.width <= 0 || image.height <= 0) {
    throw new RangeError('Viewport and image dimensions must be positive.');
  }

  const scaleX = image.width / viewport.width;
  const scaleY = image.height / viewport.height;
  const sx = Math.min(image.width - 1, Math.max(0, Math.floor(rect.x * scaleX)));
  const sy = Math.min(image.height - 1, Math.max(0, Math.floor(rect.y * scaleY)));
  const right = Math.min(image.width, Math.ceil((rect.x + rect.width) * scaleX));
  const bottom = Math.min(image.height, Math.ceil((rect.y + rect.height) * scaleY));

  return {
    sx,
    sy,
    sw: Math.max(1, right - sx),
    sh: Math.max(1, bottom - sy),
  };
}

export function expandPixelCrop(
  crop: PixelCrop,
  image: SelectionBounds,
): PixelCrop {
  if (image.width <= 0 || image.height <= 0) {
    throw new RangeError('Image dimensions must be positive.');
  }

  const paddingX = Math.max(MIN_DECODE_CROP_PADDING, Math.ceil(crop.sw * DECODE_CROP_PADDING_RATIO));
  const paddingY = Math.max(MIN_DECODE_CROP_PADDING, Math.ceil(crop.sh * DECODE_CROP_PADDING_RATIO));
  const sx = Math.max(0, crop.sx - paddingX);
  const sy = Math.max(0, crop.sy - paddingY);
  const right = Math.min(image.width, crop.sx + crop.sw + paddingX);
  const bottom = Math.min(image.height, crop.sy + crop.sh + paddingY);

  return {
    sx,
    sy,
    sw: Math.max(1, right - sx),
    sh: Math.max(1, bottom - sy),
  };
}
