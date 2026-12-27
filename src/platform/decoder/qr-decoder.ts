import type { QrDecoder, DecodeOptions, DecodeOutcome } from '../../core/decode';
import { expandPixelCrop, type PixelCrop } from '../../core/selection';
import { constrainedDimensions } from '../../core/decode-limits';
import DecoderWorker from '../../workers/qr-decoder.worker.ts?worker&inline';
import { decodeWithNativeDetector } from './native-detector';
import { WorkerClient } from './worker-client';

export class WorkerQrDecoder implements QrDecoder {
  private readonly client = new WorkerClient(() => new DecoderWorker());

  async decode(
    screenshotUrl: string,
    crop: PixelCrop,
    signal: AbortSignal,
    options: DecodeOptions = {},
  ): Promise<DecodeOutcome> {
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    try {
      const image = await loadImage(screenshotUrl, signal);
      const direct = await this.decodeCrop(image, crop, signal, options.captureDiagnostics === true);
      if (direct.ok || direct.reason !== 'not-found' || signal.aborted) return direct;

      const expandedCrop = expandPixelCrop(crop, { width: image.naturalWidth, height: image.naturalHeight });
      if (sameCrop(crop, expandedCrop)) return direct;
      return await this.decodeCrop(image, expandedCrop, signal, options.captureDiagnostics === true);
    } catch (error) {
      if (signal.aborted || error instanceof DOMException && error.name === 'AbortError') {
        return { ok: false, reason: 'cancelled' };
      }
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
    let outcome = await this.client.decode(pixels, signal);
    if (!outcome.ok && outcome.reason === 'image-error' && !signal.aborted) {
      outcome = await decodeWithNativeDetector(pixels);
    }
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    if (!outcome.ok && outcome.reason === 'cancelled') return outcome;
    return previewUrl
      ? { ...outcome, diagnostics: { previewUrl, crop, width: dimensions.width, height: dimensions.height } }
      : outcome;
  }
}

function sameCrop(left: PixelCrop, right: PixelCrop): boolean {
  return left.sx === right.sx && left.sy === right.sy && left.sw === right.sw && left.sh === right.sh;
}

function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const cleanup = (): void => {
      image.removeEventListener('load', onLoad);
      image.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    const onLoad = (): void => { cleanup(); resolve(image); };
    const onError = (): void => { cleanup(); reject(new Error('Screenshot could not be loaded.')); };
    const onAbort = (): void => { cleanup(); image.src = ''; reject(new DOMException('Cancelled', 'AbortError')); };
    image.addEventListener('load', onLoad, { once: true });
    image.addEventListener('error', onError, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
    image.src = url;
  });
}
