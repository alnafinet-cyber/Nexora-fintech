import {
  computeCompoundInterest,
  computeLoan,
  computeSavingsProjection,
  formatMoney,
  roundMoney,
} from '../src/lib/money.ts';
import { getMarketProviderStatus, fetchMarketSnapshot, normalizeSymbol } from './market.ts';
import { isProductFeedConfigured } from './products.ts';
import { isDealDiscoveryConfigured } from './services/dealDiscoveryService.ts';
import {
  getMultiSourceProviderStatus,
  searchMultiSourceDeals,
  type QualityLevel,
} from './services/multiSourceDealService.ts';
import { findNearbyStores, isNearbyStoreConfigured } from './services/nearbyStoreService.ts';
import type { StoredAgentCard, StoredAgentSource } from './agent-memory.ts';
import {
  COUNTRY_LABELS,
  TARGET_COUNTRIES,
  isSafeExternalHttpUrl,
  normalizeCountryCode,
  normalizeCurrencyCode,
  parseBoundedNumber,
  sanitizeText,
  type AgentMemoryPreferences,
} from './agent-validation.ts';

export interface AgentToolContext {
  userId: string;
  countryCode: string;
  currencyCode: string;
  memory: AgentMemoryPreferences;
}

export interface AgentToolExecutionResult {
  ok: boolean;
  output: Record<string, unknown>;
  cards: StoredAgentCard[];
  sources: StoredAgentSource[];
}

export interface AgentFunctionToolDeclaration {
  type: 'function';
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

const INVESTMENT_RISK_DISCLAIMER =
  'Educational analysis only — not personalized financial advice. Returns are never guaranteed and investments can lose value.';

const QUALITY_MAP: Record<string, QualityLevel> = {
  standard: 'Standard',
  low: 'Standard',
  'high quality': 'High Quality',
  high: 'High Quality',
  medium: 'High Quality',
  premium: 'Premium',
};

function mapQuality(raw: unknown): QualityLevel {
  if (typeof raw !== 'string') return 'High Quality';
  return QUALITY_MAP[raw.trim().toLowerCase()] || 'High Quality';
}

function dedupeSources(sources: StoredAgentSource[]): StoredAgentSource[] {
  const map = new Map<string, StoredAgentSource>();
  for (const s of sources) {
    if (isSafeExternalHttpUrl(s.url) && !map.has(s.url)) {
      map.set(s.url, { url: s.url, title: sanitizeText(s.title, 100) || new URL(s.url).hostname });
    }
  }
  return Array.from(map.values()).slice(0, 12);
}

/**
 * Gemini Interactions API function tool declarations (lowercase JSON Schema types).
 */
export const AGENT_TOOL_DECLARATIONS: AgentFunctionToolDeclaration[] = [
  // ---------- FINANCE (7) ----------
  {
    type: 'function',
    name: 'calculate_compound_interest',
    description:
      'Calculate compound interest growth deterministically over time with optional monthly contributions and compounding frequency.',
    parameters: {
      type: 'object',
      properties: {
        initialPrincipal: { type: 'number', description: 'Starting balance (>= 0).' },
        monthlyContribution: { type: 'number', description: 'Amount added each month (>= 0).' },
        annualRatePct: { type: 'number', description: 'Annual nominal interest rate in percent (0 to 100).' },
        years: { type: 'number', description: 'Number of years to compound (1 to 60).' },
        compoundsPerYear: { type: 'number', description: 'Compounding frequency: 1, 4, 12, or 365.' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['initialPrincipal', 'annualRatePct', 'years'],
    },
  },
  {
    type: 'function',
    name: 'calculate_loan_payment',
    description: 'Calculate monthly loan payment, total interest, and total repayment deterministically.',
    parameters: {
      type: 'object',
      properties: {
        principal: { type: 'number', description: 'Loan amount borrowed (> 0).' },
        annualRatePct: { type: 'number', description: 'Annual interest rate percentage (0 to 100).' },
        years: { type: 'number', description: 'Loan term in years (0.25 to 50).' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['principal', 'annualRatePct', 'years'],
    },
  },
  {
    type: 'function',
    name: 'calculate_savings_goal',
    description: 'Calculate remaining gap, progress percentage, and months needed to reach a savings target.',
    parameters: {
      type: 'object',
      properties: {
        initialSavings: { type: 'number', description: 'Current savings balance (>= 0).' },
        monthlyContribution: { type: 'number', description: 'Monthly amount saved (>= 0).' },
        targetAmount: { type: 'number', description: 'Target savings goal (> 0).' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['targetAmount'],
    },
  },
  {
    type: 'function',
    name: 'calculate_budget',
    description: 'Analyze a monthly budget against income using needs, wants, and savings categories.',
    parameters: {
      type: 'object',
      properties: {
        monthlyIncome: { type: 'number', description: 'Total monthly take-home income (> 0).' },
        needsAmount: { type: 'number', description: 'Planned essential spending (rent, food, utilities).' },
        wantsAmount: { type: 'number', description: 'Planned discretionary spending.' },
        savingsAmount: { type: 'number', description: 'Planned monthly savings or debt payoff.' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['monthlyIncome'],
    },
  },
  {
    type: 'function',
    name: 'calculate_income_expenses',
    description: 'Compute total income, total expenses, net cash flow, and savings rate for a period.',
    parameters: {
      type: 'object',
      properties: {
        incomeItems: {
          type: 'array',
          description: 'List of income sources with label and amount.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              amount: { type: 'number' },
            },
            required: ['label', 'amount'],
          },
        },
        expenseItems: {
          type: 'array',
          description: 'List of expense items with label and amount.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              amount: { type: 'number' },
            },
            required: ['label', 'amount'],
          },
        },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['incomeItems', 'expenseItems'],
    },
  },
  {
    type: 'function',
    name: 'calculate_net_worth',
    description: 'Calculate total assets, total liabilities, net worth, and debt-to-asset ratio.',
    parameters: {
      type: 'object',
      properties: {
        assets: {
          type: 'array',
          description: 'Owned assets with label and value.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'number' },
            },
            required: ['label', 'value'],
          },
        },
        liabilities: {
          type: 'array',
          description: 'Owed debts/liabilities with label and value.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'number' },
            },
            required: ['label', 'value'],
          },
        },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['assets', 'liabilities'],
    },
  },
  {
    type: 'function',
    name: 'compare_financial_scenarios',
    description: 'Compare two or three compound-interest or loan scenarios side by side using deterministic math.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', description: 'Either "compound" or "loan".' },
        scenarios: {
          type: 'array',
          description: 'Up to 3 scenarios to compare.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              amount: { type: 'number' },
              monthlyContribution: { type: 'number' },
              annualRatePct: { type: 'number' },
              years: { type: 'number' },
            },
            required: ['name', 'amount', 'annualRatePct', 'years'],
          },
        },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['mode', 'scenarios'],
    },
  },

  // ---------- DISCOUNT TRACKER (5) ----------
  {
    type: 'function',
    name: 'search_discount_products',
    description:
      'Search live product listings and store links for a product within a budget and quality tier across supported markets (BD, US, IN, PK, GB, ES, IT, FR, CN, BR, JP, KR). Never fabricates prices.',
    parameters: {
      type: 'object',
      properties: {
        product: { type: 'string', description: 'Product name or search query.' },
        budget: { type: 'number', description: 'Maximum target budget (> 0).' },
        qualityLevel: { type: 'string', description: 'Standard, High Quality, or Premium.' },
        countryCode: { type: 'string', description: '2-letter country code (e.g., US, BD, IN, PK, GB).' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['product'],
    },
  },
  {
    type: 'function',
    name: 'find_product_deals',
    description: 'Alias to discover best matching live product offers and retailer links under a target budget.',
    parameters: {
      type: 'object',
      properties: {
        product: { type: 'string', description: 'Product query to search.' },
        budget: { type: 'number', description: 'Maximum budget (> 0).' },
        qualityLevel: { type: 'string', description: 'Standard, High Quality, or Premium.' },
        countryCode: { type: 'string', description: '2-letter country code.' },
      },
      required: ['product', 'budget'],
    },
  },
  {
    type: 'function',
    name: 'compare_product_prices',
    description: 'Search and sort available product listings by verified price (lowest first) without inventing missing prices.',
    parameters: {
      type: 'object',
      properties: {
        product: { type: 'string', description: 'Product name to compare.' },
        budget: { type: 'number', description: 'Optional max budget.' },
        countryCode: { type: 'string', description: '2-letter country code.' },
      },
      required: ['product'],
    },
  },
  {
    type: 'function',
    name: 'find_local_retailers',
    description: 'Find nearby physical retail stores for a product category and city/area using configured Maps/Places service.',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Product or store category (e.g., electronics, running shoes).' },
        cityArea: { type: 'string', description: 'City, neighborhood, or country to search near.' },
      },
      required: ['category', 'cityArea'],
    },
  },
  {
    type: 'function',
    name: 'get_discount_search_status',
    description: 'Check which live product search, shopping feed, and local store providers are currently configured on the server.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  // ---------- INVESTMENT (6) ----------
  {
    type: 'function',
    name: 'create_investment_budget_plan',
    description:
      'Create an educational budget-allocation breakdown based on available money, investment budget, time horizon, and risk tier (Safe, Medium, High Risk). Never guarantees returns.',
    parameters: {
      type: 'object',
      properties: {
        availableMoney: { type: 'number', description: 'Total available cash (> 0).' },
        investmentBudget: { type: 'number', description: 'Portion allocated to invest (<= availableMoney).' },
        periodValue: { type: 'number', description: 'Horizon duration number.' },
        periodUnit: { type: 'string', description: '"months" or "years".' },
        riskLevel: { type: 'string', description: '"Safe", "Medium", or "High Risk".' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['availableMoney', 'investmentBudget', 'periodValue', 'riskLevel'],
    },
  },
  {
    type: 'function',
    name: 'research_investment_options',
    description:
      'Fetch live market snapshot (if market API keys are configured) for a ticker symbol, plus educational context and risk disclosure.',
    parameters: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'Optional stock/ETF ticker symbol (e.g., VOO, AAPL, GLD).' },
        category: { type: 'string', description: 'Asset class: Stocks, ETFs, Mutual Funds, Gold, or Cryptocurrency.' },
      },
      required: ['category'],
    },
  },
  {
    type: 'function',
    name: 'compare_investment_options',
    description: 'Compare asset classes or two specific ticker symbols side by side with risk, horizon, liquidity, and volatility facts.',
    parameters: {
      type: 'object',
      properties: {
        options: {
          type: 'array',
          description: 'Two to four asset classes or ticker symbols (e.g., ["ETFs", "Gold", "Bonds"]).',
          items: { type: 'string' },
        },
      },
      required: ['options'],
    },
  },
  {
    type: 'function',
    name: 'explain_investment_risks',
    description: 'Explain core risks, drawdowns, liquidity, and diversification rules for an asset class or risk level.',
    parameters: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Asset class or risk topic (e.g., Crypto, Stocks, ETFs, Gold, High Risk).' },
      },
      required: ['topic'],
    },
  },
  {
    type: 'function',
    name: 'analyze_investment_budget',
    description: 'Check emergency-fund readiness, reserve ratio, and concentration caution for a proposed investment budget.',
    parameters: {
      type: 'object',
      properties: {
        availableMoney: { type: 'number', description: 'Total cash available.' },
        proposedInvestment: { type: 'number', description: 'Amount user wants to invest.' },
        monthlyExpenses: { type: 'number', description: 'Monthly essential expenses for emergency fund check.' },
        currencyCode: { type: 'string', description: '3-letter ISO currency code.' },
      },
      required: ['availableMoney', 'proposedInvestment'],
    },
  },
  {
    type: 'function',
    name: 'investment_education',
    description: 'Provide structured beginner-friendly educational material on core investing concepts.',
    parameters: {
      type: 'object',
      properties: {
        concept: { type: 'string', description: 'Concept name (e.g., diversification, ETF, compounding, DCA, inflation).' },
      },
      required: ['concept'],
    },
  },
];

const EDUCATION_KB: Record<string, { summary: string; keyPoints: string[]; caution: string }> = {
  etf: {
    summary: 'An ETF (Exchange-Traded Fund) bundles many stocks, bonds, or assets into one tradable fund.',
    keyPoints: [
      'Instant diversification across dozens or hundreds of holdings.',
      'Typically lower annual expense ratios than actively managed funds.',
      'Prices move during market hours and can drop sharply in downturns.',
    ],
    caution: 'Always review the fund holdings, fees, and currency exposure before investing.',
  },
  diversification: {
    summary: 'Diversification spreads money across different asset types, sectors, and regions so one decline hurts less.',
    keyPoints: [
      'Avoid putting all savings into a single stock, coin, or sector.',
      'Combine lower-volatility cash/bonds with long-term growth assets.',
      'Diversification lowers company-specific risk but cannot stop broad market drops.',
    ],
    caution: 'Over-diversifying with duplicate funds can add unnecessary fees.',
  },
  dca: {
    summary: 'Dollar-Cost Averaging (DCA) means investing a fixed amount on a regular schedule regardless of market swings.',
    keyPoints: [
      'Reduces the stress of trying to time market highs and lows.',
      'Buys more shares when prices are lower and fewer when higher.',
      'Works best for long-term horizons using disciplined cash flow.',
    ],
    caution: 'DCA does not eliminate the risk of loss if an asset declines long term.',
  },
  compounding: {
    summary: 'Compounding occurs when investment returns or interest generate their own earnings over time.',
    keyPoints: [
      'Time horizon often matters more than chasing high short-term returns.',
      'Reinvesting dividends or interest accelerates long-term growth.',
      'Compound debt (high-interest credit cards) works against you just as strongly.',
    ],
    caution: 'Real-world returns fluctuate and are never a smooth straight line.',
  },
  inflation: {
    summary: 'Inflation reduces the purchasing power of cash over time as everyday prices rise.',
    keyPoints: [
      'Cash earning less than inflation quietly loses real spending power.',
      'Emergency funds stay in safe cash even with inflation risk for liquidity.',
      'Long-term investing seeks growth above inflation, accepting price swings.',
    ],
    caution: 'High-inflation periods can pressure both bonds and growth stocks.',
  },
};

const ASSET_PROFILES: Record<string, { risk: string; horizon: string; liquidity: string; summary: string; keyRisk: string }> = {
  stocks: {
    risk: 'Medium-High to High',
    horizon: '5+ years',
    liquidity: 'High (market hours)',
    summary: 'Individual company shares offering growth potential and optional dividends.',
    keyRisk: 'Sharp company-specific drops; permanent loss if a business fails.',
  },
  etfs: {
    risk: 'Medium (broad index) to High (sector)',
    horizon: '3–10+ years',
    liquidity: 'High (market hours)',
    summary: 'Baskets of stocks, bonds, or commodities traded like a single share.',
    keyRisk: 'Tracks market declines closely; fees and currency risk apply.',
  },
  'mutual funds': {
    risk: 'Low to High (depends on fund)',
    horizon: '3–10+ years',
    liquidity: 'Daily (end-of-day NAV)',
    summary: 'Pooled investment vehicles managed by professionals or tracking an index.',
    keyRisk: 'Active funds often charge higher fees that reduce net returns.',
  },
  bonds: {
    risk: 'Low to Medium',
    horizon: '1–10 years',
    liquidity: 'Medium to High',
    summary: 'Debt issued by governments or corporations paying periodic interest.',
    keyRisk: 'Interest rate hikes lower existing bond prices; inflation erodes fixed payouts.',
  },
  gold: {
    risk: 'Medium',
    horizon: '5+ years',
    liquidity: 'Medium to High',
    summary: 'Precious metal often used as a portfolio diversifier and inflation store.',
    keyRisk: 'Produces no income or dividends and can stay flat for long periods.',
  },
  cryptocurrency: {
    risk: 'Very High',
    horizon: '5+ years (speculative)',
    liquidity: 'High (24/7)',
    summary: 'Digital assets operating on decentralized blockchain networks.',
    keyRisk: 'Extreme volatility (50–80%+ drawdowns), regulatory changes, and security risks.',
  },
  cash: {
    risk: 'Very Low',
    horizon: '0–2 years',
    liquidity: 'Immediate',
    summary: 'Savings accounts, money market funds, and short-term deposits.',
    keyRisk: 'Inflation can steadily reduce purchasing power.',
  },
};

function lookupAssetProfile(raw: string) {
  const k = raw.trim().toLowerCase();
  for (const [key, val] of Object.entries(ASSET_PROFILES)) {
    if (k.includes(key) || key.includes(k)) return { label: key.toUpperCase(), ...val };
  }
  return {
    label: sanitizeText(raw, 40) || 'Asset',
    risk: 'Varies by instrument',
    horizon: 'Verify before investing',
    liquidity: 'Varies by market/exchange',
    summary: 'Verify official fund prospectus, regulatory status, and fees for this specific instrument.',
    keyRisk: 'Unverified instruments may carry liquidity, fraud, or concentration risk.',
  };
}

async function runDealLookup(
  args: Record<string, unknown>,
  ctx: AgentToolContext,
  sortByPrice: boolean
): Promise<AgentToolExecutionResult> {
  const product = sanitizeText(args.product, 160);
  if (product.length < 2) {
    return {
      ok: false,
      output: { error: 'Please specify a product name (at least 2 characters).' },
      cards: [],
      sources: [],
    };
  }
  const budget = parseBoundedNumber(args.budget, { min: 1, max: 1_000_000, fallback: 500 }) ?? 500;
  const qualityLevel = mapQuality(args.qualityLevel);
  const countryCode = normalizeCountryCode(args.countryCode, ctx.countryCode);
  const currencyCode = normalizeCurrencyCode(args.currencyCode, ctx.currencyCode);
  const marketLabel = COUNTRY_LABELS[countryCode] || countryCode;

  try {
    const result = await searchMultiSourceDeals({
      product,
      budget,
      qualityLevel,
      countryCode,
      currencyCode,
    });

    let items = [...result.items];
    if (sortByPrice) {
      items.sort((a, b) => {
        const pa = a.originalPrice > 0 ? a.originalPrice : Number.POSITIVE_INFINITY;
        const pb = b.originalPrice > 0 ? b.originalPrice : Number.POSITIVE_INFINITY;
        return pa - pb;
      });
    }
    const top = items.slice(0, 6);
    const hasVerifiedPrices = top.some((i) => i.originalPrice > 0);
    const sources: StoredAgentSource[] = dedupeSources(
      top.map((i) => ({ url: i.productUrl, title: `${i.shopName} — ${i.title}` }))
    );

    const card: StoredAgentCard = {
      kind: 'discount',
      title: `${sortByPrice ? 'Price Comparison' : 'Product Listings'}: ${product}`,
      subtitle: `${marketLabel} • Max ${formatMoney(budget, currencyCode)} • ${qualityLevel}`,
      items: top.map((i) => ({
        title: i.title,
        shopName: i.shopName,
        priceDisplay: i.originalPrice > 0 ? i.priceDisplay : 'See price on store',
        originalPrice: i.originalPrice > 0 ? i.originalPrice : null,
        qualityLevel: i.qualityLevel,
        rating: i.rating,
        productUrl: isSafeExternalHttpUrl(i.productUrl) ? i.productUrl : null,
        imageUrl: isSafeExternalHttpUrl(i.imageUrl) ? i.imageUrl : null,
        source: i.source,
      })),
      disclaimer: hasVerifiedPrices
        ? 'Prices reflect returned retailer listings and can change at checkout.'
        : 'Live store listings found. Exact checkout prices were not returned by the provider — open the store link to verify current price and discounts.',
      verifiedAt: result.searchedAt,
    };

    return {
      ok: true,
      output: {
        product,
        countryCode,
        market: marketLabel,
        budget,
        currencyCode,
        qualityLevel,
        hasVerifiedPrices,
        providersUsed: result.providersUsed,
        count: top.length,
        listings: top.map((i) => ({
          title: i.title,
          shop: i.shopName,
          price: i.originalPrice > 0 ? i.priceDisplay : 'Not returned — verify on store page',
          rating: i.rating,
          url: isSafeExternalHttpUrl(i.productUrl) ? i.productUrl : null,
        })),
        note: hasVerifiedPrices
          ? 'Do not alter or invent any discount percentages.'
          : 'Prices were not verified by a structured shopping feed; clearly tell the user to check each store link for live pricing.',
      },
      cards: [card],
      sources,
    };
  } catch {
    return {
      ok: false,
      output: { error: 'Live product lookup failed temporarily. Please try again shortly.' },
      cards: [],
      sources: [],
    };
  }
}

export async function executeAgentTool(
  rawName: string,
  rawArgs: unknown,
  ctx: AgentToolContext
): Promise<AgentToolExecutionResult> {
  const args =
    rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
      ? (rawArgs as Record<string, unknown>)
      : {};
  const fallbackCurrency = ctx.memory.preferredCurrency || ctx.currencyCode || 'USD';
  const currency = normalizeCurrencyCode(args.currencyCode, fallbackCurrency);
  const nowIso = new Date().toISOString();

  switch (rawName) {
    // ---------- FINANCE TOOLS ----------
    case 'calculate_compound_interest': {
      const initialPrincipal = parseBoundedNumber(args.initialPrincipal, { min: 0, fallback: 0 });
      const monthlyContribution = parseBoundedNumber(args.monthlyContribution, { min: 0, fallback: 0 });
      const annualRatePct = parseBoundedNumber(args.annualRatePct, { min: 0, max: 100 });
      const years = parseBoundedNumber(args.years, { min: 1, max: 60 });
      const rawFreq = Number(args.compoundsPerYear);
      const allowedFreq: Array<1 | 4 | 12 | 365> = [1, 4, 12, 365];
      const compoundsPerYear: 1 | 4 | 12 | 365 = allowedFreq.includes(rawFreq as 1 | 4 | 12 | 365)
        ? (rawFreq as 1 | 4 | 12 | 365)
        : 12;

      if (initialPrincipal === null || monthlyContribution === null || annualRatePct === null || years === null) {
        return {
          ok: false,
          output: { error: 'Invalid numbers for compound interest calculation.' },
          cards: [],
          sources: [],
        };
      }
      const res = computeCompoundInterest({
        initialPrincipal,
        monthlyContribution,
        annualRatePct,
        years,
        compoundsPerYear,
      });
      const card: StoredAgentCard = {
        kind: 'finance',
        title: 'Compound Interest Projection',
        subtitle: `${Math.round(years)} years at ${annualRatePct}% nominal (${compoundsPerYear}×/yr)`,
        highlights: [
          { label: 'Future Value', value: formatMoney(res.futureValue, currency) },
          { label: 'Total Contributed', value: formatMoney(res.totalPrincipal, currency) },
          { label: 'Interest Earned', value: formatMoney(res.totalInterest, currency) },
          { label: 'Effective Annual Rate', value: `${res.effectiveAnnualRate}%` },
        ],
        disclaimer: 'Hypothetical math assuming a constant rate. Real investments fluctuate.',
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, ...res, schedule: res.schedule.slice(-6) },
        cards: [card],
        sources: [],
      };
    }

    case 'calculate_loan_payment': {
      const principal = parseBoundedNumber(args.principal, { min: 1, allowZero: false });
      const annualRatePct = parseBoundedNumber(args.annualRatePct, { min: 0, max: 100 });
      const years = parseBoundedNumber(args.years, { min: 0.25, max: 50 });
      if (principal === null || annualRatePct === null || years === null) {
        return {
          ok: false,
          output: { error: 'Invalid loan parameters. Principal must be positive, rate 0–100%, years 0.25–50.' },
          cards: [],
          sources: [],
        };
      }
      const res = computeLoan({ principal, annualRatePct, years });
      const card: StoredAgentCard = {
        kind: 'finance',
        title: 'Loan Payment Estimate',
        subtitle: `${formatMoney(principal, currency)} • ${annualRatePct}% APR • ${years} yrs`,
        highlights: [
          { label: 'Monthly Payment', value: formatMoney(res.monthlyPayment, currency) },
          { label: 'Total Interest', value: formatMoney(res.totalInterest, currency) },
          { label: 'Total Repayment', value: formatMoney(res.totalRepayment, currency) },
          { label: 'Principal', value: formatMoney(principal, currency) },
        ],
        disclaimer: 'Estimate excludes lender fees, insurance, or variable rate changes.',
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, monthlyPayment: res.monthlyPayment, totalInterest: res.totalInterest, totalRepayment: res.totalRepayment },
        cards: [card],
        sources: [],
      };
    }

    case 'calculate_savings_goal': {
      const initialSavings = parseBoundedNumber(args.initialSavings, { min: 0, fallback: 0 }) ?? 0;
      const monthlyContribution = parseBoundedNumber(args.monthlyContribution, { min: 0, fallback: 0 }) ?? 0;
      const targetAmount = parseBoundedNumber(args.targetAmount, { min: 1, allowZero: false });
      if (targetAmount === null) {
        return {
          ok: false,
          output: { error: 'Target savings amount must be greater than 0.' },
          cards: [],
          sources: [],
        };
      }
      const res = computeSavingsProjection({ initialSavings, monthlyContribution, targetAmount });
      const card: StoredAgentCard = {
        kind: 'finance',
        title: 'Savings Goal Plan',
        subtitle: `Target: ${formatMoney(targetAmount, currency)}`,
        highlights: [
          { label: 'Remaining Gap', value: formatMoney(res.remainingAmount, currency) },
          { label: 'Progress', value: `${res.progressPct}%` },
          { label: 'Months Needed', value: res.monthsToTarget === null ? 'Add monthly savings' : String(res.monthsToTarget) },
          { label: 'Est. Completion', value: res.estimatedDate || '—' },
        ],
        disclaimer: 'Assumes zero interest; actual timeline may be shorter with interest-bearing savings.',
        verifiedAt: nowIso,
      };
      return { ok: true, output: { currency, ...res }, cards: [card], sources: [] };
    }

    case 'calculate_budget': {
      const income = parseBoundedNumber(args.monthlyIncome, { min: 1, allowZero: false });
      if (income === null) {
        return { ok: false, output: { error: 'Monthly income must be greater than 0.' }, cards: [], sources: [] };
      }
      const hasCustom =
        args.needsAmount !== undefined || args.wantsAmount !== undefined || args.savingsAmount !== undefined;
      const needs = hasCustom
        ? parseBoundedNumber(args.needsAmount, { min: 0, fallback: 0 }) ?? 0
        : roundMoney(income * 0.5);
      const wants = hasCustom
        ? parseBoundedNumber(args.wantsAmount, { min: 0, fallback: 0 }) ?? 0
        : roundMoney(income * 0.3);
      const savings = hasCustom
        ? parseBoundedNumber(args.savingsAmount, { min: 0, fallback: 0 }) ?? 0
        : roundMoney(income * 0.2);
      const allocated = roundMoney(needs + wants + savings);
      const remaining = roundMoney(income - allocated);

      const card: StoredAgentCard = {
        kind: 'finance',
        title: hasCustom ? 'Monthly Budget Breakdown' : '50 / 30 / 20 Starter Budget',
        subtitle: `Monthly Income: ${formatMoney(income, currency)}`,
        highlights: [
          { label: 'Needs', value: `${formatMoney(needs, currency)} (${roundMoney((needs / income) * 100, 1)}%)` },
          { label: 'Wants', value: `${formatMoney(wants, currency)} (${roundMoney((wants / income) * 100, 1)}%)` },
          { label: 'Savings', value: `${formatMoney(savings, currency)} (${roundMoney((savings / income) * 100, 1)}%)` },
          { label: remaining >= 0 ? 'Unallocated' : 'Over Budget', value: formatMoney(Math.abs(remaining), currency) },
        ],
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, monthlyIncome: income, needs, wants, savings, allocated, remaining },
        cards: [card],
        sources: [],
      };
    }

    case 'calculate_income_expenses': {
      const parseEntries = (list: unknown) => {
        if (!Array.isArray(list)) return [];
        return list
          .slice(0, 20)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const label = sanitizeText((item as { label?: unknown }).label, 60) || 'Item';
            const amount = parseBoundedNumber((item as { amount?: unknown }).amount, { min: 0 });
            if (amount === null) return null;
            return { label, amount: roundMoney(amount) };
          })
          .filter((x): x is { label: string; amount: number } => x !== null);
      };
      const incomes = parseEntries(args.incomeItems);
      const expenses = parseEntries(args.expenseItems);
      const totalIncome = roundMoney(incomes.reduce((acc, i) => acc + i.amount, 0));
      const totalExpenses = roundMoney(expenses.reduce((acc, e) => acc + e.amount, 0));
      const netCashFlow = roundMoney(totalIncome - totalExpenses);
      const savingsRate = totalIncome > 0 ? roundMoney((netCashFlow / totalIncome) * 100, 1) : 0;

      const card: StoredAgentCard = {
        kind: 'finance',
        title: 'Income vs. Expenses Summary',
        highlights: [
          { label: 'Total Income', value: formatMoney(totalIncome, currency) },
          { label: 'Total Expenses', value: formatMoney(totalExpenses, currency) },
          { label: 'Net Cash Flow', value: formatMoney(netCashFlow, currency) },
          { label: 'Savings Rate', value: `${savingsRate}%` },
        ],
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, totalIncome, totalExpenses, netCashFlow, savingsRate, incomes, expenses },
        cards: [card],
        sources: [],
      };
    }

    case 'calculate_net_worth': {
      const parsePairs = (list: unknown) => {
        if (!Array.isArray(list)) return [];
        return list
          .slice(0, 20)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const label = sanitizeText((item as { label?: unknown }).label, 60) || 'Item';
            const value = parseBoundedNumber((item as { value?: unknown }).value, { min: 0 });
            if (value === null) return null;
            return { label, value: roundMoney(value) };
          })
          .filter((x): x is { label: string; value: number } => x !== null);
      };
      const assets = parsePairs(args.assets);
      const liabilities = parsePairs(args.liabilities);
      const totalAssets = roundMoney(assets.reduce((a, b) => a + b.value, 0));
      const totalLiabilities = roundMoney(liabilities.reduce((a, b) => a + b.value, 0));
      const netWorth = roundMoney(totalAssets - totalLiabilities);
      const debtToAssetPct = totalAssets > 0 ? roundMoney((totalLiabilities / totalAssets) * 100, 1) : 0;

      const card: StoredAgentCard = {
        kind: 'finance',
        title: 'Net Worth Snapshot',
        highlights: [
          { label: 'Net Worth', value: formatMoney(netWorth, currency) },
          { label: 'Total Assets', value: formatMoney(totalAssets, currency) },
          { label: 'Total Liabilities', value: formatMoney(totalLiabilities, currency) },
          { label: 'Debt-to-Asset Ratio', value: `${debtToAssetPct}%` },
        ],
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, totalAssets, totalLiabilities, netWorth, debtToAssetPct, assets, liabilities },
        cards: [card],
        sources: [],
      };
    }

    case 'compare_financial_scenarios': {
      const mode = args.mode === 'loan' ? 'loan' : 'compound';
      const rawScenarios = Array.isArray(args.scenarios) ? args.scenarios.slice(0, 3) : [];
      if (rawScenarios.length < 2) {
        return {
          ok: false,
          output: { error: 'Provide at least 2 scenarios to compare.' },
          cards: [],
          sources: [],
        };
      }
      const results = rawScenarios.map((s, idx) => {
        const obj = (s || {}) as Record<string, unknown>;
        const name = sanitizeText(obj.name, 40) || `Scenario ${idx + 1}`;
        const amount = parseBoundedNumber(obj.amount, { min: 0, fallback: 0 }) ?? 0;
        const monthly = parseBoundedNumber(obj.monthlyContribution, { min: 0, fallback: 0 }) ?? 0;
        const rate = parseBoundedNumber(obj.annualRatePct, { min: 0, max: 100, fallback: 0 }) ?? 0;
        const yrs = parseBoundedNumber(obj.years, { min: 1, max: 50, fallback: 1 }) ?? 1;
        if (mode === 'loan') {
          const loan = computeLoan({ principal: amount, annualRatePct: rate, years: yrs });
          return {
            name,
            primaryLabel: 'Monthly',
            primaryValue: formatMoney(loan.monthlyPayment, currency),
            secondaryLabel: 'Total Interest',
            secondaryValue: formatMoney(loan.totalInterest, currency),
            total: loan.totalRepayment,
          };
        }
        const comp = computeCompoundInterest({
          initialPrincipal: amount,
          monthlyContribution: monthly,
          annualRatePct: rate,
          years: yrs,
          compoundsPerYear: 12,
        });
        return {
          name,
          primaryLabel: 'Future Value',
          primaryValue: formatMoney(comp.futureValue, currency),
          secondaryLabel: 'Interest',
          secondaryValue: formatMoney(comp.totalInterest, currency),
          total: comp.futureValue,
        };
      });
      const card: StoredAgentCard = {
        kind: 'finance',
        title: mode === 'loan' ? 'Loan Scenario Comparison' : 'Growth Scenario Comparison',
        highlights: results.map((r) => ({ label: r.name, value: `${r.primaryValue} (${r.secondaryValue})` })),
        disclaimer: 'Deterministic comparison using stated assumptions.',
        verifiedAt: nowIso,
      };
      return { ok: true, output: { mode, currency, results }, cards: [card], sources: [] };
    }

    // ---------- DISCOUNT TRACKER TOOLS ----------
    case 'search_discount_products':
    case 'find_product_deals':
      return runDealLookup(args, ctx, false);

    case 'compare_product_prices':
      return runDealLookup(args, ctx, true);

    case 'find_local_retailers': {
      const category = sanitizeText(args.category, 80) || 'Electronics';
      const cityArea = sanitizeText(args.cityArea, 120);
      if (!cityArea) {
        return {
          ok: false,
          output: { error: 'Please provide a city or area to find nearby stores.' },
          cards: [],
          sources: [],
        };
      }
      const res = await findNearbyStores({ category, cityArea, latitude: null, longitude: null });
      const stores = res.stores.slice(0, 6);
      const sources: StoredAgentSource[] = dedupeSources(
        stores
          .filter((s) => isSafeExternalHttpUrl(s.directionsUrl))
          .map((s) => ({ url: s.directionsUrl, title: s.name }))
      );
      const card: StoredAgentCard = {
        kind: 'discount',
        title: `Nearby Retailers: ${category}`,
        subtitle: cityArea,
        items: stores.map((s) => ({
          title: s.name,
          shopName: s.address || cityArea,
          priceDisplay: s.rating ? `Rated ${s.rating.toFixed(1)}/5` : 'Local store',
          productUrl: isSafeExternalHttpUrl(s.directionsUrl)
            ? s.directionsUrl
            : isSafeExternalHttpUrl(s.websiteUrl)
            ? s.websiteUrl
            : null,
          source: 'nearby_places',
        })),
        disclaimer: res.configured
          ? 'Store hours and in-stock prices may vary — verify directly with the store.'
          : 'Live local store lookup is currently unavailable.',
        verifiedAt: nowIso,
      };
      return { ok: res.configured, output: { configured: res.configured, stores, message: res.message }, cards: [card], sources };
    }

    case 'get_discount_search_status': {
      const multi = getMultiSourceProviderStatus();
      const status = {
        shoppingFeedConfigured: isProductFeedConfigured(),
        serperConfigured: multi.serperConfigured,
        dealDiscoveryConfigured: isDealDiscoveryConfigured(),
        nearbyMapsConfigured: isNearbyStoreConfigured(),
        webPhotoSearchAvailable: true,
        supportedMarkets: TARGET_COUNTRIES,
      };
      const card: StoredAgentCard = {
        kind: 'status',
        title: 'Discount Tracker Live Status',
        highlights: [
          { label: 'Shopping Feed', value: status.shoppingFeedConfigured || status.serperConfigured ? 'Connected' : 'Unavailable' },
          { label: 'Web Listing Discovery', value: 'Active' },
          { label: 'Local Store Lookup', value: status.nearbyMapsConfigured ? 'Connected' : 'Unavailable' },
          { label: 'Target Markets', value: `${TARGET_COUNTRIES.length} countries` },
        ],
        verifiedAt: nowIso,
      };
      return { ok: true, output: status, cards: [card], sources: [] };
    }

    // ---------- INVESTMENT TOOLS ----------
    case 'create_investment_budget_plan': {
      const available = parseBoundedNumber(args.availableMoney, { min: 1, allowZero: false });
      const budget = parseBoundedNumber(args.investmentBudget, { min: 1, allowZero: false });
      const periodValue = parseBoundedNumber(args.periodValue, { min: 1, max: 600 });
      const periodUnit = args.periodUnit === 'months' ? 'months' : 'years';
      const rawRisk = sanitizeText(args.riskLevel, 20);
      const riskLevel =
        rawRisk === 'Safe' || rawRisk === 'Medium' || rawRisk === 'High Risk' ? rawRisk : 'Medium';

      if (available === null || budget === null || periodValue === null) {
        return {
          ok: false,
          output: { error: 'Please provide valid positive amounts for available money, budget, and period.' },
          cards: [],
          sources: [],
        };
      }
      if (budget > available) {
        return {
          ok: false,
          output: { error: 'Investment budget cannot exceed available money.' },
          cards: [],
          sources: [],
        };
      }
      const reserve = roundMoney(available - budget);
      const buckets =
        riskLevel === 'Safe'
          ? [
              { label: 'Cash / T-Bills / High-Yield', pct: 60 },
              { label: 'Short-Duration Bond ETFs', pct: 30 },
              { label: 'Broad Index ETF (small sleeve)', pct: 10 },
            ]
          : riskLevel === 'High Risk'
          ? [
              { label: 'Broad Equity Index ETFs', pct: 45 },
              { label: 'Growth / Sector Equities', pct: 35 },
              { label: 'Cash Buffer / Diversifiers', pct: 15 },
              { label: 'Speculative (Crypto / High-Vol)', pct: 5 },
            ]
          : [
              { label: 'Broad Market Index ETFs', pct: 55 },
              { label: 'Bond ETFs / Fixed Income', pct: 25 },
              { label: 'Cash Reserve / Money Market', pct: 12 },
              { label: 'Gold / Diversifiers', pct: 8 },
            ];

      const allocation = buckets.map((b) => ({
        category: b.label,
        percent: b.pct,
        amount: roundMoney((budget * b.pct) / 100),
      }));

      const card: StoredAgentCard = {
        kind: 'investment',
        title: `${riskLevel} Budget Allocation Framework`,
        subtitle: `${formatMoney(budget, currency)} invested • ${formatMoney(reserve, currency)} kept in cash • ${periodValue} ${periodUnit}`,
        highlights: allocation.map((a) => ({
          label: `${a.category} (${a.percent}%)`,
          value: formatMoney(a.amount, currency),
        })),
        disclaimer: INVESTMENT_RISK_DISCLAIMER,
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: {
          currency,
          availableMoney: available,
          investmentBudget: budget,
          cashKeptUnallocated: reserve,
          period: `${periodValue} ${periodUnit}`,
          riskLevel,
          illustrativeAllocation: allocation,
          note: 'Clearly label this as an illustrative educational framework, not a personalized buy order.',
        },
        cards: [card],
        sources: [],
      };
    }

    case 'research_investment_options': {
      const category = sanitizeText(args.category, 40) || 'ETFs';
      const symbol = normalizeSymbol(args.symbol);
      const marketStatus = getMarketProviderStatus();

      if (symbol && marketStatus.configured) {
        const snapshot = await fetchMarketSnapshot(symbol);
        const highlights: Array<{ label: string; value: string }> = [];
        if (snapshot.quote) {
          highlights.push({
            label: 'Price',
            value: `${snapshot.quote.price.toFixed(2)} ${snapshot.quote.currency}`,
          });
          if (snapshot.quote.changePercent !== null) {
            highlights.push({
              label: 'Daily Move',
              value: `${snapshot.quote.changePercent >= 0 ? '+' : ''}${snapshot.quote.changePercent.toFixed(2)}%`,
            });
          }
        }
        if (snapshot.fundamentals?.peRatio) {
          highlights.push({ label: 'P/E Ratio', value: snapshot.fundamentals.peRatio });
        }
        if (snapshot.fundamentals?.marketCap) {
          highlights.push({ label: 'Market Cap', value: snapshot.fundamentals.marketCap });
        }
        const sources = dedupeSources(snapshot.news.slice(0, 4).map((n) => ({ url: n.url, title: n.headline })));
        const card: StoredAgentCard = {
          kind: 'investment',
          title: snapshot.fundamentals?.name || snapshot.quote?.name || symbol,
          subtitle: `${symbol} • ${category}${snapshot.quote ? ` • ${snapshot.quote.provider}` : ''}`,
          highlights: highlights.length > 0 ? highlights : [{ label: 'Live Quote', value: 'Not returned' }],
          disclaimer: snapshot.dataDelayNote,
          verifiedAt: nowIso,
        };
        return {
          ok: true,
          output: { symbol, category, liveConfigured: true, quote: snapshot.quote, fundamentals: snapshot.fundamentals, newsCount: snapshot.news.length },
          cards: [card],
          sources,
        };
      }

      const profile = lookupAssetProfile(category);
      const card: StoredAgentCard = {
        kind: 'investment',
        title: `Educational Overview: ${category}`,
        subtitle: `Risk: ${profile.risk} • Horizon: ${profile.horizon}`,
        highlights: [
          { label: 'Typical Risk', value: profile.risk },
          { label: 'Typical Horizon', value: profile.horizon },
          { label: 'Liquidity', value: profile.liquidity },
          { label: 'Live Quote API', value: marketStatus.configured ? 'Provide ticker symbol' : 'Not configured' },
        ],
        disclaimer: INVESTMENT_RISK_DISCLAIMER,
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: {
          category,
          symbol,
          liveQuotesConfigured: marketStatus.configured,
          educationalProfile: profile,
          note: 'Do NOT fabricate current prices or yields because no live quote was fetched.',
        },
        cards: [card],
        sources: [],
      };
    }

    case 'compare_investment_options': {
      const options = Array.isArray(args.options)
        ? args.options.slice(0, 4).map((o) => sanitizeText(o, 40)).filter(Boolean)
        : [];
      if (options.length < 2) {
        return { ok: false, output: { error: 'Please provide at least 2 options to compare.' }, cards: [], sources: [] };
      }
      const profiles = options.map((opt) => lookupAssetProfile(opt));
      const card: StoredAgentCard = {
        kind: 'investment',
        title: 'Investment Comparison',
        highlights: profiles.map((p) => ({ label: p.label, value: `${p.risk} • ${p.horizon}` })),
        disclaimer: INVESTMENT_RISK_DISCLAIMER,
        verifiedAt: nowIso,
      };
      return { ok: true, output: { comparisons: profiles }, cards: [card], sources: [] };
    }

    case 'explain_investment_risks': {
      const topic = sanitizeText(args.topic, 60) || 'investing';
      const profile = lookupAssetProfile(topic);
      const card: StoredAgentCard = {
        kind: 'investment',
        title: `Risk Breakdown: ${profile.label}`,
        highlights: [
          { label: 'Risk Level', value: profile.risk },
          { label: 'Liquidity', value: profile.liquidity },
          { label: 'Time Horizon', value: profile.horizon },
        ],
        disclaimer: `${profile.keyRisk} ${INVESTMENT_RISK_DISCLAIMER}`,
        verifiedAt: nowIso,
      };
      return { ok: true, output: { topic, profile }, cards: [card], sources: [] };
    }

    case 'analyze_investment_budget': {
      const available = parseBoundedNumber(args.availableMoney, { min: 1, allowZero: false });
      const proposed = parseBoundedNumber(args.proposedInvestment, { min: 0 });
      const monthlyExp = parseBoundedNumber(args.monthlyExpenses, { min: 0, fallback: 0 }) ?? 0;
      if (available === null || proposed === null) {
        return { ok: false, output: { error: 'Provide valid numeric amounts.' }, cards: [], sources: [] };
      }
      const reserveAfter = roundMoney(Math.max(0, available - proposed));
      const investPct = roundMoney((proposed / available) * 100, 1);
      const emergencyMonths = monthlyExp > 0 ? roundMoney(reserveAfter / monthlyExp, 1) : null;
      const caution =
        proposed > available
          ? 'Proposed amount exceeds available cash — avoid borrowing to invest.'
          : emergencyMonths !== null && emergencyMonths < 3
          ? 'Cash left over covers under 3 months of expenses. Consider building a larger emergency buffer first.'
          : investPct > 85
          ? 'Investing over 85% of liquid cash leaves a thin safety margin for unexpected costs.'
          : 'Leaves a reasonable cash cushion based on the numbers entered.';

      const card: StoredAgentCard = {
        kind: 'investment',
        title: 'Investment Readiness Check',
        highlights: [
          { label: 'Invest Share', value: `${investPct}%` },
          { label: 'Cash Remaining', value: formatMoney(reserveAfter, currency) },
          { label: 'Emergency Cushion', value: emergencyMonths === null ? 'Add monthly expenses' : `${emergencyMonths} months` },
        ],
        disclaimer: caution,
        verifiedAt: nowIso,
      };
      return {
        ok: true,
        output: { currency, availableMoney: available, proposedInvestment: proposed, reserveAfter, investPct, emergencyMonths, caution },
        cards: [card],
        sources: [],
      };
    }

    case 'investment_education': {
      const rawConcept = sanitizeText(args.concept, 60).toLowerCase();
      const matchedKey = Object.keys(EDUCATION_KB).find((k) => rawConcept.includes(k)) || 'diversification';
      const entry = EDUCATION_KB[matchedKey];
      const card: StoredAgentCard = {
        kind: 'investment',
        title: `Learn: ${matchedKey.toUpperCase()}`,
        highlights: entry.keyPoints.map((pt, i) => ({ label: `Key Point ${i + 1}`, value: pt })),
        disclaimer: `${entry.caution} ${INVESTMENT_RISK_DISCLAIMER}`,
        verifiedAt: nowIso,
      };
      return { ok: true, output: { concept: matchedKey, ...entry }, cards: [card], sources: [] };
    }

    default:
      return {
        ok: false,
        output: { error: 'Requested action is not available.' },
        cards: [],
        sources: [],
      };
  }
}
