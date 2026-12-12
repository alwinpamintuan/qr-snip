import { renderResult } from '../../src/ui/result-card';
import { ResultPresenter } from '../../src/application/result-presenter';
import { SNIPPER_STYLES } from '../../src/ui/snipper-styles';
import type { Settings } from '../../src/core/settings';
import type { Translator } from '../../src/i18n/messages';

// A non-interactive copy of the actual renderer, isolated from settings page styles.
export function createPreview(host: HTMLElement, t: Translator) {
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = SNIPPER_STYLES + `
    .qr-snip-app {
      position: absolute; width: max-content; inset: 50% auto auto 50%; transform: translate(-50%, -50%) scale(var(--scale));
      display: flex; align-items: center; gap: 26px; overflow: visible;
    }
    .result-card, .selection { position: relative; flex: none; }
    .result-card { width: var(--result-width); max-height: none; }
    .selection { width: 145px; height: 145px; background: center / cover url(/preview-qr.png); }
  `;
  const frame = document.createElement('div');
  frame.className = 'qr-snip-app has-result';
  frame.innerHTML = `<div class="selection visible">
    <span class="corner tl"></span><span class="corner tr"></span>
    <span class="corner bl"></span><span class="corner br"></span>
  </div>`;
  const card = document.createElement('section');
  card.className = 'result-card';
  frame.append(card);
  root.append(style, frame);
  const resize = new ResizeObserver(() => {
    frame.style.setProperty('--scale', String(Math.min(host.clientWidth / (frame.scrollWidth + 72), host.clientHeight / (card.offsetHeight + 50))));
  });
  resize.observe(host);
  resize.observe(card);
  const noop = () => {};
  const actions = { scan: noop, copy: noop, open: noop, close: noop };
  const url = 'https://example.com/qr-snip';
  let expanded: boolean | undefined;
  return (settings: Settings) => {
    host.dataset.theme = settings.theme;
    host.dataset.accent = settings.accent;
    if (expanded === settings.showDetails) return;
    expanded = settings.showDetails;
    const presenter = new ResultPresenter(t, settings, actions);
    renderResult(card, presenter.present({ kind: 'url', value: url, openUrl: url }), t, noop);
  };
}
