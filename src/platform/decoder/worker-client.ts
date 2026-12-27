import type { DecodeOutcome } from '../../core/decode';
import type { DecodeRequest, WorkerResponse } from '../../workers/protocol';

/** A scan owns at most one in-flight request. Successful requests can reuse the worker. */
export class WorkerClient {
  private worker: Worker | null = null;
  private requestId = 0;
  private cancel: (() => void) | undefined;

  constructor(private readonly createWorker: () => Worker) {}

  destroy(): void {
    this.cancel?.();
    this.worker?.terminate();
    this.worker = null;
  }

  async decode(pixels: ImageData, signal: AbortSignal): Promise<DecodeOutcome> {
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    if (this.cancel) this.destroy();
    try {
      this.worker ??= this.createWorker();
    } catch {
      return { ok: false, reason: 'image-error' };
    }
    const worker = this.worker;
    const requestId = ++this.requestId;
    return new Promise((resolve) => {
      const finish = (outcome: DecodeOutcome): void => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        worker.removeEventListener('messageerror', onError);
        signal.removeEventListener('abort', onAbort);
        this.cancel = undefined;
        resolve(outcome);
      };
      const onMessage = ({ data }: MessageEvent<WorkerResponse>): void => {
        if (data.requestId !== requestId) return;
        if (data.error === 'image-error') onError();
        else if (data.error) finish({ ok: false, reason: data.error });
        else if (data.value) finish({ ok: true, value: data.value });
        else finish({ ok: false, reason: 'not-found' });
      };
      const onError = (): void => {
        finish({ ok: false, reason: 'image-error' });
        this.destroy();
      };
      const onAbort = () => this.destroy();
      this.cancel = () => finish({ ok: false, reason: 'cancelled' });
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.addEventListener('messageerror', onError);
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        // Keep the original pixels available to the native fallback.
        const buffer = pixels.data.slice().buffer;
        const request: DecodeRequest = { requestId, buffer, width: pixels.width, height: pixels.height };
        worker.postMessage(request, [buffer]);
      } catch {
        onError();
      }
    });
  }
}
