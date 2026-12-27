/// <reference lib="webworker" />

import { decodeRgba } from '../core/decode-pipeline';

export type DecodeRequest = Readonly<{
  requestId: number;
  buffer: ArrayBuffer;
  width: number;
  height: number;
}>;

export type WorkerResponse = Readonly<{
  requestId: number;
  value: string | null;
  error?: 'resource-limit' | 'image-error';
}>;

self.addEventListener('message', (event: MessageEvent<DecodeRequest>) => {
  const { requestId, buffer, width, height } = event.data;
  try {
    const value = decodeRgba({ data: new Uint8ClampedArray(buffer), width, height });
    self.postMessage({ requestId, value } satisfies WorkerResponse);
  } catch (error) {
    self.postMessage({
      requestId,
      value: null,
      error: error instanceof RangeError ? 'resource-limit' : 'image-error',
    } satisfies WorkerResponse);
  }
});
