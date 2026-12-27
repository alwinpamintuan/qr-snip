import englishMessages from '../../public/_locales/en/messages.json';
import { SnipperApplication } from '../../src/application/snipper-application';
import type { DecodeOptions, DecodeOutcome, QrDecoder } from '../../src/core/decode';
import type { PixelCrop } from '../../src/core/selection';
import { DEFAULT_SETTINGS } from '../../src/core/settings';
import { createI18n, type MessageCatalog } from '../../src/i18n/messages';
import { copyText } from '../../src/platform/clipboard';
import { SnipperView } from '../../src/ui/scanner/snipper-view';

type CatalogEntry = Readonly<{
  message: string;
  placeholders?: Readonly<Record<string, Readonly<{ content: string }>>>;
}>;

const query = new URLSearchParams(location.search);
const messages: unknown[] = [];
const state = document.querySelector<HTMLOutputElement>('#test-state')!;
const catalog: MessageCatalog = {
  getMessage(key, substitutions) {
    if (key === '@@bidi_dir') return query.get('dir') === 'rtl' ? 'rtl' : 'ltr';
    const entry = (englishMessages as Record<string, CatalogEntry>)[key];
    if (!entry) return '';
    const values = typeof substitutions === 'string' ? [substitutions] : substitutions ?? [];
    const placeholderValues = new Map(
      Object.entries(entry.placeholders ?? {}).map(([name, placeholder]) => {
        const index = Number(placeholder.content.slice(1)) - 1;
        return [name.toUpperCase(), values[index] ?? ''] as const;
      }),
    );
    const message = entry.message.replace(/\$([A-Z_]+)\$/g, (_, name: string) => placeholderValues.get(name) ?? '');
    return query.get('pseudo') === 'long' ? `⟦${message} · extended localized words⟧` : message;
  },
};

class DeterministicDecoder implements QrDecoder {
  async decode(
    screenshotUrl: string,
    crop: PixelCrop,
    signal: AbortSignal,
    options?: DecodeOptions,
  ): Promise<DecodeOutcome> {
    if (query.get('scenario') === 'pending') {
      await new Promise<void>((resolve) => {
        window.addEventListener('finish-decode', () => resolve(), { once: true, signal });
        signal.addEventListener('abort', () => resolve(), { once: true });
      });
    }
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    const diagnostics = options?.captureDiagnostics ? {
      diagnostics: {
        previewUrl: screenshotUrl,
        crop,
        width: crop.sw,
        height: crop.sh,
      },
    } : {};
    const scenario = query.get('scenario') ?? 'happy';
    if (scenario === 'not-found') return { ok: false, reason: 'not-found', ...diagnostics };
    if (scenario === 'long-link') {
      return { ok: true, value: 'https://tickets.example.org/train?ref=' + '1234567890'.repeat(36) + '&line=A%26B#seat', ...diagnostics };
    }
    if (scenario === 'suspicious') {
      return { ok: true, value: 'http://user:pass@192.168.1.4:8080/path', ...diagnostics };
    }
    if (scenario === 'wifi') {
      return { ok: true, value: '  WIFI:T:WPA;S:Guest network;P:local-secret;H:false;;\n', ...diagnostics };
    }
    if (scenario === 'unsupported') {
      return { ok: true, value: '  ftp://user@example.org\n', ...diagnostics };
    }
    return { ok: true, value: 'https://example.com/qr-snip', ...diagnostics };
  }

  destroy(): void {}
}

function createScreenshot(): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(800, window.innerWidth);
  canvas.height = Math.max(600, window.innerHeight);
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#f7effb');
  gradient.addColorStop(1, '#c9a8df');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#2d1738';
  context.font = '700 44px system-ui';
  context.fillText('Synthetic QR Snip screen', 64, 100);
  return canvas.toDataURL('image/png');
}

const i18n = createI18n(catalog);
const view = new SnipperView(i18n, 'e2e-harness', 'open');
const application = new SnipperApplication({
  view,
  t: i18n.t,
  decoder: new DeterministicDecoder(),
  copy: (value, signal) => copyText(value, signal, view.copyFallback),
  open: async url => {
    messages.push({ type: 'OPEN_RESULT', url });
    state.textContent = JSON.stringify(messages);
    return query.get('open') !== 'fail';
  },
});
application.start(createScreenshot(), {
  ...DEFAULT_SETTINGS,
  showDetails: query.has('expanded'),
  confirmOpen: query.has('confirm'),
  afterCopy: query.has('rescan') ? 'scan' : query.has('stay') ? 'stay' : DEFAULT_SETTINGS.afterCopy,
  afterOpen: query.has('keepOpen') ? 'stay' : DEFAULT_SETTINGS.afterOpen,
  decoderDiagnostics: query.get('diagnostics') === '1',
});
state.textContent = 'Harness ready';
