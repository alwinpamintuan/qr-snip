import { WorkerQrDecoder, type QrDecoder } from '../core/decode';
import { interpretResult } from '../core/interpreters/registry';
import { toPixelCrop, type SelectionRect } from '../core/selection';
import { KeyboardSelection } from '../ui/keyboard-selection';
import { SelectionGesture } from '../ui/selection-gesture';
import { SnipperView } from '../ui/snipper-view';
import type { Translator } from '../i18n/messages';
import type { ResultPresentation } from '../ui/result-card';
import { ResultPresenter } from './result-presenter';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';

export class SnipperApplication {
  private gesture: SelectionGesture | null = null;
  private keyboardSelection: KeyboardSelection | null = null;
  private phase: 'idle' | 'preparing' | 'selecting' | 'decoding' | 'result' = 'idle';
  private keyboardMode = false;
  private screenshotUrl = '';
  private decodeController: AbortController | null = null;
  private opening: AbortController | null = null;
  private settings: Settings = DEFAULT_SETTINGS;

  constructor(
    private readonly view: SnipperView,
    private readonly t: Translator,
    private readonly decoder: QrDecoder = new WorkerQrDecoder(),
  ) {}

  get active(): boolean {
    return this.phase !== 'idle' || this.view.isDismissing;
  }

  start(screenshotUrl: string, settings: Settings = DEFAULT_SETTINGS): void {
    this.destroy();
    this.phase = 'preparing';
    this.screenshotUrl = screenshotUrl;
    this.settings = settings;
    this.view.mount(screenshotUrl, {
      onClose: () => this.destroy(true),
      onKeyboardSelection: () => this.beginKeyboardSelection(),
      onSnapshotReady: () => this.onSnapshotReady(),
      onSnapshotError: () => this.showDecodeFailure('image-error'),
    }, settings);
    this.gesture = new SelectionGesture(this.view.selectionSurface, {
      onStart: () => {
        this.view.beginSelection();
        this.view.setKeyboardSelectionActionVisible(true);
        this.keyboardMode = false;
        this.keyboardSelection?.cancel();
      },
      onChange: (selection) => this.view.showSelection(selection),
      onComplete: (selection) => {
        void this.scan(selection);
      },
      onInvalid: () => this.rejectSmallSelection(),
    });
    this.keyboardSelection = new KeyboardSelection({
      onChange: (selection) => {
        this.view.showSelection(selection);
        this.view.announceSelection(selection);
      },
      onComplete: (selection) => {
        void this.scan(selection);
      },
    });
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown, true);
  }

  private readonly onPageHide = () => this.destroy();

  private readonly onResize = () => {
    this.keyboardSelection?.fit({ width: window.innerWidth, height: window.innerHeight });
  };

  destroy(dismiss = false): void {
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('resize', this.onResize);
    this.phase = 'idle';
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.decodeController?.abort();
    this.decodeController = null;
    this.decoder.destroy();
    this.gesture?.detach();
    this.gesture = null;
    this.keyboardSelection?.cancel();
    this.keyboardSelection = null;
    this.keyboardMode = false;
    this.screenshotUrl = '';
    this.view.unmount(dismiss);
  }

  private onSnapshotReady(): void {
    this.phase = 'selecting';
    this.gesture?.attach();
    this.view.enableKeyboardSelection();
    if (this.keyboardMode) return this.beginKeyboardSelection();
    this.view.setInstruction(this.t('dragInstruction'), this.t('cancelHint'));
    this.view.focusSelectionSurface();
  }

  private async scan(selection: SelectionRect): Promise<void> {
    if (this.phase !== 'selecting' || !this.view.snapshotIsReady) return;
    this.phase = 'decoding';
    this.gesture?.detach();
    this.decodeController?.abort();
    const controller = new AbortController();
    this.decodeController = controller;
    this.view.setBusy(true);
    const crop = toPixelCrop(
      selection,
      { width: window.innerWidth, height: window.innerHeight },
      this.view.snapshotDimensions,
    );
    const startedAt = performance.now();
    const outcome = await this.decoder.decode(
      this.screenshotUrl,
      crop,
      controller.signal,
      { captureDiagnostics: this.settings.decoderDiagnostics },
    );
    if (controller.signal.aborted || controller !== this.decodeController) return;
    this.phase = 'result';
    this.view.setBusy(false);
    const decodedWidth = outcome.diagnostics?.width ?? crop.sw;
    const decodedHeight = outcome.diagnostics?.height ?? crop.sh;
    const diagnostics = this.settings.decoderDiagnostics ? {
      previewAlt: this.t('decoderPreviewAlt'),
      summary: this.t('decoderDiagnosticsSummary', [
        String(Math.round(performance.now() - startedAt)), String(decodedWidth), String(decodedHeight),
      ]),
      ...(outcome.diagnostics?.previewUrl ? { previewUrl: outcome.diagnostics.previewUrl } : {}),
    } : undefined;
    if (outcome.ok) {
      const presenter = new ResultPresenter(this.t, this.settings, {
        scan: () => this.reset(),
        close: () => this.destroy(true),
        copy: (value, passwordOnly) => void this.copyValue(value, passwordOnly),
        open: (url) => void this.openResult(url),
      });
      this.view.showResult({ ...presenter.present(interpretResult(outcome.value)), ...(diagnostics && { diagnostics }) });
    } else if (outcome.reason !== 'cancelled') {
      this.showDecodeFailure(outcome.reason, selection, diagnostics);
    }
  }

  private showDecodeFailure(
    reason: 'not-found' | 'image-error' | 'resource-limit',
    selection?: SelectionRect,
    diagnostics?: ResultPresentation['diagnostics'],
  ): void {
    if (reason === 'not-found' && !diagnostics) {
      this.reset(selection);
      return;
    }
    this.phase = 'result';
    this.view.showResult({
      title: this.t(reason === 'resource-limit' ? 'smallerTitle' : reason === 'image-error' ? 'captureTitle' : 'tryWiderTitle'),
      subtitle: reason === 'not-found'
        ? this.t('notFoundMessage')
        : reason === 'resource-limit'
          ? this.t('resourceLimitMessage')
          : this.t('imageErrorMessage'),
      value: reason === 'image-error' ? this.t('captureHelp') : reason === 'not-found' ? this.t('selectionHelp') : '',
      isWarning: true,
      ...(diagnostics && { diagnostics }),
      actions: [
        { label: this.t('cancelAction'), onSelect: () => this.destroy(true) },
        ...(reason === 'image-error' ? [] : [
          { label: this.t('tryAgainAction'), icon: 'refresh' as const, filled: true, onSelect: () => this.reset() },
        ]),
      ],
    });
  }

  private async openResult(url: string): Promise<void> {
    const current = this.decodeController;
    if (!current || this.opening === current) return;
    this.opening = current;
    try {
      const opened = await browser.runtime.sendMessage({ type: 'OPEN_RESULT', url });
      if (!opened) throw new Error('Open request declined');
      if (current === this.decodeController && this.settings.afterOpen === 'close') this.destroy(true);
    } catch {
      if (current === this.decodeController) this.view.showToast(this.t('openFailed'));
    } finally {
      if (this.opening === current) this.opening = null;
    }
  }

  private async copyValue(value: string, passwordOnly = false): Promise<void> {
    const current = this.decodeController;
    if (!current) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      if (current !== this.decodeController) return;
      if (!this.view.copyFallback(value)) {
        this.view.showToast(this.t('copyFailedToast'));
        return;
      }
    }
    if (current !== this.decodeController) return;
    if (this.settings.afterCopy === 'scan') {
      this.reset();
      this.view.showToast(this.t('copiedToast'));
    } else {
      this.view.showCopied(passwordOnly, this.settings.afterCopy === 'close');
      if (this.settings.afterCopy === 'close') this.destroy(true);
    }
  }

  private rejectSmallSelection(): void {
    this.reset();
    this.view.setInstruction(this.t('selectionTooSmallToast'), this.t('cancelHint'));
  }

  private reset(retry?: SelectionRect): void {
    this.decodeController?.abort();
    this.decodeController = null;
    this.phase = 'selecting';
    this.gesture?.attach();
    this.view.setBusy(false);
    if (this.keyboardMode) {
      this.beginKeyboardSelection(retry);
    } else {
      this.gesture?.cancel();
      this.view.resetSelection();
      this.view.setKeyboardSelectionActionVisible(true);
      if (retry) this.view.setInstruction(this.t('retryHint'), this.t('retryGuidance'));
      else this.view.setInstruction(this.t('dragInstruction'), this.t('cancelHint'));
      this.view.focusSelectionSurface();
    }
  }

  private beginKeyboardSelection(retry?: SelectionRect): void {
    if (this.phase !== 'selecting' || !this.view.snapshotIsReady) return;
    this.keyboardMode = true;
    this.gesture?.cancel();
    this.view.resetSelection();
    this.view.setKeyboardSelectionActionVisible(false);
    this.view.setInstruction(this.t(retry ? 'retryHint' : 'keyboardSelectionStarted'), this.t('keyboardSelectionHint'));
    this.keyboardSelection?.start({ width: window.innerWidth, height: window.innerHeight }, retry);
    this.view.focusSelectionSurface();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.destroy();
      return;
    }
    if (this.phase !== 'selecting' && this.phase !== 'preparing') return;
    if (event.key.toLowerCase() === 'k' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      if (this.phase === 'preparing') this.keyboardMode = true;
      else if (!this.keyboardMode) this.beginKeyboardSelection();
      return;
    }
    if (this.phase !== 'selecting' || (this.view.controlFocused && event.key === 'Enter')) return;
    const handled = this.keyboardSelection?.handleKeyDown(event, {
      width: window.innerWidth,
      height: window.innerHeight,
    }) ?? false;
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
}
