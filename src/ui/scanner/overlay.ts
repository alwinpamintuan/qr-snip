import type { Settings } from '../../core/settings';
import type { I18n } from '../../core/i18n';
import { createIconButton } from '../components';
import { SNIPPER_STYLES } from '../snipper-styles';
import { trackInput } from '../motion';

let sharedStyleSheet: CSSStyleSheet | null | undefined;
let sharedLayoutTemplate: HTMLTemplateElement | undefined;

export type Overlay = ReturnType<typeof createOverlay>;

export function createOverlay(id: string, mode: ShadowRootMode, settings: Settings, i18n: I18n) {
  const host = document.createElement('div');
  host.id = 'qr-snip-' + id;
  Object.assign(host.style, {
    position: 'fixed', inset: '0', zIndex: '2147483647', display: 'block', overflow: 'clip',
  });
  host.dataset.theme = settings.theme;
  host.dataset.accent = settings.accent;
  const root = host.attachShadow({ mode });
  installStyles(root);
  root.append(createLayout(i18n));
  const surface = root.querySelector<HTMLElement>('.qr-snip-app')!;
  trackInput(surface);
  return {
    host, root, surface,
    snapshot: root.querySelector<HTMLImageElement>('.snapshot')!,
    selection: root.querySelector<HTMLElement>('.selection')!,
    live: root.querySelector<HTMLElement>('.selection-live')!,
    toolbar: root.querySelector<HTMLElement>('.top-bar')!,
    keyboard: root.querySelector<HTMLButtonElement>('[data-action="keyboard"]')!,
    close: root.querySelector<HTMLButtonElement>('[data-action="close"]')!,
    instruction: root.querySelector<HTMLElement>('.instruction')!,
    card: root.querySelector<HTMLElement>('.result-card')!,
    toast: root.querySelector<HTMLElement>('.toast')!,
  };
}

export function setToolbarHidden({ toolbar }: Overlay, hidden: boolean): void {
  toolbar.inert = hidden;
  toolbar.setAttribute('aria-hidden', String(hidden));
}

function installStyles(root: ShadowRoot): void {
  try {
    if (sharedStyleSheet === undefined) {
      sharedStyleSheet = new CSSStyleSheet();
      sharedStyleSheet.replaceSync(SNIPPER_STYLES);
    }
    if (!sharedStyleSheet) throw new Error('Constructed stylesheets are unavailable.');
    root.adoptedStyleSheets = [sharedStyleSheet];
  } catch {
    sharedStyleSheet = null;
    const style = document.createElement('style');
    style.textContent = SNIPPER_STYLES;
    root.append(style);
  }
}

function createLayout(i18n: I18n): DocumentFragment {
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
  const t = i18n.t;
  const app = fragment.querySelector<HTMLElement>('.qr-snip-app')!;
  app.dir = i18n.direction;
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

export function containFocusAndScroll({ surface, card, root }: Overlay, signal: AbortSignal): void {
  surface.addEventListener('keydown', onSurfaceKey, { signal });
  surface.addEventListener('wheel', onWheel, { passive: false, signal });

  function canScroll(target: EventTarget | null): boolean {
    if (!(target instanceof Element) || !card.contains(target)) return false;
    const value = target.closest('.result-value');
    return Boolean(value && value.scrollHeight > value.clientHeight)
      || card.scrollHeight > card.clientHeight;
  }

  function onWheel(event: WheelEvent): void {
    if (event.ctrlKey) return;
    event.stopPropagation();
    if (!canScroll(event.target)) event.preventDefault();
  }

  function onSurfaceKey(event: KeyboardEvent): void {
    if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === ' ' && event.target instanceof Element && event.target.closest('button, summary')) return;
      event.stopPropagation();
      if (!canScroll(event.target)) event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') return;
    const container = card.hidden || card.inert ? surface : card;
    const controls = [...container.querySelectorAll<HTMLElement>('button:not(:disabled), summary, [tabindex="0"]')]
      .filter((item) => !item.closest('[inert]') && item.getClientRects().length > 0);
    if (controls.length === 0) {
      event.preventDefault();
      return;
    }
    const first = controls[0]!;
    const last = controls[controls.length - 1]!;
    const active = root.activeElement;
    if (event.shiftKey && (active === first || active === container)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
