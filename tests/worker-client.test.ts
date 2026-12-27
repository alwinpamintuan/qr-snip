import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkerClient } from '../src/decoder/worker-client';
import type { DecodeRequest, WorkerResponse } from '../src/decoder/qr-decoder.worker';

const pixels = { width: 2, height: 2, data: new Uint8ClampedArray(16) } as ImageData;

class FakeWorker extends EventTarget {
  postMessage = vi.fn<(_request: DecodeRequest, _transfer: ArrayBuffer[]) => void>();
  terminate = vi.fn();

  reply(data: WorkerResponse): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

function setup() {
  const worker = new FakeWorker();
  const factory = vi.fn(() => worker as unknown as Worker);
  const client = new WorkerClient(factory);
  return { client, worker, factory };
}

describe('decoder worker transport', () => {
  it('transfers a copy and ignores replies for an earlier crop', async () => {
    const { client, worker, factory } = setup();
    const controller = new AbortController();
    const first = client.decode(pixels, controller.signal);
    const [request, transfer] = worker.postMessage.mock.calls[0]!;
    expect(request.buffer).not.toBe(pixels.data.buffer);
    expect(transfer[0]).toBe(request.buffer);
    worker.reply({ requestId: request.requestId, value: null });
    await expect(first).resolves.toEqual({ ok: false, reason: 'not-found' });
    const second = client.decode(pixels, controller.signal);
    worker.reply({ requestId: request.requestId, value: 'stale' });
    worker.reply({ requestId: worker.postMessage.mock.calls[1]![0].requestId, value: 'current' });
    await expect(second).resolves.toEqual({ ok: true, value: 'current' });
    expect(factory).toHaveBeenCalledOnce();
    controller.abort();
    expect(worker.terminate).not.toHaveBeenCalled();
    client.destroy();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it.each(['abort', 'destroy'])('settles a pending request on %s and releases the worker', async mode => {
    const { client, worker } = setup();
    const controller = new AbortController();
    const pending = client.decode(pixels, controller.signal);
    if (mode === 'abort') controller.abort();
    else client.destroy();
    await expect(pending).resolves.toEqual({ ok: false, reason: 'cancelled' });
    worker.dispatchEvent(new Event('error'));
    client.destroy();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

});

describe('native QR decoder fallback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('decodes through the browser detector when the inline worker is unavailable', async () => {
    const { client, worker } = setup();
    worker.postMessage.mockImplementationOnce(() => { throw new Error('Worker unavailable'); });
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

    await expect(client.decode(pixels, new AbortController().signal)).resolves.toEqual({
      ok: true,
      value: 'https://example.com/native-fallback',
    });
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(createImageBitmap).toHaveBeenCalledWith(pixels);
    expect(detect).toHaveBeenCalledWith(bitmap);
    expect(close).toHaveBeenCalledOnce();
  });

  it('reports the worker failure when the browser has no native detector', async () => {
    const client = new WorkerClient(() => { throw new Error('Blocked by policy'); });
    vi.stubGlobal('BarcodeDetector', undefined);
    vi.stubGlobal('createImageBitmap', undefined);

    await expect(client.decode(pixels, new AbortController().signal)).resolves.toEqual({
      ok: false,
      reason: 'image-error',
    });
  });
});
