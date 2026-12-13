import type { SelectionRect } from '../core/selection';
import type { I18n } from '../i18n/messages';
import { createIconButton } from './components';
import { createIcon } from './icons';
import { SNIPPER_STYLES } from './snipper-styles';
import type { Settings } from '../core/settings';
import { renderResult, type ResultPresentation } from './result-card';
import { fadeOut, trackInput, reveal } from './motion';
import { placeResult } from './placement';

let sharedStyleSheet: CSSStyleSheet | null | undefined;
let sharedLayoutTemplate: HTMLTemplateElement | undefined;

export type SnipperViewCallbacks = Readonly<{
  onClose: () => void;
  onKeyboardSelection: () => void;
  onSnapshotReady: () => void;
  onSnapshotError: () => void;
}>;

export class SnipperView {
  private host: HTMLDivElement | null = null;
  private root: ShadowRoot | null = null;
  private screenshot: HTMLImageElement | null = null;
  private selection: HTMLElement | null = null;
  private resultCard: HTMLElement | null = null;
  private toast: HTMLElement | null = null;
  private toastTimer: number | null = null;
  private restoreCopy: (() => void) | null = null;
  private announcementTimer: number | null = null;
  private rect: SelectionRect | null = null;
  private initialHeight = 0;
  private resize: ResizeObserver | null = null;
  private close: () => void = () => {};
  private returnFocus: HTMLElement | null = null;
  private toolbar: HTMLElement | null = null;
  private retiringCard: Animation | undefined;
  private dismissal: Animation | undefined;

  get isDismissing(): boolean {
    return Boolean(this.dismissal);
  }

  constructor(
    private readonly i18n: I18n,
    private readonly shadowMode: ShadowRootMode = 'closed',
  ) {}

  get selectionSurface(): HTMLElement {
    const surface = this.root?.querySelector<HTMLElement>('.qr-snip-app');
    if (!surface) throw new Error('Snipper view is not mounted.');
    return surface;
  }

  get controlFocused(): boolean {
    return this.root?.activeElement instanceof HTMLButtonElement;
  }

  get snapshotIsReady(): boolean {
    return Boolean(this.screenshot?.complete && this.screenshot.naturalWidth > 0);
  }

  get snapshotDimensions(): Readonly<{ width: number; height: number }> {
    return {
      width: this.screenshot?.naturalWidth ?? 0,
      height: this.screenshot?.naturalHeight ?? 0,
    };
  }

  mount(screenshotUrl: string, callbacks: SnipperViewCallbacks, settings: Settings): void {
    this.unmount();
    this.close = callbacks.onClose;
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.host = document.createElement('div');
    this.host.id = `qr-snip-${browser.runtime.id}`;
    Object.assign(this.host.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      display: 'block',
      overflow: 'clip',
    });
    this.root = this.host.attachShadow({ mode: this.shadowMode });
    this.host.dataset.theme = settings.theme;
    this.host.dataset.accent = settings.accent;
    this.installStyles();
    this.root.append(this.createLayout());
    document.documentElement.append(this.host);

    this.screenshot = this.root.querySelector('.snapshot');
    this.selection = this.root.querySelector('.selection');
    this.toolbar = this.root.querySelector('.top-bar');
    this.resultCard = this.root.querySelector('.result-card');
    this.toast = this.root.querySelector('.toast');
    const snapshot = this.screenshot!;
    const surface = this.selectionSurface;
    this.alignViewport();
    const ready = (ok: boolean) => {
      if (snapshot !== this.screenshot) return;
      surface.classList.remove('preparing');
      if (ok) callbacks.onSnapshotReady();
      else callbacks.onSnapshotError();
    };
    snapshot.src = screenshotUrl;
    void snapshot.decode().then(() => ready(true), () => ready(false));
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', callbacks.onClose);
    this.root.querySelector('[data-action="keyboard"]')?.addEventListener('click', callbacks.onKeyboardSelection);
    this.resize = new ResizeObserver(this.placeCard);
    if (this.resultCard) this.resize.observe(this.resultCard);
    window.addEventListener('resize', this.alignViewport);
    trackInput(surface);
    surface.addEventListener('keydown', this.onSurfaceKey);
    surface.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private readonly alignViewport = (): void => {
    if (!this.host || !this.root) return;
    // Reserved scrollbar gutters can shrink 100vw and offset the fixed host.
    // Match the viewport used by capture, pointer events and crop conversion.
    const { left, top } = this.host.getBoundingClientRect();
    Object.assign(this.selectionSurface.style, {
      left: `${-left}px`,
      top: `${-top}px`,
      width: `${window.innerWidth}px`,
      height: `${window.innerHeight}px`,
    });
    this.placeCard();
  };

  private setToolbarHidden(hidden: boolean): void {
    if (!this.toolbar) return;
    this.toolbar.inert = hidden;
    this.toolbar.setAttribute('aria-hidden', String(hidden));
  }

  beginSelection(): void {
    this.cancelAnnouncement();
    this.finishCardExit();
    this.setToolbarHidden(true);
    this.selectionSurface.classList.add('pointer');
    this.clearFeedback();
  }

  showSelection(rect: SelectionRect): void {
    if (!this.selection) return;
    this.rect = rect;
    Object.assign(this.selection.style, {
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    if (!this.selectionSurface.classList.contains('pointer')) {
      this.selectionSurface.classList.toggle('toolbar-below', rect.y < 108 && rect.y + rect.height < innerHeight - 96);
    }
    this.selection.classList.add('visible');
    this.selection.setAttribute('aria-hidden', 'false');
  }

  resetSelection(): void {
    this.clearFeedback();
    this.rect = null;
    this.selectionSurface.classList.remove('has-result', 'has-warning', 'pointer', 'toolbar-below');
    this.selection?.classList.remove('visible');
    this.selection?.setAttribute('aria-hidden', 'true');
    this.setToolbarHidden(false);
    const card = this.resultCard;
    if (!card || card.hidden || this.retiringCard) return;
    card.inert = true;
    this.retiringCard = fadeOut(card);
    if (this.retiringCard) this.retiringCard.onfinish = () => this.finishCardExit();
    else this.finishCardExit();
  }

  private finishCardExit(): void {
    this.retiringCard?.cancel();
    this.retiringCard = undefined;
    if (!this.resultCard?.inert) return;
    this.resultCard.hidden = true;
    this.resultCard.inert = false;
    this.resultCard.replaceChildren();
  }

  private readonly placeCard = (): void => {
    const card = this.resultCard;
    if (!card || card.hidden || card.inert) return;
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const { x, y } = placeResult(this.rect, { width, height },
      { width: this.selectionSurface.clientWidth, height: this.selectionSurface.clientHeight }, this.initialHeight);
    card.style.left = Math.round(x) + 'px';
    card.style.top = Math.round(y) + 'px';
    if (this.rect) {
      const originX = this.rect.x + this.rect.width / 2 - x;
      const originY = this.rect.y + this.rect.height / 2 - y;
      card.style.transformOrigin = Math.max(0, Math.min(width, originX)) + 'px '
        + Math.max(0, Math.min(height, originY)) + 'px';
    }
  };

  showResult(presentation: ResultPresentation): void {
    const card = this.resultCard;
    if (!card) return;
    this.finishCardExit();
    this.setToolbarHidden(true);
    const pointer = this.selectionSurface.classList.contains('pointer');
    this.selectionSurface.classList.add('has-result');
    this.selectionSurface.classList.toggle('has-warning', presentation.isWarning);
    this.selection?.setAttribute('aria-hidden', 'true');
    renderResult(card, presentation, this.i18n.t, this.close);
    card.hidden = false;
    this.initialHeight = card.offsetHeight;
    this.placeCard();
    const target = pointer || card.scrollHeight > card.clientHeight
      ? card : card.querySelector<HTMLButtonElement>('[data-action="dismiss"]') ?? card;
    target.focus({ preventScroll: true });
  }

  setInstruction(title: string, subtitle: string): void {
    const instruction = this.root?.querySelector('.instruction');
    if (!instruction) return;
    instruction.querySelector('strong')!.textContent = title;
    instruction.querySelector('span')!.textContent = subtitle;
    instruction.classList.toggle('compact', subtitle === this.i18n.t('cancelHint'));
  }

  showCopied(passwordOnly: boolean, closing: boolean): void {
    const action = passwordOnly ? 'copy-password' : 'copy';
    const button = this.resultCard?.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    this.showToast(this.i18n.t('copiedToast'), Boolean(button));
    if (!button) return;
    const original = [...button.childNodes];
    button.style.minWidth = button.offsetWidth + 'px';
    button.replaceChildren(createIcon('check'));
    if (closing) return;
    if (!passwordOnly) {
      const label = document.createElement('span');
      label.textContent = this.i18n.t('copiedLabel');
      button.append(label);
    }
    button.classList.add('copied');
    const check = button.querySelector('svg');
    if (check) reveal(check);
    this.restoreCopy = () => {
      button.replaceChildren(...original);
      button.classList.remove('copied');
      button.style.removeProperty('min-width');
    };
  }

  showToast(message: string, announceOnly = false): void {
    if (!this.toast) return;
    this.clearFeedback();
    this.toast.textContent = message;
    this.toast.classList.toggle('visible', !announceOnly);
    if (!announceOnly) reveal(this.toast);
    this.toastTimer = window.setTimeout(() => this.clearFeedback(), 1800);
  }

  private clearFeedback(): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.restoreCopy?.();
    this.restoreCopy = null;
    if (this.toast) {
      this.toast.textContent = '';
      this.toast.classList.remove('visible');
    }
  }

  enableKeyboardSelection(): void {
    const button = this.root?.querySelector<HTMLButtonElement>('[data-action="keyboard"]');
    if (button) button.disabled = false;
  }

  setKeyboardSelectionActionVisible(visible: boolean): void {
    const button = this.root?.querySelector<HTMLButtonElement>('[data-action="keyboard"]');
    if (button) button.hidden = !visible;
  }

  focusSelectionSurface(): void {
    this.selectionSurface.focus({ preventScroll: true });
  }

  private cancelAnnouncement(): void {
    if (this.announcementTimer !== null) window.clearTimeout(this.announcementTimer);
    this.announcementTimer = null;
  }

  announceSelection(rect: SelectionRect): void {
    this.selectionSurface.dataset.input = 'keyboard';
    this.cancelAnnouncement();
    this.announcementTimer = window.setTimeout(() => {
      const liveRegion = this.root?.querySelector<HTMLElement>('.selection-live');
      if (!liveRegion) return;
      liveRegion.textContent = this.i18n.t('selectionAnnouncement', [
        String(Math.round(rect.x)), String(Math.round(rect.y)),
        String(Math.round(rect.width)), String(Math.round(rect.height)),
      ]);
    }, 160);
  }

  setBusy(busy: boolean): void {
    if (busy) {
      this.cancelAnnouncement();
      this.setToolbarHidden(true);
    }
    const live = this.root?.querySelector('.selection-live');
    if (live) live.textContent = busy ? this.i18n.t('scanningTitle') + ' ' + this.i18n.t('localProcessingHint') : '';
    this.selectionSurface.classList.toggle('is-busy', busy);
    this.resultCard?.setAttribute('aria-busy', String(busy));
  }

  copyFallback(value: string): boolean {
    if (!this.root) return false;
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.className = 'copy-fallback';
    this.root.append(textarea);
    const focus = this.root.activeElement;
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

  unmount(dismiss = false): void {
    this.finishDismissal();
    this.finishCardExit();
    if (dismiss && this.host) this.dismissal = fadeOut(this.selectionSurface);
    if (this.dismissal && this.host) {
      this.host.inert = true;
      this.dismissal.onfinish = this.finishDismissal;
      this.dismissal.oncancel = this.finishDismissal;
      document.addEventListener('visibilitychange', this.finishDismissal, { once: true });
    } else {
      this.host?.remove();
      this.host = null;
    }
    this.restoreCopy = null;
    this.clearFeedback();
    this.cancelAnnouncement();
    this.resize?.disconnect();
    this.resize = null;
    window.removeEventListener('resize', this.alignViewport);
    this.rect = null;
    this.close = () => {};
    this.toolbar = null;
    this.root = null;
    this.screenshot = null;
    this.selection = null;
    this.resultCard = null;
    this.toast = null;
    this.returnFocus?.focus({ preventScroll: true });
    this.returnFocus = null;
  }

  private readonly finishDismissal = (): void => {
    if (!this.dismissal) return;
    document.removeEventListener('visibilitychange', this.finishDismissal);
    this.dismissal.onfinish = this.dismissal.oncancel = null;
    this.dismissal.cancel();
    this.dismissal = undefined;
    this.host?.remove();
    this.host = null;
  };

  private installStyles(): void {
    if (!this.root) return;
    try {
      if (sharedStyleSheet === undefined) {
        sharedStyleSheet = new CSSStyleSheet();
        sharedStyleSheet.replaceSync(SNIPPER_STYLES);
      }
      if (!sharedStyleSheet) throw new Error('Constructed stylesheets are unavailable.');
      this.root.adoptedStyleSheets = [sharedStyleSheet];
    } catch {
      sharedStyleSheet = null;
      const style = document.createElement('style');
      style.textContent = SNIPPER_STYLES;
      this.root.append(style);
    }
  }

  private createLayout(): DocumentFragment {
    sharedLayoutTemplate ??= document.createElement('template');
    if (!sharedLayoutTemplate.innerHTML) sharedLayoutTemplate.innerHTML = `
      <main class="qr-snip-app preparing" role="application" tabindex="-1">
        <img class="snapshot" alt="" draggable="false">
        <div class="scrim">
          <div class="selection" role="region" aria-hidden="true">
            <span class="corner tl"></span><span class="corner tr"></span>
            <span class="corner bl"></span><span class="corner br"></span>
          </div>
        </div>
        <header class="top-bar">
          <span class="instruction" aria-live="polite">
            <strong></strong><span></span>
          </span>
          <span data-component="keyboard"></span>
          <span data-component="close"></span>
        </header>
        <div class="selection-live visually-hidden" aria-live="polite" aria-atomic="true"></div>
        <section class="result-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="qr-result-title" hidden></section>
        <div class="toast" role="status" aria-live="polite"></div>
      </main>`;
    const fragment = sharedLayoutTemplate.content.cloneNode(true) as DocumentFragment;
    const t = this.i18n.t;
    const app = fragment.querySelector<HTMLElement>('.qr-snip-app')!;
    app.dir = this.i18n.direction;
    app.setAttribute('aria-label', t('applicationLabel'));
    fragment.querySelector<HTMLElement>('.selection')!.setAttribute('aria-label', t('selectionLabel'));
    const keyboardButton = createIconButton(t('keyboardSelectionAction'), 'keyboard', 'keyboard');
    keyboardButton.className = 'keyboard-action';
    keyboardButton.setAttribute('aria-keyshortcuts', 'K');
    const shortcut = document.createElement('kbd');
    shortcut.className = 'keyboard-shortcut';
    shortcut.setAttribute('aria-hidden', 'true');
    shortcut.textContent = t('keyboardSelectionShortcut');
    keyboardButton.append(shortcut);
    keyboardButton.disabled = true;
    fragment.querySelector('[data-component="keyboard"]')?.replaceWith(keyboardButton);
    const close = createIconButton(t('cancelSnipLabel'), 'close', 'close');
    close.setAttribute('aria-keyshortcuts', 'Escape');
    close.title = t('cancelHint');
    fragment.querySelector('[data-component="close"]')?.replaceWith(close);
    return fragment;
  }

  private canScroll(target: EventTarget | null): boolean {
    if (!(target instanceof Element) || !this.resultCard?.contains(target)) return false;
    const value = target.closest('.result-value');
    return Boolean(value && value.scrollHeight > value.clientHeight)
      || this.resultCard.scrollHeight > this.resultCard.clientHeight;
  }

  private readonly onWheel = (event: WheelEvent): void => {
    if (event.ctrlKey) return;
    event.stopPropagation();
    if (!this.canScroll(event.target)) event.preventDefault();
  };

  private readonly onSurfaceKey = (event: KeyboardEvent): void => {
    if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === ' ' && event.target instanceof Element && event.target.closest('button, summary')) return;
      event.stopPropagation();
      if (!this.canScroll(event.target)) event.preventDefault();
      return;
    }
    if (event.key !== 'Tab' || !this.resultCard) return;
    const surface = this.resultCard.hidden || this.resultCard.inert ? this.selectionSurface : this.resultCard;
    const controls = [...surface.querySelectorAll<HTMLElement>('button:not(:disabled), summary, [tabindex="0"]')]
      .filter((item) => !item.closest('[inert]') && item.getClientRects().length > 0);
    if (controls.length === 0) {
      event.preventDefault();
      return;
    }
    const first = controls[0]!;
    const last = controls[controls.length - 1]!;
    const active = this.root?.activeElement;
    if (event.shiftKey && (active === first || active === surface)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };
}
