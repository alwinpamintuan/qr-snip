import { PNG } from 'pngjs';
import QRCode from 'qrcode';
import { expect, it } from 'vitest';
import { decodeRgba } from '../src/core/decode-pipeline';
import { toPixelCrop } from '../src/core/selection';

function decode({ data, width, height }: PNG) {
  return decodeRgba({ data: new Uint8ClampedArray(data), width, height });
}

const versions = [1, 5, 10, 20, 40];
const corrections = ['L', 'M', 'Q', 'H'] as const;
const transforms = ['normal', 'inverted', 'colored', 'rotated-90', 'resampled', 'blurred', 'occluded'] as const;

it('recovers at least 90% of transformed symbols and never returns a different payload', async () => {
  const misses: string[] = [];
  // Cycling coprime lists preserves the same 20 version/correction pairs and seed IDs.
  const count = versions.length * corrections.length;
  for (let seed = 0; seed < count; seed++) {
    const version = versions[seed % versions.length]!;
    const errorCorrectionLevel = corrections[seed % corrections.length]!;
    const payload = payloadFor(seed, version);
    const image = PNG.sync.read(await QRCode.toBuffer(payload, {
      version, errorCorrectionLevel, margin: 4,
      width: version === 40 ? 1110 : version === 20 ? 800 : version === 10 ? 480 : 320,
    }));
    for (const transform of transforms) {
      const id = `positive-v${String(version).padStart(2, '0')}-${String(seed).padStart(2, '0')}-${transform}`;
      const value = decode(applyTransform(image, transform));
      if (value === null) misses.push(id);
      else expect(value, id).toBe(payload);
    }
  }
  expect(misses.length, misses.join(', ')).toBeLessThanOrEqual(count * transforms.length / 10);
}, 60_000);

it('decodes the reported 225px sample regenerated from its public payload', async () => {
  const payload = 'http://en.m.wikipedia.org';
  expect(decode(PNG.sync.read(await QRCode.toBuffer(payload, { width: 225 })))).toBe(payload);
});

it.each([
  ['1080p-1x', 1920, 1080, 1],
  ['1440p-1x', 2560, 1440, 1],
  ['4k-1x', 3840, 2160, 1],
  ['1080p-2x', 3840, 2160, 2],
] as const)('decodes a CSS selection on a %s screen', async (name, width, height, scale) => {
  const payload = `https://example.com/screen/${name}`;
  const qr = PNG.sync.read(await QRCode.toBuffer(payload, { width: 320 * scale }));
  const screen = new PNG({ width, height });
  screen.data.fill(Buffer.from([233, 224, 232, 255]));
  PNG.bitblt(qr, screen, 0, 0, qr.width, qr.height, (width - qr.width) / 2, (height - qr.height) / 2);

  const viewport = { width: width / scale, height: height / scale };
  const rect = { x: viewport.width / 2 - 160, y: viewport.height / 2 - 160, width: 320, height: 320 };
  const { sx, sy, sw, sh } = toPixelCrop(rect, viewport, screen);
  const crop = new PNG({ width: sw, height: sh });
  PNG.bitblt(screen, crop, sx, sy, sw, sh, 0, 0);
  expect(decode(crop)).toBe(payload);
});

it('rejects deterministic noise, checkerboards and gradients', () => {
  for (let seed = 0; seed < 30; seed++) {
    expect(decode(createNegative(seed, 192, 192)), `negative-${seed}`).toBeNull();
  }
});

function payloadFor(seed: number, version: number) {
  if (version === 1) return `q${String(seed).padStart(2, '0')}`;
  const variants = [
    `https://example.com/qr/${seed}?v=${version}`,
    `WIFI:T:WPA;S:Guest-${seed};P:local-only;;`,
    `geo:25.0330,121.5654?q=Fixture+${seed}`,
    `BEGIN:VCARD\nVERSION:3.0\nFN:Fixture ${seed}\nEND:VCARD`,
    `Unicode fixture ${seed}: 台北 • café • 🔒`,
  ];
  return variants[seed % variants.length]!;
}

function applyTransform(source: PNG, transform: typeof transforms[number]): PNG {
  if (transform === 'normal') return source;
  const image = clonePng(source);
  if (transform === 'inverted') {
    for (let index = 0; index < image.data.length; index += 4) {
      image.data[index] = 255 - image.data[index]!;
      image.data[index + 1] = 255 - image.data[index + 1]!;
      image.data[index + 2] = 255 - image.data[index + 2]!;
    }
    return image;
  }
  if (transform === 'colored') {
    for (let index = 0; index < image.data.length; index += 4) {
      const dark = image.data[index]! < 128;
      const color = dark ? [72, 43, 91] : [255, 247, 255];
      image.data.set(color, index);
    }
    return image;
  }
  if (transform === 'rotated-90') return rotate90(image);
  if (transform === 'resampled') return resizeNearest(resizeNearest(image, Math.max(64, Math.floor(image.width * .7))), image.width);
  if (transform === 'blurred') return blur(image);
  if (transform === 'occluded') {
    const size = Math.max(4, Math.floor(image.width * .045));
    const start = Math.floor(image.width * .72);
    for (let y = start; y < start + size; y++) {
      const offset = (y * image.width + start) * 4;
      image.data.fill(255, offset, offset + size * 4);
    }
    return image;
  }
  throw new Error(`Unknown transform: ${transform}`);
}

function clonePng(source: PNG) {
  const target = new PNG({ width: source.width, height: source.height });
  source.data.copy(target.data);
  return target;
}

function rotate90(source: PNG) {
  const target = new PNG({ width: source.height, height: source.width });
  for (let y = 0; y < source.height; y += 1) for (let x = 0; x < source.width; x += 1) {
    copyPixel(source, target, x, y, source.height - 1 - y, x);
  }
  return target;
}

function resizeNearest(source: PNG, width: number) {
  const height = Math.max(1, Math.round(source.height * width / source.width));
  const target = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    copyPixel(source, target, Math.min(source.width - 1, Math.floor(x * source.width / width)), Math.min(source.height - 1, Math.floor(y * source.height / height)), x, y);
  }
  return target;
}

function blur(source: PNG) {
  const target = clonePng(source);
  for (let y = 1; y < source.height - 1; y += 1) for (let x = 1; x < source.width - 1; x += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += source.data[((y + dy) * source.width + x + dx) * 4 + channel]!;
      target.data[(y * source.width + x) * 4 + channel] = Math.round(sum / 9);
    }
  }
  return target;
}

function createNegative(seed: number, width: number, height: number) {
  const image = new PNG({ width, height });
  let state = seed + 1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const column = Math.floor(x / (5 + seed % 7));
    const row = Math.floor(y / (7 + seed % 5));
    const value = seed % 3 === 0 ? state >>> 24
      : seed % 3 === 1 ? ((column + row) % 2) * 255
      : Math.floor((x + y) / (width + height) * 255);
    const offset = (y * width + x) * 4;
    image.data.fill(value, offset, offset + 3);
    image.data[offset + 3] = 255;
  }
  return image;
}

function copyPixel(source: PNG, target: PNG, sx: number, sy: number, tx: number, ty: number) {
  const sourceOffset = (sy * source.width + sx) * 4;
  const targetOffset = (ty * target.width + tx) * 4;
  for (let channel = 0; channel < 4; channel += 1) target.data[targetOffset + channel] = source.data[sourceOffset + channel]!;
}
