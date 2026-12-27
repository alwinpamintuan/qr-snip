import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeWithNativeDetector } from '../src/platform/decoder/native-detector';

const pixels = {
  data: new Uint8ClampedArray(16),
  width: 2,
  height: 2,
} as ImageData;

describe('native QR decoder fallback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('decodes through the browser detector when the inline worker is unavailable', async () => {
    const close = vi.fn();
    const bitmap = { close } as unknown as ImageBitmap;
    const detect = vi.fn(async () => [{ rawValue: 'https://example.com/native-fallback' }]);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap));
    vi.stubGlobal('BarcodeDetector', class {
      constructor(options: { formats: string[] }) {
        expect(options).toEqual({ formats: ['qr_code'] });
      }

      detect = detect;
    });

    await expect(decodeWithNativeDetector(pixels)).resolves.toEqual({
      ok: true,
      value: 'https://example.com/native-fallback',
    });
    expect(detect).toHaveBeenCalledWith(bitmap);
    expect(close).toHaveBeenCalledOnce();
  });

  it('reports the worker failure when the browser has no native detector', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    vi.stubGlobal('createImageBitmap', undefined);

    await expect(decodeWithNativeDetector(pixels)).resolves.toEqual({
      ok: false,
      reason: 'image-error',
    });
  });
});
