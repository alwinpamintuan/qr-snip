import { createI18n } from '../../src/i18n/messages';
import { ResultPresenter } from '../../src/application/result-presenter';
import { renderResult } from '../../src/ui/result-card';
import { SNIPPER_STYLES } from '../../src/ui/snipper-styles';
import { GALLERY_STYLES } from '../../src/ui/gallery-styles';
import { themeStyles } from '../../src/ui/theme-tokens';

const { t, direction } = createI18n(browser.i18n);
const query = new URLSearchParams(location.search);
const page = document.documentElement;
page.lang = browser.i18n.getUILanguage();
page.dir = query.get('dir') === 'rtl' ? 'rtl' : direction;
page.dataset.theme = query.get('theme') === 'dark' ? 'dark' : 'light';
page.dataset.viewport = query.get('viewport') ?? '';
document.title = t('galleryTitle');
const sheet = document.createElement('style');
sheet.textContent = themeStyles(':root') + GALLERY_STYLES;
document.head.append(sheet);
document.querySelector('h1')!.textContent = t('galleryHero');
document.querySelector('p')!.textContent = t('galleryDescription');

const noop = () => {};
const actions = { scan: noop, copy: noop, open: noop, close: noop };
const normal = 'https://example.com/qr-snip';
const warning = 'http://192.168.1.4:8080/path';

// Separate roots scope production CSS, disclosure IDs and ARIA relationships.
for (const url of [normal, warning]) {
  for (const expanded of [false, true]) {
    const host = document.createElement('section');
    host.dataset.theme = page.dataset.theme;
    host.dataset.contrast = query.get('contrast') ?? '';
    host.dataset.scale = query.get('scale') ?? '';
    host.inert = true;
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = SNIPPER_STYLES + `
      .qr-snip-app { position: relative; overflow: visible; }
      .result-card { position: relative; width: 100%; max-height: none; }
      :host([data-contrast="more"]) .result-card { border: 2px solid; background: var(--qr-surface); }
      :host([data-scale="2"]) :is(.qr-snip-app, button, h1, .result-value, .security-review, .disclaimer, dt) {
        font-size: 28px;
      }
    `;
    const presenter = new ResultPresenter(t, { showDetails: expanded, confirmOpen: false }, actions);
    const result = presenter.present({ kind: 'url', value: url, openUrl: url });
    const frame = document.createElement('div');
    frame.className = 'qr-snip-app has-result';
    frame.classList.toggle('has-warning', result.isWarning);
    frame.dir = page.dir;
    const card = document.createElement('section');
    card.className = 'result-card';
    renderResult(card, result, t, noop);
    frame.append(card);
    root.append(style, frame);
    document.querySelector('main')!.append(host);
  }
}
