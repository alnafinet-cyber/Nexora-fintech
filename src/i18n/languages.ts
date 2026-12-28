import type { LanguageCode, LanguageInfo, TextDirection } from './types';

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export const SUPPORTED_LANGUAGES: readonly LanguageInfo[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    flag: '🇺🇸',
    dir: 'ltr',
    locale: 'en-US',
    keywords: ['english', 'en', 'us', 'uk', 'international'],
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    flag: '🇧🇩',
    dir: 'ltr',
    locale: 'bn-BD',
    keywords: ['bengali', 'bangla', 'বাংলা', 'bn', 'bd', 'bangladesh'],
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    flag: '🇮🇳',
    dir: 'ltr',
    locale: 'hi-IN',
    keywords: ['hindi', 'हिन्दी', 'हिंदी', 'hi', 'in', 'india'],
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    flag: '🇸🇦',
    dir: 'rtl',
    locale: 'ar-SA',
    keywords: ['arabic', 'العربية', 'ar', 'sa', 'rtl', 'middle east'],
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    flag: '🇪🇸',
    dir: 'ltr',
    locale: 'es-ES',
    keywords: ['spanish', 'espanol', 'español', 'es', 'spain', 'latam'],
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    flag: '🇫🇷',
    dir: 'ltr',
    locale: 'fr-FR',
    keywords: ['french', 'francais', 'français', 'fr', 'france'],
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    flag: '🇩🇪',
    dir: 'ltr',
    locale: 'de-DE',
    keywords: ['german', 'deutsch', 'de', 'germany'],
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    flag: '🇧🇷',
    dir: 'ltr',
    locale: 'pt-BR',
    keywords: ['portuguese', 'portugues', 'português', 'pt', 'br', 'brazil', 'portugal'],
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    flag: '🇨🇳',
    dir: 'ltr',
    locale: 'zh-CN',
    keywords: ['chinese', 'mandarin', '中文', '简体', 'zh', 'cn', 'china'],
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    flag: '🇯🇵',
    dir: 'ltr',
    locale: 'ja-JP',
    keywords: ['japanese', '日本語', 'ja', 'jp', 'japan'],
  },
  {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    flag: '🇰🇷',
    dir: 'ltr',
    locale: 'ko-KR',
    keywords: ['korean', '한국어', 'ko', 'kr', 'korea'],
  },
  {
    code: 'tr',
    name: 'Turkish',
    nativeName: 'Türkçe',
    flag: '🇹🇷',
    dir: 'ltr',
    locale: 'tr-TR',
    keywords: ['turkish', 'turkce', 'türkçe', 'tr', 'turkey'],
  },
  {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    flag: '🇷🇺',
    dir: 'ltr',
    locale: 'ru-RU',
    keywords: ['russian', 'русский', 'ru', 'russia'],
  },
  {
    code: 'id',
    name: 'Indonesian',
    nativeName: 'Bahasa Indonesia',
    flag: '🇮🇩',
    dir: 'ltr',
    locale: 'id-ID',
    keywords: ['indonesian', 'bahasa', 'indonesia', 'id'],
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    flag: '🇵🇰',
    dir: 'rtl',
    locale: 'ur-PK',
    keywords: ['urdu', 'اردو', 'ur', 'pk', 'pakistan', 'rtl'],
  },
] as const;

const BY_CODE = new Map<LanguageCode, LanguageInfo>(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang])
);

const ALIAS_MAP = new Map<string, LanguageCode>();
for (const lang of SUPPORTED_LANGUAGES) {
  ALIAS_MAP.set(lang.code.toLowerCase(), lang.code);
  ALIAS_MAP.set(lang.name.toLowerCase(), lang.code);
  ALIAS_MAP.set(lang.nativeName.toLowerCase(), lang.code);
  ALIAS_MAP.set(lang.locale.toLowerCase(), lang.code);
  for (const kw of lang.keywords) {
    if (kw.length >= 2) ALIAS_MAP.set(kw.toLowerCase(), lang.code);
  }
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && BY_CODE.has(value as LanguageCode);
}

/**
 * Normalizes a language code, locale tag (e.g. "bn-BD"), or human name
 * (e.g. "Bengali", "বাংলা", "Arabic") into a canonical supported LanguageCode.
 */
export function normalizeLanguageCode(raw: unknown): LanguageCode {
  if (typeof raw !== 'string') return DEFAULT_LANGUAGE;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return DEFAULT_LANGUAGE;
  if (ALIAS_MAP.has(trimmed)) return ALIAS_MAP.get(trimmed)!;
  const base = trimmed.split(/[-_]/)[0];
  if (ALIAS_MAP.has(base)) return ALIAS_MAP.get(base)!;
  return DEFAULT_LANGUAGE;
}

export function getLanguageInfo(code: LanguageCode): LanguageInfo {
  return BY_CODE.get(code) || BY_CODE.get(DEFAULT_LANGUAGE)!;
}

export function getLanguageDirection(code: LanguageCode): TextDirection {
  return getLanguageInfo(code).dir;
}

export function detectBrowserLanguage(): LanguageCode {
  if (typeof navigator === 'undefined') return DEFAULT_LANGUAGE;
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const candidate of candidates) {
    const trimmed = candidate.trim().toLowerCase();
    const base = trimmed.split(/[-_]/)[0];
    if (ALIAS_MAP.has(trimmed)) return ALIAS_MAP.get(trimmed)!;
    if (ALIAS_MAP.has(base)) return ALIAS_MAP.get(base)!;
  }
  return DEFAULT_LANGUAGE;
}
