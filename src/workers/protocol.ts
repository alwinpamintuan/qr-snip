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
