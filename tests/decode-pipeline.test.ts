import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { constrainedDimensions, MAX_DECODE_DIMENSION, MAX_DECODE_PIXELS } from '../src/core/decode-limits';
import { decodeRgba } from '../src/core/decode-pipeline';

describe('RGBA decode pipeline', () => {
  it('rejects malformed buffers before invoking the decoder', () => {
    expect(() => decodeRgba({ data: new Uint8ClampedArray(3), width: 1, height: 1 })).toThrow(RangeError);
  });

  it('bounds high-DPI crops by dimensions and total pixels', () => {
    const constrained = constrainedDimensions(12_000, 8_000);
    expect(constrained.width).toBeLessThanOrEqual(MAX_DECODE_DIMENSION);
    expect(constrained.width * constrained.height).toBeLessThanOrEqual(MAX_DECODE_PIXELS);
  });

  it.each([[MAX_DECODE_DIMENSION + 1, 1], [1, MAX_DECODE_DIMENSION + 1], [2.5, 2]])(
    'rejects invalid worker dimensions even for a matching buffer (%i x %i)', (width, height) => {
      const data = new Uint8ClampedArray(width * height * 4);
      expect(() => decodeRgba({ data, width, height })).toThrow(RangeError);
    },
  );

  it('returns no false positive for a blank image', () => {
    const width = 100;
    const height = 100;
    expect(decodeRgba({ data: new Uint8ClampedArray(width * height * 4).fill(255), width, height })).toBeNull();
  });

  it('recovers a low-contrast QR code with a bounded contrast retry', async () => {
    const payload = 'https://example.com/low-contrast';
    const png = PNG.sync.read(await QRCode.toBuffer(payload, {
      width: 320,
      margin: 4,
      color: { dark: '#828282ff', light: '#aaaaaaff' },
    }));

    expect(decodeRgba({
      data: new Uint8ClampedArray(png.data),
      width: png.width,
      height: png.height,
    })).toBe(payload);
  });
});
