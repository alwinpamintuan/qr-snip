import { isAllowedOpenUrl } from '../src/core/result';
import { isOpenResultMessage, type ProbeContentMessage, type StartCaptureMessage } from '../src/core/messages';
import { createI18n, type MessageKey, type Translator } from '../src/i18n/messages';
import { loadSettings } from '../src/application/settings-store';

type ActivationFailure =
  | 'restricted-page'
  | 'permission-expired'
  | 'capture-failed'
  | 'injection-failed'
  | 'navigation-race'
  | 'tab-closed'
  | 'extension-invalidated';

const FAILURE_MESSAGE_KEYS: Record<ActivationFailure, MessageKey> = {
  'restricted-page': 'failureRestrictedPage',
  'permission-expired': 'failurePermissionExpired',
  'capture-failed': 'failureCaptureFailed',
  'injection-failed': 'failureInjectionFailed',
  'navigation-race': 'failureNavigationRace',
  'tab-closed': 'failureTabClosed',
  'extension-invalidated': 'failureExtensionInvalidated',
};

export default defineBackground(() => {
  const capturing = new Set<number>();
  const t = createI18n(browser.i18n).t;

  browser.action.onClicked.addListener(async (tab) => {
    const id = tab.id;
    if (id === undefined || capturing.has(id)) return;
    capturing.add(id);
    try {
      await beginSnip(id, tab, t);
    } finally {
      capturing.delete(id);
    }
  });

  browser.runtime.onInstalled.addListener((details) => {
    void handleInstalled(details.reason);
  });

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (sender.id !== browser.runtime.id || sender.tab?.id === undefined || sender.frameId !== 0) return undefined;
    if (!isOpenResultMessage(message) || !isAllowedOpenUrl(message.url)) return undefined;
    return browser.tabs.create({ url: message.url }).then(() => true, () => false);
  });
});

async function beginSnip(tabId: number, tab: Browser.tabs.Tab, t: Translator): Promise<void> {
  if (isRestrictedUrl(tab.url)) return showActionError(tabId, 'restricted-page', t);

  let failure: ActivationFailure = 'injection-failed';
  try {
    const invocationId = crypto.randomUUID();
    const state = await probeScanner(tabId, invocationId);
    if (state === 'active') return;
    if (state !== 'idle') return showActionError(tabId, failure, t);

    failure = 'navigation-race';
    if (!await tabIsCurrent(tabId, tab)) return showActionError(tabId, failure, t);
    failure = 'capture-failed';
    const [capture, preferences] = await Promise.allSettled([
      browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' }),
      loadSettings(browser.storage.local),
    ]);

    if (capture.status === 'rejected') throw capture.reason;
    if (preferences.status === 'rejected') return showActionError(tabId, 'extension-invalidated', t);
    failure = 'navigation-race';
    if (!await tabIsCurrent(tabId, tab)) return showActionError(tabId, failure, t);
    const response = await browser.tabs.sendMessage(tabId, {
      type: 'START_CAPTURE', invocationId, screenshotUrl: capture.value, settings: preferences.value,
    } satisfies StartCaptureMessage, { frameId: 0 });
    if (response?.started !== true || response.invocationId !== invocationId) await showActionError(tabId, failure, t);
  } catch (error) {
    await showActionError(tabId, categorizeApiError(error, failure), t);
  }
}

async function probeScanner(tabId: number, invocationId: string): Promise<unknown> {
  const message: ProbeContentMessage = { type: 'PROBE_CONTENT', invocationId };
  const probe = () => browser.tabs.sendMessage(tabId, message, { frameId: 0 });
  const state = await probe().catch(() => undefined);
  if (state !== undefined) return state;
  await browser.scripting.executeScript({ target: { tabId }, files: ['/content-scripts/snipper.js'] });
  return probe();
}

async function handleInstalled(reason: string): Promise<void> {
  await loadSettings(browser.storage.local);
  if (reason !== 'install') return;
  await browser.tabs.create({ url: browser.runtime.getURL('/options.html?onboarding=1') });
}

async function tabIsCurrent(tabId: number, initial: Browser.tabs.Tab): Promise<boolean> {
  try {
    const current = await browser.tabs.get(tabId);
    // captureVisibleTab targets a window. A moved tab can still be active in its new window.
    return current.active && current.windowId === initial.windowId && current.url === initial.url;
  } catch {
    return false;
  }
}

function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /^(about:|chrome:|edge:|brave:|opera:|vivaldi:|view-source:|moz-extension:|chrome-extension:)/i.test(url)
    || /^https:\/\/(chromewebstore\.google\.com|addons\.mozilla\.org)\//i.test(url);
}

function categorizeApiError(error: unknown, fallback: ActivationFailure): ActivationFailure {
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('context invalidated') || message.includes('extension context')) return 'extension-invalidated';
  if (message.includes('no tab') || message.includes('tab was closed')) return 'tab-closed';
  if (message.includes('permission') || message.includes('active tab')) return 'permission-expired';
  if (message.includes('cannot access') || message.includes('restricted')) return 'restricted-page';
  return fallback;
}

async function showActionError(tabId: number | undefined, failure: ActivationFailure, t: Translator): Promise<void> {
  if (tabId === undefined) return;
  const title = t(FAILURE_MESSAGE_KEYS[failure]);
  try {
    await Promise.all([
      browser.action.setBadgeBackgroundColor({ tabId, color: '#BA1A1A' }),
      browser.action.setBadgeText({ tabId, text: '!' }),
      browser.action.setTitle({ tabId, title }),
    ]);
    setTimeout(() => {
      void Promise.allSettled([
        browser.action.setBadgeText({ tabId, text: '' }),
        browser.action.setTitle({ tabId, title: t('actionTitle') }),
      ]);
    }, 5000);
  } catch {
    // The recovery hint cannot be displayed after the tab or extension context disappears.
  }
}
