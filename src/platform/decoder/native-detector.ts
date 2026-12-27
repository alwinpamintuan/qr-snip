import type { DecodeOutcome } from '../../core/decode';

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
