import { constrainedDimensions, type QrDecoder, type DecodeOutcome } from '../core/decode';
import { expandPixelCrop, type PixelCrop } from '../core/selection';

interface PixelDecoder {
  decode(pixels: ImageData, signal: AbortSignal): Promise<DecodeOutcome>;
  destroy(): void;
}

export class CropDecoder implements QrDecoder {
  constructor(
    private readonly snapshot: () => HTMLImageElement | undefined,
    private readonly client: PixelDecoder,
  ) {}

  async decode(crop: PixelCrop, signal: AbortSignal, captureDiagnostics: boolean): Promise<DecodeOutcome> {
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    try {
      const image = this.snapshot();
      if (!image) return { ok: false, reason: 'image-error' };
      const direct = await this.decodeCrop(image, crop, signal, captureDiagnostics);
      if (direct.ok || direct.reason !== 'not-found' || signal.aborted) return direct;

      const expandedCrop = expandPixelCrop(crop, { width: image.naturalWidth, height: image.naturalHeight });
      if (sameCrop(crop, expandedCrop)) return direct;
      return await this.decodeCrop(image, expandedCrop, signal, captureDiagnostics);
    } catch (error) {
      if (signal.aborted) return { ok: false, reason: 'cancelled' };
      if (error instanceof RangeError) return { ok: false, reason: 'resource-limit' };
      return { ok: false, reason: 'image-error' };
    }
  }

  destroy(): void {
    this.client.destroy();
  }

  private async decodeCrop(
    image: HTMLImageElement,
    crop: PixelCrop,
    signal: AbortSignal,
    captureDiagnostics: boolean,
  ): Promise<DecodeOutcome> {
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    const dimensions = constrainedDimensions(crop.sw, crop.sh);
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return { ok: false, reason: 'image-error' };
    context.imageSmoothingEnabled = dimensions.width === crop.sw && dimensions.height === crop.sh;
    context.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dimensions.width, dimensions.height);
    const pixels = context.getImageData(0, 0, dimensions.width, dimensions.height);
    const previewUrl = captureDiagnostics ? canvas.toDataURL('image/png') : undefined;
    canvas.width = 1;
    canvas.height = 1;
    const outcome = await this.client.decode(pixels, signal);
    if (!outcome.ok && outcome.reason === 'cancelled') return outcome;
    return previewUrl
      ? { ...outcome, diagnostics: { previewUrl, ...dimensions } }
      : outcome;
  }
}

function sameCrop(left: PixelCrop, right: PixelCrop): boolean {
  return left.sx === right.sx && left.sy === right.sy && left.sw === right.sw && left.sh === right.sh;
}
