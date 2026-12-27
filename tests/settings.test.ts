import { expect, it, vi } from 'vitest';
import { loadSettings } from '../src/application/settings-store';
import { DEFAULT_SETTINGS, migrateSettings } from '../src/core/settings';

it('retires the v2 install default while preserving explicit rescan and current stay preferences', () => {
  expect(migrateSettings({ version: 2, afterCopy: 'stay' }).afterCopy).toBe('close');
  expect(migrateSettings({ version: 2, afterCopy: 'scan' }).afterCopy).toBe('scan');
  expect(migrateSettings({ ...DEFAULT_SETTINGS, afterCopy: 'stay' }).afterCopy).toBe('stay');
});

it('sanitizes individual preferences and ignores unknown versions', () => {
  const saved = {
    ...DEFAULT_SETTINGS, accent: 'spectrum', afterOpen: 'scan',
    theme: 'dark', decoderDiagnostics: 'yes', confirmOpen: true,
  };
  expect(migrateSettings(saved)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', confirmOpen: true });
  expect(migrateSettings({ ...saved, version: 99, decoderDiagnostics: true })).toEqual(DEFAULT_SETTINGS);
});

it('persists only recognized settings and avoids rewriting a clean record', async () => {
  const data = { settings: { ...DEFAULT_SETTINGS, theme: 'dark', unexpected: 'discard' } };
  const storage = {
    get: async () => data,
    set: vi.fn(async (items: Record<string, unknown>) => { Object.assign(data, items); }),
  };
  await loadSettings(storage);
  expect(data.settings).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  await loadSettings(storage);
  expect(storage.set).toHaveBeenCalledOnce();
});
