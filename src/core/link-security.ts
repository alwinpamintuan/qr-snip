import { toUnicode } from 'punycode/';

export type LinkRisk = Readonly<{
  code: 'unencrypted' | 'credentials' | 'internationalized-domain' | 'ip-address' | 'local-network' | 'unusual-port';
  detail?: string;
}>;

export type LinkSecurityAssessment = Readonly<{
  risks: readonly LinkRisk[];
  hostname: Readonly<{
    ascii: string;
    unicode: string;
  }>;
}>;

const PRIVATE_IPV4_PATTERNS = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

export function assessLinkSecurity(url: URL): LinkSecurityAssessment {
  const risks: LinkRisk[] = [];

  const { protocol, username, password, hostname, port } = url;
  if (protocol === 'http:') risks.push({ code: 'unencrypted' });
  if (username || password) risks.push({ code: 'credentials' });
  if (hostname.split('.').some(label => label.startsWith('xn--'))) {
    risks.push({ code: 'internationalized-domain' });
  }
  if (isIpAddress(hostname)) risks.push({ code: 'ip-address' });
  if (isLocalNetworkHost(hostname)) risks.push({ code: 'local-network' });
  if (port) risks.push({ code: 'unusual-port', detail: port });

  return {
    risks,
    hostname: {
      ascii: hostname,
      unicode: toUnicode(hostname),
    },
  };
}

function isIpAddress(hostname: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':');
}

function isLocalNetworkHost(hostname: string): boolean {
  // URL canonicalizes IPv6 and converts dotted IPv4 tails to hexadecimal pairs.
  const host = hostname.replace(/\.$/, '');
  if (host.startsWith('[')) {
    const mapped = /^\[::ffff:([\da-f]{1,4}):([\da-f]{1,4})\]$/.exec(host);
    if (mapped) {
      const high = Number.parseInt(mapped[1]!, 16);
      const low = Number.parseInt(mapped[2]!, 16);
      return isPrivateIpv4([high >> 8, high & 255, low >> 8, low & 255].join('.'));
    }
    return host === '[::1]' || host === '[::]' || /^\[(?:f[cd][\da-f]{2}|fe[89ab][\da-f]):/.test(host);
  }
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || (isIpAddress(host) && isPrivateIpv4(host));
}

function isPrivateIpv4(host: string): boolean {
  return host === '0.0.0.0' || PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host));
}

/** Format from the parsed address so userinfo cannot leak through alternate URL spellings. */
export function displayAddress(raw: string, url: URL): string {
  if (!url.username && !url.password) return raw;
  return url.protocol + '//••••@' + url.host + url.pathname + url.search + url.hash;
}
