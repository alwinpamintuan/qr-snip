import type { PixelCrop } from '../core/selection';
import type { Settings } from '../core/settings';
import type { ResultPresentation } from './result-presentation';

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
