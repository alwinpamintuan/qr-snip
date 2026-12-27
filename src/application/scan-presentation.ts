import type { CompletedDecode } from '../core/decode';
import { interpretResult } from '../core/interpreters/registry';
import type { PixelCrop } from '../core/selection';
import type { Settings } from '../core/settings';
import type { Translator } from '../i18n/messages';
import type { ResultPresentation } from './result-presentation';
import { ResultPresenter, type ResultActions } from './result-presenter';

const failureMessages = {
  'image-error': ['captureTitle', 'imageErrorMessage', 'captureHelp'],
  'resource-limit': ['smallerTitle', 'resourceLimitMessage', null],
  'not-found': ['tryWiderTitle', 'notFoundMessage', 'selectionHelp'],
} as const;

export type ScanAttempt = Readonly<{ crop: PixelCrop; elapsed: number }>;

export function presentScan(
  outcome: CompletedDecode,
  t: Translator,
  settings: Settings,
  actions: ResultActions,
  attempt?: ScanAttempt,
): ResultPresentation {
  const result = outcome.ok
    ? new ResultPresenter(t, settings, actions).present(interpretResult(outcome.value))
    : failure(outcome.reason, t, actions);
  if (!settings.decoderDiagnostics || !attempt) return result;
  const { diagnostics } = outcome;
  return {
    ...result,
    diagnostics: {
      previewAlt: t('decoderPreviewAlt'),
      summary: t('decoderDiagnosticsSummary', [
        String(Math.round(attempt.elapsed)),
        String(diagnostics?.width ?? attempt.crop.sw),
        String(diagnostics?.height ?? attempt.crop.sh),
      ]),
      ...(diagnostics?.previewUrl ? { previewUrl: diagnostics.previewUrl } : {}),
    },
  };
}

function failure(reason: keyof typeof failureMessages, t: Translator, actions: ResultActions): ResultPresentation {
  const [title, subtitle, help] = failureMessages[reason];
  return {
    title: t(title),
    subtitle: t(subtitle),
    value: help ? t(help) : '',
    isWarning: true,
    actions: [
      { kind: 'close', label: t('cancelAction'), onSelect: actions.close },
      ...(reason === 'image-error' ? [] : [
        { kind: 'scan' as const, label: t('tryAgainAction'), filled: true, onSelect: actions.scan },
      ]),
    ],
  };
}
