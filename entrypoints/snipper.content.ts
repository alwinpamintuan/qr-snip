import { SnipperApplication } from '../src/application/snipper-application';
import { isProbeContentMessage, isStartCaptureMessage } from '../src/core/messages';
import { createI18n } from '../src/i18n/messages';
import { SnipperView } from '../src/ui/snipper-view';

type ContentScriptGlobal = typeof globalThis & {
  __qrSnipApplication?: SnipperApplication;
};

export default defineContentScript({
  registration: 'runtime',
  main() {
    const contentGlobal = globalThis as ContentScriptGlobal;
    if (contentGlobal.__qrSnipApplication) return;

    const i18n = createI18n(browser.i18n);
    const app = new SnipperApplication(new SnipperView(i18n), i18n.t);
    contentGlobal.__qrSnipApplication = app;
    browser.runtime.onMessage.addListener((message: unknown) => {
      if (isProbeContentMessage(message)) return Promise.resolve(app.active ? 'active' : 'idle');
      if (!isStartCaptureMessage(message) || app.active) return undefined;
      app.start(message.screenshotUrl, message.settings);
      return Promise.resolve({ started: true, invocationId: message.invocationId });
    });
  },
});
