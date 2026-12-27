import { describe, expect, it, vi } from 'vitest';
import { SnipperApplication, type ScannerView } from '../src/application/snipper-application';
import type { ResultPresentation } from '../src/application/result-presenter';
import type { DecodeOutcome, QrDecoder } from '../src/core/decode';
import { DEFAULT_SETTINGS, type Settings } from '../src/core/settings';

const crop = { sx: 20, sy: 20, sw: 80, sh: 80 };
const success = { ok: true, value: 'https://example.org/' } as const;

function scanner(settings: Settings = DEFAULT_SETTINGS) {
  const view = {
    isDismissing: false,
    mount: vi.fn<ScannerView['mount']>(),
    unmount: vi.fn(), select: vi.fn(), showDecoding: vi.fn(),
    showResult: vi.fn<ScannerView['showResult']>(),
    showCopied: vi.fn(), showToast: vi.fn(),
  } satisfies ScannerView;
  const decoder = { decode: vi.fn<QrDecoder['decode']>().mockResolvedValue(success), destroy: vi.fn() };
  const copy = vi.fn(async (_value: string, _signal: AbortSignal) => true);
  const open = vi.fn(async (_url: string) => true);
  const app = new SnipperApplication({ view, decoder, copy, open, t: key => key });
  app.start('frame', settings);
  const events = view.mount.mock.calls[0]![2];
  const review = async () => {
    events.onReady();
    events.onSelect(crop);
    await vi.waitFor(() => expect(view.showResult).toHaveBeenCalled());
    return view.showResult.mock.lastCall![0];
  };
  return { app, view, decoder, copy, open, events, review };
}

function action(result: ResultPresentation, kind: ResultPresentation['actions'][number]['kind']) {
  const button = result.actions.find(item => item.kind === kind);
  if (!button) throw new Error('Missing action ' + kind);
  return button.onSelect;
}

describe('scanner lifecycle', () => {
  it('ignores repeat activation and selections before readiness or during a decode', async () => {
    const { app, events, decoder, view } = scanner();
    app.start('replacement');
    expect(view.mount).toHaveBeenCalledOnce();
    events.onSelect(crop);
    expect(decoder.decode).not.toHaveBeenCalled();
    events.onReady();
    events.onSelect(crop);
    events.onSelect(crop);
    expect(decoder.decode).toHaveBeenCalledExactlyOnceWith(crop, expect.any(AbortSignal), false);
    await vi.waitFor(() => expect(view.showResult).toHaveBeenCalledOnce());
    events.onSelect(crop);
    expect(decoder.decode).toHaveBeenCalledOnce();
  });

  it('drops image and decoder callbacks after closing and starting another frame', async () => {
    const { app, events, decoder, view } = scanner();
    const pending = Promise.withResolvers<DecodeOutcome>();
    decoder.decode.mockReturnValueOnce(pending.promise);
    events.onReady();
    events.onSelect(crop);
    events.onClose(false);
    expect(decoder.decode.mock.calls[0]![1].aborted).toBe(true);
    expect(decoder.destroy).toHaveBeenCalledOnce();
    app.start('another frame');
    events.onReady();
    events.onImageError();
    events.onClose(true);
    pending.resolve(success);
    await pending.promise;
    expect(app.active).toBe(true);
    expect(view.select).toHaveBeenCalledOnce();
    expect(view.unmount).toHaveBeenCalledOnce();
    expect(view.showResult).not.toHaveBeenCalled();
  });

  it('retries a miss on the same frame and recovers from a rejected decoder', async () => {
    const { events, decoder, view } = scanner();
    decoder.decode.mockResolvedValueOnce({ ok: false, reason: 'not-found' }).mockRejectedValueOnce(new Error());
    events.onReady();
    events.onSelect(crop);
    await vi.waitFor(() => expect(view.select).toHaveBeenLastCalledWith(true));
    expect(view.showResult).not.toHaveBeenCalled();
    events.onSelect(crop);
    await vi.waitFor(() => expect(view.showResult).toHaveBeenCalledOnce());
    expect(view.showResult.mock.calls[0]![0].title).toBe('captureTitle');
    expect(view.mount).toHaveBeenCalledOnce();
  });

  it('keeps a diagnostic miss in review until the user retries', async () => {
    const { review, decoder, view } = scanner({ ...DEFAULT_SETTINGS, decoderDiagnostics: true });
    decoder.decode.mockResolvedValueOnce({ ok: false, reason: 'not-found' });
    const result = await review();
    expect(result.diagnostics?.summary).toBe('decoderDiagnosticsSummary');
    expect(view.select).toHaveBeenCalledOnce();
    action(result, 'scan')();
    expect(view.select).toHaveBeenLastCalledWith(false);
  });

  it('ignores retired controls and late copy or open completions after retry', async () => {
    const { review, open, copy, view } = scanner();
    const pending = Promise.withResolvers<boolean>();
    open.mockReturnValue(pending.promise);
    copy.mockReturnValue(pending.promise);
    const result = await review();
    action(result, 'open')();
    action(result, 'open')();
    action(result, 'copy')();
    action(result, 'scan')();
    expect(copy.mock.calls[0]![1].aborted).toBe(true);
    action(result, 'open')();
    action(result, 'copy')();
    action(result, 'scan')();
    pending.resolve(true);
    await pending.promise;
    await Promise.resolve();
    expect(open).toHaveBeenCalledOnce();
    expect(copy).toHaveBeenCalledOnce();
    expect(view.select).toHaveBeenCalledTimes(2);
    expect(view.unmount).not.toHaveBeenCalled();
    expect(view.showCopied).not.toHaveBeenCalled();
  });

  it('limits a long preview while copying the entire unmodified value', async () => {
    const { review, decoder, copy } = scanner();
    const value = '  ' + 'x'.repeat(20_000) + '\n';
    decoder.decode.mockResolvedValueOnce({ ok: true, value });
    const result = await review();
    expect(result.value.length).toBeLessThan(value.length);
    expect(result.value).toContain('displayLimitedNotice');
    action(result, 'copy')();
    expect(copy).toHaveBeenCalledWith(value, expect.any(AbortSignal));
  });

  it('can retry a failed open without losing the current review', async () => {
    const { review, open, view } = scanner();
    open.mockRejectedValueOnce(new Error());
    const launch = action(await review(), 'open');
    launch();
    await vi.waitFor(() => expect(view.showToast).toHaveBeenCalledWith('openFailed'));
    expect(view.unmount).not.toHaveBeenCalled();
    launch();
    await vi.waitFor(() => expect(view.unmount).toHaveBeenCalledWith(true));
  });
});
