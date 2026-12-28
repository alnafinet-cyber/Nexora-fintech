import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SUPPORTED_LANGUAGES,
  flattenDictionaryKeys,
  getDictionary,
  getLanguageDirection,
  normalizeLanguageCode,
  translate,
} from '../src/i18n/index.ts';
import { UI_TRANSLATIONS } from '../src/i18n/uiTranslations.ts';
import { formatMoney } from '../src/lib/money.ts';

const REQUIRED_CODES = [
  'en',
  'bn',
  'hi',
  'ar',
  'es',
  'fr',
  'de',
  'pt',
  'zh',
  'ja',
  'ko',
  'tr',
  'ru',
  'id',
  'ur',
] as const;

describe('Nexora global multilingual system', () => {
  it('registers all 15 required languages with accurate metadata and RTL flags', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    for (const required of REQUIRED_CODES) {
      assert.ok(codes.includes(required), `Missing required language code: ${required}`);
    }
    assert.equal(SUPPORTED_LANGUAGES.length, 15);

    for (const lang of SUPPORTED_LANGUAGES) {
      assert.ok(lang.name.trim().length > 0, `${lang.code} missing English name`);
      assert.ok(lang.nativeName.trim().length > 0, `${lang.code} missing native name`);
      assert.ok(lang.flag.trim().length > 0, `${lang.code} missing flag`);
      assert.ok(lang.locale.trim().length > 0, `${lang.code} missing BCP-47 locale`);
      const expectedDir = lang.code === 'ar' || lang.code === 'ur' ? 'rtl' : 'ltr';
      assert.equal(lang.dir, expectedDir, `${lang.code} dir mismatch`);
      assert.equal(getLanguageDirection(lang.code), expectedDir);
    }
  });

  it('has zero missing or empty translation keys across all 15 locale dictionaries', () => {
    const enDict = getDictionary('en');
    const enKeys = flattenDictionaryKeys(enDict as unknown as Record<string, unknown>);
    assert.ok(enKeys.length > 150, 'English dictionary should be comprehensive');

    for (const code of REQUIRED_CODES) {
      const dict = getDictionary(code);
      const keys = flattenDictionaryKeys(dict as unknown as Record<string, unknown>);
      const keySet = new Set(keys);

      for (const k of enKeys) {
        assert.ok(keySet.has(k), `[${code}] missing translation key: ${k}`);
        const value = translate(code, k);
        assert.ok(value.trim().length > 0, `[${code}] empty value for key: ${k}`);
        assert.notEqual(value, k, `[${code}] leaked raw key: ${k}`);
      }
    }
  });

  it('has zero missing or empty ui.* keys across all 15 UI_TRANSLATIONS packs', () => {
    const enUiKeys = flattenDictionaryKeys(
      UI_TRANSLATIONS.en as unknown as Record<string, unknown>
    );
    assert.ok(enUiKeys.length > 80, 'UI_TRANSLATIONS.en should cover all UI sections');

    for (const code of REQUIRED_CODES) {
      const pack = UI_TRANSLATIONS[code];
      assert.ok(pack, `[${code}] missing UI_TRANSLATIONS pack`);
      const keySet = new Set(
        flattenDictionaryKeys(pack as unknown as Record<string, unknown>)
      );

      for (const k of enUiKeys) {
        assert.ok(keySet.has(k), `[${code}] missing UI translation key: ui.${k}`);
        const value = translate(code, `ui.${k}`);
        assert.ok(value.trim().length > 0, `[${code}] empty value for key: ui.${k}`);
        assert.notEqual(value, `ui.${k}`, `[${code}] leaked raw key: ui.${k}`);
      }
    }
  });

  it('interpolates variables and falls back to English gracefully', () => {
    const bnToast = translate('bn', 'languageSelector.savedToast', { language: 'বাংলা' });
    assert.ok(bnToast.includes('বাংলা'), `Expected interpolated native name in: ${bnToast}`);

    const arLimit = translate('ar', 'ai.charactersLeft', { count: 42 });
    assert.ok(arLimit.includes('42'), `Expected interpolated count in: ${arLimit}`);

    const enHint = translate('en', 'calculate.currencyHint', { currency: 'BDT' });
    assert.ok(enHint.includes('BDT'));

    // Unknown code safely normalizes to English
    assert.equal(normalizeLanguageCode('xx-UNKNOWN'), 'en');
  });

  it('normalizes language codes, locale tags, English names, and native scripts', () => {
    assert.equal(normalizeLanguageCode('bn-BD'), 'bn');
    assert.equal(normalizeLanguageCode('Bengali'), 'bn');
    assert.equal(normalizeLanguageCode('বাংলা'), 'bn');
    assert.equal(normalizeLanguageCode('ar-SA'), 'ar');
    assert.equal(normalizeLanguageCode('Arabic'), 'ar');
    assert.equal(normalizeLanguageCode('اردو'), 'ur');
    assert.equal(normalizeLanguageCode('Português'), 'pt');
    assert.equal(normalizeLanguageCode('Bahasa Indonesia'), 'id');
    assert.equal(normalizeLanguageCode('日本語'), 'ja');
    assert.equal(normalizeLanguageCode('한국어'), 'ko');
    assert.equal(normalizeLanguageCode('Русский'), 'ru');
    assert.equal(normalizeLanguageCode('Türkçe'), 'tr');
  });

  it('keeps currency strictly independent of UI display locale', () => {
    const enBdt = formatMoney(1000, 'BDT', 2, 'en-US');
    const bnBdt = formatMoney(1000, 'BDT', 2, 'bn-BD');
    const arBdt = formatMoney(1000, 'BDT', 2, 'ar-SA');
    const frBdt = formatMoney(1000, 'BDT', 2, 'fr-FR');

    // None of them may switch BDT into USD/EUR/SAR!
    for (const formatted of [enBdt, bnBdt, arBdt, frBdt]) {
      assert.ok(
        !/\$|USD|EUR|€|SAR|ر\.س/.test(formatted),
        `Locale formatting unexpectedly altered currency BDT -> ${formatted}`
      );
      assert.ok(
        /BDT|৳|টাকা/.test(formatted),
        `Expected BDT symbol or ISO code to be preserved in: ${formatted}`
      );
    }
  });
});
