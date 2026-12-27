import {
  acknowledgesCapture, isProbeContentMessage, isStartCaptureMessage,
  type CaptureAcknowledgment, type ProbeContentMessage, type StartCaptureMessage,
} from '../core/messages';
import type { Settings } from '../core/settings';
import type { SnipperApplication } from './snipper-application';

export type ActivationFailure =
  | 'restricted-page'
  | 'permission-expired'
  | 'capture-failed'
  | 'injection-failed'
  | 'navigation-race'
  | 'tab-closed'
  | 'extension-invalidated';

type Tab = Readonly<{ windowId: number; url?: string | undefined; active: boolean }>;

interface CaptureDependencies {
  getTab(id: number): Promise<Tab>;
  send(id: number, message: ProbeContentMessage | StartCaptureMessage): Promise<unknown>;
  inject(id: number): Promise<void>;
  capture(windowId: number): Promise<string>;
  settings(): Promise<Settings>;
  report(id: number, failure: ActivationFailure): Promise<void>;
}

export function createCaptureHandler(deps: CaptureDependencies) {
  const starting = new Set<number>();

  return async (tab: Tab & { id?: number | undefined }): Promise<void> => {
    const { id } = tab;
    if (id === undefined || starting.has(id)) return;
    starting.add(id);
    try {
      const failure = await beginCapture(id, tab, deps);
      if (failure) await deps.report(id, failure);
    } finally {
      starting.delete(id);
    }
  };
}

async function beginCapture(id: number, tab: Tab, deps: CaptureDependencies): Promise<ActivationFailure | void> {
  if (isRestrictedUrl(tab.url)) return 'restricted-page';
  let failure: ActivationFailure = 'injection-failed';
  try {
    const invocationId = crypto.randomUUID();
    const probe: ProbeContentMessage = { type: 'PROBE_CONTENT', invocationId };
    let state = await deps.send(id, probe).catch(() => undefined);
    if (state === undefined) {
      await deps.inject(id);
      state = await deps.send(id, probe);
    }
    if (state === 'active') return;
    if (state !== 'idle') return failure;

    failure = 'navigation-race';
    if (!await isCurrent(id, tab, deps)) return failure;
    failure = 'capture-failed';
    const [capture, preferences] = await Promise.allSettled([deps.capture(tab.windowId), deps.settings()]);
    if (capture.status === 'rejected') throw capture.reason;
    if (preferences.status === 'rejected') return 'extension-invalidated';

    failure = 'navigation-race';
    if (!await isCurrent(id, tab, deps)) return failure;
    const response = await deps.send(id, {
      type: 'START_CAPTURE', invocationId, screenshotUrl: capture.value, settings: preferences.value,
    });
    if (!acknowledgesCapture(response, invocationId)) return failure;
  } catch (error) {
    return categorizeApiError(error, failure);
  }
}

async function isCurrent(id: number, initial: Tab, deps: CaptureDependencies): Promise<boolean> {
  const current = await deps.getTab(id).catch(() => undefined);
  // captureVisibleTab targets a window. A moved tab can still be active in its new window.
  return Boolean(current?.active && current.windowId === initial.windowId && current.url === initial.url);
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
