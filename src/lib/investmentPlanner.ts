/**
 * Deterministic, country-aware investment allocation engine for Nexora fin-calculator.
 * Pure TypeScript module shared by frontend, backend, and unit tests.
 *
 * Financial honesty rules:
 * - Never promises or guarantees returns.
 * - Never fabricates live yields, FX rates, share prices, or product minimums.
 * - Allocation percentages always reconcile to exactly 100%.
 * - Allocated amounts always reconcile to exactly the entered budget.
 */

export type InvestmentCategoryId = 'safe' | 'balanced' | 'growth';

export type RiskComfort = 'conservative' | 'balanced' | 'growth';

export type InvestmentGoal =
  | 'preserve-capital'
  | 'emergency-reserve'
  | 'medium-term-goal'
  | 'long-term-wealth'
  | 'income';

export type InvestmentHorizon = 'short' | 'medium' | 'long' | 'very-long';

export interface AllocationPercentages {
  safe: number;
  balanced: number;
  growth: number;
}

export interface AllocationAmounts {
  safe: number;
  balanced: number;
  growth: number;
}

export interface InvestmentPlannerInput {
  budget: number;
  countryCode: string;
  currencyCode: string;
  riskComfort: RiskComfort;
  goal: InvestmentGoal;
  horizon: InvestmentHorizon;
  hasEmergencyFund?: boolean;
  hasHighInterestDebt?: boolean;
  customPercentages?: Partial<AllocationPercentages>;
}

export interface OfficialRegulator {
  name: string;
  acronym: string;
  role: string;
  url: string;
}

export interface CountryInvestmentProductTemplate {
  id: string;
  category: InvestmentCategoryId;
  name: string;
  providerType: string;
  typicalMinimumNote: string;
  /** Indicative minimum in local currency strictly when well-established by public rule; null when variable/unverified. */
  indicativeLocalMinimum: number | null;
  minimumConfidence: 'published_rule' | 'varies_by_provider' | 'unverified';
  liquidity: string;
  withdrawalNote: string;
  typicalDuration: string;
  feesNote: string;
  taxesNote: string;
  regulatoryStatus: string;
  mainRisks: string[];
  advantages: string[];
  disadvantages: string[];
  alternatives: string[];
  beginnerSummary: string;
  advancedDetails: string;
  factStatus: 'verified_category' | 'historical_context' | 'verify_with_provider';
  officialUrl: string;
  sourceLabel: string;
}

export interface CountryInvestmentGuide {
  countryCode: string;
  countryName: string;
  localCurrencyCode: string;
  marketOverview: string;
  regulators: OfficialRegulator[];
  lastReviewed: string;
  products: CountryInvestmentProductTemplate[];
}

export interface ReadinessAlert {
  level: 'warning' | 'info';
  title: string;
  message: string;
}

export interface CategoryPlanResult {
  id: InvestmentCategoryId;
  label: string;
  shortLabel: string;
  riskLabel: string;
  percentage: number;
  amount: number;
  color: string;
  subtitle: string;
  facts: string[];
  feasibility: 'fits_budget' | 'check_minimum' | 'save_up_first';
  feasibilityNote: string;
  products: CountryInvestmentProductTemplate[];
}

export interface ComputedInvestmentPlan {
  budget: number;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  percentages: AllocationPercentages;
  amounts: AllocationAmounts;
  categories: CategoryPlanResult[];
  whyThisPlan: string;
  bestForYouSummary: string;
  readinessAlerts: ReadinessAlert[];
  regulators: OfficialRegulator[];
  marketOverview: string;
  lastReviewed: string;
  educationalDisclaimer: string;
}

export const PRESET_BUDGET_USD_STYLE = [1, 5, 10, 25, 50, 100, 500, 1000, 10000, 100000] as const;

export const INVESTMENT_GOALS: Array<{ id: InvestmentGoal; label: string; description: string }> = [
  {
    id: 'preserve-capital',
    label: 'Protect Money',
    description: 'Prioritize keeping principal steadier over chasing higher swings.',
  },
  {
    id: 'emergency-reserve',
    label: 'Build Safety Cash',
    description: 'Focus on easy-access, lower-volatility accounts for unexpected expenses.',
  },
  {
    id: 'medium-term-goal',
    label: '2–5 Year Goal',
    description: 'Balance modest growth potential with limited drawdown exposure.',
  },
  {
    id: 'long-term-wealth',
    label: 'Long-Term Growth',
    description: 'Invest patiently over 5+ years to help outpace inflation over time.',
  },
  {
    id: 'income',
    label: 'Periodic Income',
    description: 'Explore interest- or dividend-oriented regulated instruments.',
  },
];

export const INVESTMENT_HORIZONS: Array<{ id: InvestmentHorizon; label: string; yearsNote: string }> = [
  { id: 'short', label: 'Under 1 year', yearsNote: '< 1 yr' },
  { id: 'medium', label: '1–3 years', yearsNote: '1–3 yrs' },
  { id: 'long', label: '3–5 years', yearsNote: '3–5 yrs' },
  { id: 'very-long', label: '5+ years', yearsNote: '5+ yrs' },
];

export const RISK_COMFORT_OPTIONS: Array<{
  id: RiskComfort;
  label: string;
  shortNote: string;
}> = [
  {
    id: 'conservative',
    label: 'Cautious',
    shortNote: 'Prefer lower ups and downs even if growth potential is smaller.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    shortNote: 'Comfortable with moderate swings for a mix of stability and growth.',
  },
  {
    id: 'growth',
    label: 'Growth-Focused',
    shortNote: 'Can accept larger temporary drops in pursuit of long-term growth.',
  },
];

export const CATEGORY_COLORS: Record<InvestmentCategoryId, string> = {
  safe: '#FDE68A',
  balanced: '#F59E0B',
  growth: '#F97316',
};

const EDUCATIONAL_DISCLAIMER =
  'Educational planning tool only — not personalized financial, tax, or legal advice. Investments can lose value and returns are never guaranteed. Verify current rates, minimum investments, fees, taxes, and eligibility directly with licensed institutions and official regulators.';

/**
 * Reconciles three category weights to exact integer percentages summing to 100.
 */
export function normalizePercentages(raw: AllocationPercentages): AllocationPercentages {
  const safe = Math.max(0, Number.isFinite(raw.safe) ? raw.safe : 0);
  const balanced = Math.max(0, Number.isFinite(raw.balanced) ? raw.balanced : 0);
  const growth = Math.max(0, Number.isFinite(raw.growth) ? raw.growth : 0);
  const sum = safe + balanced + growth;

  if (sum <= 0) {
    return { safe: 45, balanced: 35, growth: 20 };
  }

  const exact = [
    { key: 'safe' as const, val: (safe / sum) * 100 },
    { key: 'balanced' as const, val: (balanced / sum) * 100 },
    { key: 'growth' as const, val: (growth / sum) * 100 },
  ];

  // Largest-remainder rounding so sum is always strictly 100
  const floored = exact.map((e) => ({
    key: e.key,
    floor: Math.floor(e.val),
    rem: e.val - Math.floor(e.val),
  }));
  let remainder = 100 - floored.reduce((acc, f) => acc + f.floor, 0);
  const sortedByRem = [...floored].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < sortedByRem.length && remainder > 0; i++) {
    sortedByRem[i].floor += 1;
    remainder -= 1;
  }

  const out: AllocationPercentages = { safe: 0, balanced: 0, growth: 0 };
  for (const item of sortedByRem) {
    out[item.key] = item.floor;
  }
  return out;
}

/**
 * Adjusts one category slider and proportionally redistributes the remaining
 * percentage across the other two categories so the sum is ALWAYS exactly 100%.
 */
export function rebalancePercentages(
  current: AllocationPercentages,
  changed: InvestmentCategoryId,
  newValue: number
): AllocationPercentages {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(newValue) ? newValue : 0)));
  const remaining = 100 - clamped;
  const others = (['safe', 'balanced', 'growth'] as InvestmentCategoryId[]).filter((k) => k !== changed);
  const otherSum = current[others[0]] + current[others[1]];

  const next: AllocationPercentages = { ...current, [changed]: clamped };
  if (otherSum <= 0) {
    const half = Math.floor(remaining / 2);
    next[others[0]] = half;
    next[others[1]] = remaining - half;
  } else {
    const first = Math.round((current[others[0]] / otherSum) * remaining);
    next[others[0]] = Math.max(0, Math.min(remaining, first));
    next[others[1]] = remaining - next[others[0]];
  }
  return next;
}

/**
 * Converts integer percentages into exact monetary amounts summing strictly to budget.
 */
export function computeAllocationAmounts(
  budget: number,
  percentages: AllocationPercentages,
  decimals = 2
): AllocationAmounts {
  const safeBudget = Math.max(0, Number.isFinite(budget) ? budget : 0);
  const factor = Math.pow(10, decimals);
  const round = (v: number) => Math.round((v + Number.EPSILON) * factor) / factor;

  const safeAmt = round((safeBudget * percentages.safe) / 100);
  const balAmt = round((safeBudget * percentages.balanced) / 100);
  const growAmt = round((safeBudget * percentages.growth) / 100);

  const drift = round(safeBudget - (safeAmt + balAmt + growAmt));
  if (drift === 0) {
    return { safe: safeAmt, balanced: balAmt, growth: growAmt };
  }

  // Apply sub-cent rounding residual to the largest allocated bucket
  const out: AllocationAmounts = { safe: safeAmt, balanced: balAmt, growth: growAmt };
  const largest: InvestmentCategoryId =
    percentages.safe >= percentages.balanced && percentages.safe >= percentages.growth
      ? 'safe'
      : percentages.balanced >= percentages.growth
      ? 'balanced'
      : 'growth';
  out[largest] = round(Math.max(0, out[largest] + drift));
  return out;
}

/**
 * Calculates default illustrative percentages based on user risk comfort,
 * goal, investment horizon, budget readiness, and emergency-fund / debt status.
 */
export function calculateRecommendedPercentages(input: {
  riskComfort: RiskComfort;
  goal: InvestmentGoal;
  horizon: InvestmentHorizon;
  hasEmergencyFund?: boolean;
  hasHighInterestDebt?: boolean;
}): AllocationPercentages {
  // Base profile matching a calm beginner-friendly balanced default (45 / 35 / 20)
  let safe = 45;
  let balanced = 35;
  let growth = 20;

  if (input.riskComfort === 'conservative') {
    safe = 65;
    balanced = 25;
    growth = 10;
  } else if (input.riskComfort === 'growth') {
    safe = 20;
    balanced = 35;
    growth = 45;
  }

  // Adjust by goal
  if (input.goal === 'emergency-reserve') {
    safe += 30;
    balanced -= 15;
    growth -= 15;
  } else if (input.goal === 'preserve-capital') {
    safe += 15;
    balanced -= 5;
    growth -= 10;
  } else if (input.goal === 'long-term-wealth') {
    safe -= 5;
    balanced += 0;
    growth += 5;
  } else if (input.goal === 'income') {
    safe += 10;
    balanced += 0;
    growth -= 10;
  }

  // Adjust by time horizon
  if (input.horizon === 'short') {
    safe += 25;
    balanced -= 10;
    growth -= 15;
  } else if (input.horizon === 'medium') {
    safe += 10;
    balanced -= 2;
    growth -= 8;
  } else if (input.horizon === 'very-long') {
    safe -= 5;
    balanced -= 0;
    growth += 5;
  }

  // Safety guard: lack of emergency fund or high-interest debt tilts more toward liquid Safe
  if (input.hasEmergencyFund === false) {
    safe += 15;
    balanced -= 5;
    growth -= 10;
  }
  if (input.hasHighInterestDebt === true) {
    safe += 10;
    balanced -= 5;
    growth -= 5;
  }

  return normalizePercentages({ safe, balanced, growth });
}

const COUNTRY_GUIDES: Record<string, CountryInvestmentGuide> = {
  BD: {
    countryCode: 'BD',
    countryName: 'Bangladesh',
    localCurrencyCode: 'BDT',
    marketOverview:
      'Bangladesh offers regulated savings through commercial banks, National Savings Directorate (Sanchayapatra) schemes, government Treasury Bills/Bonds via Bangladesh Bank auctions, BSEC-regulated open-end mutual funds, and equities traded on the Dhaka Stock Exchange (DSE) and Chittagong Stock Exchange (CSE). Current profit rates, tax rules, and minimum lot amounts change by official circular—verify directly before investing.',
    lastReviewed: '2026-12',
    regulators: [
      {
        name: 'Bangladesh Bank',
        acronym: 'BB',
        role: 'Central bank overseeing banking supervision, T-Bills, and Treasury Bonds.',
        url: 'https://www.bb.org.bd/',
      },
      {
        name: 'Bangladesh Securities and Exchange Commission',
        acronym: 'BSEC',
        role: 'Capital markets regulator overseeing mutual funds, brokers, and exchanges.',
        url: 'https://www.sec.gov.bd/',
      },
      {
        name: 'Dhaka Stock Exchange',
        acronym: 'DSE',
        role: 'Primary equity and Treasury bond trading exchange in Bangladesh.',
        url: 'https://www.dsebd.org/',
      },
      {
        name: 'Chittagong Stock Exchange',
        acronym: 'CSE',
        role: 'Second national stock exchange regulated by BSEC.',
        url: 'https://www.cse.com.bd/',
      },
    ],
    products: [
      {
        id: 'bd-dps-savings',
        category: 'safe',
        name: 'Bank DPS / Savings Deposit',
        providerType: 'Bangladesh Bank-scheduled commercial banks',
        typicalMinimumNote: 'Many DPS accounts start from small monthly installments; check each bank’s current tariff.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Savings accounts: high liquidity. DPS/FDR: early encashment may reduce accrued interest.',
        withdrawalNote: 'Fixed deposits (FDR) and DPS schemes impose lower rates or penalties on early withdrawal.',
        typicalDuration: 'Flexible (savings) to 1–10 years (DPS/FDR)',
        feesNote: 'Excise duty, account maintenance fees, and early-encashment adjustments may apply.',
        taxesNote: 'Source tax on bank interest applies under Bangladesh tax law (varies by TIN/tax return status).',
        regulatoryStatus: 'Regulated by Bangladesh Bank. Verify bank financial health and deposit-insurance coverage limit.',
        mainRisks: [
          'Inflation can reduce real purchasing power if deposit rates trail consumer price inflation.',
          'Early withdrawal penalties on fixed-tenure deposits.',
        ],
        advantages: [
          'Accessible with modest regular savings through scheduled banks.',
          'Straightforward structure for beginners building an emergency reserve.',
        ],
        disadvantages: [
          'Lower long-term growth potential than diversified equities.',
          'Real return after taxes and inflation may be flat or negative.',
        ],
        alternatives: ['Bangladesh Government Treasury Bills', 'Money market / fixed-income mutual funds'],
        beginnerSummary: 'Scheduled bank savings or monthly Deposit Pension Schemes (DPS) help protect your principal and build a saving habit.',
        advancedDetails: 'Compare annual effective rate (AER), compounding frequency, excise duty slabs, and source tax deductions with vs. without a valid Tax Identification Number (TIN) return acknowledgment before committing.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.bb.org.bd/',
        sourceLabel: 'Bangladesh Bank',
      },
      {
        id: 'bd-tbills-sanchayapatra',
        category: 'safe',
        name: 'Govt. T-Bills, Bonds & Sanchayapatra',
        providerType: 'Government of Bangladesh (via Bangladesh Bank / National Savings Directorate)',
        typicalMinimumNote: 'Sanchayapatra and auctioned T-Bills/Bonds have specific published minimum face values—verify current circular.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'unverified',
        liquidity: 'Sanchayapatra has lock-in/early-encashment rules; secondary market trading exists for T-Bonds on DSE.',
        withdrawalNote: 'Selling Treasury Bonds prior to maturity exposes you to market price changes.',
        typicalDuration: '91 days–1 year (T-Bills), 2–20 years (T-Bonds), 3–5 years (Savings Certificates)',
        feesNote: 'Brokerage/BP account fees apply for secondary-market government securities.',
        taxesNote: 'Source tax applies to profit/coupon payments per current Bangladesh Finance Act rules.',
        regulatoryStatus: 'Sovereign-issued instruments overseen by Bangladesh Bank and Ministry of Finance.',
        mainRisks: [
          'Interest-rate risk if selling fixed-rate bonds before maturity.',
          'Policy updates can change eligibility caps, tax deductions, and profit slabs.',
          'Inflation risk if prices rise faster than fixed coupons.',
        ],
        advantages: [
          'Backed by the Government of Bangladesh rather than a single private company.',
          'Clear scheduled maturity dates for known future cash needs.',
        ],
        disadvantages: [
          'Requires documentation (NID, TIN, bank account) and eligibility checks.',
          'Higher minimum denominations may require saving up first.',
        ],
        alternatives: ['Bank DPS / High-Interest Savings', 'Fixed-income mutual funds'],
        beginnerSummary: 'Government-backed debt instruments (Treasury Bills, Bonds, and National Savings Certificates) are core lower-risk options in Bangladesh.',
        advancedDetails: 'Auction cut-off yields fluctuate every auction cycle. Never assume historical Sanchayapatra profit slabs remain unchanged—always verify the latest Ministry of Finance / Bangladesh Bank circular.',
        factStatus: 'verify_with_provider',
        officialUrl: 'https://www.bb.org.bd/',
        sourceLabel: 'Bangladesh Bank',
      },
      {
        id: 'bd-mutual-funds',
        category: 'balanced',
        name: 'BSEC-Regulated Mutual Funds (Open-End)',
        providerType: 'Licensed Asset Management Companies (AMCs)',
        typicalMinimumNote: 'Many open-end SIP plans allow modest periodic contributions; verify each AMC’s prospectus.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Open-end units are generally redeemable on business days at declared NAV (check exit load).',
        withdrawalNote: 'Closed-end funds trade on DSE/CSE at market price, which may differ significantly from NAV.',
        typicalDuration: 'Recommended 3–5+ years',
        feesNote: 'Management fee, trustee fee, custodian fee, and possible exit load disclosed in fund prospectus.',
        taxesNote: 'Dividend and capital-gain tax treatment depends on current Bangladesh tax rules.',
        regulatoryStatus: 'Regulated by Bangladesh Securities and Exchange Commission (BSEC).',
        mainRisks: [
          'NAV rises and falls with underlying stocks and bonds—capital is NOT guaranteed.',
          'Management expenses reduce net performance every year.',
          'Manager selection risk and local market liquidity risk.',
        ],
        advantages: [
          'Instant diversification across multiple companies/securities with one fund.',
          'Professionally managed with published weekly/periodic NAV reports.',
        ],
        disadvantages: [
          'Fees apply even in flat or declining years.',
          'Historical performance does not predict future returns.',
        ],
        alternatives: ['Balanced allocation combining Bank DPS + selective DSE blue-chip equities'],
        beginnerSummary: 'Open-end mutual funds pool money from many investors to buy a diversified basket of local stocks and fixed-income securities.',
        advancedDetails: 'Always inspect the fund’s audited annual report, Total Expense Ratio (TER), portfolio concentration, cash weighting, and trustee/custodian oversight before purchasing units directly from an AMC.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.sec.gov.bd/',
        sourceLabel: 'BSEC',
      },
      {
        id: 'bd-dse-stocks',
        category: 'growth',
        name: 'DSE / CSE Listed Equities & ETFs',
        providerType: 'BSEC-licensed brokerage houses (via BO account)',
        typicalMinimumNote: 'Requires a BO (Beneficiary Owner) account; share costs depend on live stock prices and brokerage fees.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Traded during DSE/CSE market hours (T+2/T+3 settlement); thinly traded shares can be hard to sell.',
        withdrawalNote: 'Sale proceeds settle to your brokerage ledger before bank withdrawal.',
        typicalDuration: '5+ years recommended to ride out market volatility',
        feesNote: 'Annual BO account maintenance fee (CDBL), brokerage commission, and exchange charges.',
        taxesNote: 'Capital gain and dividend tax rules apply per current Bangladesh Finance Act.',
        regulatoryStatus: 'Exchanges and licensed brokers regulated by BSEC.',
        mainRisks: [
          'High price volatility and possibility of substantial loss on individual stocks.',
          'Governance, liquidity, and macroeconomic risks in emerging equity markets.',
          'Circuit breakers/floor-price rules can temporarily limit buying or selling.',
        ],
        advantages: [
          'Direct ownership stake in regulated Bangladeshi public companies.',
          'Long-term growth and dividend potential if businesses grow earnings.',
        ],
        disadvantages: [
          'Requires company research, patience, and BO account maintenance fees.',
          'Small budgets can be disproportionately eroded by flat annual BO fees.',
        ],
        alternatives: ['Open-end mutual funds (SIP) to avoid single-company risk and spread fees'],
        beginnerSummary: 'Buying shares on the Dhaka or Chittagong Stock Exchange gives ownership in public companies, carrying higher risk and potential long-term reward.',
        advancedDetails: 'For very small budgets, check whether the fixed annual CDBL BO account fee represents a large percentage of your invested capital—accumulating savings first or using a lower-fee regulated mutual fund may reduce fee drag.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.dsebd.org/',
        sourceLabel: 'Dhaka Stock Exchange',
      },
    ],
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    localCurrencyCode: 'USD',
    marketOverview:
      'US retail investors have broad access to FDIC-insured high-yield savings, US Treasury Bills via TreasuryDirect or brokers, low-cost SEC-registered mutual funds, and fractional-share ETFs/stocks through SIPC-member brokerages. Check current yields, expense ratios, and tax status directly with providers.',
    lastReviewed: '2026-12',
    regulators: [
      {
        name: 'U.S. Securities and Exchange Commission',
        acronym: 'SEC',
        role: 'Federal regulator overseeing securities markets, ETFs, mutual funds, and brokers.',
        url: 'https://www.investor.gov/',
      },
      {
        name: 'Federal Deposit Insurance Corporation',
        acronym: 'FDIC',
        role: 'Deposit insurance for eligible deposit accounts at insured US banks.',
        url: 'https://www.fdic.gov/',
      },
      {
        name: 'TreasuryDirect',
        acronym: 'UST',
        role: 'Official U.S. Department of the Treasury portal for T-Bills, Notes, and Bonds.',
        url: 'https://www.treasurydirect.gov/',
      },
    ],
    products: [
      {
        id: 'us-tbills-hysa',
        category: 'safe',
        name: 'FDIC Savings & U.S. Treasury Bills',
        providerType: 'FDIC-insured banks or U.S. Treasury / regulated brokerages',
        typicalMinimumNote: 'Many online savings accounts have $0–$10 minimums; direct TreasuryDirect auctions start at $100.',
        indicativeLocalMinimum: 10,
        minimumConfidence: 'published_rule',
        liquidity: 'High-yield savings: daily access. T-Bills: marketable via brokers or held to 4–52 week maturity.',
        withdrawalNote: 'Selling Treasuries before maturity can result in small gains or losses if rates change.',
        typicalDuration: 'Daily access to 12 months',
        feesNote: 'TreasuryDirect charges $0 account fee; check bank maintenance fees and ETF expense ratios.',
        taxesNote: 'Interest is generally taxable at federal level; Treasury interest is typically exempt from state/local income tax.',
        regulatoryStatus: 'FDIC-insured up to statutory limits (banks) or backed by full faith and credit of the U.S. Government (Treasuries).',
        mainRisks: [
          'Inflation may exceed interest earned after taxes.',
          'Savings APYs are variable and change without long-term lock-in.',
        ],
        advantages: [
          'Very low minimum entry makes it accessible even for $1–$100 budgets.',
          'High liquidity for emergency savings or near-term goals.',
        ],
        disadvantages: ['Modest long-term wealth compounding relative to diversified equities.'],
        alternatives: ['Short-term Treasury ETFs (fractional shares)', 'Money market mutual funds'],
        beginnerSummary: 'Insured bank savings and short-term U.S. Treasury Bills help keep principal steadier while earning variable market interest.',
        advancedDetails: 'Compare after-tax yield between HYSA and T-Bills if you live in a state with income tax. Confirm whether brokerage money market funds are SIPC-protected rather than FDIC-insured.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.treasurydirect.gov/',
        sourceLabel: 'TreasuryDirect',
      },
      {
        id: 'us-balanced-funds',
        category: 'balanced',
        name: 'Balanced Index & Bond ETFs / Mutual Funds',
        providerType: 'SEC-registered fund managers via regulated brokers',
        typicalMinimumNote: 'Fractional-share brokers allow investing from $1–$25; some mutual funds require higher minimums.',
        indicativeLocalMinimum: 25,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'ETFs trade intraday on stock exchanges; mutual funds transact once daily at NAV.',
        withdrawalNote: 'Market prices fluctuate; selling during a downturn locks in losses.',
        typicalDuration: '3–7+ years recommended',
        feesNote: 'Low-cost index funds disclose expense ratios in their prospectus—always check before buying.',
        taxesNote: 'Taxable accounts owe tax on dividends/distributions and realized capital gains; IRAs offer tax advantages.',
        regulatoryStatus: 'Registered under the Investment Company Act of 1940 and overseen by the SEC.',
        mainRisks: [
          'Both stocks and bonds can fall in value during inflation or rate-hike shocks.',
          'No guarantee of principal or return.',
        ],
        advantages: [
          'One fund can hold hundreds or thousands of diversified bonds and equities.',
          'Low ongoing costs when using broad index funds.',
        ],
        disadvantages: ['Still declines meaningfully during broad equity bear markets.'],
        alternatives: ['Custom split of a Treasury ETF + Total Market Index ETF'],
        beginnerSummary: 'Diversified balanced funds blend bonds and broad stock indexes so you do not rely on a single company.',
        advancedDetails: 'Review asset-allocation ratio (e.g., 60/40 vs 40/60), average bond duration, expense ratio, and bid-ask spread for ETFs. Check whether your broker supports fractional shares with zero commission.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.investor.gov/',
        sourceLabel: 'SEC Investor.gov',
      },
      {
        id: 'us-stocks-etfs',
        category: 'growth',
        name: 'Broad Equity Index ETFs & Stocks',
        providerType: 'FINRA/SIPC-member regulated brokerage firms',
        typicalMinimumNote: 'Fractional-share investing allows starting from $1–$50 at many U.S. brokerages.',
        indicativeLocalMinimum: 1,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'High liquidity during regular U.S. market hours (T+1 settlement).',
        withdrawalNote: 'Selling investments in a crash can permanently realize steep losses.',
        typicalDuration: '5–10+ years recommended',
        feesNote: 'Watch for ETF expense ratios, options/margin fees, and currency conversion fees if outside the US.',
        taxesNote: 'Short-term vs. long-term capital gains tax rates depend on holding period (>1 year).',
        regulatoryStatus: 'Securities exchanges and brokers overseen by SEC and FINRA.',
        mainRisks: [
          'Significant volatility; individual stocks can drop 50%+ or go to zero.',
          'Broad market downturns can last several years.',
        ],
        advantages: [
          'Low-cost broad index ETFs capture the overall equity market without picking single winners.',
          'Fractional shares enable diversification even on very small budgets.',
        ],
        disadvantages: ['Requires emotional discipline during sharp market pullbacks.'],
        alternatives: ['Balanced multi-asset funds for a smoother ride'],
        beginnerSummary: 'Diversified stock index ETFs offer long-term ownership in hundreds of public businesses, with noticeable ups and downs along the way.',
        advancedDetails: 'Compare broad total-market or S&P 500 ETFs against concentrated sector or single-stock bets. Avoid leveraged ETFs and margin debt unless you fully understand compounding decay and loss magnification.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.investor.gov/',
        sourceLabel: 'SEC Investor.gov',
      },
    ],
  },
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    localCurrencyCode: 'INR',
    marketOverview:
      'India provides regulated retail options including RBI-supervised bank FDs/RDs, government securities (RBI Retail Direct), SEBI-regulated mutual funds (including SIPs), and equities/ETFs on NSE and BSE. Always verify current minimum SIP thresholds, tax regimes, and interest rates directly.',
    lastReviewed: '2026-12',
    regulators: [
      {
        name: 'Reserve Bank of India',
        acronym: 'RBI',
        role: 'Central bank supervising banks, deposit schemes, and RBI Retail Direct G-Secs.',
        url: 'https://www.rbi.org.in/',
      },
      {
        name: 'Securities and Exchange Board of India',
        acronym: 'SEBI',
        role: 'Regulator overseeing mutual funds, stock exchanges (NSE/BSE), and brokers.',
        url: 'https://www.sebi.gov.in/',
      },
    ],
    products: [
      {
        id: 'in-fd-tbills',
        category: 'safe',
        name: 'Bank FD / RD & Govt. T-Bills',
        providerType: 'RBI-scheduled banks & RBI Retail Direct',
        typicalMinimumNote: 'Many RDs/FDs and G-Sec auctions accept modest starting amounts; verify current provider rules.',
        indicativeLocalMinimum: 100,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'FDs/RDs: premature withdrawal penalty may apply. T-Bills: liquid on maturity.',
        withdrawalNote: 'Check lock-in terms on tax-saving FDs (typically 5 years).',
        typicalDuration: '7 days to 10 years',
        feesNote: 'Low/no account fees on direct retail platforms; penalties apply for early FD breaks.',
        taxesNote: 'FD/RD interest is generally taxed at your income tax slab; TDS may apply.',
        regulatoryStatus: 'Regulated by RBI (DICGC deposit insurance applies up to statutory limit per bank).',
        mainRisks: ['Inflation and income-tax slab drag on interest earnings.'],
        advantages: ['Familiar, regulated, and easy for beginners to set up.'],
        disadvantages: ['Modest post-tax real return potential over long horizons.'],
        alternatives: ['Liquid or overnight SEBI-regulated mutual funds'],
        beginnerSummary: 'Regulated bank deposits and RBI-issued Treasury Bills help stabilize capital for short-term goals.',
        advancedDetails: 'Check post-tax yield versus CPI inflation and compare direct RBI Retail Direct G-Secs against liquid mutual funds.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.rbi.org.in/',
        sourceLabel: 'Reserve Bank of India',
      },
      {
        id: 'in-mutual-funds',
        category: 'balanced',
        name: 'SEBI-Regulated Hybrid / Index Mutual Funds',
        providerType: 'Licensed Indian AMCs (via Direct or Regular plans)',
        typicalMinimumNote: 'Many SIP plans start around ₹100–₹500; confirm inside the official Scheme Information Document (SID).',
        indicativeLocalMinimum: 100,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Open-end schemes generally redeem in 1–3 business days (check exit load).',
        withdrawalNote: 'ELSS funds carry a statutory 3-year lock-in period.',
        typicalDuration: '3–7+ years recommended',
        feesNote: 'Compare Total Expense Ratio (TER) of Direct vs. Regular plans and any exit load.',
        taxesNote: 'Short-term and long-term capital gains tax rules vary by equity vs. debt allocation.',
        regulatoryStatus: 'Regulated by SEBI.',
        mainRisks: ['Market volatility can reduce NAV; returns are never guaranteed.'],
        advantages: ['Low entry through SIPs and built-in diversification.'],
        disadvantages: ['Fees and tax rule updates affect realized returns.'],
        alternatives: ['Combination of FD + Nifty 50 Index Fund'],
        beginnerSummary: 'Hybrid and index mutual funds allow small recurring contributions into a diversified basket of stocks and bonds.',
        advancedDetails: 'Inspect TER, tracking error (for index funds), exit load window, and equity/debt split in the official SID.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.sebi.gov.in/',
        sourceLabel: 'SEBI',
      },
      {
        id: 'in-nse-equities',
        category: 'growth',
        name: 'NSE / BSE Stocks & Equity ETFs',
        providerType: 'SEBI-registered brokers (with Demat account)',
        typicalMinimumNote: 'Share price depends on the stock/ETF; check annual Demat AMC and brokerage charges.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Traded during NSE/BSE hours with T+1 settlement.',
        withdrawalNote: 'Equity prices swing daily; selling in a downturn locks in losses.',
        typicalDuration: '5+ years recommended',
        feesNote: 'Brokerage, STT, GST, stamp duty, DP charges, and annual Demat AMC apply.',
        taxesNote: 'Capital gains taxes apply under Indian Income Tax Act rules.',
        regulatoryStatus: 'Regulated by SEBI.',
        mainRisks: ['High volatility and risk of capital loss on single companies.'],
        advantages: ['Direct ownership in listed Indian businesses and broad index ETFs.'],
        disadvantages: ['Transaction/AMC fees can drag very small portfolios.'],
        alternatives: ['Low-cost Direct Plan equity index mutual funds'],
        beginnerSummary: 'Listed stocks and equity ETFs target long-term business growth with higher day-to-day volatility.',
        advancedDetails: 'Compare flat DP/AMC charges on a Demat account against a zero-AMC Direct mutual fund when starting with small capital.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.sebi.gov.in/',
        sourceLabel: 'SEBI',
      },
    ],
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    localCurrencyCode: 'GBP',
    marketOverview:
      'UK retail investors can consider FSCS-protected cash savings / Cash ISAs, UK Gilts, and FCA-regulated Stocks & Shares ISAs, OEICs, and ETFs. Verify current ISA annual allowances and platform fees directly.',
    lastReviewed: '2026-12',
    regulators: [
      {
        name: 'Financial Conduct Authority',
        acronym: 'FCA',
        role: 'UK regulator overseeing investment platforms, funds, and financial promotions.',
        url: 'https://www.fca.org.uk/',
      },
      {
        name: 'Financial Services Compensation Scheme',
        acronym: 'FSCS',
        role: 'Statutory protection scheme for eligible UK bank deposits and regulated investments.',
        url: 'https://www.fscs.org.uk/',
      },
    ],
    products: [
      {
        id: 'gb-cash-isa',
        category: 'safe',
        name: 'FSCS Cash Savings / NS&I / Short Gilts',
        providerType: 'UK-authorized banks, NS&I, or FCA brokers',
        typicalMinimumNote: 'Many easy-access savings accounts start from £1; check current ISA terms.',
        indicativeLocalMinimum: 1,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Easy-access accounts allow withdrawals; fixed-rate bonds penalize early exit.',
        withdrawalNote: 'Fixed-term Cash ISAs/bonds restrict early access.',
        typicalDuration: 'Instant access to 5 years',
        feesNote: 'Cash savings usually charge no direct fee; GILTs/bond ETFs may incur platform fees.',
        taxesNote: 'Interest inside an ISA wrapper is tax-free within HMRC limits.',
        regulatoryStatus: 'Eligible deposits covered by FSCS limits; NS&I backed by HM Treasury.',
        mainRisks: ['Inflation risk if rates trail UK CPI.'],
        advantages: ['Very low entry and straightforward protection for near-term goals.'],
        disadvantages: ['Lower long-term growth potential than diversified shares.'],
        alternatives: ['Short-duration UK gilt or money market funds'],
        beginnerSummary: 'Cash ISAs, FSCS-protected savings, and short-dated UK Gilts focus on capital stability.',
        advancedDetails: 'Review Personal Savings Allowance, ISA transfer rules, and platform custody charges before choosing between cash savings and gilt ETFs.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.fscs.org.uk/',
        sourceLabel: 'FSCS',
      },
      {
        id: 'gb-multi-asset',
        category: 'balanced',
        name: 'Multi-Asset Index Funds (OEIC / ETF)',
        providerType: 'FCA-regulated investment platforms',
        typicalMinimumNote: 'Many platforms allow fractional ETFs or funds from £1–£25/month.',
        indicativeLocalMinimum: 25,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'ETFs trade intraday; OEIC funds settle daily.',
        withdrawalNote: 'Values move with global equity and bond markets.',
        typicalDuration: '3–5+ years recommended',
        feesNote: 'Fund OCF plus platform fee and FX conversion costs where applicable.',
        taxesNote: 'Stocks & Shares ISA shields eligible gains/dividends from UK tax.',
        regulatoryStatus: 'Authorized and overseen by the FCA.',
        mainRisks: ['Both equity and bond components can decline simultaneously.'],
        advantages: ['Global diversification with automatic rebalancing.'],
        disadvantages: ['Combined platform + fund fees reduce net return.'],
        alternatives: ['Separate global bond ETF + global equity ETF'],
        beginnerSummary: 'FCA-authorized multi-asset funds blend global bonds and equities inside a single investment.',
        advancedDetails: 'Check ongoing charges figure (OCF), platform flat fee vs. percentage fee (crucial on small balances), and domicile/withholding tax treatment.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.fca.org.uk/',
        sourceLabel: 'FCA',
      },
      {
        id: 'gb-equities',
        category: 'growth',
        name: 'Global Equity Index ETFs & UK Shares',
        providerType: 'FCA-regulated brokers',
        typicalMinimumNote: 'Varies by share price and whether the platform supports fractional investing.',
        indicativeLocalMinimum: 1,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'High liquidity for major ETFs and FTSE 100 stocks during LSE hours.',
        withdrawalNote: 'Prices can drop sharply in global downturns.',
        typicalDuration: '5–10+ years recommended',
        feesNote: 'Stamp duty reserve tax (on most UK shares), FX fees, OCF, and platform fees.',
        taxesNote: 'Hold inside a Stocks & Shares ISA where eligible to simplify taxes.',
        regulatoryStatus: 'Regulated by FCA.',
        mainRisks: ['Significant volatility and currency exposure on international holdings.'],
        advantages: ['Broad global company ownership with simple index ETFs.'],
        disadvantages: ['Requires patience through multi-year market swings.'],
        alternatives: ['Balanced multi-asset funds'],
        beginnerSummary: 'Equity index ETFs and listed shares aim for long-term growth while carrying meaningful short-term price swings.',
        advancedDetails: 'Confirm whether UK-reporting status applies to offshore ETFs held outside an ISA, and watch FX conversion markups on USD-denominated holdings.',
        factStatus: 'verified_category',
        officialUrl: 'https://www.fca.org.uk/',
        sourceLabel: 'FCA',
      },
    ],
  },
};

function buildGenericCountryGuide(countryCode: string, countryName: string, currencyCode: string): CountryInvestmentGuide {
  return {
    countryCode,
    countryName,
    localCurrencyCode: currencyCode,
    marketOverview: `Investment access, taxes, minimum amounts, and investor protection laws in ${countryName} depend on local regulators and licensed providers. Always confirm eligibility directly with your national securities regulator, central bank, or licensed financial institutions before investing.`,
    lastReviewed: '2026-12',
    regulators: [
      {
        name: 'IOSCO Global Securities Regulators Directory',
        acronym: 'IOSCO',
        role: 'Verify the official securities market regulator in your country.',
        url: 'https://www.iosco.org/about/?subsection=membership',
      },
    ],
    products: [
      {
        id: 'generic-safe',
        category: 'safe',
        name: 'Insured Bank Savings & Government Bills',
        providerType: `Regulated banks and sovereign treasury issuers in ${countryName}`,
        typicalMinimumNote: `Minimums vary by local bank or government bond auction in ${currencyCode}.`,
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Savings accounts offer easy access; fixed deposits and bills lock in terms.',
        withdrawalNote: 'Early withdrawal penalties or secondary-market price changes may apply.',
        typicalDuration: 'Flexible to 12+ months',
        feesNote: 'Check local account maintenance fees, tax withholdings, and penalty clauses.',
        taxesNote: `Interest income taxation depends on ${countryName} tax law.`,
        regulatoryStatus: `Verify deposit-insurance limits and licensing with the ${countryName} central bank.`,
        mainRisks: ['Inflation may outpace interest rates after tax.', 'Counterparty risk above deposit-insurance caps.'],
        advantages: ['Lower price volatility than stocks; clear maturity terms for sovereign bills.'],
        disadvantages: ['Modest long-term growth potential compared to equities.'],
        alternatives: ['Money market funds regulated in your jurisdiction'],
        beginnerSummary: `Regulated bank savings and short-term government debt in ${countryName} help reduce swings while preserving liquidity.`,
        advancedDetails: 'Confirm deposit insurance ceiling per institution, currency exposure, and whether inflation-indexed sovereign bonds are offered locally.',
        factStatus: 'verify_with_provider',
        officialUrl: 'https://www.iosco.org/about/?subsection=membership',
        sourceLabel: 'IOSCO Directory',
      },
      {
        id: 'generic-balanced',
        category: 'balanced',
        name: 'Diversified Mutual Funds & Bond ETFs',
        providerType: 'Licensed asset managers or regulated brokerages',
        typicalMinimumNote: `Check prospectus minimums and periodic investment options in ${currencyCode}.`,
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Usually daily redemption (open-end) or exchange hours (ETFs).',
        withdrawalNote: 'Net Asset Value fluctuates; exit loads may apply on short holds.',
        typicalDuration: '3–5+ years recommended',
        feesNote: 'Compare management fees (TER/OCF), entry/exit loads, and brokerage/FX fees.',
        taxesNote: 'Confirm local dividend, distribution, and capital gains tax rules.',
        regulatoryStatus: `Verify fund registration with the ${countryName} securities regulator.`,
        mainRisks: ['Market downturns can reduce principal; returns are not guaranteed.'],
        advantages: ['Built-in diversification across multiple bonds and companies.'],
        disadvantages: ['Ongoing management fees apply every year.'],
        alternatives: ['Manual mix of local deposits + broad low-cost index ETF'],
        beginnerSummary: 'Balanced funds pool money across bonds and stocks to spread risk beyond any single company.',
        advancedDetails: 'Check currency hedging, annual expense ratios, liquidity during market stress, and custodial segregation of fund assets.',
        factStatus: 'verify_with_provider',
        officialUrl: 'https://www.iosco.org/about/?subsection=membership',
        sourceLabel: 'IOSCO Directory',
      },
      {
        id: 'generic-growth',
        category: 'growth',
        name: 'Broad Equity ETFs & Listed Stocks',
        providerType: 'Licensed stockbrokerages',
        typicalMinimumNote: 'Depends on share prices, fractional availability, and brokerage minimums.',
        indicativeLocalMinimum: null,
        minimumConfidence: 'varies_by_provider',
        liquidity: 'Traded during exchange hours; smaller stocks can have wide spreads.',
        withdrawalNote: 'Sharp temporary losses are common in equity markets.',
        typicalDuration: '5–10+ years recommended',
        feesNote: 'Commission, exchange fees, custody charges, and FX conversion markups.',
        taxesNote: 'Verify capital gains and cross-border withholding taxes locally.',
        regulatoryStatus: `Use only brokers licensed in ${countryName} or an approved regulator.`,
        mainRisks: ['High volatility and possible substantial loss on individual shares.', 'Currency risk for foreign stocks.'],
        advantages: ['Direct participation in long-term business growth through diversified ETFs or equities.'],
        disadvantages: ['Requires long-term discipline; small accounts can face fee drag.'],
        alternatives: ['Balanced or broad index mutual funds'],
        beginnerSummary: 'Listed equities and stock ETFs target long-term growth while exposing you to larger short-term price swings.',
        advancedDetails: 'Avoid unverified trading apps, high-leverage products, or promised-return schemes. Confirm account protection and withdrawal procedures before funding.',
        factStatus: 'verify_with_provider',
        officialUrl: 'https://www.iosco.org/about/?subsection=membership',
        sourceLabel: 'IOSCO Directory',
      },
    ],
  };
}

export function getCountryInvestmentGuide(
  countryCode: string,
  countryName: string,
  currencyCode: string
): CountryInvestmentGuide {
  const code = countryCode.toUpperCase();
  if (COUNTRY_GUIDES[code]) return COUNTRY_GUIDES[code];
  return buildGenericCountryGuide(code, countryName, currencyCode);
}

function evaluateFeasibility(
  allocatedAmount: number,
  products: CountryInvestmentProductTemplate[],
  currencyCode: string,
  localCurrencyCode: string
): { status: 'fits_budget' | 'check_minimum' | 'save_up_first'; note: string } {
  if (allocatedAmount <= 0) {
    return { status: 'check_minimum', note: '0% currently allocated to this category.' };
  }
  if (currencyCode !== localCurrencyCode) {
    return {
      status: 'check_minimum',
      note: `Verify provider minimums in ${currencyCode} (FX conversion not assumed).`,
    };
  }
  const knownMins = products
    .map((p) => p.indicativeLocalMinimum)
    .filter((m): m is number => typeof m === 'number' && m > 0);
  if (knownMins.length === 0) {
    return {
      status: 'check_minimum',
      note: 'Minimum varies by provider — confirm before funding.',
    };
  }
  const lowestMin = Math.min(...knownMins);
  if (allocatedAmount >= lowestMin) {
    return {
      status: 'fits_budget',
      note: `Allocated slice meets typical starting thresholds (~${lowestMin} ${currencyCode}+).`,
    };
  }
  return {
    status: 'save_up_first',
    note: `Allocated slice is below typical minimum (~${lowestMin} ${currencyCode}). Consider accumulating first.`,
  };
}

export function buildInvestmentPlan(
  input: InvestmentPlannerInput,
  countryName: string,
  formatAmount: (amount: number, currencyCode: string) => string
): ComputedInvestmentPlan {
  const budget = Math.max(0, Number.isFinite(input.budget) ? input.budget : 0);
  const code = input.countryCode.toUpperCase();
  const currency = input.currencyCode.toUpperCase();
  const guide = getCountryInvestmentGuide(code, countryName, currency);

  const recommended = calculateRecommendedPercentages({
    riskComfort: input.riskComfort,
    goal: input.goal,
    horizon: input.horizon,
    hasEmergencyFund: input.hasEmergencyFund,
    hasHighInterestDebt: input.hasHighInterestDebt,
  });

  const percentages = input.customPercentages
    ? normalizePercentages({
        safe: input.customPercentages.safe ?? recommended.safe,
        balanced: input.customPercentages.balanced ?? recommended.balanced,
        growth: input.customPercentages.growth ?? recommended.growth,
      })
    : recommended;

  const decimals = ['JPY', 'KRW', 'VND'].includes(currency) ? 0 : 2;
  const amounts = computeAllocationAmounts(budget, percentages, decimals);

  const readinessAlerts: ReadinessAlert[] = [];
  if (input.hasHighInterestDebt === true) {
    readinessAlerts.push({
      level: 'warning',
      title: 'High-interest debt check',
      message:
        'Paying down high-interest credit card or loan debt often reduces guaranteed costs faster than investing can reliably offset. Consider clearing high-cost debt first.',
    });
  }
  if (input.hasEmergencyFund === false) {
    readinessAlerts.push({
      level: 'warning',
      title: 'Emergency fund priority',
      message:
        'Without 3–6 months of essential expenses in liquid cash, keeping a larger share in Lower Risk / easily accessible savings can help avoid forced selling during emergencies.',
    });
  }
  if (budget > 0 && budget <= 25 && (currency === 'USD' || currency === 'GBP' || currency === 'EUR')) {
    readinessAlerts.push({
      level: 'info',
      title: 'Small-budget fee tip',
      message:
        'For smaller budgets, prioritize low- or zero-fee accounts and fractional options so fixed maintenance fees do not eat away your starting money.',
    });
  }

  const safeProducts = guide.products.filter((p) => p.category === 'safe');
  const balancedProducts = guide.products.filter((p) => p.category === 'balanced');
  const growthProducts = guide.products.filter((p) => p.category === 'growth');

  const safeFeas = evaluateFeasibility(amounts.safe, safeProducts, currency, guide.localCurrencyCode);
  const balFeas = evaluateFeasibility(amounts.balanced, balancedProducts, currency, guide.localCurrencyCode);
  const growFeas = evaluateFeasibility(amounts.growth, growthProducts, currency, guide.localCurrencyCode);

  const categories: CategoryPlanResult[] = [
    {
      id: 'safe',
      label: code === 'BD' ? 'Government & Bank Savings' : 'Bank & Govt. Savings',
      shortLabel: 'Lower Risk',
      riskLabel: 'Lower Risk',
      percentage: percentages.safe,
      amount: amounts.safe,
      color: CATEGORY_COLORS.safe,
      subtitle: 'Capital-preservation focus',
      facts: [
        safeFeas.status === 'fits_budget'
          ? 'Fits your budget slice'
          : safeFeas.status === 'save_up_first'
          ? 'Save up toward min.'
          : 'Check local min.',
        'Lower volatility',
        'Inflation & lock-in apply',
      ],
      feasibility: safeFeas.status,
      feasibilityNote: safeFeas.note,
      products: safeProducts,
    },
    {
      id: 'balanced',
      label: code === 'BD' ? 'Mutual Funds' : 'Mutual Funds & Bonds',
      shortLabel: 'Balanced',
      riskLabel: 'Balanced',
      percentage: percentages.balanced,
      amount: amounts.balanced,
      color: CATEGORY_COLORS.balanced,
      subtitle: 'Diversified mix',
      facts: [
        balFeas.status === 'fits_budget'
          ? 'Fits your budget slice'
          : balFeas.status === 'save_up_first'
          ? 'Save up toward min.'
          : 'Check local min.',
        'Moderate volatility',
        'Fees & NAV move daily',
      ],
      feasibility: balFeas.status,
      feasibilityNote: balFeas.note,
      products: balancedProducts,
    },
    {
      id: 'growth',
      label: 'Stocks & ETFs',
      shortLabel: 'Higher Risk',
      riskLabel: 'Higher Risk',
      percentage: percentages.growth,
      amount: amounts.growth,
      color: CATEGORY_COLORS.growth,
      subtitle: 'Long-term growth focus',
      facts: [
        growFeas.status === 'fits_budget'
          ? 'Fits your budget slice'
          : growFeas.status === 'save_up_first'
          ? 'Save up toward min.'
          : 'Check local min.',
        'Higher volatility',
        'Capital loss is possible',
      ],
      feasibility: growFeas.status,
      feasibilityNote: growFeas.note,
      products: growthProducts,
    },
  ];

  const goalLabel = INVESTMENT_GOALS.find((g) => g.id === input.goal)?.label.toLowerCase() ?? 'long-term planning';
  const horizonLabel = INVESTMENT_HORIZONS.find((h) => h.id === input.horizon)?.label ?? '3–5 years';
  const riskLabel =
    input.riskComfort === 'conservative'
      ? 'cautious'
      : input.riskComfort === 'growth'
      ? 'growth-focused'
      : 'balanced';

  const whyThisPlan = `A ${riskLabel} ${percentages.safe}% / ${percentages.balanced}% / ${percentages.growth}% split aims to help keep downside swings manageable for a ${goalLabel} horizon (${horizonLabel}) in ${countryName}. Percentages reflect how your budget is divided — not the chance of loss.`;

  const bestForYouSummary = `With ${formatAmount(budget, currency)} in ${countryName}, this ${riskLabel} framework allocates ${formatAmount(
    amounts.safe,
    currency
  )} to lower-risk options, ${formatAmount(amounts.balanced, currency)} to balanced funds, and ${formatAmount(
    amounts.growth,
    currency
  )} to higher-risk equities. It adapts to your ${horizonLabel} timeline and flags local regulator checks instead of guessing unverified rates.`;

  return {
    budget,
    countryCode: code,
    countryName,
    currencyCode: currency,
    percentages,
    amounts,
    categories,
    whyThisPlan,
    bestForYouSummary,
    readinessAlerts,
    regulators: guide.regulators,
    marketOverview: guide.marketOverview,
    lastReviewed: guide.lastReviewed,
    educationalDisclaimer: EDUCATIONAL_DISCLAIMER,
  };
}
