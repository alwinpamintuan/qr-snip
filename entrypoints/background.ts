import { isAllowedOpenUrl } from '../src/core/result';
import { isOpenResultMessage } from '../src/core/messages';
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

  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isOpenResultMessage(message) || !isAllowedOpenUrl(message.url)) return undefined;
    return browser.tabs.create({ url: message.url }).then(() => true, () => false);
  });
});

async function beginSnip(tabId: number, tab: Browser.tabs.Tab, t: Translator): Promise<void> {
  if (isRestrictedUrl(tab.url)) return showActionError(tabId, 'restricted-page', t);

  let failure: ActivationFailure = 'injection-failed';
  try {
    const probe = (): Promise<unknown> => browser.tabs.sendMessage(tabId, { type: 'PROBE_CONTENT' });
    let state = await probe().catch(() => undefined);
    if (state === undefined) {
      await browser.scripting.executeScript({ target: { tabId }, files: ['/content-scripts/snipper.js'] });
      state = await probe();
    }
    if (state === 'active') return;
    if (state !== 'idle') return showActionError(tabId, failure, t);

    failure = 'navigation-race';
    if (!await tabIsCurrent(tabId, tab.url)) return showActionError(tabId, failure, t);
    failure = 'capture-failed';
    const [capture, preferences] = await Promise.allSettled([
      browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' }),
      loadSettings(browser.storage.local),
    ]);

    if (capture.status === 'rejected') throw capture.reason;
    if (preferences.status === 'rejected') return showActionError(tabId, 'extension-invalidated', t);
    failure = 'navigation-race';
    if (!await tabIsCurrent(tabId, tab.url)) return showActionError(tabId, failure, t);
    const invocationId = crypto.randomUUID();
    const response = await browser.tabs.sendMessage(tabId, {
      type: 'START_CAPTURE', invocationId, screenshotUrl: capture.value, settings: preferences.value,
    });
    if (response?.invocationId !== invocationId) await showActionError(tabId, failure, t);
  } catch (error) {
    await showActionError(tabId, categorizeApiError(error, failure), t);
  }
}

async function handleInstalled(reason: string): Promise<void> {
  await loadSettings(browser.storage.local);
  if (reason !== 'install') return;
  await browser.tabs.create({ url: browser.runtime.getURL('/options.html?onboarding=1') });
}

async function tabIsCurrent(tabId: number, initialUrl: string | undefined): Promise<boolean> {
  try {
    const current = await browser.tabs.get(tabId);
    return current.active && current.url === initialUrl;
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
      void browser.action.setBadgeText({ tabId, text: '' });
      void browser.action.setTitle({ tabId, title: t('actionTitle') });
    }, 5000);
  } catch {
    // The recovery hint cannot be displayed after the tab or extension context disappears.
  }
}
