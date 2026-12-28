/**
 * Strict input validation, URL safety checks, and bounded sanitizers
 * for the Nexora AI central financial agent.
 */

export const TARGET_COUNTRIES = [
  'BD',
  'US',
  'IN',
  'PK',
  'GB',
  'ES',
  'IT',
  'FR',
  'CN',
  'BR',
  'JP',
  'KR',
] as const;

export type TargetCountryCode = (typeof TARGET_COUNTRIES)[number];

export const COUNTRY_LABELS: Record<string, string> = {
  BD: 'Bangladesh',
  US: 'United States',
  IN: 'India',
  PK: 'Pakistan',
  GB: 'United Kingdom',
  ES: 'Spain',
  IT: 'Italy',
  FR: 'France',
  CN: 'China',
  BR: 'Brazil',
  JP: 'Japan',
  KR: 'South Korea',
};

export const COUNTRY_DEFAULT_CURRENCY: Record<string, string> = {
  BD: 'BDT',
  US: 'USD',
  IN: 'INR',
  PK: 'PKR',
  GB: 'GBP',
  ES: 'EUR',
  IT: 'EUR',
  FR: 'EUR',
  CN: 'CNY',
  BR: 'BRL',
  JP: 'JPY',
  KR: 'KRW',
};

export const AGENT_LIMITS = {
  MAX_MESSAGE_LENGTH: 2000,
  MAX_HISTORY_TURNS: 10,
  MAX_HISTORY_TURN_CHARS: 1200,
  MAX_TOOL_ITERATIONS: 4,
  MAX_TOOL_CALLS_PER_TURN: 6,
  AGENT_TIMEOUT_MS: 45_000,
  MAX_CONVERSATIONS_PER_USER: 60,
  MAX_MESSAGES_PER_CONVERSATION: 120,
  MAX_GOALS_COUNT: 5,
  MAX_GOAL_LENGTH: 100,
  MAX_NUMBER: 1_000_000_000_000,
} as const;

const CONVERSATION_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;
const CURRENCY_CODE_RE = /^[A-Z]{3}$/;
const COUNTRY_CODE_RE = /^[A-Z]{2,3}$/;

export type RiskPreference = 'Safe' | 'Medium' | 'High Risk' | 'Unspecified';

export interface AgentMemoryPreferences {
  preferredCurrency: string;
  preferredCountry: string;
  language: string;
  riskPreference: RiskPreference;
  financialGoals: string[];
  updatedAt: string;
}

export interface AgentChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value).trim().slice(0, maxLength);
}

export function validateUserMessage(value: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof value !== 'string') {
    return { ok: false, error: 'Please enter a message for Nexora AI.' };
  }
  const cleaned = stripControlChars(value).trim();
  if (!cleaned) {
    return { ok: false, error: 'Please enter a message before sending.' };
  }
  if (cleaned.length > AGENT_LIMITS.MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Messages must be ${AGENT_LIMITS.MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, text: cleaned };
}

export function isValidConversationId(value: unknown): value is string {
  return typeof value === 'string' && CONVERSATION_ID_RE.test(value);
}

export function normalizeCountryCode(value: unknown, fallback = 'US'): string {
  if (typeof value === 'string') {
    const up = value.trim().toUpperCase();
    if (COUNTRY_CODE_RE.test(up)) return up;
  }
  return COUNTRY_CODE_RE.test(fallback) ? fallback : 'US';
}

export function normalizeCurrencyCode(value: unknown, fallback = 'USD'): string {
  if (typeof value === 'string') {
    const up = value.trim().toUpperCase();
    if (CURRENCY_CODE_RE.test(up)) return up;
  }
  return CURRENCY_CODE_RE.test(fallback) ? fallback : 'USD';
}

export function parseBoundedNumber(
  value: unknown,
  opts: { min?: number; max?: number; allowZero?: boolean; fallback?: number } = {}
): number | null {
  if (value === null || value === undefined || value === '') {
    return opts.fallback !== undefined ? opts.fallback : null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const min = opts.min ?? (opts.allowZero === false ? Number.MIN_VALUE : 0);
  const max = opts.max ?? AGENT_LIMITS.MAX_NUMBER;
  if (num < min || num > max) return null;
  if (opts.allowZero === false && num <= 0) return null;
  return num;
}

/**
 * Checks whether a URL is a safe public http(s) URL (blocking javascript:,
 * data:, credentials in URL, localhost, loopback, link-local, and private IPs).
 */
export function isSafeExternalHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1500) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // IPv6 loopback / private / link-local
  if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return false;
  }
  // IPv4 private / loopback / link-local / unspecified
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
  }

  return true;
}

export function sanitizeConversationHistory(raw: unknown): AgentChatHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: AgentChatHistoryItem[] = [];
  for (const entry of raw.slice(-AGENT_LIMITS.MAX_HISTORY_TURNS)) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as { role?: unknown }).role;
    const content = (entry as { content?: unknown }).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      const text = stripControlChars(content).trim().slice(0, AGENT_LIMITS.MAX_HISTORY_TURN_CHARS);
      if (text) cleaned.push({ role, content: text });
    }
  }
  return cleaned;
}

export function sanitizeMemoryPatch(raw: unknown, fallbackCountry = 'US', fallbackCurrency = 'USD'): Partial<AgentMemoryPreferences> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const patch: Partial<AgentMemoryPreferences> = {};

  if (obj.preferredCurrency !== undefined) {
    patch.preferredCurrency = normalizeCurrencyCode(obj.preferredCurrency, fallbackCurrency);
  }
  if (obj.preferredCountry !== undefined) {
    patch.preferredCountry = normalizeCountryCode(obj.preferredCountry, fallbackCountry);
  }
  if (obj.language !== undefined) {
    const lang = sanitizeText(obj.language, 40);
    if (lang) patch.language = lang;
  }
  if (obj.riskPreference !== undefined) {
    const allowed: RiskPreference[] = ['Safe', 'Medium', 'High Risk', 'Unspecified'];
    if (typeof obj.riskPreference === 'string' && allowed.includes(obj.riskPreference as RiskPreference)) {
      patch.riskPreference = obj.riskPreference as RiskPreference;
    }
  }
  if (Array.isArray(obj.financialGoals)) {
    patch.financialGoals = obj.financialGoals
      .map((g) => sanitizeText(g, AGENT_LIMITS.MAX_GOAL_LENGTH))
      .filter((g) => g.length > 0)
      .slice(0, AGENT_LIMITS.MAX_GOALS_COUNT);
  }
  return patch;
}

export function buildDefaultMemory(countryCode = 'US', currencyCode = 'USD'): AgentMemoryPreferences {
  return {
    preferredCountry: normalizeCountryCode(countryCode, 'US'),
    preferredCurrency: normalizeCurrencyCode(currencyCode, 'USD'),
    language: 'English',
    riskPreference: 'Unspecified',
    financialGoals: [],
    updatedAt: new Date().toISOString(),
  };
}

export function deriveConversationTitle(firstMessage: string): string {
  const cleaned = stripControlChars(firstMessage).replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New conversation';
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 45).trimEnd()}…`;
}
