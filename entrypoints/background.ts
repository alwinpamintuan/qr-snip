import { createCaptureHandler, type ActivationFailure } from '../src/application/capture';
import { loadSettings } from '../src/application/settings-store';
import { canOpenResult } from '../src/core/messages';
import { createI18n, type Translator, type MessageKey } from '../src/core/i18n';

export default defineBackground(() => {
  const { t } = createI18n(browser.i18n);
  const settings = () => loadSettings(browser.storage.local);

  browser.action.onClicked.addListener(createCaptureHandler({
    getTab: id => browser.tabs.get(id),
    send: (id, message) => browser.tabs.sendMessage(id, message, { frameId: 0 }),
    inject: async tabId => {
      await browser.scripting.executeScript({ target: { tabId }, files: ['/content-scripts/snipper.js'] });
    },
    capture: windowId => browser.tabs.captureVisibleTab(windowId, { format: 'png' }),
    settings,
    report: (id, failure) => showActionError(id, failure, t),
  }));

  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    await settings();
    if (reason === 'install') {
      await browser.tabs.create({ url: browser.runtime.getURL('/options.html?onboarding=1') });
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (!canOpenResult(message, sender, browser.runtime.id)) return undefined;
    return browser.tabs.create({ url: message.url }).then(() => true, () => false);
  });
});

const FAILURE_MESSAGE_KEYS: Record<ActivationFailure, MessageKey> = {
  'restricted-page': 'failureRestrictedPage',
  'permission-expired': 'failurePermissionExpired',
  'capture-failed': 'failureCaptureFailed',
  'injection-failed': 'failureInjectionFailed',
  'navigation-race': 'failureNavigationRace',
  'tab-closed': 'failureTabClosed',
  'extension-invalidated': 'failureExtensionInvalidated',
};

async function showActionError(tabId: number, failure: ActivationFailure, t: Translator): Promise<void> {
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
