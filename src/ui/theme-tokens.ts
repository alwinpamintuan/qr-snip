import type { Settings } from '../core/settings';

type Accent = Readonly<{ fill: string; frame: string; swatch: string }>;

const accents = {
  graphite: { fill: 'var(--qr-primary)', frame: '#fff', swatch: '#52555a' },
  blue: { fill: 'light-dark(#315e95, #acc9eb)', frame: '#a2c9f7', swatch: '#597da7' },
  violet: { fill: 'light-dark(#624992, #cebcf2)', frame: '#c9b4f5', swatch: '#8066a9' },
  mint: { fill: 'light-dark(#206457, #9ed9c8)', frame: '#94d9c4', swatch: '#468274' },
  peach: { fill: 'light-dark(#93482e, #f0bda5)', frame: '#f1b596', swatch: '#ac684a' },
} satisfies Record<Settings['accent'], Accent>;

export function themeStyles(scope: ':host' | ':root'): string {
  const match = (attr: string) => scope === ':host' ? `:host(${attr})` : `:root${attr}`;
  return `
    ${scope} {
      color-scheme: light dark;
      --qr-typography-font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      font-family: var(--qr-typography-font-family);
      --qr-primary: light-dark(#292b2f, #eeeeef);
      --qr-on-primary: light-dark(#fff, #18191b);
      --qr-surface: light-dark(#fafafa, #202124);
      --qr-on-surface: light-dark(#1a1b1e, #f5f5f6);
      --qr-on-surface-variant: light-dark(#56595f, #bcbec3);
      --qr-warning: light-dark(#875100, #f5bd72);
      --qr-error: light-dark(#a72620, #ffb4ab);
      --qr-switch: light-dark(#82848a, #707277);
      --qr-active: light-dark(#fff, #55565a);
      --qr-ease: cubic-bezier(.23, 1, .32, 1);
      --qr-exit: 100ms;
      --qr-reveal: 125ms;
      --qr-fast: 120ms;
      --qr-enter: 160ms;
    }
    ${match('[data-theme="light"]')} { color-scheme: light; }
    ${match('[data-theme="dark"]')} { color-scheme: dark; }
    ${Object.entries(accents).map(([name, accent]) => {
      const attr = `[data-accent="${name}"]`;
      const selector = name === 'graphite' ? scope : match(attr);
      return `${selector}, ${attr} {
        --fill: ${accent.fill}; --frame: ${accent.frame}; --swatch: ${accent.swatch};
      }`;
    }).join('\n')}
  `;
}
