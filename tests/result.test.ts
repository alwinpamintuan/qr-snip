import { describe, expect, it } from 'vitest';
import { isAllowedOpenUrl, interpretResult } from '../src/core/result';
import { maskWifiPassword } from '../src/core/wifi';

describe('QR result handling', () => {
  it.each([
    ['+1 (202) 555-0123', 'tel:+1(202)555-0123'],
    ['TEL:555 0123', 'tel:5550123'],
    ['user+test@example.org', 'mailto:user+test@example.org'],
    ['mailto:info@example.org?subject=Hello%20world', 'mailto:info@example.org?subject=Hello%20world'],
    ['http://example.com', 'http://example.com/'],
    ['HTTPS://EXAMPLE.ORG', 'https://example.org/'],
  ])('preserves the source for copy and accepts the reviewed destination for %s', (input, destination) => {
    const value = '\u2003' + input + '\n';
    expect(interpretResult(value)).toMatchObject({ value, openUrl: destination });
    expect(isAllowedOpenUrl(destination)).toBe(true);
    expect(isAllowedOpenUrl(value)).toBe(false);
  });

  it.each([
    'javascript:alert(1)',
    ' JAVASCRIPT:alert(1) ',
    '\u00a0data:text/html,hello\u00a0',
    'file:///etc/passwd',
    'chrome://settings',
    'https://example.com/\u0000hidden',
    'javascript:hello@example.org',
    'ftp://user@example.org',
    'https:example.org',
    'https://exam\nple.org',
    'https://exam\u2028ple.org',
    'https://example.org\\other',
    'https://example.org/\u202Etxt',
    'tel:-------',
    'tel:123456\n789',
    'mailto:',
    'mailto:invalid',
    'mailto:a%0db@example.org',
    'mailto:one,two@example.org',
    'mailto:person@example.org\n?subject=Hi',
    'name?subject=foo@example.org',
  ])('keeps ambiguous or malformed destinations copy-only: %s', (value) => {
    expect(interpretResult(value)).toEqual({ kind: 'text', value });
    expect(isAllowedOpenUrl(value)).toBe(false);
  });

  it('requires explicit protocols at the browser boundary', () => {
    expect(isAllowedOpenUrl('user@example.org')).toBe(false);
    expect(isAllowedOpenUrl('5550123')).toBe(false);
  });
});

describe('structured summaries', () => {
  it('presents a Wi-Fi password as a sensitive field without creating an open action', () => {
    const payload = String.raw`WIFI:T:WPA;S:Cafe\; Guest;P:sup3rsecret;H:true;;`;
    const result = interpretResult(payload);
    expect(result).toMatchObject({
      kind: 'wifi',
      fields: [
        { label: 'networkName', value: 'Cafe; Guest' },
        { label: 'security', value: 'WPA' },
        { label: 'hiddenNetwork', value: true },
        { label: 'credentials', value: 'sup3rsecret', sensitive: true },
      ],
    });
    expect(result).not.toHaveProperty('openUrl');
  });

  it('parses escaped Wi-Fi password characters exactly', () => {
    const payload = String.raw`WIFI:T:WPA;S:Guest;P:semi\;colon\\slash;;`;
    const result = interpretResult(payload);
    expect(result.fields).toContainEqual({
      label: 'credentials',
      value: 'semi;colon\\slash',
      sensitive: true,
    });
    expect(maskWifiPassword('WIFI:S:Guest;P:first;P:second;;')).toBe('WIFI:S:Guest;P:••••••••••;;');
    expect(maskWifiPassword(payload)).toBe(String.raw`WIFI:T:WPA;S:Guest;P:••••••••••;;`);
  });

  it('conceals passwords in incomplete Wi-Fi records while preserving copy text', () => {
    const payload = '  WIFI:P:sample;H:invalid; \n';
    const result = interpretResult(payload);
    expect(result).toEqual({ kind: 'text', value: payload });
    expect(maskWifiPassword(result.value)).not.toContain('sample');
  });

  it('summarizes a vCard as an inactive contact preview', () => {
    const payload = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada Lovelace\r\nORG:Analytical Engines\r\nEMAIL:ada@example.com\r\nTEL:+44123456789\r\nEND:VCARD';
    expect(interpretResult(payload)).toMatchObject({
      kind: 'contact',
      fields: [
        { label: 'name', value: 'Ada Lovelace' },
        { label: 'organization', value: 'Analytical Engines' },
        { label: 'email', value: 'ada@example.com' },
        { label: 'phone', value: '+44123456789' },
      ],
    });
  });

  it('summarizes a calendar event without importing it', () => {
    const payload = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Project review\nDTSTART:20260801T090000Z\nDTEND:20260801T100000Z\nLOCATION:Room 3\nEND:VEVENT\nEND:VCALENDAR';
    const result = interpretResult(payload);
    expect(result.fields).toContainEqual({ label: 'starts', value: '20260801T090000Z' });
    expect(result.kind).toBe('calendar');
    expect(result.openUrl).toBeUndefined();
  });

  it('summarizes valid geo coordinates without opening a map', () => {
    const result = interpretResult('geo:25.033,121.5654,10?q=Taipei%20101');
    expect(result).toMatchObject({
      kind: 'geo',
      fields: [
        { label: 'latitude', value: '25.033' },
        { label: 'longitude', value: '121.5654' },
        { label: 'altitude', value: '10' },
        { label: 'place', value: 'Taipei 101' },
      ],
    });
    expect(result).not.toHaveProperty('openUrl');
  });

  it.each([
    'WIFI:T:WPA;P:missing-name;;',
    'BEGIN:VCARD\nFN:Missing end',
    'BEGIN:VEVENT\nSUMMARY:Missing start\nEND:VEVENT',
    'geo:91,181',
    'geo:not-a-coordinate',
    'geo:,1',
    'geo:1,2,',
    'geo:0x12,2',
  ])('falls back to exact text for malformed structured payload: %s', (payload) => {
    expect(interpretResult(payload)).toEqual({ value: payload, kind: 'text' });
  });
});
