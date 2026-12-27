import type { PixelCrop } from './selection';

export type DecodeDiagnostics = Readonly<{
  previewUrl: string;
  width: number;
  height: number;
}>;

export type CompletedDecode = Readonly<(
  | { ok: true; value: string }
  | { ok: false; reason: 'not-found' | 'image-error' | 'resource-limit' }
) & { diagnostics?: DecodeDiagnostics }>;

export type DecodeOutcome = CompletedDecode | Readonly<{ ok: false; reason: 'cancelled' }>;

export interface QrDecoder {
  decode(crop: PixelCrop, signal: AbortSignal, captureDiagnostics: boolean): Promise<DecodeOutcome>;
  destroy(): void;
}

export const MAX_DECODE_PIXELS = 4_000_000;
export const MAX_DECODE_DIMENSION = 4_096;

export function constrainedDimensions(
  width: number, height: number, maxScale = 1, pixelBudget = MAX_DECODE_PIXELS,
): Readonly<{ width: number; height: number }> {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Image dimensions must be positive.');
  }
  const dimensionScale = MAX_DECODE_DIMENSION / Math.max(width, height);
  const pixelScale = Math.sqrt(Math.min(pixelBudget, MAX_DECODE_PIXELS) / (width * height));
  const scale = Math.min(maxScale, dimensionScale, pixelScale);
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}
