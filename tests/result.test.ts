import { describe, expect, it } from 'vitest';
import { displayPayload, isAllowedOpenUrl, normalizePayload } from '../src/core/result';
import { interpretResult } from '../src/core/interpreters/registry';

describe('QR result handling', () => {
  it('recognizes secure and insecure web links', () => {
    expect(interpretResult('https://example.com/path').kind).toBe('url');
    expect(interpretResult('http://example.com').openUrl).toBe('http://example.com/');
  });

  it('turns plain email addresses into mail links', () => {
    expect(interpretResult('hello@example.com')).toMatchObject({
      kind: 'email',
      openUrl: 'mailto:hello@example.com',
    });
  });

  it.each([
    ['+1 (202) 555-0123', 'tel:+1(202)555-0123'],
    ['TEL:555 0123', 'tel:5550123'],
    ['user+test@example.org', 'mailto:user+test@example.org'],
    ['mailto:info@example.org?subject=Hello%20world', 'mailto:info@example.org?subject=Hello%20world'],
    ['HTTPS://EXAMPLE.ORG', 'https://example.org/'],
  ])('preserves the source for copy and accepts the reviewed destination for %s', (input, destination) => {
    const value = '\u2003' + input + '\n';
    expect(interpretResult(value)).toMatchObject({ value, openUrl: destination });
    expect(isAllowedOpenUrl(destination)).toBe(true);
    expect(isAllowedOpenUrl(value)).toBe(false);
  });

  it.each([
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

  it('keeps ordinary payloads as text', () => {
    const result = interpretResult('unrecognized:value');
    expect(result.kind).toBe('text');
    expect(result).not.toHaveProperty('openUrl');
  });

  it('blocks dangerous and unsupported protocols', () => {
    expect(isAllowedOpenUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedOpenUrl('data:text/html,hello')).toBe(false);
    expect(isAllowedOpenUrl('https://example.com')).toBe(true);
    expect(isAllowedOpenUrl('mailto:hello@example.com')).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    ' JAVASCRIPT:alert(1) ',
    '\u00a0data:text/html,hello\u00a0',
    'file:///etc/passwd',
    'chrome://settings',
    'https://example.com/\u0000hidden',
  ])('rejects dangerous, normalized, or controlled navigation input: %s', (value) => {
    expect(isAllowedOpenUrl(value)).toBe(false);
  });

  it('normalizes Unicode edge whitespace without mutating interior content', () => {
    expect(normalizePayload('\u2003 hello world \uFEFF')).toBe('hello world');
  });

  it('limits rendering while preserving the complete source for copy', () => {
    const value = 'x'.repeat(20_000);
    const displayed = displayPayload(value);
    expect(displayed.truncated).toBe(true);
    expect(displayed.text.length).toBeLessThan(value.length);
    expect(interpretResult(value).value).toBe(value);
  });
});
