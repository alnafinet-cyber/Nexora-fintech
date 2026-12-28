/**
 * Server-side AI-powered Investment Planner & Country Research service.
 * Combines deterministic allocation math (`src/lib/investmentPlanner.ts`) with
 * cached Gemini research and honest grounding/provider status reporting.
 *
 * Security & honesty:
 * - Never exposes GEMINI_API_KEY or market provider secrets to clients.
 * - Filters all external citation URLs through `isSafeExternalHttpUrl`.
 * - Never invents live yields, share prices, FX rates, or fake citations.
 */

import { GoogleGenAI } from '@google/genai';
import {
  buildInvestmentPlan,
  ComputedInvestmentPlan,
  InvestmentGoal,
  InvestmentHorizon,
  RiskComfort,
} from '../src/lib/investmentPlanner.ts';
import {
  isSafeExternalHttpUrl,
  normalizeCountryCode,
  normalizeCurrencyCode,
  parseBoundedNumber,
  sanitizeText,
} from './agent-validation.ts';

export type LiveSearchStatus = 'grounded' | 'ai_only' | 'directory_only';

export interface SmartPlanAIInsight {
  countryNotes: string;
  safeHighlights: string;
  balancedHighlights: string;
  growthHighlights: string;
  feeAndTaxChecklist: string[];
  smallBudgetTip: string;
  verifiedVsUnverifiedNote: string;
}

export interface SmartInvestmentPlanResponse {
  plan: ComputedInvestmentPlan;
  liveSearchStatus: LiveSearchStatus;
  liveSearchNote: string;
  aiInsights: SmartPlanAIInsight | null;
  sources: Array<{ url: string; title: string }>;
  marketDataConfigured: boolean;
  cached: boolean;
  generatedAt: string;
}

interface CacheEntry {
  expiresAt: number;
  data: Omit<SmartInvestmentPlanResponse, 'cached'>;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const GROUNDING_TIMEOUT_MS = 12_000;
const AI_FALLBACK_TIMEOUT_MS = 15_000;
const MAX_CACHE_ENTRIES = 120;

const responseCache = new Map<string, CacheEntry>();

function formatSimpleAmount(amount: number, currencyCode: string): string {
  const decimals = ['JPY', 'KRW', 'VND'].includes(currencyCode) ? 0 : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(decimals)}`;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function extractSafeCitations(steps: unknown): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const out: Array<{ url: string; title: string }> = [];
  if (!Array.isArray(steps)) return out;
  for (const step of steps) {
    if (!step || typeof step !== 'object' || (step as { type?: string }).type !== 'model_output') continue;
    const content = (step as { content?: unknown[] }).content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== 'object' || (block as { type?: string }).type !== 'text') continue;
      const annotations = (block as { annotations?: unknown[] }).annotations;
      if (!Array.isArray(annotations)) continue;
      for (const ann of annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: unknown; title?: unknown };
        if (a.type === 'url_citation' && isSafeExternalHttpUrl(a.url) && !seen.has(a.url)) {
          seen.add(a.url);
          out.push({
            url: a.url,
            title: sanitizeText(a.title, 120) || new URL(a.url).hostname.replace(/^www\./, ''),
          });
        }
      }
    }
  }
  return out.slice(0, 8);
}

const INSIGHT_SCHEMA = {
  type: 'object',
  properties: {
    countryNotes: { type: 'string' },
    safeHighlights: { type: 'string' },
    balancedHighlights: { type: 'string' },
    growthHighlights: { type: 'string' },
    feeAndTaxChecklist: { type: 'array', items: { type: 'string' } },
    smallBudgetTip: { type: 'string' },
    verifiedVsUnverifiedNote: { type: 'string' },
  },
  required: [
    'countryNotes',
    'safeHighlights',
    'balancedHighlights',
    'growthHighlights',
    'feeAndTaxChecklist',
    'smallBudgetTip',
    'verifiedVsUnverifiedNote',
  ],
};

function sanitizeInsight(raw: unknown): SmartPlanAIInsight | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const countryNotes = sanitizeText(o.countryNotes, 500);
  const safeHighlights = sanitizeText(o.safeHighlights, 400);
  const balancedHighlights = sanitizeText(o.balancedHighlights, 400);
  const growthHighlights = sanitizeText(o.growthHighlights, 400);
  if (!countryNotes || !safeHighlights || !balancedHighlights || !growthHighlights) {
    return null;
  }
  const checklist = Array.isArray(o.feeAndTaxChecklist)
    ? o.feeAndTaxChecklist.map((s) => sanitizeText(s, 180)).filter(Boolean).slice(0, 5)
    : [];
  return {
    countryNotes,
    safeHighlights,
    balancedHighlights,
    growthHighlights,
    feeAndTaxChecklist: checklist,
    smallBudgetTip: sanitizeText(o.smallBudgetTip, 300),
    verifiedVsUnverifiedNote: sanitizeText(o.verifiedVsUnverifiedNote, 300),
  };
}

function getCacheKey(params: {
  countryCode: string;
  currencyCode: string;
  budget: number;
  riskComfort: RiskComfort;
  goal: InvestmentGoal;
  horizon: InvestmentHorizon;
  language: string;
  hasEmergencyFund?: boolean;
  hasHighInterestDebt?: boolean;
}): string {
  // Bucket budget cleanly so repeated slider tweaks share research efficiently while keeping exact plan math fresh
  const tier =
    params.budget < 10
      ? 'micro'
      : params.budget < 100
      ? 'starter'
      : params.budget < 1000
      ? 'small'
      : params.budget < 10000
      ? 'medium'
      : params.budget < 100000
      ? 'large'
      : 'xlarge';
  return [
    params.countryCode,
    params.currencyCode,
    tier,
    params.riskComfort,
    params.goal,
    params.horizon,
    params.language.toLowerCase(),
    params.hasEmergencyFund === false ? 'noEF' : 'okEF',
    params.hasHighInterestDebt === true ? 'debt' : 'noDebt',
  ].join('|');
}

function pruneCache() {
  const now = Date.now();
  for (const [k, v] of responseCache.entries()) {
    if (v.expiresAt <= now) responseCache.delete(k);
  }
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (!oldest) break;
    responseCache.delete(oldest);
  }
}

export interface SmartPlanRequestInput {
  budget: unknown;
  countryCode: unknown;
  countryName?: unknown;
  currencyCode: unknown;
  riskComfort: unknown;
  goal: unknown;
  horizon: unknown;
  language?: unknown;
  hasEmergencyFund?: unknown;
  hasHighInterestDebt?: unknown;
  customPercentages?: unknown;
}

const VALID_RISKS: RiskComfort[] = ['conservative', 'balanced', 'growth'];
const VALID_GOALS: InvestmentGoal[] = [
  'preserve-capital',
  'emergency-reserve',
  'medium-term-goal',
  'long-term-wealth',
  'income',
];
const VALID_HORIZONS: InvestmentHorizon[] = ['short', 'medium', 'long', 'very-long'];

export async function generateSmartInvestmentPlan(
  ai: GoogleGenAI,
  raw: SmartPlanRequestInput,
  resolveCountryName: (code: string, provided?: unknown) => string
): Promise<{ ok: true; data: SmartInvestmentPlanResponse } | { ok: false; status: number; error: string }> {
  const budget = parseBoundedNumber(raw.budget, { allowZero: false, min: 0.5, max: 100_000_000 });
  if (budget === null) {
    return { ok: false, status: 400, error: 'Please enter a valid investment budget (at least 0.5).' };
  }

  const countryCode = normalizeCountryCode(raw.countryCode, 'US');
  const currencyCode = normalizeCurrencyCode(raw.currencyCode, 'USD');
  const countryName = resolveCountryName(countryCode, raw.countryName);

  const riskComfort: RiskComfort = VALID_RISKS.includes(raw.riskComfort as RiskComfort)
    ? (raw.riskComfort as RiskComfort)
    : 'balanced';
  const goal: InvestmentGoal = VALID_GOALS.includes(raw.goal as InvestmentGoal)
    ? (raw.goal as InvestmentGoal)
    : 'long-term-wealth';
  const horizon: InvestmentHorizon = VALID_HORIZONS.includes(raw.horizon as InvestmentHorizon)
    ? (raw.horizon as InvestmentHorizon)
    : 'long';
  const hasEmergencyFund = typeof raw.hasEmergencyFund === 'boolean' ? raw.hasEmergencyFund : undefined;
  const hasHighInterestDebt = typeof raw.hasHighInterestDebt === 'boolean' ? raw.hasHighInterestDebt : undefined;

  let customPercentages: { safe?: number; balanced?: number; growth?: number } | undefined;
  if (raw.customPercentages && typeof raw.customPercentages === 'object') {
    const cp = raw.customPercentages as Record<string, unknown>;
    const safe = parseBoundedNumber(cp.safe, { min: 0, max: 100 });
    const balanced = parseBoundedNumber(cp.balanced, { min: 0, max: 100 });
    const growth = parseBoundedNumber(cp.growth, { min: 0, max: 100 });
    if (safe !== null && balanced !== null && growth !== null && safe + balanced + growth > 0) {
      customPercentages = { safe, balanced, growth };
    }
  }

  const plan = buildInvestmentPlan(
    {
      budget,
      countryCode,
      currencyCode,
      riskComfort,
      goal,
      horizon,
      hasEmergencyFund,
      hasHighInterestDebt,
      customPercentages,
    },
    countryName,
    formatSimpleAmount
  );

  const language = sanitizeText(raw.language, 40) || 'English';

  const marketDataConfigured = Boolean(process.env.FINNHUB_API_KEY || process.env.ALPHA_VANTAGE_API_KEY);
  const cacheKey = getCacheKey({
    countryCode,
    currencyCode,
    budget,
    riskComfort,
    goal,
    horizon,
    language,
    hasEmergencyFund,
    hasHighInterestDebt,
  });

  pruneCache();
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ok: true,
      data: {
        ...cached.data,
        plan, // Always reflect the user's exact current budget and custom slider percentages
        cached: true,
      },
    };
  }

  const generatedAt = new Date().toISOString();
  const regulatorSources = plan.regulators
    .filter((r) => isSafeExternalHttpUrl(r.url))
    .map((r) => ({ url: r.url, title: `${r.name} (${r.acronym})` }));

  if (!process.env.GEMINI_API_KEY) {
    return {
      ok: true,
      data: {
        plan,
        liveSearchStatus: 'directory_only',
        liveSearchNote:
          'Showing allocation math and official regulator directory.',
        aiInsights: null,
        sources: regulatorSources,
        marketDataConfigured,
        cached: false,
        generatedAt,
      },
    };
  }

  const sysInstruction = [
    'You are the Nexora fin-calculator Country Investment Research Educator.',
    'Explain how everyday beginners in the user-confirmed country can evaluate Lower Risk (Safe), Balanced, and Higher Risk (Growth) categories for their budget.',
    'NEVER guarantee returns, promise profits, or write phrases like "stable returns" or "risk-free profit".',
    'NEVER invent current interest rates, exact yields, live stock prices, or FX conversion rates. Explicitly tell users to verify live rates, minimums, and tax slabs with official regulators or licensed providers.',
    `Write EVERY JSON string value completely in ${language} using clear, accurate, beginner-friendly financial terminology natural to ${language}. Keep ISO currency codes, numbers, and official regulator acronyms intact.`,
    'Return clean JSON matching the requested schema.',
  ].join(' ');

  const userPrompt = [
    `Country (user-confirmed): ${countryName} (${countryCode})`,
    `Currency: ${currencyCode}`,
    `Example budget: ${formatSimpleAmount(budget, currencyCode)}`,
    `Risk comfort: ${riskComfort}`,
    `Goal: ${goal}`,
    `Time horizon: ${horizon}`,
    `Has emergency fund: ${hasEmergencyFund === undefined ? 'Not specified' : hasEmergencyFund ? 'Yes' : 'No'}`,
    `Has high-interest debt: ${hasHighInterestDebt === undefined ? 'Not specified' : hasHighInterestDebt ? 'Yes' : 'No'}`,
    `Allocation: Safe ${plan.percentages.safe}% (${formatSimpleAmount(plan.amounts.safe, currencyCode)}), Balanced ${plan.percentages.balanced}% (${formatSimpleAmount(plan.amounts.balanced, currencyCode)}), Growth ${plan.percentages.growth}% (${formatSimpleAmount(plan.amounts.growth, currencyCode)}).`,
    'Provide honest country-specific educational guidance, minimum-entry caveats, and a fee/tax verification checklist without fabricating rates or recommending unaffordable products as immediately accessible.',
  ].join('\n');

  let liveSearchStatus: LiveSearchStatus = 'directory_only';
  let liveSearchNote = '';
  let aiInsights: SmartPlanAIInsight | null = null;
  let sources: Array<{ url: string; title: string }> = regulatorSources;

  // Attempt 1: Live Google Search grounding with strict short timeout (never blocks UX for 30s+)
  try {
    const grounded = await withTimeout(
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: sysInstruction,
        input: userPrompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: INSIGHT_SCHEMA,
        },
        store: false,
      }),
      GROUNDING_TIMEOUT_MS,
      'Google Search grounding'
    );

    const parsed = JSON.parse(grounded.output_text?.trim() || '{}');
    aiInsights = sanitizeInsight(parsed);
    const webCitations = extractSafeCitations(grounded.steps);
    if (webCitations.length > 0) {
      const merged = new Map<string, { url: string; title: string }>();
      for (const c of [...webCitations, ...regulatorSources]) {
        if (!merged.has(c.url)) merged.set(c.url, c);
      }
      sources = Array.from(merged.values()).slice(0, 10);
      liveSearchStatus = 'grounded';
      liveSearchNote = `Live web search returned ${webCitations.length} grounded source link(s). Confirm live rates and rules on the linked official sites.`;
    } else if (aiInsights) {
      liveSearchStatus = 'ai_only';
      liveSearchNote =
        'No external search citations were returned for this query. Showing AI educational context with official regulator links — verify live rates directly.';
    }
  } catch {
    // Attempt 2: Fast non-grounded Gemini educational insight so user still gets responsive country notes
    try {
      const fallback = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          system_instruction: sysInstruction,
          input: `${userPrompt}\n\nNote: Live web search is temporarily unavailable—do NOT claim to quote current live rates, yields, or prices.`,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: INSIGHT_SCHEMA,
          },
          store: false,
        }),
        AI_FALLBACK_TIMEOUT_MS,
        'AI educational insight'
      );

      const parsed = JSON.parse(fallback.output_text?.trim() || '{}');
      aiInsights = sanitizeInsight(parsed);
      if (aiInsights) {
        liveSearchStatus = 'ai_only';
        liveSearchNote =
          'Showing educational context alongside official regulator links — verify current rates directly.';
      }
    } catch {
      liveSearchStatus = 'directory_only';
      liveSearchNote =
        'Showing allocation math and official regulator directory.';
    }
  }

  const result: Omit<SmartInvestmentPlanResponse, 'cached'> = {
    plan,
    liveSearchStatus,
    liveSearchNote,
    aiInsights,
    sources,
    marketDataConfigured,
    generatedAt,
  };

  // Cache grounded/ai_only results; do not cache transient directory_only failures for 30 min
  if (liveSearchStatus !== 'directory_only') {
    responseCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data: result,
    });
  }

  return { ok: true, data: { ...result, cached: false } };
}
