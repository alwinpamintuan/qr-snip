import { expandPixelCrop, type PixelCrop } from './selection';
import { constrainedDimensions } from './decode-limits';
import DecoderWorker from '../workers/qr-decoder.worker.ts?worker&inline';

export type DecodeDiagnostics = Readonly<{
  previewUrl: string;
  crop: PixelCrop;
  width: number;
  height: number;
}>;

export type DecodeOutcome = Readonly<(
  | { ok: true; value: string }
  | { ok: false; reason: 'not-found' | 'image-error' | 'cancelled' | 'resource-limit' }
) & { diagnostics?: DecodeDiagnostics }>;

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

type WorkerResponse = Readonly<{
  requestId: number;
  value: string | null;
  error?: 'resource-limit' | 'image-error';
}>;

export class WorkerQrDecoder implements QrDecoder {
  private worker: Worker | null = null;
  private requestId = 0;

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
    this.worker?.terminate();
    this.worker = null;
  }

  private decodePixels(pixels: ImageData, signal: AbortSignal): Promise<DecodeOutcome> {
    let worker: Worker;
    try {
      worker = this.getWorker();
    } catch {
      return decodeWithNativeDetector(pixels);
    }
    const requestId = ++this.requestId;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (outcome: DecodeOutcome): void => {
        if (settled) return;
        settled = true;
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        signal.removeEventListener('abort', onAbort);
        resolve(outcome);
      };
      const fallback = (): void => {
        if (settled) return;
        this.destroy();
        void decodeWithNativeDetector(pixels).then(finish);
      };
      const onMessage = (event: MessageEvent<WorkerResponse>): void => {
        if (event.data.requestId !== requestId) return;
        if (event.data.error === 'image-error') fallback();
        else if (event.data.error) finish({ ok: false, reason: event.data.error });
        else if (event.data.value) finish({ ok: true, value: event.data.value });
        else finish({ ok: false, reason: 'not-found' });
      };
      const onError = (): void => fallback();
      const onAbort = (): void => {
        this.destroy();
        finish({ ok: false, reason: 'cancelled' });
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        // Transfer a copy so the source remains available if page policy blocks the inline worker.
        const workerBuffer = pixels.data.slice().buffer;
        worker.postMessage({
          requestId,
          buffer: workerBuffer,
          width: pixels.width,
          height: pixels.height,
        }, [workerBuffer]);
      } catch {
        fallback();
      }
    });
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
    const outcome = await this.decodePixels(pixels, signal);
    return previewUrl
      ? { ...outcome, diagnostics: { previewUrl, crop, width: dimensions.width, height: dimensions.height } }
      : outcome;
  }

  private getWorker(): Worker {
    this.worker ??= new DecoderWorker();
    return this.worker;
  }
}

function sameCrop(left: PixelCrop, right: PixelCrop): boolean {
  return left.sx === right.sx && left.sy === right.sy && left.sw === right.sw && left.sh === right.sh;
}

type NativeBarcodeDetector = Readonly<{
  detect: (image: ImageBitmap) => Promise<readonly Readonly<{ rawValue?: string }>[]>;
}>;

type NativeBarcodeDetectorConstructor = new (
  options: Readonly<{ formats: readonly string[] }>,
) => NativeBarcodeDetector;

export async function decodeWithNativeDetector(pixels: ImageData): Promise<DecodeOutcome> {
  const Detector = (globalThis as typeof globalThis & {
    BarcodeDetector?: NativeBarcodeDetectorConstructor;
  }).BarcodeDetector;
  if (!Detector || typeof createImageBitmap !== 'function') {
    return { ok: false, reason: 'image-error' };
  }

  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(pixels);
    const results = await new Detector({ formats: ['qr_code'] }).detect(bitmap);
    const value = results.find((result) => result.rawValue)?.rawValue;
    return value ? { ok: true, value } : { ok: false, reason: 'not-found' };
  } catch {
    return { ok: false, reason: 'image-error' };
  } finally {
    bitmap?.close();
  }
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
