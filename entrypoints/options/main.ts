import { createI18n, type MessageKey } from '../../src/core/i18n';
import { ACCENTS, DEFAULT_SETTINGS, THEMES, migrateSettings, type Settings } from '../../src/core/settings';
import { loadSettings, saveSettings } from '../../src/application/settings-store';
import { createIcon } from '../../src/ui/components';
import { themeStyles } from '../../src/ui/theme-tokens';
import { reveal, trackInput } from '../../src/ui/motion';
import { createPreview } from './preview';
import './style.css';

const { t, direction } = createI18n(browser.i18n);
const page = document.documentElement;
page.lang = browser.i18n.getUILanguage();
page.dir = direction;
document.title = t('optionsTitle') + ' · ' + t('extensionName');
const styles = document.createElement('style');
styles.textContent = themeStyles(':root');
document.head.append(styles);
trackInput(page);
document.querySelectorAll<HTMLElement>('[data-text]').forEach((node) => {
  node.textContent = t(node.dataset.text as MessageKey);
});
document.querySelector('#privacy')!.prepend(createIcon('shield'));
document.querySelector('#logo')!.append(createIcon('refresh'));
document.querySelector('summary')!.append(createIcon('down'));
const form = document.querySelector('form')!;
const heading = document.querySelector<HTMLElement>('.heading')!;
const intro = document.querySelector<HTMLElement>('#intro')!;
const advanced = document.querySelector('details')!;
advanced.addEventListener('toggle', () => {
  if (advanced.open) reveal(advanced.querySelector<HTMLElement>('.advanced-body')!);
});
const status = document.querySelector<HTMLElement>('[role=status]')!;
const preview = createPreview(document.querySelector('#sample')!, t);
const themeKeys = { system: 'themeSystemOption', light: 'themeLightOption', dark: 'themeDarkOption' } as const;
for (const theme of THEMES) createRadio('theme', theme, t(themeKeys[theme]));
for (const accent of ACCENTS) createRadio('accent', accent, t(accent));

function createRadio(name: 'theme' | 'accent', value: string, text: string) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.setAttribute('aria-label', text);
  const face = document.createElement('span');
  if (name === 'accent') {
    face.dataset.accent = value;
    face.append(createIcon('check'));
    label.title = text;
  } else face.textContent = text;
  label.append(input, face);
  form.querySelector('.' + name + 's')!.append(label);
}

function render(settings: Settings) {
  page.dataset.theme = settings.theme;
  page.dataset.accent = settings.accent;
  for (const input of form.querySelectorAll('input')) {
    const value = settings[input.name as keyof Settings];
    input.checked = input.type === 'radio' ? value === input.value : value === true;
  }
  form.querySelector<HTMLSelectElement>('[name="afterCopy"]')!.value = settings.afterCopy;
  form.querySelector<HTMLSelectElement>('[name="afterOpen"]')!.value = settings.afterOpen;
  preview(settings);
}

let pending = Promise.resolve();
let revision = 0;
let savedTimer: number | undefined;
function notify(message: MessageKey) {
  window.clearTimeout(savedTimer);
  status.textContent = t(message);
  status.classList.toggle('error', message === 'saveFailed');
  if (message !== 'saveFailed') {
    savedTimer = window.setTimeout(() => { status.textContent = ''; }, 2200);
  }
}

function update(settings: Settings, message: MessageKey) {
  render(settings);
  const current = ++revision;
  pending = pending.then(() => saveSettings(browser.storage.local, settings))
    .then(() => { if (current === revision) notify(message); })
    .catch(() => { if (current === revision) notify('saveFailed'); });
}

async function initialize() {
  form.inert = true;
  try {
    render(await loadSettings(browser.storage.local));
  } catch {
    render(DEFAULT_SETTINGS);
    notify('saveFailed');
  }
  form.addEventListener('change', () => {
    const values = new FormData(form);
    update(migrateSettings({
      ...Object.fromEntries(values),
      version: DEFAULT_SETTINGS.version,
      showDetails: values.has('showDetails'),
      confirmOpen: values.has('confirmOpen'),
      decoderDiagnostics: values.has('decoderDiagnostics'),
    }), 'settingsSavedStatus');
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    update(DEFAULT_SETTINGS, 'settingsResetStatus');
  });
  form.inert = false;
  const shortcuts = await browser.commands.getAll().catch(() => []);
  const shortcut = shortcuts.find(({ name }) => name === '_execute_action')?.shortcut;
  for (const keys of document.querySelectorAll('.keys')) {
    if (!shortcut) keys.textContent = t('unassigned');
    for (const key of shortcut?.split('+') ?? []) {
      const cap = document.createElement('kbd');
      cap.textContent = key;
      keys.append(cap);
    }
  }
}

if (new URLSearchParams(location.search).get('onboarding') === '1') {
  intro.hidden = false;
  heading.hidden = form.hidden = true;
  const keys = document.createElement('span');
  keys.className = 'keys';
  intro.querySelector('p')!.after(keys);
  for (const part of ['Activate', 'Preview', 'Privacy', 'Restricted'] as const) {
    const item = document.createElement('div');
    const title = document.createElement('strong');
    const copy = document.createElement('p');
    title.textContent = t(`onboarding${part}Title`);
    copy.textContent = t(`onboarding${part}Description`);
    item.append(title, copy);
    intro.querySelector('.education')!.append(item);
  }
  intro.querySelector('button')!.onclick = () => {
    intro.hidden = true;
    heading.hidden = form.hidden = false;
    reveal(form);
    history.replaceState(null, '', location.pathname);
    heading.querySelector('h1')!.focus();
  };
}
void initialize();
