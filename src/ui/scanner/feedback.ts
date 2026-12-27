import type { Translator } from '../../core/i18n';
import { createIcon } from '../components';
import { reveal } from '../motion';

export class Feedback {
  private toastTimer: number | null = null;
  private restoreCopy: (() => void) | null = null;

  constructor(
    private readonly card: HTMLElement,
    private readonly toast: HTMLElement,
    private readonly t: Translator,
  ) {}

  showCopied(passwordOnly: boolean, closing: boolean): void {
    const action = passwordOnly ? 'copy-password' : 'copy';
    const button = this.card.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    this.showToast(this.t('copiedToast'), Boolean(button));
    if (!button) return;
    const original = [...button.childNodes];
    button.style.minWidth = button.offsetWidth + 'px';
    button.replaceChildren(createIcon('check'));
    if (closing) return;
    if (!passwordOnly) {
      const label = document.createElement('span');
      label.textContent = this.t('copiedLabel');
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
    this.clear();
    this.toast.textContent = message;
    this.toast.classList.toggle('visible', !announceOnly);
    if (!announceOnly) reveal(this.toast);
    this.toastTimer = window.setTimeout(() => this.clear(), 1800);
  }

  clear(): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.restoreCopy?.();
    this.restoreCopy = null;
    this.toast.textContent = '';
    this.toast.classList.remove('visible');
  }
}
