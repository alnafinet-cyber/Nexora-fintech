import type { LanguageCode } from '../src/i18n/types.ts';
import { en } from '../src/i18n/locales/en.ts';
import { bn } from '../src/i18n/locales/bn.ts';
import { hi } from '../src/i18n/locales/hi.ts';
import { ar } from '../src/i18n/locales/ar.ts';
import { es } from '../src/i18n/locales/es.ts';
import { fr } from '../src/i18n/locales/fr.ts';
import { de } from '../src/i18n/locales/de.ts';
import { pt } from '../src/i18n/locales/pt.ts';
import { zh } from '../src/i18n/locales/zh.ts';
import { ja } from '../src/i18n/locales/ja.ts';
import { ko } from '../src/i18n/locales/ko.ts';
import { tr } from '../src/i18n/locales/tr.ts';
import { ru } from '../src/i18n/locales/ru.ts';
import { id } from '../src/i18n/locales/id.ts';
import { ur } from '../src/i18n/locales/ur.ts';
import { UI_TRANSLATIONS } from '../src/i18n/uiTranslations.ts';

export const GLOSSARY_VERSION = 'v1';

/**
 * Pure locale dictionary map safe to import in Node/Express (no browser/Firebase globals).
 */
export const SERVER_DICTIONARIES: Record<LanguageCode, Record<string, unknown>> = {
  en: { ...(en as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.en },
  bn: { ...(bn as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.bn },
  hi: { ...(hi as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.hi },
  ar: { ...(ar as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.ar },
  es: { ...(es as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.es },
  fr: { ...(fr as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.fr },
  de: { ...(de as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.de },
  pt: { ...(pt as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.pt },
  zh: { ...(zh as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.zh },
  ja: { ...(ja as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.ja },
  ko: { ...(ko as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.ko },
  tr: { ...(tr as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.tr },
  ru: { ...(ru as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.ru },
  id: { ...(id as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.id },
  ur: { ...(ur as unknown as Record<string, unknown>), ui: UI_TRANSLATIONS.ur },
};

/**
 * Brand names and financial/regulatory acronyms that must NEVER be translated.
 * Ordered longest-first when building matching patterns.
 */
export const PROTECTED_BRAND_TERMS: readonly string[] = [
  'Nexora fin-calculator',
  'Nexora AI',
  'Nexora',
  'FINRA',
  'BSEC',
  'SEBI',
  'SECP',
  'ESMA',
  'CFTC',
  'FDIC',
  'ASIC',
  'SWIFT',
  'IBAN',
  'REIT',
  'SEC',
  'DSE',
  'CSE',
  'FCA',
  'RBI',
  'SBP',
  'FSA',
  'GDP',
  'CPI',
  'APR',
  'APY',
  'ROI',
  'ETF',
  'NAV',
  'SIP',
  'EMI',
  'VAT',
  'GST',
];

export interface GlossaryEntry {
  term: string;
  category: 'concept' | 'investment' | 'banking' | 'planning';
  translations: Record<LanguageCode, string>;
}

/**
 * Reviewed financial terminology glossary for Nexora fin-calculator.
 * Applied via protected tokens before calling Google Cloud Translation API
 * so core financial concepts stay accurate and consistent across all 15 languages.
 */
export const FINANCIAL_GLOSSARY: readonly GlossaryEntry[] = [
  {
    term: 'Compound Interest',
    category: 'concept',
    translations: {
      en: 'Compound Interest',
      bn: 'চক্রবৃদ্ধি সুদ',
      hi: 'चक्रवृद्धि ब्याज',
      ar: 'الفائدة المركبة',
      es: 'Interés compuesto',
      fr: 'Intérêts composés',
      de: 'Zinseszins',
      pt: 'Juros compostos',
      zh: '复利',
      ja: '複利',
      ko: '복리',
      tr: 'Bileşik Faiz',
      ru: 'Сложные проценты',
      id: 'Bunga Majemuk',
      ur: 'مرکب سود',
    },
  },
  {
    term: 'Net Worth',
    category: 'planning',
    translations: {
      en: 'Net Worth',
      bn: 'মোট নিট সম্পদ',
      hi: 'शुद्ध संपत्ति',
      ar: 'صافي الثروة',
      es: 'Patrimonio neto',
      fr: 'Valeur nette',
      de: 'Nettovermögen',
      pt: 'Patrimônio líquido',
      zh: '净资产',
      ja: '純資産',
      ko: '순자산',
      tr: 'Net Değer',
      ru: 'Чистый капитал',
      id: 'Kekayaan Bersih',
      ur: 'خالص مالیت',
    },
  },
  {
    term: 'Emergency Fund',
    category: 'planning',
    translations: {
      en: 'Emergency Fund',
      bn: 'জরুরি তহবিল',
      hi: 'आपातकालीन निधि',
      ar: 'صندوق الطوارئ',
      es: 'Fondo de emergencia',
      fr: "Fonds d'urgence",
      de: 'Notgroschen',
      pt: 'Fundo de emergência',
      zh: '应急基金',
      ja: '緊急予備資金',
      ko: '비상금',
      tr: 'Acil Durum Fonu',
      ru: 'Резервный фонд',
      id: 'Dana Darurat',
      ur: 'ہنگامی فنڈ',
    },
  },
  {
    term: 'Mutual Fund',
    category: 'investment',
    translations: {
      en: 'Mutual Fund',
      bn: 'মিউচুয়াল ফান্ড',
      hi: 'म्यूचुअल फंड',
      ar: 'صندوق الاستثمار المشترك',
      es: 'Fondo mutuo',
      fr: 'Fonds commun de placement',
      de: 'Investmentfonds',
      pt: 'Fundo mútuo',
      zh: '共同基金',
      ja: '投資信託',
      ko: '뮤추얼 펀드',
      tr: 'Yatırım Fonu',
      ru: 'Паевой инвестиционный фонд',
      id: 'Reksa Dana',
      ur: 'میوچل فنڈ',
    },
  },
  {
    term: 'Diversification',
    category: 'investment',
    translations: {
      en: 'Diversification',
      bn: 'বিনিয়োগ বৈচিত্র্য',
      hi: 'विविधीकरण',
      ar: 'التنويع الاستثماري',
      es: 'Diversificación',
      fr: 'Diversification',
      de: 'Diversifikation',
      pt: 'Diversificação',
      zh: '多元化配置',
      ja: '分散投資',
      ko: '분산 투자',
      tr: 'Çeşitlendirme',
      ru: 'Диверсификация',
      id: 'Diversifikasi',
      ur: 'تنوع',
    },
  },
  {
    term: 'Inflation',
    category: 'concept',
    translations: {
      en: 'Inflation',
      bn: 'মুদ্রাস্ফীতি',
      hi: 'मुद्रास्फीति',
      ar: 'التضخم',
      es: 'Inflación',
      fr: 'Inflation',
      de: 'Inflation',
      pt: 'Inflação',
      zh: '通货膨胀',
      ja: 'インフレ',
      ko: '인플레이션',
      tr: 'Enflasyon',
      ru: 'Инфляция',
      id: 'Inflasi',
      ur: 'مہنگائی',
    },
  },
  {
    term: 'Liquidity',
    category: 'concept',
    translations: {
      en: 'Liquidity',
      bn: 'তারল্য',
      hi: 'तरलता',
      ar: 'السيولة',
      es: 'Liquidez',
      fr: 'Liquidité',
      de: 'Liquidität',
      pt: 'Liquidez',
      zh: '流动性',
      ja: '流動性',
      ko: '유동성',
      tr: 'Likidite',
      ru: 'Ликвидность',
      id: 'Likuiditas',
      ur: 'سیالیت',
    },
  },
  {
    term: 'Amortization',
    category: 'banking',
    translations: {
      en: 'Amortization',
      bn: 'ঋণ পরিশোধ সূচি',
      hi: 'ऋण परिशोधन',
      ar: 'الاستهلاك المالي',
      es: 'Amortización',
      fr: 'Amortissement',
      de: 'Tilgung',
      pt: 'Amortização',
      zh: '摊销',
      ja: '償却',
      ko: '상환',
      tr: 'Amortisman',
      ru: 'Амортизация долга',
      id: 'Amortisasi',
      ur: 'قرض کی قسط بندی',
    },
  },
  {
    term: 'Cash Flow',
    category: 'planning',
    translations: {
      en: 'Cash Flow',
      bn: 'নগদ প্রবাহ',
      hi: 'नकदी प्रवाह',
      ar: 'التدفق النقدي',
      es: 'Flujo de caja',
      fr: 'Flux de trésorerie',
      de: 'Cashflow',
      pt: 'Fluxo de caixa',
      zh: '现金流',
      ja: 'キャッシュフロー',
      ko: '현금 흐름',
      tr: 'Nakit Akışı',
      ru: 'Денежный поток',
      id: 'Arus Kas',
      ur: 'نقد بہاؤ',
    },
  },
  {
    term: 'Savings Goal',
    category: 'planning',
    translations: {
      en: 'Savings Goal',
      bn: 'সঞ্চয় লক্ষ্য',
      hi: 'बचत लक्ष्य',
      ar: 'هدف الادخار',
      es: 'Meta de ahorro',
      fr: "Objectif d'épargne",
      de: 'Sparziel',
      pt: 'Meta de poupança',
      zh: '储蓄目标',
      ja: '貯蓄目標',
      ko: '저축 목표',
      tr: 'Tasarruf Hedefi',
      ru: 'Цель накоплений',
      id: 'Target Tabungan',
      ur: 'بچت کا ہدف',
    },
  },
  {
    term: 'Asset Allocation',
    category: 'investment',
    translations: {
      en: 'Asset Allocation',
      bn: 'সম্পদ বণ্টন',
      hi: 'परिसंपत्ति आवंटन',
      ar: 'توزيع الأصول',
      es: 'Asignación de activos',
      fr: "Allocation d'actifs",
      de: 'Vermögensaufteilung',
      pt: 'Alocação de ativos',
      zh: '资产配置',
      ja: '資産配分',
      ko: '자산 배분',
      tr: 'Varlık Dağılımı',
      ru: 'Распределение активов',
      id: 'Alokasi Aset',
      ur: 'اثاثہ جات کی تقسیم',
    },
  },
  {
    term: 'Fixed Deposit',
    category: 'banking',
    translations: {
      en: 'Fixed Deposit',
      bn: 'স্থায়ী আমানত',
      hi: 'सावधि जमा',
      ar: 'الوديعة الثابتة',
      es: 'Depósito a plazo fijo',
      fr: 'Dépôt à terme',
      de: 'Festgeld',
      pt: 'Depósito a prazo fixo',
      zh: '定期存款',
      ja: '定期預金',
      ko: '정기 예금',
      tr: 'Vadeli Mevduat',
      ru: 'Срочный депозит',
      id: 'Deposito Berjangka',
      ur: 'میعادی ڈپازٹ',
    },
  },
  {
    term: 'Principal',
    category: 'banking',
    translations: {
      en: 'Principal',
      bn: 'আসল টাকা',
      hi: 'मूलधन',
      ar: 'رأس المال الأساسي',
      es: 'Capital principal',
      fr: 'Capital initial',
      de: 'Grundkapital',
      pt: 'Valor principal',
      zh: '本金',
      ja: '元本',
      ko: '원금',
      tr: 'Anapara',
      ru: 'Основная сумма',
      id: 'Pokok Pinjaman',
      ur: 'اصل رقم',
    },
  },
  {
    term: 'Interest Rate',
    category: 'banking',
    translations: {
      en: 'Interest Rate',
      bn: 'সুদের হার',
      hi: 'ब्याज दर',
      ar: 'سعر الفائدة',
      es: 'Tasa de interés',
      fr: "Taux d'intérêt",
      de: 'Zinssatz',
      pt: 'Taxa de juros',
      zh: '利率',
      ja: '金利',
      ko: '이자율',
      tr: 'Faiz Oranı',
      ru: 'Процентная ставка',
      id: 'Suku Bunga',
      ur: 'شرح سود',
    },
  },
];

let englishReverseIndex: Map<string, string[]> | null = null;
const glossaryExactIndex = new Map<string, GlossaryEntry>();
for (const entry of FINANCIAL_GLOSSARY) {
  glossaryExactIndex.set(entry.term.toLowerCase(), entry);
}

function flattenStrings(
  obj: Record<string, unknown>,
  prefix = '',
  out: Array<[string, string]> = []
): Array<[string, string]> {
  for (const [key, value] of Object.entries(obj)) {
    const pathKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out.push([pathKey, value]);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenStrings(value as Record<string, unknown>, pathKey, out);
    }
  }
  return out;
}

function getEnglishReverseIndex(): Map<string, string[]> {
  if (englishReverseIndex) return englishReverseIndex;
  const index = new Map<string, string[]>();
  const flat = flattenStrings(SERVER_DICTIONARIES.en);
  for (const [keyPath, value] of flat) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    // Skip strings with runtime interpolation placeholders so partial matches never corrupt output
    if (/\{\w+\}/.test(trimmed)) continue;
    const existing = index.get(trimmed);
    if (existing) {
      existing.push(keyPath);
    } else {
      index.set(trimmed, [keyPath]);
    }
  }
  englishReverseIndex = index;
  return index;
}

function lookupNestedKey(dict: Record<string, unknown>, dotPath: string): string | null {
  const parts = dotPath.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return null;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' && current.trim() ? current : null;
}

/**
 * Checks whether a trimmed string already has an exact reviewed native translation
 * in Nexora's 15-language localization dictionaries or reviewed financial glossary.
 * Avoids unnecessary Google Cloud Translation API calls.
 */
export function findReviewedDictionaryMatch(
  text: string,
  targetLanguage: LanguageCode
): { translation: string; source: 'reviewed_dictionary' | 'glossary' } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const glossaryHit = glossaryExactIndex.get(trimmed.toLowerCase());
  if (glossaryHit) {
    const localized = glossaryHit.translations[targetLanguage];
    if (localized) {
      return { translation: localized, source: 'glossary' };
    }
  }

  if (targetLanguage === 'en') return null;

  const reverse = getEnglishReverseIndex();
  const keys = reverse.get(trimmed);
  if (!keys || keys.length === 0) return null;

  const targetDict = SERVER_DICTIONARIES[targetLanguage];
  if (!targetDict) return null;

  for (const keyPath of keys) {
    const candidate = lookupNestedKey(targetDict, keyPath);
    if (candidate) {
      return { translation: candidate, source: 'reviewed_dictionary' };
    }
  }

  return null;
}

export function getGlossaryEntries(targetLanguage?: LanguageCode): Array<{
  term: string;
  category: GlossaryEntry['category'];
  translation?: string;
  translations?: Record<LanguageCode, string>;
}> {
  return FINANCIAL_GLOSSARY.map((entry) =>
    targetLanguage
      ? {
          term: entry.term,
          category: entry.category,
          translation: entry.translations[targetLanguage] || entry.term,
        }
      : {
          term: entry.term,
          category: entry.category,
          translations: entry.translations,
        }
  );
}
