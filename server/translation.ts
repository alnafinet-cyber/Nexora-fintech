import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import type { LanguageCode } from '../src/i18n/types.ts';
import { SUPPORTED_LANGUAGES, getLanguageInfo, isLanguageCode } from '../src/i18n/languages.ts';
import {
  FINANCIAL_GLOSSARY,
  GLOSSARY_VERSION,
  PROTECTED_BRAND_TERMS,
  findReviewedDictionaryMatch,
} from './translation-glossary.ts';

const GOOGLE_TRANSLATE_BASE = 'https://translation.googleapis.com/language/translate/v2';
const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '.data');
const DEFAULT_STATE_FILE = path.join(DEFAULT_DATA_DIR, 'nexora-translation-state.json');

const MAX_CACHE_ENTRIES = 2000;
const MAX_DAILY_RECORDS = 30;
const REQUEST_TIMEOUT_MS = 10_000;
const GEMINI_TIMEOUT_MS = 25_000;
const GEMINI_CHUNK_SIZE = 8;
const GEMINI_RETRY_DELAY_MS = 300;

const SUPPORTED_CODE_SET = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

const GOOGLE_TARGET_MAP: Partial<Record<LanguageCode, string>> = {
  zh: 'zh-CN',
};

const CURRENCY_CODES_REGEX_PART =
  'USD|EUR|GBP|BDT|INR|PKR|SAR|AED|JPY|CNY|KRW|BRL|TRY|RUB|IDR|CAD|AUD|CHF|SGD|MYR|THB|PHP|VND|EGP|NGN|KES|ZAR|MXN|ARS|CLP|COP|SEK|NOK|DKK|PLN|CZK|HUF';

const ISO_LANG_TAG_RE = /^[a-z]{2,3}(?:-[a-zA-Z]{2,4})?$/;

export type TranslationProvider =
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
  provider: TranslationProvider;
  cached: boolean;
  fallback: boolean;
  glossaryTermsApplied: number;
  protectedTokensCount: number;
}

export interface TranslateBatchResult {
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

export interface DetectBatchResult {
  items: DetectLanguageItem[];
  configured: boolean;
  fallback: boolean;
  statusNote?: string;
}

interface CacheEntry {
  translatedText: string;
  detectedSourceLanguage: string;
  createdAt: string;
  lastAccessedAt: string;
  hitCount: number;
}

interface DailyUsageRecord {
  date: string;
  charactersUsed: number;
  apiRequests: number;
  cacheHits: number;
  reviewedSkips: number;
  numericSkips: number;
  glossaryHits: number;
  apiFailures: number;
  quotaBlocked: number;
}

interface TranslationStateFile {
  version: number;
  cache: Record<string, CacheEntry>;
  dailyUsage: Record<string, DailyUsageRecord>;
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

export type GeminiTranslateImpl = (params: {
  texts: string[];
  targetLanguage: LanguageCode;
  sourceLanguage: string;
  timeoutMs: number;
}) => Promise<{ translations: string[]; detectedSourceLanguages?: string[] }>;

export interface TranslationServiceOptions {
  apiKey?: string;
  geminiApiKey?: string;
  geminiTranslateImpl?: GeminiTranslateImpl;
  geminiTimeoutMs?: number;
  stateFilePath?: string;
  dailyCharQuota?: number;
  dailyRequestQuota?: number;
  maxTextLength?: number;
  maxBatchSize?: number;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

interface ResolvedConfig {
  apiKey: string;
  geminiApiKey: string;
  geminiTranslateImpl?: GeminiTranslateImpl;
  geminiTimeoutMs: number;
  stateFilePath: string;
  dailyCharQuota: number;
  dailyRequestQuota: number;
  maxTextLength: number;
  maxBatchSize: number;
  fetchImpl: typeof fetch;
  now: () => Date;
  timeoutMs: number;
}

export class TranslationValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TranslationValidationError';
    this.statusCode = statusCode;
  }
}

function parsePositiveIntEnv(raw: string | undefined, fallback: number, min = 1, max = 50_000_000): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min) return fallback;
  return Math.min(Math.floor(num), max);
}

function resolveConfig(options?: TranslationServiceOptions): ResolvedConfig {
  return {
    apiKey: (options?.apiKey !== undefined ? options.apiKey : process.env.GOOGLE_TRANSLATE_API_KEY || '').trim(),
    geminiApiKey: (options?.geminiApiKey !== undefined ? options.geminiApiKey : process.env.GEMINI_API_KEY || '').trim(),
    geminiTranslateImpl: options?.geminiTranslateImpl,
    geminiTimeoutMs: options?.geminiTimeoutMs ?? GEMINI_TIMEOUT_MS,
    stateFilePath: options?.stateFilePath || DEFAULT_STATE_FILE,
    dailyCharQuota:
      options?.dailyCharQuota ??
      parsePositiveIntEnv(process.env.GOOGLE_TRANSLATE_DAILY_CHAR_QUOTA, 250_000, 0),
    dailyRequestQuota:
      options?.dailyRequestQuota ??
      parsePositiveIntEnv(process.env.GOOGLE_TRANSLATE_DAILY_REQUEST_QUOTA, 1_000, 0),
    maxTextLength:
      options?.maxTextLength ??
      parsePositiveIntEnv(process.env.GOOGLE_TRANSLATE_MAX_TEXT_LENGTH, 4_000, 100, 20_000),
    maxBatchSize:
      options?.maxBatchSize ??
      parsePositiveIntEnv(process.env.GOOGLE_TRANSLATE_MAX_BATCH_SIZE, 25, 1, 100),
    fetchImpl: options?.fetchImpl || globalThis.fetch,
    now: options?.now || (() => new Date()),
    timeoutMs: options?.timeoutMs ?? REQUEST_TIMEOUT_MS,
  };
}

export function isTranslationConfigured(): boolean {
  return Boolean(
    (process.env.GOOGLE_TRANSLATE_API_KEY || '').trim() ||
      (process.env.GEMINI_API_KEY || '').trim()
  );
}

export function toGoogleLanguageCode(code: LanguageCode): string {
  return GOOGLE_TARGET_MAP[code] || code;
}

export function fromGoogleLanguageCode(code: string | undefined): string {
  if (!code || typeof code !== 'string') return 'und';
  const lowered = code.trim().toLowerCase();
  if (lowered === 'zh-cn' || lowered === 'zh-tw' || lowered === 'zh-hans' || lowered === 'zh-hant') {
    return 'zh';
  }
  const base = lowered.split('-')[0];
  return base || 'und';
}

function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function createEmptyDailyRecord(date: string): DailyUsageRecord {
  return {
    date,
    charactersUsed: 0,
    apiRequests: 0,
    cacheHits: 0,
    reviewedSkips: 0,
    numericSkips: 0,
    glossaryHits: 0,
    apiFailures: 0,
    quotaBlocked: 0,
  };
}

function createEmptyState(): TranslationStateFile {
  return {
    version: 1,
    cache: {},
    dailyUsage: {},
  };
}

// Per-path in-memory cache so repeated calls avoid unnecessary disk reads
const stateMemoryCache = new Map<string, TranslationStateFile>();

function assertSafeStatePath(filePath: string): { dir: string; resolved: string } {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  if (!resolved.startsWith(dir + path.sep)) {
    throw new Error('Unsafe translation state path');
  }
  return { dir, resolved };
}

function readState(filePath: string): TranslationStateFile {
  const cached = stateMemoryCache.get(filePath);
  if (cached) return cached;

  const { resolved } = assertSafeStatePath(filePath);
  if (!fs.existsSync(resolved)) {
    const empty = createEmptyState();
    stateMemoryCache.set(filePath, empty);
    return empty;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as Partial<TranslationStateFile>;
    const normalized: TranslationStateFile = {
      version: 1,
      cache: parsed.cache && typeof parsed.cache === 'object' ? parsed.cache : {},
      dailyUsage: parsed.dailyUsage && typeof parsed.dailyUsage === 'object' ? parsed.dailyUsage : {},
    };
    stateMemoryCache.set(filePath, normalized);
    return normalized;
  } catch {
    const empty = createEmptyState();
    stateMemoryCache.set(filePath, empty);
    return empty;
  }
}

function pruneState(state: TranslationStateFile): void {
  const cacheKeys = Object.keys(state.cache);
  if (cacheKeys.length > MAX_CACHE_ENTRIES) {
    cacheKeys.sort((a, b) => {
      const aTime = state.cache[a]?.lastAccessedAt || '';
      const bTime = state.cache[b]?.lastAccessedAt || '';
      return aTime.localeCompare(bTime);
    });
    const toDrop = cacheKeys.length - MAX_CACHE_ENTRIES;
    for (let i = 0; i < toDrop; i++) {
      delete state.cache[cacheKeys[i]];
    }
  }

  const dates = Object.keys(state.dailyUsage).sort();
  if (dates.length > MAX_DAILY_RECORDS) {
    const toDrop = dates.length - MAX_DAILY_RECORDS;
    for (let i = 0; i < toDrop; i++) {
      delete state.dailyUsage[dates[i]];
    }
  }
}

function writeState(filePath: string, state: TranslationStateFile): void {
  pruneState(state);
  const { dir, resolved } = assertSafeStatePath(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = path.join(dir, `.translation-${process.pid}-${Date.now()}.tmp`);
  if (!path.resolve(tmpPath).startsWith(dir + path.sep)) {
    throw new Error('Unsafe temporary translation cache path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, resolved);
  stateMemoryCache.set(filePath, state);
}

function getOrCreateDaily(state: TranslationStateFile, date: string): DailyUsageRecord {
  if (!state.dailyUsage[date]) {
    state.dailyUsage[date] = createEmptyDailyRecord(date);
  }
  return state.dailyUsage[date];
}

function computeCacheKey(targetLanguage: LanguageCode, sourceLanguage: string, text: string): string {
  return crypto
    .createHash('sha256')
    .update(`${GLOSSARY_VERSION}|${sourceLanguage || 'auto'}|${targetLanguage}|${text}`)
    .digest('hex');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns true if the input consists strictly of numbers, financial formulas,
 * currency symbols/ISO codes, brand/regulator tokens, URLs, or punctuation.
 * Such payloads MUST never be sent to Google Cloud Translation API.
 */
export function isNumericOrBrandOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;

  let stripped = trimmed;
  // Remove URLs
  stripped = stripped.replace(/https?:\/\/\S+/gi, ' ');
  // Remove known Nexora brands & acronyms
  for (const term of PROTECTED_BRAND_TERMS) {
    stripped = stripped.replace(new RegExp(`\\b${escapeRegex(term)}\\b`, 'gi'), ' ');
  }
  // Remove currency ISO codes
  stripped = stripped.replace(new RegExp(`\\b(?:${CURRENCY_CODES_REGEX_PART})\\b`, 'g'), ' ');
  // Remove formula-like expressions with algebraic symbols (e.g. "M = P * (1 + r)^n")
  if (/[=^÷×∑√]/.test(trimmed) && /[0-9()]/.test(trimmed)) {
    const formulaReduced = stripped.replace(/\b[A-Za-z]{1,2}\b/g, ' ');
    if (!/\p{L}/u.test(formulaReduced)) {
      return true;
    }
  }
  // Remove digits, currency symbols, math operators, and punctuation
  stripped = stripped.replace(/[\p{N}\p{Sc}\p{P}\p{S}\s]+/gu, '');

  // If no natural-language letters remain, skip translation
  return stripped.length === 0;
}

export interface MaskToken {
  placeholder: string;
  replacement: string;
  kind: 'url' | 'formula' | 'glossary' | 'brand' | 'currency' | 'number';
}

export interface MaskResult {
  maskedText: string;
  tokens: MaskToken[];
  glossaryTermsApplied: number;
}

const SORTED_BRAND_TERMS = [...PROTECTED_BRAND_TERMS].sort((a, b) => b.length - a.length);
const SORTED_GLOSSARY = [...FINANCIAL_GLOSSARY].sort((a, b) => b.term.length - a.term.length);

/**
 * Replaces URLs, formulas, reviewed glossary terms, Nexora brands, currency figures,
 * and numbers with opaque tokens before calling Google Cloud Translation API.
 */
export function maskProtectedContent(text: string, targetLanguage: LanguageCode): MaskResult {
  const tokens: MaskToken[] = [];
  let glossaryTermsApplied = 0;

  const pushToken = (replacement: string, kind: MaskToken['kind']): string => {
    const placeholder = `[[NXTOK${tokens.length}]]`;
    tokens.push({ placeholder, replacement, kind });
    return placeholder;
  };

  let working = text;

  // 1. URLs
  working = working.replace(/https?:\/\/[^\s)>"']+/gi, (match) => pushToken(match, 'url'));

  // 2. Standalone or inline financial formulas (e.g. "M = P × [r(1+r)^n] / [(1+r)^n − 1]")
  working = working.replace(
    /\b[A-Za-z][A-Za-z0-9]{0,2}\s*=\s*[\w\s()[\]+*/^×÷−–.,%-]+(?=[.;:\n]|$)/g,
    (match) => {
      if (/[0-9^×÷()+*/]/.test(match)) {
        return pushToken(match, 'formula');
      }
      return match;
    }
  );

  // 3. Nexora brand names & regulator acronyms (case-sensitive for short acronyms to avoid false hits)
  for (const term of SORTED_BRAND_TERMS) {
    const flags = term.length <= 5 ? 'g' : 'gi';
    const re = new RegExp(`\\b${escapeRegex(term)}\\b`, flags);
    working = working.replace(re, (match) => pushToken(match, 'brand'));
  }

  // 4. Reviewed Nexora financial glossary terms (skip when target is English)
  if (targetLanguage !== 'en') {
    for (const entry of SORTED_GLOSSARY) {
      const targetTerm = entry.translations[targetLanguage];
      if (!targetTerm) continue;
      const re = new RegExp(`\\b${escapeRegex(entry.term)}\\b`, 'gi');
      working = working.replace(re, () => {
        glossaryTermsApplied += 1;
        return pushToken(targetTerm, 'glossary');
      });
    }
  }

  // 5. Currency amounts with symbols (e.g., $10,000.50, ৳5,000, €120, £45, ₹500, ¥1,000)
  working = working.replace(
    /(?:[$€£¥₹৳₺₽₩₫]|Rs\.?|Tk\.?|SAR|AED|USD|BDT|EUR|GBP|INR|PKR)\s?\d[\d,]*(?:\.\d+)?(?:\s?[kKmMbB]\b)?/g,
    (match) => pushToken(match, 'currency')
  );

  // 6. Currency amounts with trailing ISO code (e.g., "100 USD", "5,000 BDT")
  working = working.replace(
    new RegExp(`\\b\\d[\\d,]*(?:\\.\\d+)?\\s+(?:${CURRENCY_CODES_REGEX_PART})\\b`, 'g'),
    (match) => pushToken(match, 'currency')
  );

  // 7. Standalone ISO currency codes
  working = working.replace(
    new RegExp(`\\b(?:${CURRENCY_CODES_REGEX_PART})\\b`, 'g'),
    (match) => pushToken(match, 'currency')
  );

  // 8. Ratios, percentages, and numeric values (e.g. "50/30/20", "12.5%", "1,234.56", "2026")
  working = working.replace(
    /\b\d+(?:\/\d+){1,3}\b|\b\d[\d,]*(?:\.\d+)?%?(?!\w)/g,
    (match) => pushToken(match, 'number')
  );

  return { maskedText: working, tokens, glossaryTermsApplied };
}

/**
 * Restores masked placeholders and verifies that every protected token survived translation.
 */
export function restoreProtectedContent(
  translated: string,
  tokens: MaskToken[]
): { restored: string; allTokensRestored: boolean } {
  let output = translated;
  let allTokensRestored = true;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    // Allow tolerant whitespace or bracket spacing introduced by translation engines
    const pattern = new RegExp(`\\[\\s*\\[\\s*NXTOK\\s*${i}\\s*\\]\\s*\\]`, 'gi');
    if (!pattern.test(output)) {
      allTokensRestored = false;
      continue;
    }
    output = output.replace(pattern, () => token.replacement);
  }

  return { restored: output, allTokensRestored };
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

function validateTargetLanguage(raw: unknown): LanguageCode {
  if (typeof raw !== 'string') {
    throw new TranslationValidationError('A valid targetLanguage is required.');
  }
  const trimmed = raw.trim().toLowerCase();
  if (isLanguageCode(trimmed) && SUPPORTED_CODE_SET.has(trimmed)) {
    return trimmed;
  }
  if (trimmed === 'zh-cn' || trimmed === 'zh-hans') return 'zh';
  const base = trimmed.split(/[-_]/)[0];
  if (isLanguageCode(base) && SUPPORTED_CODE_SET.has(base)) {
    return base;
  }
  throw new TranslationValidationError('Unsupported targetLanguage.');
}

function validateSourceLanguage(raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw !== 'string') {
    throw new TranslationValidationError('Invalid sourceLanguage.');
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto') return '';
  if (!ISO_LANG_TAG_RE.test(trimmed)) {
    throw new TranslationValidationError('Invalid sourceLanguage code format.');
  }
  return trimmed.toLowerCase();
}

function validateTextsArray(raw: unknown, maxBatchSize: number, maxTextLength: number): string[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new TranslationValidationError('Provide at least one text string to translate.');
  }
  if (raw.length > maxBatchSize) {
    throw new TranslationValidationError(`Maximum ${maxBatchSize} text items per translation request.`);
  }
  let totalChars = 0;
  const maxTotalChars = maxTextLength * 3;
  const validated: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      throw new TranslationValidationError('All translation items must be strings.');
    }
    if (item.length > maxTextLength) {
      throw new TranslationValidationError(`Each text item must be at most ${maxTextLength} characters.`);
    }
    totalChars += item.length;
    if (totalChars > maxTotalChars) {
      throw new TranslationValidationError(`Combined translation batch exceeds ${maxTotalChars} characters.`);
    }
    validated.push(item);
  }
  return validated;
}

/**
 * Local Unicode-script heuristic fallback for source-language detection
 * when Google Cloud Translation API is unconfigured or unavailable.
 */
export function detectLanguageByScript(text: string): { language: string; confidence: number } {
  const sample = text.trim();
  if (!sample) return { language: 'und', confidence: 0 };

  if (/[\u0980-\u09FF]/.test(sample)) return { language: 'bn', confidence: 0.96 };
  if (/[\u0900-\u097F]/.test(sample)) return { language: 'hi', confidence: 0.95 };
  if (/[\u3040-\u30FF]/.test(sample)) return { language: 'ja', confidence: 0.96 };
  if (/[\uAC00-\uD7AF]/.test(sample)) return { language: 'ko', confidence: 0.96 };
  if (/[\u4E00-\u9FFF]/.test(sample)) return { language: 'zh', confidence: 0.92 };
  if (/[\u0400-\u04FF]/.test(sample)) return { language: 'ru', confidence: 0.92 };
  if (/[\u0600-\u06FF]/.test(sample)) {
    // Distinguish Urdu-specific Nastaliq letters from Arabic
    if (/[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06CC\u06D2]/.test(sample)) {
      return { language: 'ur', confidence: 0.88 };
    }
    return { language: 'ar', confidence: 0.88 };
  }
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(sample)) return { language: 'tr', confidence: 0.78 };
  if (/[ñ¿¡]/.test(sample)) return { language: 'es', confidence: 0.78 };
  if (/[ßäöüÄÖÜ]/.test(sample)) return { language: 'de', confidence: 0.75 };
  if (/[ãõçÃÕÇ]/.test(sample)) return { language: 'pt', confidence: 0.72 };
  if (/[éèêëàâùûôïîœ]/i.test(sample)) return { language: 'fr', confidence: 0.65 };
  return { language: 'en', confidence: 0.5 };
}

function buildUsageSnapshot(state: TranslationStateFile, cfg: ResolvedConfig): TranslationUsageSnapshot {
  const today = utcDateKey(cfg.now());
  const rec = state.dailyUsage[today] || createEmptyDailyRecord(today);
  return {
    date: today,
    configured: Boolean(cfg.apiKey || cfg.geminiApiKey || cfg.geminiTranslateImpl),
    provider: 'google_cloud_translation_v2',
    charactersUsed: rec.charactersUsed,
    dailyCharQuota: cfg.dailyCharQuota,
    charsRemaining: Math.max(0, cfg.dailyCharQuota - rec.charactersUsed),
    apiRequests: rec.apiRequests,
    dailyRequestQuota: cfg.dailyRequestQuota,
    requestsRemaining: Math.max(0, cfg.dailyRequestQuota - rec.apiRequests),
    cacheHits: rec.cacheHits,
    cacheEntries: Object.keys(state.cache).length,
    reviewedSkips: rec.reviewedSkips,
    numericSkips: rec.numericSkips,
    glossaryHits: rec.glossaryHits,
    apiFailures: rec.apiFailures,
    quotaBlocked: rec.quotaBlocked,
    supportedLanguageCount: SUPPORTED_LANGUAGES.length,
    glossaryTermCount: FINANCIAL_GLOSSARY.length,
    glossaryVersion: GLOSSARY_VERSION,
  };
}

export function getTranslationUsageSummary(options?: TranslationServiceOptions): TranslationUsageSnapshot {
  const cfg = resolveConfig(options);
  const state = readState(cfg.stateFilePath);
  return buildUsageSnapshot(state, cfg);
}

const GEMINI_TRANSLATE_SCHEMA = {
  type: 'object',
  properties: {
    translations: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['translations'],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function translateBatchWithGemini(
  texts: string[],
  targetLanguage: LanguageCode,
  sourceLanguage: string,
  cfg: ResolvedConfig
): Promise<{ translations: string[]; detectedSourceLanguages?: string[] }> {
  if (cfg.geminiTranslateImpl) {
    return cfg.geminiTranslateImpl({
      texts,
      targetLanguage,
      sourceLanguage,
      timeoutMs: cfg.geminiTimeoutMs,
    });
  }

  const info = getLanguageInfo(targetLanguage);
  const ai = new GoogleGenAI({ apiKey: cfg.geminiApiKey });
  const systemInstruction = [
    `You are a precise translator for a financial education app.`,
    `Translate every string in the input array "texts" into ${info.name} (${info.nativeName}, code: ${targetLanguage}).`,
    sourceLanguage ? `The source language is ${sourceLanguage}.` : 'Auto-detect the source language.',
    `Preserve every opaque placeholder matching [[NXTOK0]], [[NXTOK1]], etc. EXACTLY character-for-character, with identical casing and brackets.`,
    `Do not alter numbers, formulas, punctuation inside placeholders, or add commentary.`,
    `Return JSON with a "translations" array of the exact same length and order as "texts".`,
  ].join(' ');

  const interaction = await runWithTimeout(
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: JSON.stringify({ texts }),
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: GEMINI_TRANSLATE_SCHEMA,
      },
      store: false,
    }),
    cfg.geminiTimeoutMs,
    'Translation'
  );

  const rawText = (interaction.output_text || '').trim();
  const parsed = JSON.parse(rawText) as { translations?: unknown };
  if (!Array.isArray(parsed.translations) || parsed.translations.length !== texts.length) {
    throw new Error('Malformed translation response');
  }
  return {
    translations: parsed.translations.map((entry) => String(entry ?? '')),
  };
}

async function translateChunkWithGeminiRetry(
  texts: string[],
  targetLanguage: LanguageCode,
  sourceLanguage: string,
  cfg: ResolvedConfig
): Promise<{ translations: string[]; detectedSourceLanguages?: string[] }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await translateBatchWithGemini(texts, targetLanguage, sourceLanguage, cfg);
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await sleep(GEMINI_RETRY_DELAY_MS);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Translation failed');
}

/**
 * Translates dynamic text strings into any of Nexora's 15 supported languages using:
 * 1. Numeric/formula/brand bypass (zero API calls, never alters calculations)
 * 2. Reviewed static dictionary & glossary lookup (zero API calls)
 * 3. Persistent SHA-256 translation cache (zero API calls)
 * 4. Google Cloud Translation API v2 with protected placeholder masking, daily quotas,
 *    strict secret header handling, timeout protection, and graceful fallback.
 */
export async function translateTexts(
  input: {
    texts: unknown;
    targetLanguage: unknown;
    sourceLanguage?: unknown;
  },
  options?: TranslationServiceOptions
): Promise<TranslateBatchResult> {
  const cfg = resolveConfig(options);
  const targetLanguage = validateTargetLanguage(input.targetLanguage);
  const sourceLanguage = validateSourceLanguage(input.sourceLanguage);
  const texts = validateTextsArray(input.texts, cfg.maxBatchSize, cfg.maxTextLength);

  const state = readState(cfg.stateFilePath);
  const nowDate = cfg.now();
  const nowIso = nowDate.toISOString();
  const today = utcDateKey(nowDate);
  const daily = getOrCreateDaily(state, today);

  const results: Array<TranslatedItem | null> = new Array(texts.length).fill(null);
  const pending: Array<{
    index: number;
    originalText: string;
    cacheKey: string;
    masked: MaskResult;
  }> = [];

  let stateDirty = false;

  for (let i = 0; i < texts.length; i++) {
    const rawText = texts[i];
    const trimmed = rawText.trim();

    if (!trimmed) {
      results[i] = {
        originalText: rawText,
        translatedText: rawText,
        detectedSourceLanguage: sourceLanguage || 'und',
        provider: 'bypass',
        cached: false,
        fallback: false,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    if (isNumericOrBrandOnly(trimmed)) {
      daily.numericSkips += 1;
      stateDirty = true;
      results[i] = {
        originalText: rawText,
        translatedText: rawText,
        detectedSourceLanguage: sourceLanguage || 'und',
        provider: 'numeric_bypass',
        cached: false,
        fallback: false,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    if (sourceLanguage && fromGoogleLanguageCode(sourceLanguage) === targetLanguage) {
      results[i] = {
        originalText: rawText,
        translatedText: rawText,
        detectedSourceLanguage: targetLanguage,
        provider: 'same_language',
        cached: false,
        fallback: false,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    // Avoid unnecessary API calls when a reviewed native translation or glossary match exists
    const reviewed = findReviewedDictionaryMatch(trimmed, targetLanguage);
    if (reviewed) {
      if (reviewed.source === 'glossary') {
        daily.glossaryHits += 1;
      } else {
        daily.reviewedSkips += 1;
      }
      stateDirty = true;
      results[i] = {
        originalText: rawText,
        translatedText: reviewed.translation,
        detectedSourceLanguage: 'en',
        provider: reviewed.source,
        cached: true,
        fallback: false,
        glossaryTermsApplied: reviewed.source === 'glossary' ? 1 : 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    const cacheKey = computeCacheKey(targetLanguage, sourceLanguage, trimmed);
    const cached = state.cache[cacheKey];
    if (cached && cached.translatedText) {
      cached.lastAccessedAt = nowIso;
      cached.hitCount = (cached.hitCount || 0) + 1;
      daily.cacheHits += 1;
      stateDirty = true;
      results[i] = {
        originalText: rawText,
        translatedText: cached.translatedText,
        detectedSourceLanguage: cached.detectedSourceLanguage || sourceLanguage || 'und',
        provider: 'cache',
        cached: true,
        fallback: false,
        glossaryTermsApplied: 0,
        protectedTokensCount: 0,
      };
      continue;
    }

    const masked = maskProtectedContent(trimmed, targetLanguage);
    pending.push({ index: i, originalText: rawText, cacheKey, masked });
  }

  let apiCharactersCharged = 0;
  let apiRequestsMade = 0;
  let statusNote: string | undefined;

  const isConfigured = Boolean(cfg.apiKey || cfg.geminiApiKey || cfg.geminiTranslateImpl);

  if (pending.length > 0) {
    const totalPendingChars = pending.reduce((sum, p) => sum + p.masked.maskedText.length, 0);
    const useGeminiFallback = !cfg.apiKey && Boolean(cfg.geminiApiKey || cfg.geminiTranslateImpl);

    if (!isConfigured) {
      statusNote = 'Translation is currently unavailable. Showing original content.';
      for (const item of pending) {
        results[item.index] = {
          originalText: item.originalText,
          translatedText: item.originalText,
          detectedSourceLanguage: detectLanguageByScript(item.originalText).language,
          provider: 'fallback_unconfigured',
          cached: false,
          fallback: true,
          glossaryTermsApplied: 0,
          protectedTokensCount: item.masked.tokens.length,
        };
      }
    } else if (
      daily.apiRequests + 1 > cfg.dailyRequestQuota ||
      daily.charactersUsed + totalPendingChars > cfg.dailyCharQuota
    ) {
      daily.quotaBlocked += 1;
      stateDirty = true;
      statusNote = 'Translation is temporarily busy. Showing cached or original content.';
      for (const item of pending) {
        results[item.index] = {
          originalText: item.originalText,
          translatedText: item.originalText,
          detectedSourceLanguage: detectLanguageByScript(item.originalText).language,
          provider: 'fallback_quota_exceeded',
          cached: false,
          fallback: true,
          glossaryTermsApplied: 0,
          protectedTokensCount: item.masked.tokens.length,
        };
      }
    } else if (useGeminiFallback) {
      let hadChunkError = false;
      for (let start = 0; start < pending.length; start += GEMINI_CHUNK_SIZE) {
        const chunk = pending.slice(start, start + GEMINI_CHUNK_SIZE);
        const chunkChars = chunk.reduce((sum, p) => sum + p.masked.maskedText.length, 0);
        try {
          const geminiRes = await translateChunkWithGeminiRetry(
            chunk.map((p) => p.masked.maskedText),
            targetLanguage,
            sourceLanguage,
            cfg
          );

          daily.apiRequests += 1;
          daily.charactersUsed += chunkChars;
          apiRequestsMade += 1;
          apiCharactersCharged += chunkChars;
          stateDirty = true;

          for (let idx = 0; idx < chunk.length; idx++) {
            const item = chunk[idx];
            const rawTranslated = decodeBasicEntities(String(geminiRes.translations[idx] || ''));
            const detected = fromGoogleLanguageCode(
              geminiRes.detectedSourceLanguages?.[idx] || sourceLanguage || detectLanguageByScript(item.originalText).language
            );

            const { restored, allTokensRestored } = restoreProtectedContent(rawTranslated, item.masked.tokens);
            if (!rawTranslated.trim() || !allTokensRestored) {
              results[item.index] = {
                originalText: item.originalText,
                translatedText: item.originalText,
                detectedSourceLanguage: detected,
                provider: 'fallback_protection_check',
                cached: false,
                fallback: true,
                glossaryTermsApplied: 0,
                protectedTokensCount: item.masked.tokens.length,
              };
              continue;
            }

            if (item.masked.glossaryTermsApplied > 0) {
              daily.glossaryHits += item.masked.glossaryTermsApplied;
            }

            state.cache[item.cacheKey] = {
              translatedText: restored,
              detectedSourceLanguage: detected,
              createdAt: nowIso,
              lastAccessedAt: nowIso,
              hitCount: 0,
            };

            results[item.index] = {
              originalText: item.originalText,
              translatedText: restored,
              detectedSourceLanguage: detected,
              provider: 'gemini_translate',
              cached: false,
              fallback: false,
              glossaryTermsApplied: item.masked.glossaryTermsApplied,
              protectedTokensCount: item.masked.tokens.length,
            };
          }
        } catch {
          hadChunkError = true;
          daily.apiFailures += 1;
          stateDirty = true;
          for (const item of chunk) {
            results[item.index] = {
              originalText: item.originalText,
              translatedText: item.originalText,
              detectedSourceLanguage: detectLanguageByScript(item.originalText).language,
              provider: 'fallback_api_error',
              cached: false,
              fallback: true,
              glossaryTermsApplied: 0,
              protectedTokensCount: item.masked.tokens.length,
            };
          }
        }
      }
      if (hadChunkError) {
        statusNote = 'Translation is temporarily unavailable. Showing cached or original content.';
      }
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

      try {
        const payload: Record<string, unknown> = {
          q: pending.map((p) => p.masked.maskedText),
          target: toGoogleLanguageCode(targetLanguage),
          format: 'text',
        };
        if (sourceLanguage) {
          payload.source = sourceLanguage;
        }

        const response = await cfg.fetchImpl(GOOGLE_TRANSLATE_BASE, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cfg.apiKey,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Translation upstream status ${response.status}`);
        }

        const body = (await response.json()) as {
          data?: {
            translations?: Array<{
              translatedText?: string;
              detectedSourceLanguage?: string;
            }>;
          };
        };

        const translations = body?.data?.translations;
        if (!Array.isArray(translations) || translations.length !== pending.length) {
          throw new Error('Malformed translation response payload');
        }

        daily.apiRequests += 1;
        daily.charactersUsed += totalPendingChars;
        apiRequestsMade = 1;
        apiCharactersCharged = totalPendingChars;
        stateDirty = true;

        for (let idx = 0; idx < pending.length; idx++) {
          const item = pending[idx];
          const tr = translations[idx];
          const rawTranslated = decodeBasicEntities(String(tr?.translatedText || ''));
          const detected = fromGoogleLanguageCode(tr?.detectedSourceLanguage || sourceLanguage);

          const { restored, allTokensRestored } = restoreProtectedContent(rawTranslated, item.masked.tokens);
          if (!rawTranslated.trim() || !allTokensRestored) {
            // Never return a translation that dropped a financial value, formula, or brand token
            results[item.index] = {
              originalText: item.originalText,
              translatedText: item.originalText,
              detectedSourceLanguage: detected,
              provider: 'fallback_protection_check',
              cached: false,
              fallback: true,
              glossaryTermsApplied: 0,
              protectedTokensCount: item.masked.tokens.length,
            };
            continue;
          }

          if (item.masked.glossaryTermsApplied > 0) {
            daily.glossaryHits += item.masked.glossaryTermsApplied;
          }

          state.cache[item.cacheKey] = {
            translatedText: restored,
            detectedSourceLanguage: detected,
            createdAt: nowIso,
            lastAccessedAt: nowIso,
            hitCount: 0,
          };

          results[item.index] = {
            originalText: item.originalText,
            translatedText: restored,
            detectedSourceLanguage: detected,
            provider: 'google_translate',
            cached: false,
            fallback: false,
            glossaryTermsApplied: item.masked.glossaryTermsApplied,
            protectedTokensCount: item.masked.tokens.length,
          };
        }
      } catch {
        daily.apiFailures += 1;
        stateDirty = true;
        statusNote = 'Translation is temporarily unavailable. Showing cached or original content.';
        for (const item of pending) {
          results[item.index] = {
            originalText: item.originalText,
            translatedText: item.originalText,
            detectedSourceLanguage: detectLanguageByScript(item.originalText).language,
            provider: 'fallback_api_error',
            cached: false,
            fallback: true,
            glossaryTermsApplied: 0,
            protectedTokensCount: item.masked.tokens.length,
          };
        }
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (stateDirty) {
    writeState(cfg.stateFilePath, state);
  }

  return {
    items: results as TranslatedItem[],
    targetLanguage,
    configured: isConfigured,
    apiCharactersCharged,
    apiRequestsMade,
    statusNote,
    usage: buildUsageSnapshot(state, cfg),
  };
}

/**
 * Detects the source language of each text string using Google Cloud Translation API v2 /detect,
 * falling back cleanly to local Unicode-script heuristics if unconfigured or unavailable.
 */
export async function detectLanguages(
  input: { texts: unknown },
  options?: TranslationServiceOptions
): Promise<DetectBatchResult> {
  const cfg = resolveConfig(options);
  const texts = validateTextsArray(input.texts, cfg.maxBatchSize, cfg.maxTextLength);
  const state = readState(cfg.stateFilePath);
  const today = utcDateKey(cfg.now());
  const daily = getOrCreateDaily(state, today);

  const nonEmptyChars = texts.reduce((sum, t) => sum + t.trim().length, 0);

  if (
    !cfg.apiKey ||
    daily.apiRequests + 1 > cfg.dailyRequestQuota ||
    daily.charactersUsed + nonEmptyChars > cfg.dailyCharQuota
  ) {
    const blocked = Boolean(cfg.apiKey);
    if (blocked) {
      daily.quotaBlocked += 1;
      writeState(cfg.stateFilePath, state);
    }
    return {
      items: texts.map((text) => {
        const heuristic = detectLanguageByScript(text);
        return {
          text,
          language: heuristic.language,
          confidence: heuristic.confidence,
          provider: 'script_heuristic',
        };
      }),
      configured: Boolean(cfg.apiKey),
      fallback: true,
      statusNote: blocked
        ? 'Used automatic language detection.'
        : 'Used automatic language detection.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const response = await cfg.fetchImpl(`${GOOGLE_TRANSLATE_BASE}/detect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey,
      },
      body: JSON.stringify({ q: texts }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Detection upstream status ${response.status}`);
    }

    const body = (await response.json()) as {
      data?: {
        detections?: Array<Array<{ language?: string; confidence?: number }>>;
      };
    };

    const detections = body?.data?.detections;
    if (!Array.isArray(detections) || detections.length !== texts.length) {
      throw new Error('Malformed detection response payload');
    }

    daily.apiRequests += 1;
    daily.charactersUsed += nonEmptyChars;
    writeState(cfg.stateFilePath, state);

    return {
      items: texts.map((text, idx) => {
        const top = detections[idx]?.[0];
        return {
          text,
          language: fromGoogleLanguageCode(top?.language),
          confidence: typeof top?.confidence === 'number' ? top.confidence : 0,
          provider: 'google_translate',
        };
      }),
      configured: true,
      fallback: false,
    };
  } catch {
    daily.apiFailures += 1;
    writeState(cfg.stateFilePath, state);
    return {
      items: texts.map((text) => {
        const heuristic = detectLanguageByScript(text);
        return {
          text,
          language: heuristic.language,
          confidence: heuristic.confidence,
          provider: 'fallback',
        };
      }),
      configured: true,
      fallback: true,
      statusNote: 'Used automatic language detection.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function clearTranslationMemoryCacheForTests(filePath?: string): void {
  if (filePath) {
    stateMemoryCache.delete(filePath);
  } else {
    stateMemoryCache.clear();
  }
}
