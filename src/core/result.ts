import { parseVcard, parseCalendar, parseGeo } from './structured';
import { parseWifi } from './wifi';

export type ResultFieldLabel =
  | 'networkName' | 'security' | 'hiddenNetwork' | 'credentials'
  | 'name' | 'organization' | 'email' | 'phone'
  | 'event' | 'starts' | 'ends' | 'location'
  | 'latitude' | 'longitude' | 'altitude' | 'place';

export type ResultField = Readonly<{
  label: ResultFieldLabel;
  value: string | boolean;
  sensitive?: boolean;
}>;

type Destination = Readonly<{
  kind: 'url' | 'email' | 'phone';
  openUrl: string;
  fields?: never;
}>;

type Interpretation =
  | Destination
  | Readonly<{ kind: 'wifi' | 'contact' | 'calendar' | 'geo'; fields: readonly ResultField[]; openUrl?: never }>
  | Readonly<{ kind: 'text'; fields?: never; openUrl?: never }>;

export type InterpretedResult = Readonly<Interpretation & { value: string }>;
export type ResultKind = InterpretedResult['kind'];

const MAX_PAYLOAD_LENGTH = 1_000_000;

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;
const NAVIGATION_CONTROLS = /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u;
const EMAIL = /^[^\s@:/\\?#,;<>]+@[\p{L}\p{M}\d-]+(?:\.[\p{L}\p{M}\d-]+)+$/u;
const PHONE = /^\+?[\d ().-]+$/;

export function interpretResult(value: string): InterpretedResult {
  if (value.length > MAX_PAYLOAD_LENGTH || CONTROL_CHARACTER_PATTERN.test(value)) return { kind: 'text', value };
  const payload = value.trim();
  const wifi = parseWifi(payload);
  if (wifi) return { kind: 'wifi', fields: wifi, value };
  const contact = parseVcard(payload);
  if (contact) return { kind: 'contact', fields: contact, value };
  const calendar = parseCalendar(payload);
  if (calendar) return { kind: 'calendar', fields: calendar, value };
  const geo = parseGeo(payload);
  if (geo) return { kind: 'geo', fields: geo, value };
  const destination = parseDestination(payload);
  return destination ? { ...destination, value } : { kind: 'text', value };
}

/** Parse the exact destination used for both review and browser handoff. */
function parseDestination(value: string): Destination | null {
  if (value.length > MAX_PAYLOAD_LENGTH || NAVIGATION_CONTROLS.test(value)) return null;
  if (/^https?:\/\/[^/\\\s]/i.test(value) && !value.includes('\\')) {
    try {
      return { kind: 'url', openUrl: new URL(value).href };
    } catch {
      return null;
    }
  }
  const mailto = /^mailto:/i.test(value);
  const address = mailto ? value.slice(7).split('?', 1)[0] : value;
  if (address && EMAIL.test(address) && !value.includes('#') && !/%(?:00|0a|0d)/i.test(address)) {
    return { kind: 'email', openUrl: mailto ? value : 'mailto:' + address };
  }
  const number = value.replace(/^tel:/i, '');
  if (PHONE.test(number) && number.replace(/\D/g, '').length >= 7) {
    return { kind: 'phone', openUrl: 'tel:' + number.replaceAll(' ', '') };
  }
  return null;
}

export function isAllowedOpenUrl(value: string): boolean {
  // Plain contacts are converted to explicit schemes only during interpretation.
  return /^(?:https?:\/\/|mailto:|tel:)/i.test(value) && parseDestination(value) !== null;
}
