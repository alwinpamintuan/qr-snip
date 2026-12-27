// The fallback must run in the current result's closed shadow root.
export async function copyText(
  value: string,
  signal: AbortSignal,
  fallback: (value: string) => boolean,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return !signal.aborted && fallback(value);
  }
}
