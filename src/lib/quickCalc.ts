import { computeCompoundInterest, formatMoney } from './money';
import type { AgentCard } from '../services/agentService';

export interface ParsedCompoundPrompt {
  initialPrincipal: number;
  annualRatePct: number;
  years: number;
  compoundsPerYear: 1 | 4 | 12 | 365;
  currencyCode: string;
}

const VALID_FREQS: Array<1 | 4 | 12 | 365> = [1, 4, 12, 365];

function normalizeFrequency(raw: number): 1 | 4 | 12 | 365 {
  if (VALID_FREQS.includes(raw as 1 | 4 | 12 | 365)) return raw as 1 | 4 | 12 | 365;
  if (raw >= 300) return 365;
  if (raw >= 8) return 12;
  if (raw >= 2) return 4;
  return 1;
}

/**
 * Lightweight, bounded parser for common compound-return prompts such as:
 * "Calculate the return on 5 years at 7% nominal (12x/yr) for $10,000"
 */
export function parseCompoundPrompt(rawInput: string, defaultCurrency = 'USD'): ParsedCompoundPrompt | null {
  const input = rawInput.trim();
  if (!input || input.length > 400) return null;
  // Ignore obvious loan/mortgage payment prompts
  if (/\b(loan|mortgage|emi|monthly payment|borrow)\b/i.test(input)) return null;
  if (!/\b(return|compound|nominal|interest|grow|future value|invest)\b/i.test(input)) return null;

  // Match years
  const yearsMatch = input.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i);
  if (!yearsMatch) return null;
  const years = Number(yearsMatch[1]);
  if (!Number.isFinite(years) || years < 1 || years > 60) return null;

  // Match annual percentage rate
  const rateMatch = input.match(/(\d+(?:\.\d+)?)\s*%/);
  if (!rateMatch) return null;
  const annualRatePct = Number(rateMatch[1]);
  if (!Number.isFinite(annualRatePct) || annualRatePct < 0 || annualRatePct > 100) return null;

  // Match principal amount ($10,000 / 10000 USD / ৳5000 / £2,500 / €1,000)
  let currencyCode = defaultCurrency.toUpperCase().slice(0, 3) || 'USD';
  let principalStr = '';

  const symbolMatch = input.match(/([$£€₹৳])\s*([\d,]+(?:\.\d+)?)/);
  if (symbolMatch) {
    const sym = symbolMatch[1];
    principalStr = symbolMatch[2];
    if (sym === '$') currencyCode = 'USD';
    else if (sym === '£') currencyCode = 'GBP';
    else if (sym === '€') currencyCode = 'EUR';
    else if (sym === '₹') currencyCode = 'INR';
    else if (sym === '৳') currencyCode = 'BDT';
  } else {
    const codeMatch = input.match(/\b(USD|BDT|INR|GBP|EUR|PKR|JPY|KRW|CNY|BRL|CAD|AUD)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(USD|BDT|INR|GBP|EUR|PKR|JPY|KRW|CNY|BRL|CAD|AUD)\b/i);
    if (codeMatch) {
      if (codeMatch[1] && codeMatch[2]) {
        currencyCode = codeMatch[1].toUpperCase();
        principalStr = codeMatch[2];
      } else if (codeMatch[3] && codeMatch[4]) {
        principalStr = codeMatch[3];
        currencyCode = codeMatch[4].toUpperCase();
      }
    } else {
      const forAmt = input.match(/\bfor\s+([\d,]+(?:\.\d+)?)\b/i);
      if (forAmt) principalStr = forAmt[1];
    }
  }

  if (!principalStr) return null;
  const initialPrincipal = Number(principalStr.replace(/,/g, ''));
  if (!Number.isFinite(initialPrincipal) || initialPrincipal <= 0 || initialPrincipal > 1_000_000_000) {
    return null;
  }

  // Match compounding frequency
  let compoundsPerYear: 1 | 4 | 12 | 365 = 12;
  const freqNumMatch = input.match(/(\d+)\s*(?:x\s*\/?\s*(?:yr|year)|times?\s+(?:per|a)\s+year)/i);
  if (freqNumMatch) {
    compoundsPerYear = normalizeFrequency(Number(freqNumMatch[1]));
  } else if (/\bdaily\b/i.test(input)) {
    compoundsPerYear = 365;
  } else if (/\bquarterly\b/i.test(input)) {
    compoundsPerYear = 4;
  } else if (/\b(?:annually|yearly|annual)\b/i.test(input) && !/\bmonthly\b/i.test(input)) {
    compoundsPerYear = 1;
  } else if (/\bmonthly\b/i.test(input)) {
    compoundsPerYear = 12;
  }

  return {
    initialPrincipal,
    annualRatePct,
    years: Math.round(years),
    compoundsPerYear,
    currencyCode,
  };
}

/**
 * Computes a compound-return preview asynchronously on a yielded macrotask
 * so math parsing and currency formatting never block typing or UI frames.
 */
export async function computeQuickCompoundCardAsync(
  rawInput: string,
  defaultCurrency = 'USD'
): Promise<{ card: AgentCard; summary: string } | null> {
  // Yield immediately to the browser event loop before parsing/calculating
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

  const parsed = parseCompoundPrompt(rawInput, defaultCurrency);
  if (!parsed) return null;

  const result = computeCompoundInterest({
    initialPrincipal: parsed.initialPrincipal,
    monthlyContribution: 0,
    annualRatePct: parsed.annualRatePct,
    years: parsed.years,
    compoundsPerYear: parsed.compoundsPerYear,
  });

  const decimals = ['JPY', 'KRW', 'VND'].includes(parsed.currencyCode) ? 0 : 2;
  const fv = formatMoney(result.futureValue, parsed.currencyCode, decimals);
  const interest = formatMoney(result.totalInterest, parsed.currencyCode, decimals);
  const principal = formatMoney(result.totalPrincipal, parsed.currencyCode, decimals);

  const card: AgentCard = {
    kind: 'finance',
    title: 'Instant Compound Return',
    subtitle: `${parsed.years} yr${parsed.years === 1 ? '' : 's'} at ${parsed.annualRatePct}% nominal (${parsed.compoundsPerYear}×/yr)`,
    highlights: [
      { label: 'Projected Value', value: fv },
      { label: 'Total Interest', value: `+${interest}` },
      { label: 'Starting Principal', value: principal },
      { label: 'Effective Annual Rate', value: `${result.effectiveAnnualRate}%` },
    ],
    disclaimer: 'Hypothetical compounding calculation only — excludes taxes, fees, and inflation.',
  };

  const summary = `**Instant calculation:** ${principal} compounded **${parsed.compoundsPerYear}×/yr** at **${parsed.annualRatePct}% nominal** for **${parsed.years} year${parsed.years === 1 ? '' : 's'}** grows to **${fv}** (**+${interest}** interest, **${result.effectiveAnnualRate}%** effective annual rate).`;

  return { card, summary };
}
