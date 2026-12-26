import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/settings';
import type { ProbeContentMessage, StartCaptureMessage } from '../src/core/messages';

const tab = { id: 7, windowId: 2, active: true, url: 'https://example.org/' };
const sender = { tab, frameId: 0, id: 'qr-snip' };

async function background() {
  let click!: (target: typeof tab) => Promise<void>;
  let receive!: (message: unknown, source: typeof sender) => Promise<boolean> | undefined;
  const tabs = {
    get: vi.fn(async () => tab),
    create: vi.fn(async () => tab),
    captureVisibleTab: vi.fn(async () => 'data:image/png;base64,abc'),
    sendMessage: vi.fn(async (_id: number, message: ProbeContentMessage | StartCaptureMessage) =>
      message.type === 'PROBE_CONTENT' ? 'idle' : { started: true, invocationId: message.invocationId }),
  };
  const setTitle = vi.fn();
  const executeScript = vi.fn();
  vi.useFakeTimers();
  vi.stubGlobal('defineBackground', (initialize: () => void) => initialize());
  vi.stubGlobal('browser', {
    tabs,
    action: {
      onClicked: { addListener: (listener: typeof click) => { click = listener; } },
      setTitle,
      setBadgeText: vi.fn(),
      setBadgeBackgroundColor: vi.fn(),
    },
    runtime: {
      id: sender.id,
      onInstalled: { addListener: vi.fn() },
      onMessage: { addListener: (listener: typeof receive) => { receive = listener; } },
    },
    i18n: { getMessage: (key: string) => key },
    scripting: { executeScript },
    storage: { local: { get: async () => ({ settings: DEFAULT_SETTINGS }) } },
  });
  await import('../entrypoints/background');
  return { click, receive, tabs, setTitle, executeScript };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('background capture', () => {
  it('injects once and addresses the same top frame and invocation throughout startup', async () => {
    const { click, tabs, executeScript, setTitle } = await background();
    tabs.sendMessage.mockRejectedValueOnce(new Error('No receiver'));
    await Promise.all([click(tab), click(tab)]);
    expect(executeScript).toHaveBeenCalledTimes(1);
    expect(tabs.captureVisibleTab).toHaveBeenCalledExactlyOnceWith(tab.windowId, { format: 'png' });
    const invocationId = tabs.sendMessage.mock.calls[0]![1].invocationId;
    expect(invocationId).toBeTruthy();
    const probe = { type: 'PROBE_CONTENT', invocationId };
    expect(tabs.sendMessage.mock.calls).toEqual([
      [tab.id, probe, { frameId: 0 }],
      [tab.id, probe, { frameId: 0 }],
      [tab.id, expect.objectContaining({ type: 'START_CAPTURE', invocationId }), { frameId: 0 }],
    ]);
    expect(setTitle).not.toHaveBeenCalled();
  });

  it.each([{ windowId: 3 }, { active: false }, { url: 'https://example.org/other' }])(
    'discards a pending capture when the tab changes %o', async (change) => {
      const { click, tabs, setTitle } = await background();
      tabs.get.mockResolvedValueOnce(tab).mockResolvedValueOnce({ ...tab, ...change });
      await click(tab);
      expect(tabs.captureVisibleTab).toHaveBeenCalledOnce();
      expect(tabs.sendMessage).toHaveBeenCalledOnce();
      expect(setTitle).toHaveBeenCalledWith({ tabId: tab.id, title: 'failureNavigationRace' });
    },
  );

  it('skips restricted pages and checks the window before taking a screenshot', async () => {
    const { click, tabs, setTitle } = await background();
    await click({ ...tab, url: 'chrome://settings/' });
    expect(tabs.sendMessage).not.toHaveBeenCalled();
    expect(setTitle).toHaveBeenCalledWith({ tabId: tab.id, title: 'failureRestrictedPage' });
    tabs.get.mockResolvedValueOnce({ ...tab, windowId: 3 });
    await click(tab);
    expect(tabs.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('only opens validated requests from the extension in a top-level tab', async () => {
    const { receive, tabs } = await background();
    const message = { type: 'OPEN_RESULT', url: 'https://example.org/' };
    expect(receive(message, { ...sender, frameId: 1 })).toBeUndefined();
    expect(receive(message, { ...sender, id: 'other' })).toBeUndefined();
    expect(receive({ ...message, url: 'mailto:' }, sender)).toBeUndefined();
    expect(tabs.create).not.toHaveBeenCalled();
    expect(await receive(message, sender)).toBe(true);
    expect(tabs.create).toHaveBeenCalledExactlyOnceWith({ url: message.url });
  });
});
