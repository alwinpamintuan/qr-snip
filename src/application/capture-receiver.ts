import { isProbeContentMessage, isStartCaptureMessage, type CaptureAcknowledgment } from '../core/messages';
import type { SnipperApplication } from './snipper-application';

// A reload or restored page can share the previous URL. Accept only this document's latest probe.
export function createCaptureReceiver(app: Pick<SnipperApplication, 'active' | 'start'>) {
  let pendingId: string | undefined;
  return {
    reset() {
      pendingId = undefined;
    },
    receive(message: unknown) {
      if (isProbeContentMessage(message)) {
        if (app.active) return Promise.resolve('active');
        pendingId = message.invocationId;
        return Promise.resolve('idle');
      }
      if (!isStartCaptureMessage(message) || message.invocationId !== pendingId || app.active) return undefined;
      pendingId = undefined;
      app.start(message.screenshotUrl, message.settings);
      return Promise.resolve({ started: true, invocationId: message.invocationId } satisfies CaptureAcknowledgment);
    },
  };
}
