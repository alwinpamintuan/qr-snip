import type { ResultField, ResultInterpreter } from './contract';

export const wifiInterpreter: ResultInterpreter = {
  id: 'wifi',
  interpret(payload) {
    const wifi = parseWifi(payload);
    if (!wifi) return null;
    const fields: ResultField[] = [
      { label: 'networkName', value: wifi.name },
      { label: 'security', value: wifi.security || 'nopass' },
      { label: 'hiddenNetwork', value: wifi.hidden },
      {
        label: 'credentials',
        value: wifi.password || false,
        ...(wifi.password ? { sensitive: true } : {}),
      },
    ];
    return { kind: 'wifi', fields };
  },
};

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

function parseWifi(payload: string): Readonly<{
  name: string;
  security: string;
  hidden: boolean;
  password: string;
}> | null {
  if (!/^WIFI:/i.test(payload) || !payload.endsWith(';;')) return null;
  const fields = parseEscapedFields(payload.slice(5, -2));
  const name = fields.get('S') ?? '';
  if (!name) return null;
  const hidden = fields.get('H')?.toLowerCase();
  if (hidden !== undefined && hidden !== 'true' && hidden !== 'false') return null;
  return {
    name,
    security: fields.get('T') ?? '',
    hidden: hidden === 'true',
    password: fields.get('P') ?? '',
  };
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
