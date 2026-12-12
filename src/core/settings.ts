export const SETTINGS_SCHEMA_VERSION = 2 as const;
export const THEMES = ['system', 'light', 'dark'] as const;
export const ACCENTS = ['graphite', 'blue', 'violet', 'mint', 'peach'] as const;
export const COPY_BEHAVIORS = ['stay', 'close', 'scan'] as const;

export type Settings = Readonly<{
  version: typeof SETTINGS_SCHEMA_VERSION;
  theme: typeof THEMES[number];
  accent: typeof ACCENTS[number];
  afterCopy: typeof COPY_BEHAVIORS[number];
  showDetails: boolean;
  confirmOpen: boolean;
  decoderDiagnostics: boolean;
}>;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  version: SETTINGS_SCHEMA_VERSION,
  theme: 'system',
  accent: 'graphite',
  afterCopy: 'stay',
  showDetails: false,
  confirmOpen: false,
  decoderDiagnostics: false,
});

function choice<T extends string>(choices: readonly T[], value: unknown, fallback: T): T {
  return choices.find((item) => item === value) ?? fallback;
}

export function migrateSettings(value: unknown): Settings {
  if (!isRecord(value)) return DEFAULT_SETTINGS;
  if (value.version !== undefined && value.version !== 0 && value.version !== 1
    && value.version !== SETTINGS_SCHEMA_VERSION) return DEFAULT_SETTINGS;
  return {
    version: SETTINGS_SCHEMA_VERSION,
    theme: choice(THEMES, value.theme, DEFAULT_SETTINGS.theme),
    accent: choice(ACCENTS, value.accent, DEFAULT_SETTINGS.accent),
    afterCopy: value.version !== SETTINGS_SCHEMA_VERSION && value.closeAfterCopy === true
      ? 'close' : choice(COPY_BEHAVIORS, value.afterCopy, DEFAULT_SETTINGS.afterCopy),
    showDetails: value.showDetails === true,
    confirmOpen: value.confirmOpen === true,
    decoderDiagnostics: value.decoderDiagnostics === true,
  };
}

export function isSettings(value: unknown): value is Settings {
  if (!isRecord(value)) return false;
  return Object.entries(migrateSettings(value)).every(([key, field]) => value[key] === field);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
