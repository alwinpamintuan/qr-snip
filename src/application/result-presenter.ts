import { displayPayload, MAX_DISPLAY_PAYLOAD_LENGTH } from '../core/result';
import { maskWifiPassword } from '../core/interpreters/wifi';
import type { InterpretedResult, ResultField, ResultFieldLabel, ResultKind } from '../core/interpreters/contract';
import type { MessageKey, Translator } from '../i18n/messages';
import { assessLinkSecurity, displayAddress, type LinkRisk, type LinkSecurityAssessment } from '../security/link-security';
import { toUnicode } from 'punycode/';
import type { Settings } from '../core/settings';
import type { ResultPresentation, SummaryFieldPresentation } from './result-presentation';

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
    const linkSecurity = result.kind === 'url' && result.openUrl
      ? assessLinkSecurity(result.openUrl, toUnicode)
      : undefined;
    if (result.openUrl && linkSecurity?.requiresConfirmation) {
      return this.previewSuspiciousLink(result.value, result.openUrl, linkSecurity);
    }
    // Incomplete Wi-Fi records can fall back to text but still contain a password.
    const displayed = this.displayPayload(maskWifiPassword(result.value));
    const url = result.openUrl;
    return {
      title: this.resultKindLabel(result.kind),
      subtitle: '',
      value: displayed.text,
      ...(result.fields ? { summary: result.fields.map((field) => this.presentField(field)) } : {}),
      confirm: this.settings.confirmOpen,
      ...(linkSecurity && result.openUrl ? {
        hostname: linkSecurity.hostname,
        ...(result.openUrl.length <= MAX_DISPLAY_PAYLOAD_LENGTH ? { destination: new URL(result.openUrl) } : {}),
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

  private previewSuspiciousLink(value: string, url: string, assessment: LinkSecurityAssessment): ResultPresentation {
    const parsed = new URL(url);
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
