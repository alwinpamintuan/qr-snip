import { toPixelCrop, type PixelCrop, type SelectionRect } from '../../core/selection';
import type { MessageKey, Translator } from '../../i18n/messages';
import { KeyboardSelection } from './keyboard-selection';
import { SelectionGesture } from './selection-gesture';
import { setToolbarHidden, type Overlay } from './overlay';

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

export class SelectionInput {
  private readonly pointer: SelectionGesture;
  private readonly keyboard: KeyboardSelection;
  private keyboardMode = false;
  private status: 'preparing' | 'enabled' | 'paused' = 'preparing';
  private announcement?: number;
  private rect: SelectionRect | null = null;

  constructor(
    private readonly ui: Overlay,
    private readonly t: Translator,
    onSelect: (crop: PixelCrop) => void,
    onDrag: () => void,
    signal: AbortSignal,
  ) {
    const complete = (rect: SelectionRect) => {
      const { naturalWidth: width, naturalHeight: height } = ui.snapshot;
      onSelect(toPixelCrop(rect, viewport(), { width, height }));
    };
    this.pointer = new SelectionGesture(ui.surface, {
      onStart: () => {
        onDrag();
        this.keyboardMode = false;
        this.keyboard.cancel();
        this.clearAnnouncement();
        ui.keyboard.hidden = false;
        ui.surface.classList.add('pointer');
        setToolbarHidden(ui, true);
      },
      onChange: rect => this.draw(rect),
      onComplete: complete,
      onInvalid: () => {
        this.begin(false);
        this.instruct('selectionTooSmallToast', 'cancelHint');
      },
    });
    this.keyboard = new KeyboardSelection({
      onChange: rect => {
        this.draw(rect);
        this.announce(rect);
      },
      onComplete: complete,
    });
    ui.keyboard.addEventListener('click', this.switchToKeyboard, { signal });
    window.addEventListener('keydown', this.onKeyDown, { signal, capture: true });
    window.addEventListener('resize', () => this.keyboard.fit(viewport()), { signal });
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
    this.pointer.cancel();
    this.pointer.attach();
    this.clearAnnouncement();
    surface.classList.remove('pointer', 'toolbar-below');
    selection.classList.remove('visible');
    selection.setAttribute('aria-hidden', 'true');
    setToolbarHidden(this.ui, false);
    keyboard.disabled = false;
    keyboard.hidden = this.keyboardMode;
    if (this.keyboardMode) {
      this.instruct(retry ? 'retryHint' : 'keyboardSelectionStarted', 'keyboardSelectionHint');
      this.keyboard.start(viewport(), previous ?? undefined);
    } else if (retry) {
      this.instruct('retryHint', 'retryGuidance');
    } else {
      this.instruct('dragInstruction', 'cancelHint');
    }
    surface.focus({ preventScroll: true });
  }

  pause(): void {
    this.status = 'paused';
    this.pointer.detach();
    this.keyboard.cancel();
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
      if (this.status !== 'enabled' || !this.keyboardMode) return;
      if (event.key === 'Enter' && this.ui.root.activeElement instanceof HTMLButtonElement) return;
      if (!this.keyboard.handleKeyDown(event, viewport())) return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  private draw(rect: SelectionRect): void {
    const { selection, surface } = this.ui;
    this.rect = rect;
    Object.assign(selection.style, {
      left: rect.x + 'px', top: rect.y + 'px', width: rect.width + 'px', height: rect.height + 'px',
    });
    if (this.keyboardMode) {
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
