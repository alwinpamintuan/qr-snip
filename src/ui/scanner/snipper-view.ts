import type { ResultPresentation } from '../../application/result-presenter';
import type { ScannerEvents, ScannerView } from '../../application/snipper-application';
import type { Settings } from '../../core/settings';
import type { I18n } from '../../core/i18n';
import { fadeOut } from '../motion';
import { Feedback } from './feedback';
import { containFocusAndScroll, createOverlay, type Overlay } from './overlay';
import { ResultPanel } from './result-panel';
import { SelectionInput } from './selection-input';

type MountedScanner = {
  ui: Overlay;
  controller: AbortController;
  input: SelectionInput;
  panel: ResultPanel;
  feedback: Feedback;
  returnFocus: Element | null;
};

export class SnipperView implements ScannerView {
  private mounted: MountedScanner | null = null;
  private dismissing = false;

  constructor(
    private readonly i18n: I18n,
    private readonly id: string,
    private readonly shadowMode: ShadowRootMode = 'closed',
  ) {}

  get snapshot(): HTMLImageElement | undefined {
    return this.mounted?.ui.snapshot;
  }

  get isDismissing(): boolean {
    return this.dismissing;
  }

  mount(image: string, settings: Settings, events: ScannerEvents): void {
    const ui = createOverlay(this.id, this.shadowMode, settings, this.i18n);
    const controller = new AbortController();
    const { signal } = controller;
    const { t } = this.i18n;
    const close = () => events.onClose(true);
    const panel = new ResultPanel(ui, t, close, signal);
    const feedback = new Feedback(ui.card, ui.toast, t);
    const input = new SelectionInput(ui, t, events.onSelect, () => {
      panel.finishExit();
      feedback.clear();
    }, signal);
    this.mounted = { ui, controller, input, panel, feedback, returnFocus: document.activeElement };
    document.documentElement.append(ui.host);
    containFocusAndScroll(ui, signal);
    ui.close.addEventListener('click', close, { signal });
    window.addEventListener('pagehide', () => events.onClose(false), { signal });
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      events.onClose(false);
    }, { capture: true, signal });

    const align = () => {
      // Reserved scrollbar gutters can shrink 100vw and offset a fixed host.
      const { left, top } = ui.host.getBoundingClientRect();
      Object.assign(ui.surface.style, {
        left: -left + 'px', top: -top + 'px',
        width: window.innerWidth + 'px', height: window.innerHeight + 'px',
      });
      panel.place();
    };
    window.addEventListener('resize', align, { signal });
    align();
    const ready = (success: boolean) => {
      if (signal.aborted) return;
      ui.surface.classList.remove('preparing');
      if (success) events.onReady();
      else events.onImageError();
    };
    ui.snapshot.src = image;
    void ui.snapshot.decode().then(() => ready(true), () => ready(false));
  }

  select(retry: boolean): void {
    if (!this.mounted) return;
    const { input, panel, feedback, ui } = this.mounted;
    setBusy(ui, false);
    feedback.clear();
    panel.hide();
    input.begin(retry);
  }

  showDecoding(): void {
    if (!this.mounted) return;
    const { input, ui } = this.mounted;
    input.pause();
    setBusy(ui, true);
    const { t } = this.i18n;
    ui.live.textContent = t('scanningTitle') + ' ' + t('localProcessingHint');
  }

  showResult(result: ResultPresentation): void {
    if (!this.mounted) return;
    const { input, panel, ui } = this.mounted;
    input.pause();
    setBusy(ui, false);
    panel.show(result, input.selection);
  }

  showCopied(passwordOnly: boolean, closing: boolean): void {
    this.mounted?.feedback.showCopied(passwordOnly, closing);
  }

  showToast(message: string): void {
    this.mounted?.feedback.showToast(message);
  }

  readonly copy = async (value: string, signal: AbortSignal): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return !signal.aborted && this.copyFallback(value);
    }
  };

  private copyFallback(value: string): boolean {
    if (!this.mounted) return false;
    const { root } = this.mounted.ui;
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.className = 'copy-fallback';
    root.append(textarea);
    const focus = root.activeElement;
    textarea.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      textarea.remove();
      if (focus instanceof HTMLElement) focus.focus();
    }
  }

  unmount(animate: boolean): void {
    if (!this.mounted) return;
    const { ui, controller, feedback, returnFocus } = this.mounted;
    this.mounted = null;
    controller.abort();
    feedback.clear();
    const exit = animate && fadeOut(ui.surface);
    if (exit) {
      this.dismissing = true;
      ui.host.inert = true;
      const finish = () => {
        document.removeEventListener('visibilitychange', finish);
        exit.onfinish = exit.oncancel = null;
        exit.cancel();
        ui.host.remove();
        this.dismissing = false;
      };
      exit.onfinish = exit.oncancel = finish;
      document.addEventListener('visibilitychange', finish, { once: true });
    } else {
      ui.host.remove();
    }
    if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
  }
}

function setBusy(ui: Overlay, busy: boolean): void {
  ui.surface.classList.toggle('is-busy', busy);
  ui.card.setAttribute('aria-busy', String(busy));
}
