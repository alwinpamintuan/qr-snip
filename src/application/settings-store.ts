import { isSettings, migrateSettings, type Settings } from '../core/settings';

const SETTINGS_STORAGE_KEY = 'settings';

type SettingsStorage = Readonly<{
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
}>;

export async function loadSettings(storage: SettingsStorage): Promise<Settings> {
  const stored = await storage.get(SETTINGS_STORAGE_KEY);
  const value = stored[SETTINGS_STORAGE_KEY];
  const settings = migrateSettings(value);
  if (!isSettings(value)) await saveSettings(storage, settings);
  return settings;
}

export async function saveSettings(storage: SettingsStorage, settings: Settings): Promise<void> {
  await storage.set({ [SETTINGS_STORAGE_KEY]: settings });
}
