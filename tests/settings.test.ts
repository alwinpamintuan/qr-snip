import { describe, expect, it, vi } from 'vitest';
import { loadSettings } from '../src/application/settings-store';
import { DEFAULT_SETTINGS, migrateSettings } from '../src/core/settings';

describe('versioned settings', () => {
  it('closes on success by default and carries over the previous rescan preference', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ afterCopy: 'close', afterOpen: 'close' });
    expect(migrateSettings({ version: 2, afterCopy: 'stay' })).toEqual(DEFAULT_SETTINGS);
    expect(migrateSettings({ version: 2, afterCopy: 'scan' }).afterCopy).toBe('scan');
    const saved = { ...DEFAULT_SETTINGS, afterCopy: 'stay', afterOpen: 'stay' };
    expect(migrateSettings(saved)).toEqual(saved);
    expect(migrateSettings({ ...saved, afterOpen: 'scan' }).afterOpen).toBe('close');
  });

  it('retires Spectrum without changing other preferences or selected solid accents', () => {
    const saved = { ...DEFAULT_SETTINGS, theme: 'dark', afterCopy: 'scan', confirmOpen: true };
    expect(migrateSettings({ ...saved, accent: 'spectrum' })).toEqual({ ...saved, accent: 'graphite' });
    for (const accent of ['blue', 'violet', 'mint', 'peach']) {
      expect(migrateSettings({ ...saved, accent })).toEqual({ ...saved, accent });
    }
  });

  it('uses privacy-preserving defaults for missing or malformed data', () => {
    expect(migrateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(migrateSettings({ version: 99, theme: 'dark', closeAfterCopy: true })).toEqual(DEFAULT_SETTINGS);
  });

  it('migrates the pre-versioned development shape', () => {
    expect(migrateSettings({ theme: 'auto', closeAfterCopy: true, decoderDiagnostics: true })).toEqual({
      ...DEFAULT_SETTINGS, afterCopy: 'close', decoderDiagnostics: true,
    });
  });

  it('sanitizes individual fields in the current schema', () => {
    expect(migrateSettings({ version: DEFAULT_SETTINGS.version, theme: 'neon', confirmOpen: 'yes', decoderDiagnostics: true })).toEqual({
      ...DEFAULT_SETTINGS, decoderDiagnostics: true,
    });
  });

  it('preserves v1 copy behavior and validates the new choices independently', () => {
    expect(migrateSettings({ version: 1, closeAfterCopy: true, theme: 'dark' }))
      .toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', afterCopy: 'close' });
    expect(migrateSettings({ version: 2, accent: 'mint', afterCopy: 'auto', confirmOpen: true }))
      .toEqual({ ...DEFAULT_SETTINGS, accent: 'mint', confirmOpen: true });
  });

  it('removes unknown fields from storage once and leaves clean settings untouched', async () => {
    const data = { settings: { ...DEFAULT_SETTINGS, theme: 'dark', unexpected: 'discard' } };
    const storage = {
      get: async () => data,
      set: vi.fn(async (items: Record<string, unknown>) => { Object.assign(data, items); }),
    };
    const expected = { ...DEFAULT_SETTINGS, theme: 'dark' };
    expect(await loadSettings(storage)).toEqual(expected);
    expect(data.settings).toEqual(expected);
    await loadSettings(storage);
    expect(storage.set).toHaveBeenCalledOnce();
  });
});
