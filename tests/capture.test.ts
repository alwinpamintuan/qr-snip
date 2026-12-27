import { describe, expect, it, vi } from 'vitest';
import { createCaptureHandler, createCaptureReceiver } from '../src/application/capture';
import { canOpenResult } from '../src/core/messages';
import { DEFAULT_SETTINGS } from '../src/core/settings';

const tab = { id: 7, windowId: 2, active: true, url: 'https://example.org/' };
const image = 'data:image/png;base64,abc';

function setup() {
  const app = { active: false, start: vi.fn() };
  const receiver = createCaptureReceiver(app);
  const capture = vi.fn(async () => image);
  const getTab = vi.fn(async () => tab);
  const inject = vi.fn(async () => {});
  const report = vi.fn(async () => {});
  const send = vi.fn(async (_id: number, message: unknown): Promise<unknown> => receiver.receive(message));
  const click = createCaptureHandler({ capture, getTab, inject, report, send, settings: async () => DEFAULT_SETTINGS });
  return { app, click, capture, getTab, inject, report, send };
}

describe('capture handshake', () => {
  it('injects on a missing receiver, starts once and respects an already active scanner', async () => {
    const { app, click, capture, inject, report, send } = setup();
    send.mockRejectedValueOnce(new Error('No receiver'));
    await Promise.all([click(tab), click(tab)]);
    expect(inject).toHaveBeenCalledExactlyOnceWith(tab.id);
    expect(app.start).toHaveBeenCalledExactlyOnceWith(image, DEFAULT_SETTINGS);
    app.active = true;
    await click(tab);
    expect(capture).toHaveBeenCalledExactlyOnceWith(tab.windowId);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([{ windowId: 3 }, { active: false }, { url: 'https://example.org/other' }])(
    'discards a pending capture when the tab changes %o', async change => {
      const { click, getTab, capture, send, report } = setup();
      getTab.mockResolvedValueOnce(tab).mockResolvedValueOnce({ ...tab, ...change });
      await click(tab);
      expect(capture).toHaveBeenCalledOnce();
      expect(send).toHaveBeenCalledOnce();
      expect(report).toHaveBeenCalledWith(tab.id, 'navigation-race');
    },
  );

  it('skips restricted pages and checks the window before taking a screenshot', async () => {
    const { click, send, getTab, capture, report } = setup();
    await click({ ...tab, url: 'chrome://settings/' });
    expect(send).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledWith(tab.id, 'restricted-page');
    getTab.mockResolvedValueOnce({ ...tab, windowId: 3 });
    await click(tab);
    expect(capture).not.toHaveBeenCalled();
  });

  it('reports a mismatched acknowledgment and unlocks the tab for retry', async () => {
    const { click, send, report, app } = setup();
    send.mockResolvedValueOnce('idle').mockResolvedValueOnce({ started: true, invocationId: 'stale' });
    await click(tab);
    expect(report).toHaveBeenCalledWith(tab.id, 'navigation-race');
    await click(tab);
    expect(app.start).toHaveBeenCalledOnce();
  });

  it('accepts one matching capture per idle probe and forgets pending probes on page hide', async () => {
    const app = { active: false, start: vi.fn() };
    const { receive, reset } = createCaptureReceiver(app);
    const probe = { type: 'PROBE_CONTENT', invocationId: 'next' };
    const capture = {
      type: 'START_CAPTURE', invocationId: 'next',
      screenshotUrl: 'data:image/png;base64,abc', settings: DEFAULT_SETTINGS,
    };
    expect(receive(capture)).toBeUndefined();
    expect(receive({ ...probe, invocationId: '' })).toBeUndefined();
    expect(await receive(probe)).toBe('idle');
    reset();
    expect(receive(capture)).toBeUndefined();
    await receive({ ...probe, invocationId: 'old' });
    await receive(probe);
    expect(receive({ ...capture, invocationId: 'old' })).toBeUndefined();
    for (const screenshotUrl of ['https://example.com/a.png', 'data:image/svg+xml,<svg/>', 'data:image/png;base64,']) {
      expect(receive({ ...capture, screenshotUrl })).toBeUndefined();
    }
    expect(receive({ ...capture, settings: { ...DEFAULT_SETTINGS, theme: 'neon' } })).toBeUndefined();
    expect(await receive(capture)).toEqual({ started: true, invocationId: 'next' });
    expect(receive(capture)).toBeUndefined();
    app.active = true;
    expect(await receive(probe)).toBe('active');
    expect(receive(capture)).toBeUndefined();
    expect(app.start).toHaveBeenCalledOnce();
  });

});

it('only permits valid destinations from this extension in a top-level tab', () => {
  const message = { type: 'OPEN_RESULT', url: 'https://example.org/' };
  const sender = { tab, frameId: 0, id: 'qr-snip' };
  expect(canOpenResult(message, sender, sender.id)).toBe(true);
  expect(canOpenResult(message, { ...sender, frameId: 1 }, sender.id)).toBe(false);
  expect(canOpenResult(message, { ...sender, tab: undefined }, sender.id)).toBe(false);
  expect(canOpenResult(message, sender, 'another-extension')).toBe(false);
  for (const url of ['mailto:', 'javascript:alert(1)', 42]) {
    expect(canOpenResult({ ...message, url }, sender, sender.id)).toBe(false);
  }
});
