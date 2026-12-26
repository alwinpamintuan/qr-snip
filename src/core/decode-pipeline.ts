import jsQR from 'jsqr';
import { MAX_DECODE_DIMENSION, MAX_DECODE_PIXELS } from './decode-limits';

export type RgbaImage = Readonly<{
  data: Uint8ClampedArray;
  width: number;
  height: number;
}>;

const RETRY_DECODE_PIXELS = 2_000_000;

export function decodeRgba(image: RgbaImage): string | null {
  assertImage(image);
  const direct = runDecoder(image);
  if (direct) return direct;

  let retryImage = image;
  if (image.width * image.height > RETRY_DECODE_PIXELS) {
    retryImage = scaleToPixelBudget(image, RETRY_DECODE_PIXELS);
    const retried = runDecoder(retryImage);
    if (retried) return retried;
  }

  const normalized = normalizeContrast(retryImage);
  if (normalized) {
    const retried = runDecoder(normalized);
    if (retried) return retried;
  }

  if (Math.min(retryImage.width, retryImage.height) >= 320) return null;
  const enlarged = scaleUpForRetry(retryImage);
  return enlarged ? runDecoder(enlarged) : null;
}

function assertImage(image: RgbaImage): void {
  if (!Number.isInteger(image.width) || !Number.isInteger(image.height)
    || image.width <= 0 || image.height <= 0
    || Math.max(image.width, image.height) > MAX_DECODE_DIMENSION
    || image.width * image.height > MAX_DECODE_PIXELS) {
    throw new RangeError('Image exceeds the decoder resource budget.');
  }
  if (image.data.byteLength !== image.width * image.height * 4) {
    throw new RangeError('RGBA buffer length does not match its dimensions.');
  }
}

function runDecoder(image: RgbaImage): string | null {
  return jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' })?.data || null;
}

function normalizeContrast(image: RgbaImage): RgbaImage | null {
  const histogram = new Uint32Array(256);
  const pixelCount = image.width * image.height;
  for (let offset = 0; offset < image.data.length; offset += 4) {
    const value = luminance(image.data, offset);
    histogram[value] = (histogram[value] ?? 0) + 1;
  }

  const cutoff = Math.max(1, Math.floor(pixelCount * .01));
  const low = percentile(histogram, cutoff, false);
  const high = percentile(histogram, cutoff, true);
  if (high - low < 8) return null;

  const data = new Uint8ClampedArray(image.data.length);
  const scale = 255 / (high - low);
  for (let offset = 0; offset < image.data.length; offset += 4) {
    const value = Math.round((luminance(image.data, offset) - low) * scale);
    const normalized = Math.min(255, Math.max(0, value));
    data[offset] = normalized;
    data[offset + 1] = normalized;
    data[offset + 2] = normalized;
    data[offset + 3] = image.data[offset + 3] ?? 255;
  }
  return { data, width: image.width, height: image.height };
}

function luminance(data: Uint8ClampedArray, offset: number): number {
  return Math.round(
    .2126 * (data[offset] ?? 0)
    + .7152 * (data[offset + 1] ?? 0)
    + .0722 * (data[offset + 2] ?? 0),
  );
}

function percentile(histogram: Uint32Array, cutoff: number, descending: boolean): number {
  let count = 0;
  for (
    let value = descending ? histogram.length - 1 : 0;
    descending ? value >= 0 : value < histogram.length;
    value += descending ? -1 : 1
  ) {
    count += histogram[value] ?? 0;
    if (count >= cutoff) return value;
  }
  return descending ? 255 : 0;
}

function scaleToPixelBudget(image: RgbaImage, pixelBudget: number): RgbaImage {
  const scale = Math.sqrt(pixelBudget / (image.width * image.height));
  return scaleNearestDimensions(
    image,
    Math.max(1, Math.floor(image.width * scale)),
    Math.max(1, Math.floor(image.height * scale)),
  );
}

function scaleUpForRetry(image: RgbaImage): RgbaImage | null {
  const dimensionScale = MAX_DECODE_DIMENSION / Math.max(image.width, image.height);
  const pixelScale = Math.sqrt(MAX_DECODE_PIXELS / (image.width * image.height));
  const scale = Math.min(2, dimensionScale, pixelScale);
  if (scale <= 1) return null;
  return scaleNearestDimensions(
    image,
    Math.max(1, Math.floor(image.width * scale)),
    Math.max(1, Math.floor(image.height * scale)),
  );
}

function scaleNearestDimensions(image: RgbaImage, width: number, height: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.floor(y * image.height / height);
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.floor(x * image.width / width);
      const sourceOffset = (sourceY * image.width + sourceX) * 4;
      const targetOffset = (y * width + x) * 4;
      data[targetOffset] = image.data[sourceOffset] ?? 0;
      data[targetOffset + 1] = image.data[sourceOffset + 1] ?? 0;
      data[targetOffset + 2] = image.data[sourceOffset + 2] ?? 0;
      data[targetOffset + 3] = image.data[sourceOffset + 3] ?? 255;
    }
  }
  return { data, width, height };
}
