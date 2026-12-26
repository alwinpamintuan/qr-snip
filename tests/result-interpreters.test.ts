import { describe, expect, it } from 'vitest';
import { interpretResult, RESULT_INTERPRETERS } from '../src/core/interpreters/registry';
import { maskWifiPassword } from '../src/core/interpreters/structured';

describe('result interpreter registry', () => {
  it('recognizes structured data before looking for destinations', () => {
    expect(RESULT_INTERPRETERS.map(({ id }) => id)).toEqual([
      'wifi', 'contact', 'calendar', 'geo', 'destination',
    ]);
  });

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
    expect(maskWifiPassword('ordinary text')).toBe('ordinary text');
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
    expect(interpretResult(payload)).toMatchObject({ kind: 'calendar' });
    expect(interpretResult(payload)).not.toHaveProperty('openUrl');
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
