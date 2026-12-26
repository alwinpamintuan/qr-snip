import { SnipperApplication } from '../src/application/snipper-application';
import { createCaptureReceiver } from '../src/application/capture-receiver';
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
    const receiver = createCaptureReceiver(app);
    window.addEventListener('pagehide', receiver.reset);
    browser.runtime.onMessage.addListener(receiver.receive);
  },
});
