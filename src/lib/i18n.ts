import Storage from 'expo-sqlite/kv-store';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform, Settings } from 'react-native';

import { en } from '@/locales/en';
import { ro } from '@/locales/ro';

export type Language = 'ro' | 'en';
/** Each in its own language, so everyone finds theirs. */
export const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'ro', label: 'Română' },
  { id: 'en', label: 'English' },
];

const STORAGE_KEY = 'language';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ro };
  }
}

/** The first language in the phone's settings, such as "ro-RO". */
function phoneLocale(): string {
  if (Platform.OS === 'ios') return Settings.get('AppleLanguages')?.[0] ?? '';
  return I18nManager.getConstants().localeIdentifier ?? '';
}

function initialLanguage(): Language {
  const chosen = Storage.getItemSync(STORAGE_KEY);
  if (chosen === 'ro' || chosen === 'en') return chosen;
  return phoneLocale().toLowerCase().startsWith('ro') ? 'ro' : 'en';
}

i18next.use(initReactI18next).init({
  lng: initialLanguage(),
  fallbackLng: 'en',
  resources: { ro: { translation: ro }, en: { translation: en } },
  // The texts are bundled, so the first screen already has them.
  initAsync: false,
  interpolation: { escapeValue: false },
});

export function setLanguage(language: Language) {
  Storage.setItemSync(STORAGE_KEY, language);
  i18next.changeLanguage(language);
}

export { i18next };
