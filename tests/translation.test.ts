import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  clearTranslationMemoryCacheForTests,
  detectLanguageByScript,
  detectLanguages,
  getTranslationUsageSummary,
  isNumericOrBrandOnly,
  maskProtectedContent,
  restoreProtectedContent,
  translateTexts,
} from '../server/translation.ts';
import { FINANCIAL_GLOSSARY, findReviewedDictionaryMatch } from '../server/translation-glossary.ts';
import { SUPPORTED_LANGUAGES } from '../src/i18n/languages.ts';

const tempFiles: string[] = [];

function createTempStatePath(): string {
  const filePath = path.join(
    os.tmpdir(),
    `nexora-translate-test-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
  );
  tempFiles.push(filePath);
  return filePath;
}

afterEach(() => {
  while (tempFiles.length > 0) {
    const file = tempFiles.pop()!;
    clearTranslationMemoryCacheForTests(file);
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch {
      // ignore cleanup failures
    }
  }
});

describe('Nexora Google Cloud Translation Service', () => {
  it('skips pure numeric values, currencies, formulas, and brand tokens', () => {
    assert.equal(isNumericOrBrandOnly('$1,250.50'), true);
    assert.equal(isNumericOrBrandOnly('৳5,000'), true);
    assert.equal(isNumericOrBrandOnly('100 USD'), true);
    assert.equal(isNumericOrBrandOnly('12.5%'), true);
    assert.equal(isNumericOrBrandOnly('M = P * (1 + r)^n'), true);
    assert.equal(isNumericOrBrandOnly('Nexora Fintech'), true);
    assert.equal(isNumericOrBrandOnly('Nexora AI'), true);
    assert.equal(isNumericOrBrandOnly('Start saving early for retirement'), false);
    assert.equal(isNumericOrBrandOnly('Save $200 per month with Compound Interest'), false);
  });

  it('masks and restores protected numbers, currencies, formulas, URLs, brands, and glossary terms', () => {
    const input =
      'Nexora Fintech shows Compound Interest on $10,000.00 (12.5% APY) in USD at https://nexora.app/learn using A = P*(1+r)^n.';
    const { maskedText, tokens, glossaryTermsApplied } = maskProtectedContent(input, 'bn');

    assert.ok(tokens.length >= 6);
    assert.ok(glossaryTermsApplied >= 1);
    assert.equal(maskedText.includes('Nexora Fintech'), false);
    assert.equal(maskedText.includes('$10,000.00'), false);
    assert.equal(maskedText.includes('12.5%'), false);
    assert.equal(maskedText.includes('https://nexora.app/learn'), false);
    assert.equal(maskedText.includes('Compound Interest'), false);

    const { restored, allTokensRestored } = restoreProtectedContent(maskedText, tokens);
    assert.equal(allTokensRestored, true);
    assert.ok(restored.includes('Nexora Fintech'));
    assert.ok(restored.includes('চক্রবৃদ্ধি সুদ'));
    assert.ok(restored.includes('$10,000.00'));
    assert.ok(restored.includes('12.5%'));
    assert.ok(restored.includes('USD'));
    assert.ok(restored.includes('https://nexora.app/learn'));
    assert.ok(restored.includes('A = P*(1+r)^n'));
  });

  it('detects dropped protection tokens and fails closed', () => {
    const { tokens } = maskProtectedContent('Save $500 every month with Nexora AI.', 'es');
    const broken = 'Ahorra cada mes.';
    const { allTokensRestored } = restoreProtectedContent(broken, tokens);
    assert.equal(allTokensRestored, false);
  });

  it('covers all 15 supported languages in every reviewed glossary entry', () => {
    assert.ok(FINANCIAL_GLOSSARY.length >= 10);
    for (const entry of FINANCIAL_GLOSSARY) {
      for (const lang of SUPPORTED_LANGUAGES) {
        assert.ok(
          entry.translations[lang.code] && entry.translations[lang.code].trim().length > 0,
          `Missing glossary translation for "${entry.term}" in "${lang.code}"`
        );
      }
    }
  });

  it('uses reviewed glossary and static dictionary matches without calling the API', async () => {
    const stateFilePath = createTempStatePath();
    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      throw new Error('Should not call API for reviewed terms');
    };

    const glossaryDirect = findReviewedDictionaryMatch('Compound Interest', 'bn');
    assert.equal(glossaryDirect?.source, 'glossary');
    assert.equal(glossaryDirect?.translation, 'চক্রবৃদ্ধি সুদ');

    const result = await translateTexts(
      {
        texts: ['Compound Interest', '$250.00', 'Settings'],
        targetLanguage: 'bn',
        sourceLanguage: 'en',
      },
      { apiKey: 'test-secret-key', stateFilePath, fetchImpl: mockFetch }
    );

    assert.equal(fetchCalls, 0);
    assert.equal(result.items[0].provider, 'glossary');
    assert.equal(result.items[0].translatedText, 'চক্রবৃদ্ধি সুদ');
    assert.equal(result.items[1].provider, 'numeric_bypass');
    assert.equal(result.items[1].translatedText, '$250.00');
    assert.equal(result.items[2].provider, 'reviewed_dictionary');
    assert.equal(result.apiCharactersCharged, 0);
  });

  it('sends API key via x-goog-api-key header, maps zh to zh-CN, and caches repeat requests', async () => {
    const stateFilePath = createTempStatePath();
    const seenRequests: Array<{ url: string; apiKeyHeader: string | null; target: string }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const body = JSON.parse(String(init?.body)) as { q: string[]; target: string };
      seenRequests.push({
        url,
        apiKeyHeader: headers.get('x-goog-api-key'),
        target: body.target,
      });
      return new Response(
        JSON.stringify({
          data: {
            translations: body.q.map((masked) => ({
              translatedText: `翻译:${masked}`,
              detectedSourceLanguage: 'en',
            })),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const text = 'Build a steady portfolio using $500 monthly contributions with Nexora Fintech.';
    const first = await translateTexts(
      { texts: [text], targetLanguage: 'zh' },
      { apiKey: 'super-secret-key-123', stateFilePath, fetchImpl: mockFetch }
    );

    assert.equal(seenRequests.length, 1);
    assert.equal(seenRequests[0].url.includes('super-secret-key-123'), false);
    assert.equal(seenRequests[0].apiKeyHeader, 'super-secret-key-123');
    assert.equal(seenRequests[0].target, 'zh-CN');
    assert.equal(first.items[0].provider, 'google_translate');
    assert.ok(first.items[0].translatedText.includes('$500'));
    assert.ok(first.items[0].translatedText.includes('Nexora Fintech'));

    const second = await translateTexts(
      { texts: [text], targetLanguage: 'zh' },
      { apiKey: 'super-secret-key-123', stateFilePath, fetchImpl: mockFetch }
    );

    assert.equal(seenRequests.length, 1);
    assert.equal(second.items[0].provider, 'cache');
    assert.equal(second.items[0].cached, true);
    assert.equal(second.items[0].translatedText, first.items[0].translatedText);

    const usage = getTranslationUsageSummary({ apiKey: 'super-secret-key-123', stateFilePath });
    assert.equal(usage.apiRequests, 1);
    assert.equal(usage.cacheHits, 1);
    assert.ok(usage.charactersUsed > 0);
  });

  it('enforces daily character quota and falls back gracefully without throwing', async () => {
    const stateFilePath = createTempStatePath();
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      throw new Error('Quota check should block this request');
    };

    const result = await translateTexts(
      { texts: ['This sentence is longer than ten characters.'], targetLanguage: 'fr' },
      { apiKey: 'test-key', stateFilePath, dailyCharQuota: 10, fetchImpl: mockFetch }
    );

    assert.equal(calls, 0);
    assert.equal(result.items[0].provider, 'fallback_quota_exceeded');
    assert.equal(result.items[0].fallback, true);
    assert.equal(result.items[0].translatedText, 'This sentence is longer than ten characters.');
    assert.equal(result.usage.quotaBlocked, 1);
  });

  it('falls back gracefully when API key is missing or upstream fails', async () => {
    const stateFilePath = createTempStatePath();
    const unconfigured = await translateTexts(
      { texts: ['Smart spending habits reduce financial stress.'], targetLanguage: 'de' },
      { apiKey: '', geminiApiKey: '', stateFilePath }
    );
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.items[0].provider, 'fallback_unconfigured');
    assert.equal(unconfigured.items[0].fallback, true);

    const failingFetch: typeof fetch = async () => new Response('Server error', { status: 503 });
    const failed = await translateTexts(
      { texts: ['Smart spending habits reduce financial stress.'], targetLanguage: 'de' },
      { apiKey: 'test-key', stateFilePath, fetchImpl: failingFetch }
    );
    assert.equal(failed.items[0].provider, 'fallback_api_error');
    assert.equal(failed.items[0].fallback, true);
    assert.equal(failed.usage.apiFailures, 1);
  });

  it('supports auto source-language detection via API and local script fallback', async () => {
    assert.equal(detectLanguageByScript('আমার সঞ্চয় লক্ষ্য').language, 'bn');
    assert.equal(detectLanguageByScript('मेरा निवेश लक्ष्य').language, 'hi');
    assert.equal(detectLanguageByScript('صندوق الطوارئ').language, 'ar');
    assert.equal(detectLanguageByScript('میری بچت کا ہدف ہے').language, 'ur');
    assert.equal(detectLanguageByScript('貯蓄目標を設定').language, 'ja');
    assert.equal(detectLanguageByScript('비상금 만들기').language, 'ko');
    assert.equal(detectLanguageByScript('复利增长').language, 'zh');
    assert.equal(detectLanguageByScript('Сложные проценты').language, 'ru');

    const stateFilePath = createTempStatePath();
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      assert.equal(String(input).endsWith('/detect'), true);
      assert.equal(headers.get('x-goog-api-key'), 'detect-secret');
      return new Response(
        JSON.stringify({
          data: {
            detections: [[{ language: 'es', confidence: 0.99 }]],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const detected = await detectLanguages(
      { texts: ['Quiero ahorrar dinero cada mes'] },
      { apiKey: 'detect-secret', stateFilePath, fetchImpl: mockFetch }
    );
    assert.equal(detected.fallback, false);
    assert.equal(detected.items[0].language, 'es');
    assert.equal(detected.items[0].provider, 'google_translate');

    const fallbackDetect = await detectLanguages(
      { texts: ['আমার বাজেট'] },
      { apiKey: '', stateFilePath }
    );
    assert.equal(fallbackDetect.fallback, true);
    assert.equal(fallbackDetect.items[0].language, 'bn');
    assert.equal(fallbackDetect.items[0].provider, 'script_heuristic');
  });

  it('uses Gemini fallback when Google Translate key is unset, protects tokens, and caches repeats', async () => {
    const stateFilePath = createTempStatePath();
    let calls = 0;
    const text = 'Save $500 monthly with Nexora Fintech for long-term stability.';

    const mockGemini = async ({ texts }: { texts: string[] }) => {
      calls += 1;
      return {
        translations: texts.map((t) => `অনুবাদ: ${t}`),
      };
    };

    const first = await translateTexts(
      { texts: [text], targetLanguage: 'bn', sourceLanguage: 'en' },
      { apiKey: '', geminiApiKey: 'mock-gemini', geminiTranslateImpl: mockGemini, stateFilePath }
    );

    assert.equal(calls, 1);
    assert.equal(first.configured, true);
    assert.equal(first.items[0].provider, 'gemini_translate');
    assert.equal(first.items[0].fallback, false);
    assert.ok(first.items[0].translatedText.includes('$500'));
    assert.ok(first.items[0].translatedText.includes('Nexora Fintech'));

    const second = await translateTexts(
      { texts: [text], targetLanguage: 'bn', sourceLanguage: 'en' },
      { apiKey: '', geminiApiKey: 'mock-gemini', geminiTranslateImpl: mockGemini, stateFilePath }
    );

    assert.equal(calls, 1);
    assert.equal(second.items[0].provider, 'cache');
    assert.equal(second.items[0].cached, true);
    assert.equal(second.items[0].translatedText, first.items[0].translatedText);
  });

  it('chunks large Gemini translation batches and retries once on transient errors', async () => {
    const stateFilePath = createTempStatePath();
    const chunkSizes: number[] = [];
    let failFirstChunkOnce = true;

    const mockGemini = async ({ texts }: { texts: string[] }) => {
      chunkSizes.push(texts.length);
      if (failFirstChunkOnce) {
        failFirstChunkOnce = false;
        throw new Error('Transient timeout');
      }
      return {
        translations: texts.map((t, idx) => `ترجمة ${idx}: ${t}`),
      };
    };

    const articleTexts = Array.from({ length: 10 }, (_, i) => `Financial lesson sentence number ${i + 1}.`);
    const result = await translateTexts(
      { texts: articleTexts, targetLanguage: 'ar', sourceLanguage: 'en' },
      { apiKey: '', geminiApiKey: 'mock-gemini', geminiTranslateImpl: mockGemini, stateFilePath }
    );

    assert.deepEqual(chunkSizes, [8, 8, 2]);
    assert.equal(result.items.every((item) => !item.fallback && item.provider === 'gemini_translate'), true);
    assert.equal(result.statusNote, undefined);
  });
});
