import { isLanguageCode } from '../../src/i18n/languages.ts';
import type { LanguageCode } from '../../src/i18n/types.ts';

const MAX_UI_BATCH_SIZE = 40;
const MAX_UI_TEXT_LENGTH = 600;
const MAX_UI_CACHE_ENTRIES = 6_000;
const TRANSLATE_FETCH_TIMEOUT_MS = 6_000;

const uiCache = new Map<string, string>();
let gtxBlockedUntil = 0;
let myMemoryBlockedUntil = 0;

const BRAND_EXACT_SKIP = new Set([
  'nexora',
  'nexora ai',
  'nexora fin-calculator',
  'nexora fintech',
  'nexora financial',
  'daraz',
  'chaldal',
  'shwapno',
  'amazon',
  'walmart',
  'target',
  'flipkart',
  'google',
  'apple',
]);

// Standalone ISO currency codes / tiny UI tokens that should stay untouched
const CURRENCY_CODE_ONLY =
  /^(?:USD|BDT|EUR|GBP|INR|JPY|KRW|CNY|CAD|AUD|SAR|AED|TRY|RUB|IDR|PKR|SGD|MYR|PHP|THB|VND|ZAR|NGN|KES|EGP|GLOBAL|ALL|RTL|LTR|AI|FAQ|PDF|CSV|JSON|URL|API|HTTP|HTTPS)$/i;

const PURE_NON_TEXT = /^[\s\d.,:;!?()[\]{}<>+\-*/=%$£€₹৳¥₩₽₺฿₫|&@#^~`'"\\–—•·…✓×→←↑↓°]+$/;
const COMPACT_MONEY_ONLY =
  /^(?:[+\-−]?\s?(?:[$€£¥₹৳₺₽₩₫]|Tk\.?|Rs\.?|BDT|USD|EUR|GBP|INR|JPY|KRW|CNY|CAD|AUD|SAR|AED|PKR|SGD)\s?[\d,.]+\s?[KMBT]?|[+\-−]?\s?[\d,.]+\s?(?:[KMBT]|%)(?:\s?\/?\s?(?:yr|yrs|mo|m|d))?)$/i;
const XML_TAG_TEST_RE = /<\/?[a-zA-Z][^>]*>/;
const XML_TAG_STRIP_RE = /<\/?[a-zA-Z][^>]*>/g;

function sanitizeTranslatedOutput(raw: string, original: string): string {
  if (!raw) return original;
  // Strip any stray XML/XLIFF tags (e.g. <g id="1">...</g>) returned by MT engines
  const stripped = raw.replace(XML_TAG_STRIP_RE, '').replace(/\s{2,}/g, ' ').trim();
  if (!stripped || /MYMEMORY WARNING/i.test(stripped)) return original;
  // If original had a specific currency symbol, reject translations that silently mutate it (e.g. ৳ -> $)
  const origSymbols = original.match(/[৳$€£₹¥₩₽₺₫]/g);
  if (origSymbols && origSymbols.some((sym) => !stripped.includes(sym))) {
    return original;
  }
  return stripped;
}

function toGoogleTranslateCode(code: LanguageCode): string {
  if (code === 'zh') return 'zh-CN';
  return code;
}

function detectSourceLang(text: string): string {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  return 'en';
}

function shouldBypassUiTranslation(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_UI_TEXT_LENGTH) return true;
  if (PURE_NON_TEXT.test(trimmed)) return true;
  if (COMPACT_MONEY_ONLY.test(trimmed)) return true;
  if (XML_TAG_TEST_RE.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (BRAND_EXACT_SKIP.has(trimmed.toLowerCase())) return true;
  if (CURRENCY_CODE_ONLY.test(trimmed)) return true;
  return false;
}

function maskBrandTokens(text: string): { masked: string; restore: (s: string) => string } {
  const tokens: Array<{ key: string; val: string }> = [];
  let idx = 0;
  const masked = text.replace(
    /\b(Nexora fin-calculator|Nexora FinTech|Nexora Fintech|Nexora Financial|Nexora AI|Nexora)\b/g,
    (m) => {
      const key = `__NXB${idx++}__`;
      tokens.push({ key, val: m });
      return key;
    }
  );
  return {
    masked,
    restore: (out: string) => {
      let res = out;
      for (const tok of tokens) {
        const re = new RegExp(tok.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        res = res.replace(re, tok.val);
      }
      return res;
    },
  };
}

function setCache(key: string, value: string): void {
  if (uiCache.size >= MAX_UI_CACHE_ENTRIES) {
    const oldest = uiCache.keys().next().value;
    if (oldest) uiCache.delete(oldest);
  }
  uiCache.set(key, value);
}

async function fetchGoogleTranslateSingle(text: string, target: string): Promise<string | null> {
  if (Date.now() < gtxBlockedUntil) return null;
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    target
  )}&dt=t&q=${encodeURIComponent(text)}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TRANSLATE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NexoraFintech/1.0)',
        Accept: 'application/json',
      },
    });
    if (res.status === 429 || res.status === 403) {
      gtxBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const joined = data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('');
    return joined.trim() ? joined : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMyMemorySingle(text: string, target: string): Promise<string | null> {
  if (Date.now() < myMemoryBlockedUntil) return null;
  const src = detectSourceLang(text);
  const tgt = target === 'zh-CN' ? 'zh-CN' : target;
  if (src === tgt) return text;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    text
  )}&langpair=${encodeURIComponent(`${src}|${tgt}`)}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TRANSLATE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.status === 429) {
      myMemoryBlockedUntil = Date.now() + 3 * 60 * 1000;
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseStatus?: number;
      quotaFinished?: boolean;
      responseData?: { translatedText?: string };
    };
    if (data.quotaFinished) {
      myMemoryBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    const translated = data.responseData?.translatedText?.trim();
    if (!translated || /MYMEMORY WARNING/i.test(translated)) return null;
    if (/<\/?[a-zA-Z][^>]*>/.test(translated)) {
      const cleaned = sanitizeTranslatedOutput(translated, text);
      return cleaned === text ? null : cleaned;
    }
    return translated;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function translateSingleWithFallback(text: string, target: string): Promise<string> {
  // 1. Try Google GTX first when not circuit-broken
  const gtx = await fetchGoogleTranslateSingle(text, target);
  if (gtx) return gtx;

  // 2. Reliable quota-free fallback: MyMemory API
  const mm = await fetchMyMemorySingle(text, target);
  if (mm) return mm;

  return text;
}

/**
 * Translates a chunk of single-line UI strings quickly, automatically falling back
 * to MyMemory when Google GTX returns 429/rate-limit errors.
 */
async function translateChunkFast(texts: string[], target: string): Promise<string[]> {
  if (texts.length === 0) return [];
  if (texts.length === 1) {
    return [await translateSingleWithFallback(texts[0], target)];
  }

  // Fast batched GTX path when healthy
  if (Date.now() >= gtxBlockedUntil && texts.every((t) => !t.includes('\n'))) {
    const joined = texts.join('\n');
    if (joined.length <= 1800) {
      const translatedBlock = await fetchGoogleTranslateSingle(joined, target);
      if (translatedBlock) {
        const parts = translatedBlock.split('\n');
        if (parts.length === texts.length && parts.every((p) => p.trim().length > 0)) {
          return parts.map((p) => p.trim());
        }
      }
    }
  }

  // Reliable parallel fallback via MyMemory (throttled safely per chunk)
  return Promise.all(texts.map((t) => translateSingleWithFallback(t, target)));
}

export interface UiTranslateResult {
  targetLanguage: LanguageCode;
  translations: string[];
  cacheHits: number;
  translatedCount: number;
}

export async function translateUiStrings(params: {
  texts: unknown;
  targetLanguage: unknown;
}): Promise<UiTranslateResult> {
  const rawLang =
    typeof params.targetLanguage === 'string' ? params.targetLanguage.trim().toLowerCase() : '';
  if (!isLanguageCode(rawLang)) {
    throw new Error('Unsupported target language.');
  }
  const targetLanguage: LanguageCode = rawLang;
  const gtxCode = toGoogleTranslateCode(targetLanguage);

  if (!Array.isArray(params.texts)) {
    throw new Error('texts must be an array of strings.');
  }

  const input = params.texts
    .slice(0, MAX_UI_BATCH_SIZE)
    .map((entry) => (typeof entry === 'string' ? entry.slice(0, MAX_UI_TEXT_LENGTH) : ''));

  const output = new Array<string>(input.length);
  const pending: Array<{
    idx: number;
    trimmed: string;
    leading: string;
    trailing: string;
    cacheKey: string;
  }> = [];
  let cacheHits = 0;

  for (let i = 0; i < input.length; i++) {
    const raw = input[i];
    if (shouldBypassUiTranslation(raw)) {
      output[i] = raw;
      continue;
    }

    const leading = raw.match(/^\s*/)?.[0] || '';
    const trailing = raw.match(/\s*$/)?.[0] || '';
    const trimmed = raw.trim();
    const cacheKey = `${targetLanguage}|${trimmed}`;
    const hit = uiCache.get(cacheKey);
    if (hit !== undefined) {
      output[i] = `${leading}${hit}${trailing}`;
      cacheHits += 1;
    } else {
      pending.push({ idx: i, trimmed, leading, trailing, cacheKey });
    }
  }

  if (pending.length > 0) {
    const uniqueTexts: string[] = [];
    const textToUniqueIdx = new Map<string, number>();
    for (const p of pending) {
      if (!textToUniqueIdx.has(p.trimmed)) {
        textToUniqueIdx.set(p.trimmed, uniqueTexts.length);
        uniqueTexts.push(p.trimmed);
      }
    }

    const maskedList = uniqueTexts.map((t) => maskBrandTokens(t));
    const CHUNK_SIZE = 8;
    const translatedUnique = new Array<string>(uniqueTexts.length);

    const chunkPromises: Array<Promise<void>> = [];
    for (let start = 0; start < maskedList.length; start += CHUNK_SIZE) {
      const slice = maskedList.slice(start, start + CHUNK_SIZE);
      chunkPromises.push(
        translateChunkFast(
          slice.map((m) => m.masked),
          gtxCode
        ).then((resList) => {
          resList.forEach((resText, offset) => {
            const pos = start + offset;
            const restored = slice[offset].restore(resText.trim() || uniqueTexts[pos]);
            translatedUnique[pos] = sanitizeTranslatedOutput(restored, uniqueTexts[pos]);
          });
        })
      );
    }

    await Promise.all(chunkPromises);

    for (const p of pending) {
      const uIdx = textToUniqueIdx.get(p.trimmed)!;
      const finalText = translatedUnique[uIdx] || p.trimmed;
      if (finalText !== p.trimmed) {
        setCache(p.cacheKey, finalText);
      }
      output[p.idx] = `${p.leading}${finalText}${p.trailing}`;
    }
  }

  return {
    targetLanguage,
    translations: output,
    cacheHits,
    translatedCount: pending.length,
  };
}
