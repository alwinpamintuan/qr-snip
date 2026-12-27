import { SnipperApplication } from '../src/application/snipper-application';
import { createCaptureReceiver } from '../src/application/capture-receiver';
import { createI18n } from '../src/i18n/messages';
import type { OpenResultMessage } from '../src/core/messages';
import { copyText } from '../src/platform/clipboard';
import { WorkerQrDecoder } from '../src/platform/decoder/qr-decoder';
import { SnipperView } from '../src/ui/scanner/snipper-view';

type ContentScriptGlobal = typeof globalThis & {
  __qrSnipApplication?: SnipperApplication;
};

export default defineContentScript({
  registration: 'runtime',
  main() {
    const contentGlobal = globalThis as ContentScriptGlobal;
    if (contentGlobal.__qrSnipApplication) return;

    const i18n = createI18n(browser.i18n);
    const view = new SnipperView(i18n, browser.runtime.id);
    const app = new SnipperApplication({
      view,
      t: i18n.t,
      decoder: new WorkerQrDecoder(),
      copy: (value, signal) => copyText(value, signal, view.copyFallback),
      open: async url => (await browser.runtime.sendMessage({ type: 'OPEN_RESULT', url } satisfies OpenResultMessage)) === true,
    });
    contentGlobal.__qrSnipApplication = app;
    const receiver = createCaptureReceiver(app);
    window.addEventListener('pagehide', receiver.reset);
    browser.runtime.onMessage.addListener(receiver.receive);
  },
});
