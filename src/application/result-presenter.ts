import type { InterpretedResult, ResultField, ResultFieldLabel, ResultKind } from '../core/result';
import { maskWifiPassword } from '../core/wifi';
import type { MessageKey, Translator } from '../core/i18n';
import { assessLinkSecurity, displayAddress, type LinkRisk, type LinkSecurityAssessment } from '../core/link-security';
import type { Settings } from '../core/settings';

const MAX_DISPLAY_PAYLOAD_LENGTH = 16_384;

type ResultAction = Readonly<{
  label: string;
  kind: 'scan' | 'copy' | 'open' | 'close';
  filled?: boolean;
  onSelect: () => void;
}>;

type SecurityReviewPresentation = Readonly<{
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

export type ResultActions = Readonly<{
  copy: (value: string, passwordOnly?: boolean) => void;
  open: (url: string) => void;
  scan: () => void;
  close: () => void;
}>;

export class ResultPresenter {
  constructor(
    private readonly t: Translator,
    private readonly settings: Pick<Settings, 'confirmOpen' | 'showDetails'>,
    private readonly actions: ResultActions,
  ) {}

  present(result: InterpretedResult): ResultPresentation {
    const url = result.openUrl;
    const destination = result.kind === 'url' ? new URL(result.openUrl) : undefined;
    const link = destination && assessLinkSecurity(destination);
    if (destination && link?.risks.length) return this.previewSuspiciousLink(result.value, destination, link);
    // Incomplete Wi-Fi records can fall back to text but still contain a password.
    const displayed = this.displayPayload(maskWifiPassword(result.value));
    return {
      title: this.resultKindLabel(result.kind),
      subtitle: '',
      value: displayed.text,
      ...(result.fields ? { summary: result.fields.map((field) => this.presentField(field)) } : {}),
      confirm: this.settings.confirmOpen,
      ...(link && destination ? {
        hostname: link.hostname,
        ...(destination.href.length <= MAX_DISPLAY_PAYLOAD_LENGTH ? { destination } : {}),
        expanded: this.settings.showDetails,
      } : {}),
      isWarning: false,
      actions: [
        { label: this.t('scanAnotherAction'), kind: 'scan', onSelect: this.actions.scan },
        { label: this.t('copyAction'), kind: 'copy', onSelect: () => this.actions.copy(result.value) },
        ...(url ? [{
          label: result.kind === 'url' ? this.t('openLinkAction') : this.t('openAction'),
          kind: 'open' as const,
          filled: true,
          onSelect: () => this.actions.open(url),
        }] : []),
      ],
    };
  }

  private previewSuspiciousLink(value: string, parsed: URL, assessment: LinkSecurityAssessment): ResultPresentation {
    const url = parsed.href;
    const scannedValue = this.displayPayload(displayAddress(value, parsed));
    const resolvedDestination = this.displayPayload(displayAddress(url, parsed));
    const credentials = Boolean(parsed.username || parsed.password);
    const warnings = assessment.risks.map((risk) => this.riskMessage(risk));
    const summary = credentials && parsed.protocol === 'http:'
      ? this.t('credentialsHttp') : warnings.slice(0, 2).join(' ');
    const contentWasTruncated = scannedValue.truncated || resolvedDestination.truncated;
    return {
      title: this.t('checkDestinationTitle'),
      subtitle: this.t('warningSubtitle', [
        String(assessment.risks.length),
        this.t(assessment.risks.length === 1 ? 'warningSignalSingular' : 'warningSignalPlural'),
        contentWasTruncated ? this.t('longValueSuffix') : '',
      ]),
      value: scannedValue.text,
      expanded: this.settings.showDetails,
      confirm: this.settings.confirmOpen,
      review: {
        summary,
        ...(scannedValue.text === resolvedDestination.text ? {} : { resolvedDestination: resolvedDestination.text }),
        warnings,
        ...(credentials ? { copyNotice: this.t('copyCredentials') } : {}),
        disclaimer: this.t('riskDisclaimer'),
      },
      hostname: assessment.hostname,
      isWarning: true,
      actions: [
        { label: this.t('scanAnotherAction'), kind: 'scan', onSelect: this.actions.scan },
        { label: this.t('openAnywayAction'), kind: 'open', onSelect: () => this.actions.open(url) },
        { label: this.t('copyLink'), kind: 'copy', onSelect: () => this.actions.copy(value) },
        { label: this.t('closeAction'), kind: 'close', filled: true, onSelect: this.actions.close },
      ],
    };
  }

  private displayPayload(value: string): Readonly<{ text: string; truncated: boolean }> {
    if (value.length <= MAX_DISPLAY_PAYLOAD_LENGTH) return { text: value, truncated: false };
    return {
      text: value.slice(0, MAX_DISPLAY_PAYLOAD_LENGTH) + '\n\n' + this.t('displayLimitedNotice'),
      truncated: true,
    };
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
    const value = field.value;
    if (field.sensitive && typeof value === 'string') {
      return {
        label,
        value,
        sensitive: {
          hiddenLabel: this.t('passwordHiddenValue'),
          revealLabel: this.t('revealPasswordAction'),
          hideLabel: this.t('hidePasswordAction'),
          copyLabel: this.t('copyPasswordAction'),
          onCopy: () => this.actions.copy(value, true),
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
}
