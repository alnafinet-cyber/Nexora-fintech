import { apiRequest } from '../lib/api';
import type { LanguageCode } from '../i18n/types';

export type ClientTranslationProvider =
  | 'google_translate'
  | 'gemini_translate'
  | 'cache'
  | 'reviewed_dictionary'
  | 'glossary'
  | 'numeric_bypass'
  | 'same_language'
  | 'bypass'
  | 'fallback_unconfigured'
  | 'fallback_quota_exceeded'
  | 'fallback_api_error'
  | 'fallback_protection_check';

export interface TranslatedItem {
  originalText: string;
  translatedText: string;
  detectedSourceLanguage: string;
  provider: ClientTranslationProvider;
  cached: boolean;
  fallback: boolean;
  glossaryTermsApplied: number;
  protectedTokensCount: number;
}

export interface TranslationUsageSnapshot {
  date: string;
  configured: boolean;
  provider: 'google_cloud_translation_v2';
  charactersUsed: number;
  dailyCharQuota: number;
  charsRemaining: number;
  apiRequests: number;
  dailyRequestQuota: number;
  requestsRemaining: number;
  cacheHits: number;
  cacheEntries: number;
  reviewedSkips: number;
  numericSkips: number;
  glossaryHits: number;
  apiFailures: number;
  quotaBlocked: number;
  supportedLanguageCount: number;
  glossaryTermCount: number;
  glossaryVersion: string;
}

export interface TranslateBatchResponse {
  items: TranslatedItem[];
  targetLanguage: LanguageCode;
  configured: boolean;
  apiCharactersCharged: number;
  apiRequestsMade: number;
  statusNote?: string;
  usage: TranslationUsageSnapshot;
}

export interface DetectLanguageItem {
  text: string;
  language: string;
  confidence: number;
  provider: 'google_translate' | 'script_heuristic' | 'fallback';
}

export interface DetectBatchResponse {
  items: DetectLanguageItem[];
  configured: boolean;
  fallback: boolean;
  statusNote?: string;
}

const MAX_CLIENT_CACHE_ENTRIES = 300;
const clientCache = new Map<string, TranslatedItem>();

function cacheKey(targetLanguage: LanguageCode, sourceLanguage: string, text: string): string {
  return `${sourceLanguage || 'auto'}|${targetLanguage}|${text}`;
}

function rememberItem(targetLanguage: LanguageCode, sourceLanguage: string, item: TranslatedItem): void {
  // Never permanently cache fallback responses so retry picks up live results later
  if (item.fallback) return;
  const key = cacheKey(targetLanguage, sourceLanguage, item.originalText.trim());
  if (clientCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
    const oldest = clientCache.keys().next().value;
    if (oldest) clientCache.delete(oldest);
  }
  clientCache.set(key, item);
}

/**
 * Translates dynamic text through Nexora's centralized backend translation service.
 * Reuses an in-memory client cache to prevent duplicate network requests on re-renders.
 */
export async function translateDynamicTexts(params: {
  texts: string[];
  targetLanguage: LanguageCode;
  sourceLanguage?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{
  items: TranslatedItem[];
  configured: boolean;
  statusNote?: string;
  hasFallback: boolean;
}> {
  const sourceLanguage = (params.sourceLanguage || '').trim().toLowerCase();
  const resolved: Array<TranslatedItem | null> = new Array(params.texts.length).fill(null);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  for (let i = 0; i < params.texts.length; i++) {
    const raw = params.texts[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      resolved[i] = {
        originalText: raw,
        translatedText: raw,
        detectedSourceLanguage: sourceLanguage || 'und',
        provider: 'bypass',
        cached: false,
        fallback: false,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    const hit = clientCache.get(cacheKey(params.targetLanguage, sourceLanguage, trimmed));
    if (hit) {
      resolved[i] = { ...hit, originalText: raw, cached: true };
    } else {
      missingIndices.push(i);
      missingTexts.push(raw);
    }
  }

  if (missingTexts.length === 0) {
    return {
      items: resolved as TranslatedItem[],
      configured: true,
      hasFallback: false,
    };
  }

  const dynamicTimeoutMs =
    params.timeoutMs ?? (missingTexts.length > 3 ? 35_000 : 18_000);

  const response = await apiRequest<TranslateBatchResponse>('/api/translate', {
    method: 'POST',
    body: JSON.stringify({
      texts: missingTexts,
      targetLanguage: params.targetLanguage,
      sourceLanguage: sourceLanguage || undefined,
    }),
    signal: params.signal,
    timeoutMs: dynamicTimeoutMs,
  });

  let hasFallback = false;
  for (let idx = 0; idx < missingIndices.length; idx++) {
    const targetIdx = missingIndices[idx];
    const item = response.items[idx];
    if (item) {
      rememberItem(params.targetLanguage, sourceLanguage, item);
      if (item.fallback) hasFallback = true;
      resolved[targetIdx] = item;
    } else {
      hasFallback = true;
      resolved[targetIdx] = {
        originalText: missingTexts[idx],
        translatedText: missingTexts[idx],
        detectedSourceLanguage: 'und',
        provider: 'fallback_api_error',
        cached: false,
        fallback: true,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
    }
  }

  return {
    items: resolved as TranslatedItem[],
    configured: response.configured,
    statusNote: response.statusNote,
    hasFallback,
  };
}

export async function detectDynamicTextLanguage(
  text: string,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<DetectLanguageItem | null> {
  const res = await apiRequest<DetectBatchResponse>('/api/translate/detect', {
    method: 'POST',
    body: JSON.stringify({ texts: [text] }),
    signal: options?.signal,
    timeoutMs: options?.timeoutMs ?? 8_000,
  });
  return res.items[0] || null;
}

export async function fetchTranslationUsage(
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<TranslationUsageSnapshot> {
  return apiRequest<TranslationUsageSnapshot>('/api/translate/usage', {
    method: 'GET',
    signal: options?.signal,
    timeoutMs: options?.timeoutMs ?? 8_000,
  });
}

export function clearClientTranslationCache(): void {
  clientCache.clear();
}
