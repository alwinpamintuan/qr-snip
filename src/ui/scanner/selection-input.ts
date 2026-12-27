import {
  adjustSelection, centeredSelection, fitSelection, toPixelCrop,
  KEYBOARD_SELECTION_FAST_STEP, KEYBOARD_SELECTION_STEP, type PixelCrop, type SelectionRect,
} from '../../core/selection';
import type { MessageKey, Translator } from '../../core/i18n';
import { bindSelectionGesture } from './selection-gesture';
import { setToolbarHidden, type Overlay } from './overlay';

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

export class SelectionInput {
  private readonly cancelDrag: () => void;
  private keyboardMode = false;
  private status: 'preparing' | 'enabled' | 'paused' = 'preparing';
  private announcement?: number;
  private rect: SelectionRect | null = null;

  constructor(
    private readonly ui: Overlay,
    private readonly t: Translator,
    private readonly onSelect: (crop: PixelCrop) => void,
    onDrag: () => void,
    signal: AbortSignal,
  ) {
    this.cancelDrag = bindSelectionGesture(ui.surface, signal, {
      onStart: () => {
        if (this.status !== 'enabled') return false;
        onDrag();
        this.keyboardMode = false;
        this.clearAnnouncement();
        ui.keyboard.hidden = false;
        ui.surface.classList.add('pointer');
        setToolbarHidden(ui, true);
        return true;
      },
      onChange: rect => this.draw(rect),
      onComplete: rect => this.complete(rect),
      onInvalid: () => {
        this.begin(false);
        this.instruct('selectionTooSmallToast', 'cancelHint');
      },
    });
    ui.keyboard.addEventListener('click', this.switchToKeyboard, { signal });
    window.addEventListener('keydown', this.onKeyDown, { signal, capture: true });
    window.addEventListener('resize', () => {
      if (this.status === 'enabled' && this.keyboardMode && this.rect) this.draw(fitSelection(this.rect, viewport()));
    }, { signal });
    signal.addEventListener('abort', () => this.pause(), { once: true });
  }

  get selection(): SelectionRect | null {
    return this.rect;
  }

  begin(retry: boolean): void {
    const previous = retry ? this.rect : null;
    const { keyboard, surface, selection } = this.ui;
    this.status = 'enabled';
    this.rect = null;
    this.cancelDrag();
    this.clearAnnouncement();
    surface.classList.remove('pointer', 'toolbar-below');
    selection.classList.remove('visible');
    selection.setAttribute('aria-hidden', 'true');
    setToolbarHidden(this.ui, false);
    keyboard.disabled = false;
    keyboard.hidden = this.keyboardMode;
    if (this.keyboardMode) {
      this.instruct(retry ? 'retryHint' : 'keyboardSelectionStarted', 'keyboardSelectionHint');
      const bounds = viewport();
      this.draw(previous ? fitSelection(previous, bounds) : centeredSelection(bounds));
    } else if (retry) {
      this.instruct('retryHint', 'retryGuidance');
    } else {
      this.instruct('dragInstruction', 'cancelHint');
    }
    surface.focus({ preventScroll: true });
  }

  pause(): void {
    this.status = 'paused';
    this.cancelDrag();
    this.clearAnnouncement();
    setToolbarHidden(this.ui, true);
  }

  private readonly switchToKeyboard = (): void => {
    if (this.status === 'paused' || this.keyboardMode) return;
    this.keyboardMode = true;
    if (this.status === 'enabled') this.begin(false);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.status === 'paused') return;
    if (event.key.toLowerCase() === 'k' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.switchToKeyboard();
    } else {
      if (this.status !== 'enabled' || !this.keyboardMode || !this.rect) return;
      if (event.key === 'Enter') {
        if (this.ui.root.activeElement instanceof HTMLButtonElement) return;
        this.complete(this.rect);
      } else {
        const direction = directionForKey(event.key);
        if (!direction) return;
        const step = event.altKey ? KEYBOARD_SELECTION_FAST_STEP : KEYBOARD_SELECTION_STEP;
        this.draw(adjustSelection(this.rect, {
          axis: direction.axis, delta: direction.sign * step, resize: event.shiftKey,
        }, viewport()));
      }
    }
    event.preventDefault();
    event.stopPropagation();
  };

  private complete(rect: SelectionRect): void {
    const { naturalWidth: width, naturalHeight: height } = this.ui.snapshot;
    this.onSelect(toPixelCrop(rect, viewport(), { width, height }));
  }

  private draw(rect: SelectionRect): void {
    const { selection, surface } = this.ui;
    this.rect = rect;
    Object.assign(selection.style, {
      left: rect.x + 'px', top: rect.y + 'px', width: rect.width + 'px', height: rect.height + 'px',
    });
    if (this.keyboardMode) {
      this.announce(rect);
      surface.classList.toggle('toolbar-below', rect.y < 108 && rect.y + rect.height < innerHeight - 96);
    }
    selection.classList.add('visible');
    selection.setAttribute('aria-hidden', 'false');
  }

  private instruct(title: MessageKey, subtitle: MessageKey): void {
    const { instruction } = this.ui;
    instruction.querySelector('strong')!.textContent = this.t(title);
    instruction.querySelector('span')!.textContent = this.t(subtitle);
    instruction.classList.toggle('compact', subtitle === 'cancelHint');
  }

  private clearAnnouncement(): void {
    window.clearTimeout(this.announcement);
    this.ui.live.textContent = '';
  }

  private announce(rect: SelectionRect): void {
    this.ui.surface.dataset.input = 'keyboard';
    window.clearTimeout(this.announcement);
    this.announcement = window.setTimeout(() => {
      this.ui.live.textContent = this.t('selectionAnnouncement',
        [rect.x, rect.y, rect.width, rect.height].map(n => String(Math.round(n))));
    }, 160);
  }
}

function directionForKey(key: string): Readonly<{ axis: 'x' | 'y'; sign: -1 | 1 }> | undefined {
  switch (key) {
    case 'ArrowLeft': return { axis: 'x', sign: -1 };
    case 'ArrowRight': return { axis: 'x', sign: 1 };
    case 'ArrowUp': return { axis: 'y', sign: -1 };
    case 'ArrowDown': return { axis: 'y', sign: 1 };
    default: return undefined;
  }
}
