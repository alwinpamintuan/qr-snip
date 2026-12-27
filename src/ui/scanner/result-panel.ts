import type { ResultPresentation } from '../../application/result-presentation';
import type { SelectionRect } from '../../core/selection';
import type { Translator } from '../../i18n/messages';
import { fadeOut } from '../motion';
import { placeResult } from './placement';
import { renderResult } from '../result-card';
import type { Overlay } from './overlay';

export class ResultPanel {
  private initialHeight = 0;
  private anchor: SelectionRect | null = null;
  private exit: Animation | undefined;

  constructor(
    private readonly ui: Overlay,
    private readonly t: Translator,
    private readonly close: () => void,
    signal: AbortSignal,
  ) {
    const observer = new ResizeObserver(this.place);
    observer.observe(ui.card);
    signal.addEventListener('abort', () => {
      observer.disconnect();
      this.finishExit();
    }, { once: true });
  }

  show(result: ResultPresentation, anchor: SelectionRect | null): void {
    this.finishExit();
    this.anchor = anchor;
    const { card, surface, selection } = this.ui;
    surface.classList.add('has-result');
    surface.classList.toggle('has-warning', result.isWarning);
    selection.setAttribute('aria-hidden', 'true');
    renderResult(card, result, this.t, this.close);
    card.hidden = false;
    this.initialHeight = card.offsetHeight;
    this.place();
    const target = surface.classList.contains('pointer') || card.scrollHeight > card.clientHeight
      ? card : card.querySelector<HTMLButtonElement>('[data-action="dismiss"]') ?? card;
    target.focus({ preventScroll: true });
  }

  hide(): void {
    const { card, surface } = this.ui;
    surface.classList.remove('has-result', 'has-warning');
    if (card.hidden || this.exit) return;
    card.inert = true;
    this.exit = fadeOut(card);
    if (this.exit) this.exit.onfinish = () => this.finishExit();
    else this.finishExit();
  }

  finishExit(): void {
    this.exit?.cancel();
    this.exit = undefined;
    const { card } = this.ui;
    if (!card.inert) return;
    card.hidden = true;
    card.inert = false;
    card.replaceChildren();
  }

  readonly place = (): void => {
    const { card, surface } = this.ui;
    if (card.hidden || card.inert) return;
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const { x, y } = placeResult(this.anchor, { width, height },
      { width: surface.clientWidth, height: surface.clientHeight }, this.initialHeight);
    card.style.left = Math.round(x) + 'px';
    card.style.top = Math.round(y) + 'px';
    if (this.anchor) {
      const originX = this.anchor.x + this.anchor.width / 2 - x;
      const originY = this.anchor.y + this.anchor.height / 2 - y;
      card.style.transformOrigin = Math.max(0, Math.min(width, originX)) + 'px '
        + Math.max(0, Math.min(height, originY)) + 'px';
    }
  };
}
