import type english from '../../public/_locales/en/messages.json';

export type MessageKey = keyof typeof english;
export type MessageSubstitutions = string | readonly string[];
export type Translator = (key: MessageKey, substitutions?: MessageSubstitutions) => string;

export type MessageCatalog = Readonly<{
  getMessage(key: MessageKey | '@@bidi_dir', substitutions?: string | string[]): string;
}>;

export type I18n = Readonly<{
  direction: 'ltr' | 'rtl';
  t: Translator;
}>;

export function createI18n(catalog: MessageCatalog): I18n {
  return {
    direction: catalog.getMessage('@@bidi_dir') === 'rtl' ? 'rtl' : 'ltr',
    t: (key, substitutions) => {
      const normalized = typeof substitutions === 'string'
        ? substitutions
        : substitutions === undefined ? undefined : [...substitutions];
      const message = catalog.getMessage(key, normalized);
      if (!message) throw new Error(`Missing localized message: ${key}`);
      return message;
    },
  };
}
