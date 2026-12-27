import type { ResultField } from './result';

export function parseWifi(payload: string): readonly ResultField[] | null {
  if (!/^WIFI:/i.test(payload) || !payload.endsWith(';;')) return null;
  const fields = parseEscapedFields(payload.slice(5, -2));
  const name = fields.get('S') ?? '';
  if (!name) return null;
  const hidden = fields.get('H')?.toLowerCase();
  if (hidden !== undefined && hidden !== 'true' && hidden !== 'false') return null;
  const password = fields.get('P');
  return [
    { label: 'networkName', value: name },
    { label: 'security', value: fields.get('T') || 'nopass' },
    { label: 'hiddenNetwork', value: hidden === 'true' },
    { label: 'credentials', value: password || false, ...(password ? { sensitive: true } : {}) },
  ];
}

export function maskWifiPassword(payload: string): string {
  const trimmed = payload.trim();
  if (!/^WIFI:/i.test(trimmed)) return payload;
  // Use the parser's escape handling, including duplicate and escaped keys.
  const fields = parseEscapedFields(trimmed.slice(5));
  if (!fields.has('P')) return payload;
  const escape = (value: string) => value.replace(/[\\;:"]/g, '\\$&');
  return 'WIFI:' + [...fields].map(([key, value]) =>
    escape(key) + ':' + (key === 'P' && value ? '••••••••••' : escape(value)),
  ).join(';') + ';;';
}

function parseEscapedFields(body: string): Map<string, string> {
  const fields = new Map<string, string>();
  let key = '';
  let value = '';
  let readingValue = false;
  let escaped = false;
  const commit = (): void => {
    if (key) fields.set(key.toUpperCase(), value);
    key = '';
    value = '';
    readingValue = false;
  };
  for (const character of body) {
    if (escaped) {
      if (readingValue) value += character;
      else key += character;
      escaped = false;
    } else if (character === '\\') {
      escaped = true;
    } else if (character === ':' && !readingValue) {
      readingValue = true;
    } else if (character === ';') {
      commit();
    } else if (readingValue) {
      value += character;
    } else {
      key += character;
    }
  }
  if (escaped) value += '\\';
  commit();
  return fields;
}
