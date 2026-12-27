import type { CompletedDecode, DecodeOutcome, QrDecoder } from '../core/decode';
import type { PixelCrop } from '../core/selection';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import type { Translator } from '../core/i18n';
import { presentScan, type ScanAttempt } from './scan-presentation';
import type { ResultPresentation } from './result-presenter';

export interface ScannerEvents {
  onReady(): void;
  onImageError(): void;
  onSelect(crop: PixelCrop): void;
  onClose(animate: boolean): void;
}

export interface ScannerView {
  readonly isDismissing: boolean;
  mount(image: string, settings: Settings, events: ScannerEvents): void;
  unmount(animate: boolean): void;
  select(retry: boolean): void;
  showDecoding(): void;
  showResult(result: ResultPresentation): void;
  showCopied(passwordOnly: boolean, closing: boolean): void;
  showToast(message: string): void;
}

type ScannerDependencies = Readonly<{
  view: ScannerView;
  decoder: QrDecoder;
  t: Translator;
  copy: (value: string, signal: AbortSignal) => Promise<boolean>;
  open: (url: string) => Promise<boolean>;
}>;

type Frame = Readonly<{ settings: Settings }>;
type Review = { phase: 'result'; frame: Frame; controller: AbortController; opening: boolean };

type ScanState =
  | { phase: 'idle' }
  | { phase: 'preparing' | 'selecting'; frame: Frame }
  | { phase: 'decoding'; frame: Frame; controller: AbortController }
  | Review;

export class SnipperApplication {
  private state: ScanState = { phase: 'idle' };

  constructor(private readonly deps: ScannerDependencies) {}

  get active(): boolean {
    return this.state.phase !== 'idle' || this.deps.view.isDismissing;
  }

  start(image: string, settings: Settings = DEFAULT_SETTINGS): void {
    if (this.active) return;
    const frame = { settings };
    const preparing = { phase: 'preparing' as const, frame };
    this.state = preparing;
    try {
      this.deps.view.mount(image, settings, {
        onReady: () => {
          if (this.state === preparing) this.select(frame);
        },
        onImageError: () => {
          if (this.state === preparing) this.review(frame, { ok: false, reason: 'image-error' });
        },
        onSelect: crop => {
          if (this.state.phase === 'selecting' && this.state.frame === frame) void this.scan(frame, crop);
        },
        onClose: animate => {
          if (this.state.phase !== 'idle' && this.state.frame === frame) this.destroy(animate);
        },
      });
    } catch (error) {
      this.destroy();
      throw error;
    }
  }

  destroy(animate = false): void {
    const previous = this.state;
    if (previous.phase === 'idle') return;
    this.state = { phase: 'idle' };
    if ('controller' in previous) previous.controller.abort();
    this.deps.decoder.destroy();
    this.deps.view.unmount(animate);
  }

  private select(frame: Frame, retry = false): void {
    if (this.state.phase === 'result') this.state.controller.abort();
    this.state = { phase: 'selecting', frame };
    this.deps.view.select(retry);
  }

  private async scan(frame: Frame, crop: PixelCrop): Promise<void> {
    const { view, decoder } = this.deps;
    const controller = new AbortController();
    const request = { phase: 'decoding' as const, frame, controller };
    this.state = request;
    view.showDecoding();
    const started = performance.now();
    let outcome: DecodeOutcome;
    try {
      outcome = await decoder.decode(crop, controller.signal, frame.settings.decoderDiagnostics);
    } catch {
      outcome = { ok: false, reason: 'image-error' };
    }
    if (this.state !== request) return;
    if (!outcome.ok) {
      if (outcome.reason === 'cancelled') return this.select(frame);
      if (outcome.reason === 'not-found' && !frame.settings.decoderDiagnostics) return this.select(frame, true);
    }
    this.review(frame, outcome, { crop, elapsed: performance.now() - started });
  }

  private review(frame: Frame, outcome: CompletedDecode, attempt?: ScanAttempt): void {
    const review: Review = { phase: 'result', frame, controller: new AbortController(), opening: false };
    this.state = review;
    // Every action belongs to this result, including callbacks retained during a card transition.
    const result = presentScan(outcome, this.deps.t, frame.settings, {
      scan: () => { if (this.state === review) this.select(frame); },
      close: () => { if (this.state === review) this.destroy(true); },
      copy: (value, passwordOnly) => { if (this.state === review) void this.copy(review, value, passwordOnly); },
      open: url => { if (this.state === review) void this.open(review, url); },
    }, attempt);
    this.deps.view.showResult(result);
  }

  private async open(review: Review, url: string): Promise<void> {
    if (review.opening) return;
    review.opening = true;
    const opened = await this.deps.open(url).catch(() => false);
    review.opening = false;
    if (this.state !== review) return;
    if (!opened) this.deps.view.showToast(this.deps.t('openFailed'));
    else if (review.frame.settings.afterOpen === 'close') this.destroy(true);
  }

  private async copy(review: Review, value: string, passwordOnly = false): Promise<void> {
    const { copy, view, t } = this.deps;
    const copied = await copy(value, review.controller.signal).catch(() => false);
    if (this.state !== review) return;
    if (!copied) return view.showToast(t('copyFailedToast'));
    const behavior = review.frame.settings.afterCopy;
    if (behavior === 'scan') {
      this.select(review.frame);
      view.showToast(t('copiedToast'));
    } else {
      view.showCopied(passwordOnly, behavior === 'close');
      if (behavior === 'close') this.destroy(true);
    }
  }
}
