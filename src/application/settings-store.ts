import { isSettings, migrateSettings, type Settings } from '../core/settings';

type SettingsStorage = Readonly<{
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
}>;

export async function loadSettings(storage: SettingsStorage): Promise<Settings> {
  const { settings: value } = await storage.get('settings');
  if (isSettings(value)) return value;
  const settings = migrateSettings(value);
  await saveSettings(storage, settings);
  return settings;
}

export function saveSettings(storage: SettingsStorage, settings: Settings): Promise<void> {
  return storage.set({ settings });
}
