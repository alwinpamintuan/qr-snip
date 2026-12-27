import { expect, it } from 'vitest';
import { assessLinkSecurity, displayAddress } from '../src/core/link-security';

it('conceals encoded credentials and repeated @ while showing both forms of an IDN', () => {
  const raw = 'https://name@org:pass%20word@xn--bcher-kva.example/a?q=1#top';
  const url = new URL(raw);
  expect(displayAddress(raw, url)).toBe('https://••••@xn--bcher-kva.example/a?q=1#top');
  expect(assessLinkSecurity(url)).toEqual({
    hostname: { ascii: 'xn--bcher-kva.example', unicode: 'bücher.example' },
    risks: [{ code: 'credentials' }, { code: 'internationalized-domain' }],
  });
});

it('reports every applicable risk on a local HTTP address', () => {
  expect(assessLinkSecurity(new URL('http://192.168.1.2:8443')).risks).toEqual([
    { code: 'unencrypted' }, { code: 'ip-address' }, { code: 'local-network' },
    { code: 'unusual-port', detail: '8443' },
  ]);
});

it.each([
  '127.0.0.1', '10.2.3.4', '172.31.2.4', '169.254.0.1', 'printer.local.', 'app.localhost',
  '[::1]', '[fd00::42]', '[fe80::1]', '[::ffff:192.168.1.1]',
])('flags local destination %s', host => {
  expect(assessLinkSecurity(new URL(`https://${host}`)).risks).toContainEqual({ code: 'local-network' });
});

it.each(['10.example.org', '172.32.0.1', '[::ffff:203.0.113.1]'])(
  'avoids a local warning for %s', host => {
    expect(assessLinkSecurity(new URL(`https://${host}`)).risks).not.toContainEqual({ code: 'local-network' });
  },
);
