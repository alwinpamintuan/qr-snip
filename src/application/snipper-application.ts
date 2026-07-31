import { WorkerQrDecoder, type DecodeOutcome, type QrDecoder } from '../core/decode';
import { displayPayload } from '../core/result';
import { interpretResult } from '../core/interpreters/registry';
import { maskWifiPassword } from '../core/interpreters/structured';
import type { InterpretedResult, ResultField, ResultFieldLabel, ResultKind } from '../core/interpreters/contract';
import { toPixelCrop, type SelectionRect } from '../core/selection';
import type { MessageKey, Translator } from '../i18n/messages';
import { assessLinkSecurity, type LinkRisk, type LinkSecurityAssessment } from '../security/link-security';
import { toUnicode } from 'punycode';
import { KeyboardSelection } from '../ui/keyboard-selection';
import { SelectionGesture } from '../ui/selection-gesture';
import { SnipperView, type SummaryFieldPresentation } from '../ui/snipper-view';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';

export class SnipperApplication {
  private gesture: SelectionGesture | null = null;
  private keyboardSelection: KeyboardSelection | null = null;
  private keyboardMode = false;
  private screenshotUrl = '';
  private invocationId = '';
  private decodeController: AbortController | null = null;
  private settings: Settings = DEFAULT_SETTINGS;
  private diagnostics: Readonly<{ summary: string; previewUrl?: string }> | undefined;

  constructor(
    private readonly view: SnipperView,
    private readonly t: Translator,
    private readonly decoder: QrDecoder = new WorkerQrDecoder(),
  ) {}

  get isOccupied(): boolean {
    return this.view.isMounted;
  }

  start(invocationId: string, screenshotUrl: string, settings: Settings = DEFAULT_SETTINGS): void {
    this.destroy(false);
    this.invocationId = invocationId;
    this.screenshotUrl = screenshotUrl;
    this.settings = settings;
    this.diagnostics = undefined;
    this.view.mount(screenshotUrl, {
      onClose: () => this.destroy(),
      onKeyboardSelection: () => this.beginKeyboardSelection(),
      onSnapshotReady: () => this.onSnapshotReady(),
      onSnapshotError: () => this.showDecodeFailure('image-error'),
    }, settings.theme);
    this.gesture = new SelectionGesture(this.view.selectionSurface, {
      onStart: (selection) => this.view.beginSelection(selection),
      onChange: (selection) => {
        this.view.setKeyboardSelectionActionVisible(true);
        this.keyboardMode = false;
        this.keyboardSelection?.cancel();
        this.view.showSelection(selection);
      },
      onComplete: (selection) => {
        this.view.completeSelection();
        void this.scan(selection);
      },
      onInvalid: () => this.rejectSmallSelection(),
    });
    this.keyboardSelection = new KeyboardSelection({
      onChange: (selection) => {
        this.view.showSelection(selection);
        this.view.settleSelection();
        this.view.announceSelection(selection);
      },
      onComplete: (selection) => {
        this.view.completeSelection();
        void this.scan(selection);
      },
    });
    window.addEventListener('keydown', this.onKeyDown, true);
  }

  destroy(animateDismissal = true): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.decodeController?.abort();
    this.decodeController = null;
    this.decoder.destroy();
    this.gesture?.detach();
    this.gesture = null;
    this.keyboardSelection?.cancel();
    this.keyboardSelection = null;
    this.keyboardMode = false;
    this.invocationId = '';
    this.screenshotUrl = '';
    this.view.unmount(animateDismissal);
  }

  private onSnapshotReady(): void {
    this.gesture?.attach();
    this.view.enableKeyboardSelection();
    this.view.setInstruction(this.t('dragInstruction'), this.t('cancelHint'));
    this.view.focusSelectionSurface();
  }

  private async scan(selection: SelectionRect): Promise<void> {
    if (!this.view.snapshotIsReady) return;
    const invocationId = this.invocationId;
    this.decodeController?.abort();
    this.decodeController = new AbortController();
    this.view.setBusy(true);
    this.view.setInstruction(this.t('scanningTitle'), this.t('localProcessingHint'));
    const crop = toPixelCrop(
      selection,
      { width: window.innerWidth, height: window.innerHeight },
      this.view.snapshotDimensions,
    );
    const startedAt = performance.now();
    const outcome = await this.decoder.decode(
      this.screenshotUrl,
      crop,
      this.decodeController.signal,
      { captureDiagnostics: this.settings.decoderDiagnostics },
    );
    if (!this.screenshotUrl || invocationId !== this.invocationId) return;
    this.view.setBusy(false);
    const decodedWidth = outcome.diagnostics?.width ?? crop.sw;
    const decodedHeight = outcome.diagnostics?.height ?? crop.sh;
    this.diagnostics = this.settings.decoderDiagnostics ? {
      summary: this.t('decoderDiagnosticsSummary', [
        String(Math.round(performance.now() - startedAt)), String(decodedWidth), String(decodedHeight),
      ]),
      ...(outcome.diagnostics?.previewUrl ? { previewUrl: outcome.diagnostics.previewUrl } : {}),
    } : undefined;
    if (outcome.ok) {
      this.previewResult(interpretResult(outcome.value));
    } else if (outcome.reason !== 'cancelled') {
      this.showDecodeFailure(outcome.reason);
    }
  }

  private previewResult(result: InterpretedResult): void {
    const linkSecurity = result.kind === 'url' && result.openUrl
      ? assessLinkSecurity(result.openUrl, toUnicode)
      : undefined;
    const displayed = this.displayPayload(
      result.kind === 'wifi' ? maskWifiPassword(result.value) : result.value,
    );

    if (result.openUrl && linkSecurity?.requiresConfirmation) {
      this.previewSuspiciousLink(result, linkSecurity);
      return;
    }

    this.view.showResult({
      title: this.t('resultFoundTitle'),
      subtitle: this.t('resultSubtitle', [
        this.resultKindLabel(result.kind),
        displayed.truncated ? this.t('longValueSuffix') : '',
      ]),
      value: displayed.text,
      ...(result.fields ? { summary: result.fields.map((field) => this.presentField(field)) } : {}),
      ...(linkSecurity ? { hostname: linkSecurity.hostname } : {}),
      isWarning: false,
      ...(this.diagnostics ? { diagnostics: {
        ...this.diagnostics,
        previewAlt: this.t('decoderPreviewAlt'),
      } } : {}),
      actions: [
        { label: this.t('scanAnotherAction'), icon: 'refresh', onSelect: () => this.reset() },
        { label: this.t('copyAction'), icon: 'copy', onSelect: () => void this.copyValue(result.value) },
        ...(result.openUrl ? [{
          label: result.kind === 'url' ? this.t('openLinkAction') : this.t('openAction'),
          icon: 'open' as const,
          filled: true,
          onSelect: () => this.openResult(result.openUrl!),
        }] : []),
      ],
    });
  }

  private previewSuspiciousLink(result: InterpretedResult, assessment: LinkSecurityAssessment): void {
    const url = result.openUrl!;
    const scannedValue = this.displayPayload(result.value);
    const resolvedDestination = this.displayPayload(url);
    const contentWasTruncated = scannedValue.truncated || resolvedDestination.truncated;
    this.view.showResult({
      title: this.t('checkDestinationTitle'),
      subtitle: this.t('warningSubtitle', [
        String(assessment.risks.length),
        this.t(assessment.risks.length === 1 ? 'warningSignalSingular' : 'warningSignalPlural'),
        contentWasTruncated ? this.t('longValueSuffix') : '',
      ]),
      value: scannedValue.text,
      review: {
        scannedValue: scannedValue.text,
        ...(result.value === url ? {} : { resolvedDestination: resolvedDestination.text }),
        warnings: assessment.risks.map((risk) => this.riskMessage(risk)),
        disclaimer: this.t('riskDisclaimer'),
      },
      hostname: assessment.hostname,
      isWarning: true,
      ...(this.diagnostics ? { diagnostics: {
        ...this.diagnostics,
        previewAlt: this.t('decoderPreviewAlt'),
      } } : {}),
      actions: [
        { label: this.t('scanAnotherAction'), icon: 'refresh', onSelect: () => this.reset() },
        { label: this.t('copyInsteadAction'), icon: 'copy', onSelect: () => void this.copyValue(result.value) },
        { label: this.t('openAnywayAction'), icon: 'open', filled: true, onSelect: () => this.openResult(url) },
      ],
    });
  }

  private showDecodeFailure(reason: 'not-found' | 'image-error' | 'resource-limit'): void {
    this.view.showResult({
      title: this.t('tryWiderTitle'),
      subtitle: reason === 'not-found'
        ? this.t('notFoundMessage')
        : reason === 'resource-limit'
          ? this.t('resourceLimitMessage')
          : this.t('imageErrorMessage'),
      value: this.t('selectionHelp'),
      isWarning: true,
      ...(this.diagnostics ? { diagnostics: {
        ...this.diagnostics,
        previewAlt: this.t('decoderPreviewAlt'),
      } } : {}),
      actions: [
        { label: this.t('cancelAction'), onSelect: () => this.destroy() },
        { label: this.t('tryAgainAction'), icon: 'refresh', filled: true, onSelect: () => this.reset() },
      ],
    });
  }

  private openResult(url: string): void {
    void browser.runtime.sendMessage({ type: 'OPEN_RESULT', url });
  }

  private async copyValue(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.onCopied();
    } catch {
      const copied = this.view.copyFallback(value);
      if (copied) this.onCopied();
      else this.view.showToast(this.t('copyFailedToast'));
    }
  }

  private onCopied(): void {
    if (this.settings.closeAfterCopy) this.destroy();
    else this.view.showToast(this.t('copiedToast'));
  }

  private rejectSmallSelection(): void {
    this.reset();
    this.view.showToast(this.t('selectionTooSmallToast'));
  }

  private reset(): void {
    this.decodeController?.abort();
    this.decodeController = null;
    this.gesture?.cancel();
    this.view.resetSelection();
    this.view.setBusy(false);
    if (this.keyboardMode) {
      this.beginKeyboardSelection();
    } else {
      this.view.setKeyboardSelectionActionVisible(true);
      this.view.setInstruction(this.t('dragInstruction'), this.t('cancelHint'));
      this.view.focusSelectionSurface();
    }
  }

  private beginKeyboardSelection(): void {
    if (!this.view.snapshotIsReady) return;
    this.keyboardMode = true;
    this.gesture?.cancel();
    this.view.resetSelection();
    this.view.setKeyboardSelectionActionVisible(false);
    this.view.setInstruction(this.t('keyboardSelectionStarted'), this.t('keyboardSelectionHint'));
    this.keyboardSelection?.start({ width: window.innerWidth, height: window.innerHeight });
    this.view.focusSelectionSurface();
  }

  private displayPayload(value: string): Readonly<{ text: string; truncated: boolean }> {
    const displayed = displayPayload(value);
    return displayed.truncated
      ? { text: `${displayed.text}\n\n${this.t('displayLimitedNotice')}`, truncated: true }
      : displayed;
  }

  private resultKindLabel(kind: ResultKind): string {
    const key: Record<ResultKind, MessageKey> = {
      url: 'resultTypeUrl', email: 'resultTypeEmail', phone: 'resultTypePhone', wifi: 'resultTypeWifi',
      contact: 'resultTypeContact', calendar: 'resultTypeCalendar', geo: 'resultTypeGeo', text: 'resultTypeText',
    };
    return this.t(key[kind]);
  }

  private presentField(field: ResultField): SummaryFieldPresentation {
    const keys: Record<ResultFieldLabel, MessageKey> = {
      networkName: 'fieldNetworkName', security: 'fieldSecurity', hiddenNetwork: 'fieldHiddenNetwork',
      credentials: 'fieldCredentials', name: 'fieldName', organization: 'fieldOrganization',
      email: 'fieldEmail', phone: 'fieldPhone', event: 'fieldEvent', starts: 'fieldStarts', ends: 'fieldEnds',
      location: 'fieldLocation', latitude: 'fieldLatitude', longitude: 'fieldLongitude',
      altitude: 'fieldAltitude', place: 'fieldPlace',
    };
    const label = this.t(keys[field.label]);
    if (field.sensitive && typeof field.value === 'string') {
      return {
        label,
        value: field.value,
        sensitive: {
          hiddenLabel: this.t('passwordHiddenValue'),
          revealLabel: this.t('revealPasswordAction'),
          hideLabel: this.t('hidePasswordAction'),
          copyLabel: this.t('copyPasswordAction'),
          onCopy: () => void this.copyValue(field.value as string),
        },
      };
    }
    return {
      label,
      value: typeof field.value === 'boolean'
        ? this.t(field.value ? 'fieldValueYes' : 'fieldValueNo')
        : field.value,
    };
  }

  private riskMessage(risk: LinkRisk): string {
    const key: Record<LinkRisk['code'], MessageKey> = {
      unencrypted: 'riskUnencrypted',
      credentials: 'riskCredentials',
      'internationalized-domain': 'riskInternationalizedDomain',
      'ip-address': 'riskIpAddress',
      'local-network': 'riskLocalNetwork',
      'unusual-port': 'riskUnusualPort',
    };
    return this.t(key[risk.code], risk.detail);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.destroy();
      return;
    }
    if (!this.keyboardMode && event.key.toLowerCase() === 'k' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      this.beginKeyboardSelection();
      return;
    }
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
