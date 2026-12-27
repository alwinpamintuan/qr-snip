import englishMessages from '../../public/_locales/en/messages.json';
import { SnipperApplication } from '../../src/application/snipper-application';
import type { DecodeOutcome } from '../../src/core/decode';
import { CropDecoder } from '../../src/decoder/qr-decoder';
import { DEFAULT_SETTINGS } from '../../src/core/settings';
import { createI18n, type MessageCatalog } from '../../src/core/i18n';
import { SnipperView } from '../../src/ui/scanner/snipper-view';

type CatalogEntry = Readonly<{
  message: string;
  placeholders?: Readonly<Record<string, Readonly<{ content: string }>>>;
}>;

const query = new URLSearchParams(location.search);
const catalog: MessageCatalog = {
  getMessage(key, substitutions) {
    if (key === '@@bidi_dir') return query.get('dir') === 'rtl' ? 'rtl' : 'ltr';
    const entry = (englishMessages as Record<string, CatalogEntry>)[key];
    if (!entry) return '';
    const values = typeof substitutions === 'string' ? [substitutions] : substitutions ?? [];
    const message = entry.message.replace(/\$([A-Z_]+)\$/g, (_, name: string) => {
      const token = entry.placeholders?.[name.toLowerCase()]?.content;
      return token ? values[Number(token.slice(1)) - 1] ?? '' : '';
    });
    return query.get('pseudo') === 'long' ? `⟦${message} · extended localized words⟧` : message;
  },
};

const scenarios: Record<string, string> = {
  'long-link': 'https://tickets.example.org/train?ref=' + '1234567890'.repeat(36) + '&line=A%26B#seat',
  suspicious: 'http://user:pass@192.168.1.4:8080/path',
  wifi: '  WIFI:T:WPA;S:Guest network;P:local-secret;H:false;;\n',
  unsupported: '  ftp://user@example.org\n',
};

const detector = {
  async decode(_pixels: ImageData, signal: AbortSignal): Promise<DecodeOutcome> {
    if (query.get('scenario') === 'pending') {
      await new Promise<void>((resolve) => {
        window.addEventListener('finish-decode', () => resolve(), { once: true, signal });
        signal.addEventListener('abort', () => resolve(), { once: true });
      });
    }
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    const scenario = query.get('scenario') ?? 'happy';
    if (scenario === 'not-found') return { ok: false, reason: 'not-found' };
    return { ok: true, value: scenarios[scenario] ?? 'https://example.com/qr-snip' };
  },
  destroy() {},
};

function createScreenshot(): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(800, window.innerWidth);
  canvas.height = Math.max(600, window.innerHeight);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#eee';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

const i18n = createI18n(catalog);
const view = new SnipperView(i18n, 'e2e-harness', 'open');
const application = new SnipperApplication({
  view,
  t: i18n.t,
  decoder: new CropDecoder(() => view.snapshot, detector),
  copy: view.copy,
  open: async url => {
    if (query.has('failOnce')) {
      query.delete('failOnce');
      throw new Error('Tab creation failed');
    }
    document.body.dataset.opened = url;
    return true;
  },
});
application.start(createScreenshot(), {
  ...DEFAULT_SETTINGS,
  showDetails: query.has('expanded'),
  confirmOpen: query.has('confirm'),
  afterCopy: query.has('rescan') ? 'scan' : query.has('stay') ? 'stay' : DEFAULT_SETTINGS.afterCopy,
  afterOpen: query.has('keepOpen') ? 'stay' : DEFAULT_SETTINGS.afterOpen,
  decoderDiagnostics: query.has('diagnostics'),
});
