import { isAllowedOpenUrl } from './result';
import { isSettings, type Settings } from './settings';

export type StartCaptureMessage = {
  type: 'START_CAPTURE';
  invocationId: string;
  screenshotUrl: string;
  settings: Settings;
};

export type ProbeContentMessage = {
  type: 'PROBE_CONTENT';
  invocationId: string;
};

export type OpenResultMessage = {
  type: 'OPEN_RESULT';
  url: string;
};

export type CaptureAcknowledgment = { started: true; invocationId: string };

export function acknowledgesCapture(value: unknown, invocationId: string): value is CaptureAcknowledgment {
  return hasInvocationId(value) && value.invocationId === invocationId
    && 'started' in value && value.started === true;
}

function hasInvocationId(value: unknown): value is { invocationId: string } {
  if (typeof value !== 'object' || value === null) return false;
  const id = (value as Partial<ProbeContentMessage>).invocationId;
  return typeof id === 'string' && id.length > 0;
}

export function isProbeContentMessage(value: unknown): value is ProbeContentMessage {
  return hasInvocationId(value) && (value as Partial<ProbeContentMessage>).type === 'PROBE_CONTENT';
}

export function isStartCaptureMessage(value: unknown): value is StartCaptureMessage {
  if (!hasInvocationId(value)) return false;
  const message = value as Partial<StartCaptureMessage>;
  return message.type === 'START_CAPTURE'
    && typeof message.screenshotUrl === 'string'
    && message.screenshotUrl.startsWith('data:image/png;base64,')
    && message.screenshotUrl.length > 'data:image/png;base64,'.length
    && isSettings(message.settings);
}

type MessageSender = {
  id?: string | undefined;
  tab?: { id?: number | undefined } | undefined;
  frameId?: number | undefined;
};

export function canOpenResult(value: unknown, sender: MessageSender, extensionId: string): value is OpenResultMessage {
  if (sender.id !== extensionId || sender.tab?.id === undefined || sender.frameId !== 0) return false;
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Partial<OpenResultMessage>;
  return message.type === 'OPEN_RESULT' && typeof message.url === 'string' && isAllowedOpenUrl(message.url);
}
