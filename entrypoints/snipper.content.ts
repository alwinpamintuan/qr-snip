import { SnipperApplication } from '../src/application/snipper-application';
import { createCaptureReceiver } from '../src/application/capture';
import { createI18n } from '../src/core/i18n';
import type { OpenResultMessage } from '../src/core/messages';
import DecoderWorker from '../src/decoder/qr-decoder.worker.ts?worker&inline';
import { WorkerClient } from '../src/decoder/worker-client';
import { CropDecoder } from '../src/decoder/qr-decoder';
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
      decoder: new CropDecoder(() => view.snapshot, new WorkerClient(() => new DecoderWorker())),
      copy: view.copy,
      open: async url => (await browser.runtime.sendMessage({ type: 'OPEN_RESULT', url } satisfies OpenResultMessage)) === true,
    });
    contentGlobal.__qrSnipApplication = app;
    const receiver = createCaptureReceiver(app);
    window.addEventListener('pagehide', receiver.reset);
    browser.runtime.onMessage.addListener(receiver.receive);
  },
});
