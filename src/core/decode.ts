import type { PixelCrop } from './selection';

export type DecodeDiagnostics = Readonly<{
  previewUrl: string;
  crop: PixelCrop;
  width: number;
  height: number;
}>;

export type CompletedDecode = Readonly<(
  | { ok: true; value: string }
  | { ok: false; reason: 'not-found' | 'image-error' | 'resource-limit' }
) & { diagnostics?: DecodeDiagnostics }>;

export type DecodeOutcome = CompletedDecode | Readonly<{ ok: false; reason: 'cancelled' }>;

export type DecodeOptions = Readonly<{
  captureDiagnostics?: boolean;
}>;

export interface QrDecoder {
  decode(
    screenshotUrl: string,
    crop: PixelCrop,
    signal: AbortSignal,
    options?: DecodeOptions,
  ): Promise<DecodeOutcome>;
  destroy(): void;
}
