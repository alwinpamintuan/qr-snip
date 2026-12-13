import { createActionButton, createIconButton } from './components';
import { createIcon, type IconName } from './icons';
import { resizeDisclosure, reveal } from './motion';
import type { Translator } from '../i18n/messages';

export type ResultAction = Readonly<{
  label: string;
  icon?: IconName;
  filled?: boolean;
  onSelect: () => void;
}>;

export type SecurityReviewPresentation = Readonly<{
  summary: string;
  resolvedDestination?: string;
  warnings: readonly string[];
  copyNotice?: string;
  disclaimer: string;
}>;

export type ResultPresentation = Readonly<{
  title: string;
  subtitle: string;
  value: string;
  review?: SecurityReviewPresentation;
  destination?: URL;
  expanded?: boolean;
  confirm?: boolean;
  hostname?: Readonly<{ ascii: string; unicode: string }>;
  isWarning: boolean;
  diagnostics?: Readonly<{
    summary: string;
    previewUrl?: string;
    previewAlt: string;
  }>;
  summary?: readonly SummaryFieldPresentation[];
  actions: readonly ResultAction[];
}>;

export type SummaryFieldPresentation = Readonly<{
  label: string;
  value: string;
  sensitive?: Readonly<{
    hiddenLabel: string;
    revealLabel: string;
    hideLabel: string;
    copyLabel: string;
    onCopy: () => void;
  }>;
}>;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const item = document.createElement(tag);
  item.className = className;
  if (text) item.textContent = text;
  return item;
}

export function renderResult(card: HTMLElement, result: ResultPresentation, t: Translator, close: () => void) {
  const { review, hostname, diagnostics, summary } = result;
  card.replaceChildren();
  card.classList.toggle('warning', result.isWarning);
  card.scrollTop = 0;
  const title = element('h1', 'result-title', hostname?.ascii ?? result.title);
  title.id = 'qr-result-title';
  if (hostname) title.dir = 'ltr';
  if (review) {
    const heading = element('div', 'warning-heading', result.title);
    heading.prepend(createIcon('warning'));
    card.append(heading);
    card.setAttribute('aria-describedby', 'risk-summary');
  } else {
    card.removeAttribute('aria-describedby');
    const dismiss = createIconButton(t('closeAction'), 'close', 'dismiss');
    dismiss.addEventListener('click', close);
    card.append(dismiss);
  }
  card.append(title);
  if (!hostname && result.subtitle) card.append(element('p', 'result-subtitle', result.subtitle));
  if (summary) {
    const list = element('dl', 'result-summary');
    list.append(...summary.map(createSummaryRow));
    card.append(list);
  }

  const row = element('div', 'address-row');
  const value = element('div', 'result-value', result.value);
  value.dir = hostname ? 'ltr' : 'auto';
  value.tabIndex = 0;
  row.append(value);
  if (summary) {
    const disclosure = element('details', 'raw-data');
    const label = element('summary', '', t('scannedValueLabel'));
    label.append(createIcon('down'));
    disclosure.append(label, row);
    disclosure.addEventListener('toggle', () => {
      if (disclosure.open) reveal(row);
    });
    card.append(disclosure);
  } else if (result.value) card.append(row);
  if (hostname) {
    const panel = element('div', 'review-panel');
    const details = element('div', 'security-review');
    details.id = 'qr-details';
    details.hidden = !result.expanded;
    const toggle = createActionButton(review ? result.subtitle : t('detailsAction'), 'text', () => {
      resizeDisclosure(panel, () => {
        details.hidden = !details.hidden;
        toggle.setAttribute('aria-expanded', String(!details.hidden));
      });
      if (!details.hidden) reveal(details);
    });
    toggle.append(createIcon('down'));
    toggle.setAttribute('aria-expanded', String(!details.hidden));
    toggle.setAttribute('aria-controls', details.id);
    row.append(toggle);

    if (review) {
      const message = element('p', 'warning-summary', review.summary);
      message.id = 'risk-summary';
      panel.append(message);
      if (hostname.ascii !== hostname.unicode) {
        const unicode = element('bdi', 'unicode-host', hostname.unicode);
        details.append(unicode);
      }
      if (review.resolvedDestination) {
        const resolved = element('div', 'resolved', review.resolvedDestination);
        resolved.dir = 'ltr';
        details.append(element('strong', '', t('resolvedDestinationLabel')), resolved);
      }
      const risks = element('ul', 'risk-list');
      risks.append(...review.warnings.map((message) => element('li', '', message)));
      details.append(risks, element('p', 'disclaimer', review.disclaimer));
      if (review.copyNotice) details.append(element('strong', '', review.copyNotice));
    } else {
      if (result.destination) {
        const { origin, pathname, search, hash } = result.destination;
        const fields = [
          { label: t('destinationLabel'), value: origin },
          { label: t('pathLabel'), value: pathname },
          // Keep encoded delimiters intact and separate only literal query fields.
          { label: t('queryLabel'), value: search.slice(1).split('&').join('\n') },
          { label: t('fragmentLabel'), value: hash },
        ];
        const list = element('dl', 'result-summary');
        list.append(...fields.filter((item) => item.value).map(createSummaryRow));
        details.append(list);
      }
      details.append(element('p', 'disclaimer', t('inspectHint')));
    }
    panel.append(details);
    card.append(panel);
  }
  if (diagnostics) {
    const figure = element('figure', 'decoder-diagnostics');
    if (diagnostics.previewUrl) {
      const img = element('img', 'decoder-preview');
      img.src = diagnostics.previewUrl;
      img.alt = diagnostics.previewAlt;
      figure.append(img);
    }
    figure.append(element('figcaption', 'decoder-diagnostics-summary', diagnostics.summary));
    card.append(figure);
  }
  card.append(createActions(result, t));
}

function createActions(result: ResultPresentation, t: Translator): HTMLElement {
  const { review } = result;
  const actions = element('div', 'result-actions');
  const buttons = result.actions.map((action) => {
    if (review && action.icon === 'refresh') {
      const scan = createIconButton(action.label, 'refresh', 'rescan');
      scan.title = action.label;
      scan.addEventListener('click', action.onSelect);
      return scan;
    }
    const kind = action.filled ? 'filled' : action.icon === 'copy' ? 'tonal' : 'text';
    const button = createActionButton(action.label, kind, () => {
      if (!result.confirm || action.icon !== 'open') return action.onSelect();
      const cancel = createActionButton(t('cancelAction'), 'tonal', () => {
        actions.replaceChildren(...buttons);
        button.focus();
        reveal(actions);
      });
      actions.replaceChildren(element('strong', '', t('confirmTitle')), cancel,
        createActionButton(action.label, review ? 'text' : 'filled', action.onSelect, 'open'));
      cancel.focus();
      reveal(actions);
    }, action.icon);
    if (review && action.filled) button.dataset.action = 'dismiss';
    if (action.icon === 'copy') {
      button.dataset.action = 'copy';
      button.setAttribute('aria-label', action.label);
      button.title = action.label;
    }
    return button;
  });
  actions.append(...buttons);
  if (review?.copyNotice) {
    const copy = buttons.find((button) => button.dataset.action === 'copy');
    if (copy) {
      copy.title = review.copyNotice;
      copy.setAttribute('aria-description', review.copyNotice);
    }
  }
  return actions;
}

function createSummaryRow(field: SummaryFieldPresentation): HTMLElement {
  const row = document.createElement('div');
  const label = document.createElement('dt');
  const value = document.createElement('dd');
  label.textContent = field.label;
  const { sensitive } = field;
  if (!sensitive) {
    value.textContent = field.value;
    row.append(label, value);
    return row;
  }

  value.className = 'secret-field';
  const secret = document.createElement('code');
  secret.className = 'secret-value';
  secret.textContent = '••••••••••';
  secret.setAttribute('aria-label', sensitive.hiddenLabel);

  const reveal = createSecretButton(sensitive.revealLabel, 'visibility', () => {
    const revealed = reveal.getAttribute('aria-pressed') === 'true';
    const nextRevealed = !revealed;
    secret.textContent = nextRevealed ? field.value : '••••••••••';
    secret.setAttribute('aria-label', nextRevealed ? field.value : sensitive.hiddenLabel);
    reveal.setAttribute('aria-pressed', String(nextRevealed));
    reveal.setAttribute('aria-label', nextRevealed ? sensitive.hideLabel : sensitive.revealLabel);
    reveal.title = nextRevealed ? sensitive.hideLabel : sensitive.revealLabel;
    reveal.replaceChildren(createIcon(nextRevealed ? 'visibilityOff' : 'visibility'));
  });
  reveal.setAttribute('aria-pressed', 'false');
  const copy = createSecretButton(sensitive.copyLabel, 'copy', sensitive.onCopy);
  copy.dataset.action = 'copy-password';
  value.append(secret, reveal, copy);
  row.append(label, value);
  return row;
}

function createSecretButton(label: string, icon: IconName, onSelect: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secret-action';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(createIcon(icon));
  button.addEventListener('click', onSelect);
  return button;
}
