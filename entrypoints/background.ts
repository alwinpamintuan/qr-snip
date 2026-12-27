import { createCaptureHandler } from '../src/application/capture';
import { loadSettings } from '../src/application/settings-store';
import { isOpenResultMessage } from '../src/core/messages';
import { isAllowedOpenUrl } from '../src/core/result';
import { createI18n } from '../src/i18n/messages';
import { showActionError } from '../src/platform/action-badge';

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
    if (sender.id !== browser.runtime.id || sender.tab?.id === undefined || sender.frameId !== 0) return undefined;
    if (!isOpenResultMessage(message) || !isAllowedOpenUrl(message.url)) return undefined;
    return browser.tabs.create({ url: message.url }).then(() => true, () => false);
  });
});
