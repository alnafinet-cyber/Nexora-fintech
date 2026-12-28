import type { LanguageCode, TranslationDictionary } from './types';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, getLanguageDirection, getLanguageInfo, normalizeLanguageCode } from './languages';
import { en } from './locales/en';
import { bn } from './locales/bn';
import { hi } from './locales/hi';
import { ar } from './locales/ar';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { de } from './locales/de';
import { pt } from './locales/pt';
import { zh } from './locales/zh';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { tr } from './locales/tr';
import { ru } from './locales/ru';
import { id } from './locales/id';
import { ur } from './locales/ur';

import { UI_TRANSLATIONS } from './uiTranslations';

export * from './types';
export { LanguageProvider, useLanguage } from './LanguageContext';
export { FullAppTranslator } from './FullAppTranslator';
export {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  detectBrowserLanguage,
  getLanguageDirection,
  getLanguageInfo,
  isLanguageCode,
  normalizeLanguageCode,
} from './languages';

export const DICTIONARIES: Record<LanguageCode, TranslationDictionary> = {
  en,
  bn,
  hi,
  ar,
  es,
  fr,
  de,
  pt,
  zh,
  ja,
  ko,
  tr,
  ru,
  id,
  ur,
};

export function getDictionary(code: LanguageCode): TranslationDictionary {
  return DICTIONARIES[code] || DICTIONARIES[DEFAULT_LANGUAGE];
}

function resolveDotPath(obj: unknown, path: string): string | undefined {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' && current.trim().length > 0 ? current : undefined;
}

/**
 * Resolves a translation key with automatic English fallback so raw keys are never displayed.
 */
export function translate(
  code: LanguageCode,
  key: string,
  vars?: Record<string, string | number>
): string {
  let template: string | undefined;
  if (key.startsWith('ui.')) {
    const subKey = key.slice(3);
    const uiPack = UI_TRANSLATIONS[code] || UI_TRANSLATIONS[DEFAULT_LANGUAGE];
    template = resolveDotPath(uiPack, subKey) ?? resolveDotPath(UI_TRANSLATIONS.en, subKey);
  } else {
    const dict = getDictionary(code);
    template = resolveDotPath(dict, key) ?? resolveDotPath(en, key);
  }
  if (!template) template = key;
  if (vars) {
    for (const [varName, val] of Object.entries(vars)) {
      template = template.replace(new RegExp(`\\{${varName}\\}`, 'g'), String(val));
    }
  }
  return template;
}

/**
 * Flattens a nested translation dictionary into dot-separated keys (used by QA tests).
 */
export function flattenDictionaryKeys(dict: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(dict)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenDictionaryKeys(v as Record<string, unknown>, next));
    } else if (typeof v === 'string') {
      keys.push(next);
    }
  }
  return keys.sort();
}
