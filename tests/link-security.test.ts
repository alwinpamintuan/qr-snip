import { describe, expect, it } from 'vitest';
import { assessLinkSecurity, displayAddress } from '../src/core/link-security';

describe('link security assessment', () => {
  it('does not add friction to an ordinary HTTPS destination', () => {
    expect(assessLinkSecurity(new URL('https://example.com/path'))).toEqual({
      risks: [],
      hostname: { ascii: 'example.com', unicode: 'example.com' },
    });
  });

  it('conceals credentials even with an encoded password or repeated @', () => {
    const address = 'https://name@org:pass%20word@example.com:8080/a?q=1#top';
    expect(displayAddress(address, new URL(address))).toBe('https://••••@example.com:8080/a?q=1#top');
  });

  it.each([
    ['https://user:pass@xn--pple-43d.com', ['credentials', 'internationalized-domain']],
    ['https://192.168.1.2:8443', ['ip-address', 'local-network', 'unusual-port']],
    ['http://example.com', ['unencrypted']],
    ['https://user:pass@example.com', ['credentials']],
    ['https://xn--pple-43d.com', ['internationalized-domain']],
    ['https://127.0.0.1', ['ip-address', 'local-network']],
    ['https://10.2.3.4', ['ip-address', 'local-network']],
    ['https://172.31.2.4', ['ip-address', 'local-network']],
    ['https://192.168.2.4', ['ip-address', 'local-network']],
    ['https://printer.local', ['local-network']],
    ['https://printer.local.', ['local-network']],
    ['https://app.localhost.', ['local-network']],
    ['https://[::1]', ['ip-address', 'local-network']],
    ['https://[fd00::42]', ['ip-address', 'local-network']],
    ['https://[fe80::1]', ['ip-address', 'local-network']],
    ['https://[::ffff:192.168.1.1]', ['ip-address', 'local-network']],
    ['https://example.com:8443', ['unusual-port']],
  ])('maps the documented threat signal for %s', (url, expectedCodes) => {
    expect(assessLinkSecurity(new URL(url)).risks.map((risk) => risk.code)).toEqual(expectedCodes);
  });

  it.each(['https://10.example.org', 'https://[2001:db8::1]', 'https://[::ffff:203.0.113.1]'])(
    'does not flag a local network based on a partial match in %s', (url) => {
      expect(assessLinkSecurity(new URL(url)).risks).not.toContainEqual({ code: 'local-network' });
    },
  );

  it('provides both ASCII and Unicode hostname forms for the reviewed destination', () => {
    expect(assessLinkSecurity(new URL('https://xn--bcher-kva.example')).hostname).toEqual({
      ascii: 'xn--bcher-kva.example',
      unicode: 'bücher.example',
    });
  });
});
