export const MAX_DISPLAY_PAYLOAD_LENGTH = 16_384;
export const MAX_PAYLOAD_LENGTH = 1_000_000;

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;
const NAVIGATION_CONTROLS = /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u;
const EMAIL = /^[^\s@:/\\?#,;<>]+@[\p{L}\p{M}\d-]+(?:\.[\p{L}\p{M}\d-]+)+$/u;
const PHONE = /^\+?[\d ().-]+$/;

type Destination = Readonly<{ kind: 'url' | 'email' | 'phone'; openUrl: string }>;

/** Parse the exact destination used for both review and browser handoff. */
export function parseDestination(value: string): Destination | null {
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

export function payloadHasUnsafeControls(value: string): boolean {
  return CONTROL_CHARACTER_PATTERN.test(value);
}

export function normalizePayload(value: string): string {
  return value.trim();
}

export function displayPayload(value: string): Readonly<{ text: string; truncated: boolean }> {
  if (value.length <= MAX_DISPLAY_PAYLOAD_LENGTH) return { text: value, truncated: false };
  return {
    text: value.slice(0, MAX_DISPLAY_PAYLOAD_LENGTH),
    truncated: true,
  };
}
