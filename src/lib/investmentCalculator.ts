export type InvestmentCurrency = 'USD' | 'BDT' | 'EUR' | 'GBP';
export type ContributionFrequency = 'monthly' | 'quarterly' | 'annual';
export type CompoundingFrequency = 'monthly' | 'quarterly' | 'annual';
export type ScenarioVariant = 'conservative' | 'base' | 'aggressive';
export type TemplatePresetKey = 'index-etf' | 'balanced' | 'dividend-yield' | 'custom';
export type ReverseGoalMode = 'contribution' | 'horizon';

export interface InvestmentCalcInputs {
  currency: InvestmentCurrency;
  initialPrincipal: number;
  recurringContribution: number;
  contributionFrequency: ContributionFrequency;
  annualStepUpPct: number;
  timeHorizonYears: number;
  expectedAnnualReturnPct: number;
  compoundingFrequency: CompoundingFrequency;
  inflationRatePct: number;
  expenseRatioPct: number;
  capitalGainsTaxPct: number;
  activeScenario: ScenarioVariant;
  template: TemplatePresetKey;
}

export interface YearlyBreakdownRow {
  year: number;
  startBalance: number;
  annualContribution: number;
  totalInvested: number;
  annualGrowth: number;
  annualFeeDrag: number;
  cumulativeFeeDrag: number;
  grossEndBalance: number;
  estimatedTaxOnExit: number;
  nominalEndValue: number;
  realEndValue: number;
  totalGain: number;
}

export interface InvestmentCalcResult {
  inputs: InvestmentCalcInputs;
  appliedAnnualReturnPct: number;
  effectiveAnnualGrossRatePct: number;
  projectedNominalValue: number;
  projectedGrossValue: number;
  projectedRealValue: number;
  totalInvested: number;
  totalGain: number;
  realGain: number;
  totalFeeDrag: number;
  estimatedTaxDrag: number;
  effectiveCagrPct: number;
  realCagrPct: number;
  gainSharePct: number;
  investedSharePct: number;
  rows: YearlyBreakdownRow[];
}

export interface ReverseContributionResult {
  targetCorpus: number;
  requiredMonthlyContribution: number;
  alreadyCoveredByPrincipal: boolean;
  reachable: boolean;
  projectedNominalAtTarget: number;
  totalInvested: number;
  totalGain: number;
}

export interface ReverseHorizonResult {
  targetCorpus: number;
  reachable: boolean;
  years: number;
  months: number;
  totalMonths: number;
  projectedNominalAtGoal: number;
  projectedRealAtGoal: number;
  totalInvestedAtGoal: number;
  maxHorizonProjectedNominal: number;
}

export interface SavedInvestmentScenario extends InvestmentCalcInputs {
  id: string;
  userId: string;
  name: string;
  projectedNominal: number;
  projectedReal: number;
  totalInvested: number;
  effectiveCagrPct: number;
  createdAt: string;
  updatedAt: string;
  source: 'firestore' | 'local';
}

export interface PresetTemplate {
  key: TemplatePresetKey;
  label: string;
  subtitle: string;
  defaults: Partial<InvestmentCalcInputs>;
}

export const CURRENCY_META: Record<
  InvestmentCurrency,
  { code: InvestmentCurrency; symbol: string; label: string; locale: string; decimals: number }
> = {
  USD: { code: 'USD', symbol: '$', label: 'USD ($)', locale: 'en-US', decimals: 0 },
  BDT: { code: 'BDT', symbol: '৳', label: 'BDT (৳)', locale: 'en-BD', decimals: 0 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)', locale: 'de-DE', decimals: 0 },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)', locale: 'en-GB', decimals: 0 },
};

export const SCENARIO_OFFSETS: Record<ScenarioVariant, number> = {
  conservative: -2,
  base: 0,
  aggressive: 2,
};

export const DEFAULT_INVESTMENT_INPUTS: InvestmentCalcInputs = {
  currency: 'USD',
  initialPrincipal: 10000,
  recurringContribution: 500,
  contributionFrequency: 'monthly',
  annualStepUpPct: 3,
  timeHorizonYears: 15,
  expectedAnnualReturnPct: 8,
  compoundingFrequency: 'monthly',
  inflationRatePct: 2.5,
  expenseRatioPct: 0.15,
  capitalGainsTaxPct: 15,
  activeScenario: 'base',
  template: 'index-etf',
};

export const PRESET_TEMPLATES: PresetTemplate[] = [
  {
    key: 'index-etf',
    label: 'Index ETF',
    subtitle: 'Broad equity growth',
    defaults: {
      expectedAnnualReturnPct: 8.5,
      inflationRatePct: 2.5,
      expenseRatioPct: 0.08,
      capitalGainsTaxPct: 15,
      compoundingFrequency: 'monthly',
      annualStepUpPct: 3,
      timeHorizonYears: 15,
    },
  },
  {
    key: 'balanced',
    label: 'Balanced',
    subtitle: '60/40 stocks & bonds',
    defaults: {
      expectedAnnualReturnPct: 6.5,
      inflationRatePct: 2.5,
      expenseRatioPct: 0.25,
      capitalGainsTaxPct: 12,
      compoundingFrequency: 'quarterly',
      annualStepUpPct: 2,
      timeHorizonYears: 12,
    },
  },
  {
    key: 'dividend-yield',
    label: 'Dividend/Yield',
    subtitle: 'Steady income focus',
    defaults: {
      expectedAnnualReturnPct: 5.5,
      inflationRatePct: 2.5,
      expenseRatioPct: 0.35,
      capitalGainsTaxPct: 15,
      compoundingFrequency: 'quarterly',
      annualStepUpPct: 2,
      timeHorizonYears: 10,
    },
  },
  {
    key: 'custom',
    label: 'Custom',
    subtitle: 'Editable assumptions',
    defaults: {},
  },
];

const MAX_CURRENCY_AMOUNT = 1_000_000_000_000;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function periodsPerYear(freq: CompoundingFrequency | ContributionFrequency): number {
  if (freq === 'monthly') return 12;
  if (freq === 'quarterly') return 4;
  return 1;
}

export function sanitizeCalcInputs(raw: Partial<InvestmentCalcInputs>): InvestmentCalcInputs {
  const currency: InvestmentCurrency =
    raw.currency && raw.currency in CURRENCY_META ? raw.currency : DEFAULT_INVESTMENT_INPUTS.currency;
  const contributionFrequency: ContributionFrequency =
    raw.contributionFrequency === 'monthly' ||
    raw.contributionFrequency === 'quarterly' ||
    raw.contributionFrequency === 'annual'
      ? raw.contributionFrequency
      : DEFAULT_INVESTMENT_INPUTS.contributionFrequency;
  const compoundingFrequency: CompoundingFrequency =
    raw.compoundingFrequency === 'monthly' ||
    raw.compoundingFrequency === 'quarterly' ||
    raw.compoundingFrequency === 'annual'
      ? raw.compoundingFrequency
      : DEFAULT_INVESTMENT_INPUTS.compoundingFrequency;
  const activeScenario: ScenarioVariant =
    raw.activeScenario === 'conservative' ||
    raw.activeScenario === 'base' ||
    raw.activeScenario === 'aggressive'
      ? raw.activeScenario
      : DEFAULT_INVESTMENT_INPUTS.activeScenario;
  const template: TemplatePresetKey =
    raw.template === 'index-etf' ||
    raw.template === 'balanced' ||
    raw.template === 'dividend-yield' ||
    raw.template === 'custom'
      ? raw.template
      : DEFAULT_INVESTMENT_INPUTS.template;

  return {
    currency,
    initialPrincipal: clamp(
      Number(raw.initialPrincipal ?? DEFAULT_INVESTMENT_INPUTS.initialPrincipal),
      0,
      MAX_CURRENCY_AMOUNT
    ),
    recurringContribution: clamp(
      Number(raw.recurringContribution ?? DEFAULT_INVESTMENT_INPUTS.recurringContribution),
      0,
      MAX_CURRENCY_AMOUNT
    ),
    contributionFrequency,
    annualStepUpPct: clamp(
      Number(raw.annualStepUpPct ?? DEFAULT_INVESTMENT_INPUTS.annualStepUpPct),
      0,
      100
    ),
    timeHorizonYears: Math.round(
      clamp(Number(raw.timeHorizonYears ?? DEFAULT_INVESTMENT_INPUTS.timeHorizonYears), 1, 50)
    ),
    expectedAnnualReturnPct: clamp(
      Number(raw.expectedAnnualReturnPct ?? DEFAULT_INVESTMENT_INPUTS.expectedAnnualReturnPct),
      0,
      100
    ),
    compoundingFrequency,
    inflationRatePct: clamp(
      Number(raw.inflationRatePct ?? DEFAULT_INVESTMENT_INPUTS.inflationRatePct),
      0,
      100
    ),
    expenseRatioPct: clamp(
      Number(raw.expenseRatioPct ?? DEFAULT_INVESTMENT_INPUTS.expenseRatioPct),
      0,
      25
    ),
    capitalGainsTaxPct: clamp(
      Number(raw.capitalGainsTaxPct ?? DEFAULT_INVESTMENT_INPUTS.capitalGainsTaxPct),
      0,
      100
    ),
    activeScenario,
    template,
  };
}

export function getAppliedAnnualReturnPct(
  expectedAnnualReturnPct: number,
  scenario: ScenarioVariant
): number {
  const adjusted = expectedAnnualReturnPct + SCENARIO_OFFSETS[scenario];
  return clamp(adjusted, 0, 100);
}

/**
 * Formats currency values cleanly without relying on FX conversion.
 * Note: Currency selector is display-only unless live FX rates are supplied.
 */
export function formatCalcCurrency(
  amount: number,
  currency: InvestmentCurrency,
  compact = false
): string {
  const meta = CURRENCY_META[currency];
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    if (compact) {
      return new Intl.NumberFormat(meta.locale, {
        style: 'currency',
        currency: meta.code,
        notation: Math.abs(safe) >= 1000 ? 'compact' : 'standard',
        maximumFractionDigits: Math.abs(safe) >= 1000 ? 2 : 0,
      }).format(safe);
    }
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(safe);
  } catch {
    const rounded = Math.round(safe).toLocaleString('en-US');
    return `${meta.symbol}${rounded}`;
  }
}

export function formatPct(value: number, digits = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(digits)}%`;
}

function isContributionMonth(monthInYear: number, frequency: ContributionFrequency): boolean {
  if (frequency === 'monthly') return true;
  if (frequency === 'quarterly') {
    return monthInYear === 1 || monthInYear === 4 || monthInYear === 7 || monthInYear === 10;
  }
  return monthInYear === 1;
}

/**
 * Solves the monthly money-weighted IRR (then annualizes) for a series of
 * monthly cashflows (positive = investor inflow into portfolio) and terminal value.
 * Returns percentage (e.g., 7.82 for 7.82%). Handles edge cases without NaN.
 */
function solveAnnualizedIrrPct(cashflows: number[], terminalValue: number): number {
  const totalIn = cashflows.reduce((acc, c) => acc + c, 0);
  if (totalIn <= 0 || cashflows.length === 0) return 0;
  if (terminalValue <= 0) return -100;

  const npvAt = (annualRate: number): number => {
    const monthlyFactor = 1 + annualRate;
    const months = cashflows.length;
    let fv = 0;
    for (let i = 0; i < months; i++) {
      const c = cashflows[i];
      if (c === 0) continue;
      const exponent = (months - i) / 12;
      fv += c * Math.pow(monthlyFactor, exponent);
    }
    return fv - terminalValue;
  };

  let low = -0.95;
  let high = 2.0;

  // Ensure upper bound brackets the root
  let npvLow = npvAt(low);
  let npvHigh = npvAt(high);
  if (!Number.isFinite(npvLow) || !Number.isFinite(npvHigh)) return 0;
  if (npvLow > 0) return -95;
  let expand = 0;
  while (npvHigh < 0 && high < 100 && expand < 10) {
    high *= 2;
    npvHigh = npvAt(high);
    expand++;
  }
  if (npvHigh < 0) return high * 100;

  for (let iter = 0; iter < 60; iter++) {
    const mid = (low + high) / 2;
    const val = npvAt(mid);
    if (Math.abs(val) < 1e-6 * Math.max(1, terminalValue)) {
      return clamp(mid * 100, -100, 200);
    }
    if (val < 0) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return clamp(((low + high) / 2) * 100, -100, 200);
}

/**
 * Exact month-by-month investment growth simulation.
 * - Converts compounding frequency (monthly/quarterly/annual) to exact effective monthly rate.
 * - Applies annual contribution step-up at the start of each new year (year 2+).
 * - Applies expense ratio / advisory fee drag continuously each month.
 * - Applies optional capital gains tax on positive gains upon exit for each year snapshot.
 * - Adjusts net nominal end value by cumulative inflation for real purchasing power.
 */
export function calculateInvestmentSchedule(rawInputs: InvestmentCalcInputs): InvestmentCalcResult {
  const inputs = sanitizeCalcInputs(rawInputs);
  const appliedAnnualReturnPct = getAppliedAnnualReturnPct(
    inputs.expectedAnnualReturnPct,
    inputs.activeScenario
  );

  const compM = periodsPerYear(inputs.compoundingFrequency);
  const grossNominalAnnualRate = appliedAnnualReturnPct / 100;
  const effectiveAnnualGrossRate =
    grossNominalAnnualRate === 0
      ? 0
      : Math.pow(1 + grossNominalAnnualRate / compM, compM) - 1;
  const monthlyGrossRate =
    effectiveAnnualGrossRate === 0 ? 0 : Math.pow(1 + effectiveAnnualGrossRate, 1 / 12) - 1;

  const annualFeeRate = inputs.expenseRatioPct / 100;
  const monthlyFeeFraction = annualFeeRate === 0 ? 0 : 1 - Math.pow(1 - annualFeeRate, 1 / 12);

  const annualInflationRate = inputs.inflationRatePct / 100;
  const stepUpRate = inputs.annualStepUpPct / 100;
  const taxRate = inputs.capitalGainsTaxPct / 100;

  let balance = inputs.initialPrincipal;
  let cumulativeInvested = inputs.initialPrincipal;
  let cumulativeFeeDrag = 0;

  const cashflows: number[] = [];
  const rows: YearlyBreakdownRow[] = [];

  for (let year = 1; year <= inputs.timeHorizonYears; year++) {
    const startBalance = balance;
    const stepUpFactor = year === 1 ? 1 : Math.pow(1 + stepUpRate, year - 1);
    const periodContribution = inputs.recurringContribution * stepUpFactor;

    let annualContribution = 0;
    let annualGrowth = 0;
    let annualFeeDrag = 0;

    for (let monthInYear = 1; monthInYear <= 12; monthInYear++) {
      const scheduledContrib = isContributionMonth(monthInYear, inputs.contributionFrequency)
        ? periodContribution
        : 0;

      // Record exact cashflow timing for money-weighted CAGR (IRR)
      const cfThisMonth =
        year === 1 && monthInYear === 1
          ? inputs.initialPrincipal + scheduledContrib
          : scheduledContrib;
      cashflows.push(cfThisMonth);

      if (scheduledContrib > 0) {
        balance += scheduledContrib;
        annualContribution += scheduledContrib;
        cumulativeInvested += scheduledContrib;
      }

      if (monthlyGrossRate > 0 && balance > 0) {
        const growth = balance * monthlyGrossRate;
        balance += growth;
        annualGrowth += growth;
      }

      if (monthlyFeeFraction > 0 && balance > 0) {
        const fee = balance * monthlyFeeFraction;
        balance = Math.max(0, balance - fee);
        annualFeeDrag += fee;
        cumulativeFeeDrag += fee;
      }
    }

    const grossEndBalance = Math.max(0, balance);
    const preTaxGain = grossEndBalance - cumulativeInvested;
    const estimatedTaxOnExit = preTaxGain > 0 && taxRate > 0 ? preTaxGain * taxRate : 0;
    const nominalEndValue = Math.max(0, grossEndBalance - estimatedTaxOnExit);

    const inflationFactor =
      annualInflationRate === 0 ? 1 : Math.pow(1 + annualInflationRate, year);
    const realEndValue = inflationFactor > 0 ? nominalEndValue / inflationFactor : nominalEndValue;

    rows.push({
      year,
      startBalance,
      annualContribution,
      totalInvested: cumulativeInvested,
      annualGrowth,
      annualFeeDrag,
      cumulativeFeeDrag,
      grossEndBalance,
      estimatedTaxOnExit,
      nominalEndValue,
      realEndValue,
      totalGain: nominalEndValue - cumulativeInvested,
    });
  }

  const finalRow = rows[rows.length - 1];
  const projectedGrossValue = finalRow ? finalRow.grossEndBalance : inputs.initialPrincipal;
  const projectedNominalValue = finalRow ? finalRow.nominalEndValue : inputs.initialPrincipal;
  const projectedRealValue = finalRow ? finalRow.realEndValue : inputs.initialPrincipal;
  const totalInvested = finalRow ? finalRow.totalInvested : inputs.initialPrincipal;
  const totalGain = projectedNominalValue - totalInvested;
  const realGain = projectedRealValue - totalInvested;
  const estimatedTaxDrag = finalRow ? finalRow.estimatedTaxOnExit : 0;

  const effectiveCagrPct = solveAnnualizedIrrPct(cashflows, projectedNominalValue);
  // Fisher equation for real annualized return: (1 + r_nom) / (1 + i) - 1
  const realCagrPct =
    annualInflationRate === 0
      ? effectiveCagrPct
      : clamp(((1 + effectiveCagrPct / 100) / (1 + annualInflationRate) - 1) * 100, -100, 200);

  const positiveBase = Math.max(projectedNominalValue, totalInvested, 1);
  const investedSharePct = clamp((totalInvested / positiveBase) * 100, 0, 100);
  const gainSharePct = totalGain > 0 ? clamp((totalGain / positiveBase) * 100, 0, 100) : 0;

  return {
    inputs,
    appliedAnnualReturnPct,
    effectiveAnnualGrossRatePct: effectiveAnnualGrossRate * 100,
    projectedNominalValue,
    projectedGrossValue,
    projectedRealValue,
    totalInvested,
    totalGain,
    realGain,
    totalFeeDrag: cumulativeFeeDrag,
    estimatedTaxDrag,
    effectiveCagrPct,
    realCagrPct,
    investedSharePct,
    gainSharePct,
    rows,
  };
}

/**
 * Solves the exact required monthly contribution (starting year 1, scaling with step-up)
 * to reach `targetCorpus` (net nominal value after fees and withdrawal tax drag).
 */
export function solveRequiredMonthlyContribution(
  baseInputs: InvestmentCalcInputs,
  rawTargetCorpus: number
): ReverseContributionResult {
  const targetCorpus = clamp(Number(rawTargetCorpus), 0, MAX_CURRENCY_AMOUNT);
  const normalizedBase: InvestmentCalcInputs = {
    ...sanitizeCalcInputs(baseInputs),
    contributionFrequency: 'monthly',
  };

  const zeroResult = calculateInvestmentSchedule({
    ...normalizedBase,
    recurringContribution: 0,
  });

  if (targetCorpus <= zeroResult.projectedNominalValue) {
    return {
      targetCorpus,
      requiredMonthlyContribution: 0,
      alreadyCoveredByPrincipal: true,
      reachable: true,
      projectedNominalAtTarget: zeroResult.projectedNominalValue,
      totalInvested: zeroResult.totalInvested,
      totalGain: zeroResult.totalGain,
    };
  }

  let low = 0;
  let high = Math.max(100, targetCorpus / Math.max(1, normalizedBase.timeHorizonYears * 12));
  let highResult = calculateInvestmentSchedule({ ...normalizedBase, recurringContribution: high });

  let guard = 0;
  while (
    highResult.projectedNominalValue < targetCorpus &&
    high < MAX_CURRENCY_AMOUNT &&
    guard < 40
  ) {
    high *= 2;
    highResult = calculateInvestmentSchedule({ ...normalizedBase, recurringContribution: high });
    guard++;
  }

  if (highResult.projectedNominalValue < targetCorpus) {
    return {
      targetCorpus,
      requiredMonthlyContribution: high,
      alreadyCoveredByPrincipal: false,
      reachable: false,
      projectedNominalAtTarget: highResult.projectedNominalValue,
      totalInvested: highResult.totalInvested,
      totalGain: highResult.totalGain,
    };
  }

  let bestMonthly = high;
  let bestResult = highResult;

  for (let i = 0; i < 64; i++) {
    const mid = (low + high) / 2;
    const res = calculateInvestmentSchedule({ ...normalizedBase, recurringContribution: mid });
    if (res.projectedNominalValue >= targetCorpus) {
      bestMonthly = mid;
      bestResult = res;
      high = mid;
    } else {
      low = mid;
    }
    if (high - low < 0.01) break;
  }

  return {
    targetCorpus,
    requiredMonthlyContribution: Math.ceil(bestMonthly),
    alreadyCoveredByPrincipal: false,
    reachable: true,
    projectedNominalAtTarget: bestResult.projectedNominalValue,
    totalInvested: bestResult.totalInvested,
    totalGain: bestResult.totalGain,
  };
}

/**
 * Exact month-by-month scan to solve the time horizon needed to reach `targetCorpus`
 * (net nominal value after fees & exit tax) up to `maxYears` (default 50).
 */
export function solveRequiredHorizonYears(
  baseInputs: InvestmentCalcInputs,
  rawTargetCorpus: number,
  maxYears = 50
): ReverseHorizonResult {
  const inputs = sanitizeCalcInputs(baseInputs);
  const targetCorpus = clamp(Number(rawTargetCorpus), 0, MAX_CURRENCY_AMOUNT);
  const clampedMaxYears = Math.round(clamp(maxYears, 1, 50));

  if (inputs.initialPrincipal >= targetCorpus) {
    return {
      targetCorpus,
      reachable: true,
      years: 0,
      months: 0,
      totalMonths: 0,
      projectedNominalAtGoal: inputs.initialPrincipal,
      projectedRealAtGoal: inputs.initialPrincipal,
      totalInvestedAtGoal: inputs.initialPrincipal,
      maxHorizonProjectedNominal: inputs.initialPrincipal,
    };
  }

  const appliedAnnualReturnPct = getAppliedAnnualReturnPct(
    inputs.expectedAnnualReturnPct,
    inputs.activeScenario
  );
  const compM = periodsPerYear(inputs.compoundingFrequency);
  const grossNominalAnnualRate = appliedAnnualReturnPct / 100;
  const effectiveAnnualGrossRate =
    grossNominalAnnualRate === 0
      ? 0
      : Math.pow(1 + grossNominalAnnualRate / compM, compM) - 1;
  const monthlyGrossRate =
    effectiveAnnualGrossRate === 0 ? 0 : Math.pow(1 + effectiveAnnualGrossRate, 1 / 12) - 1;
  const annualFeeRate = inputs.expenseRatioPct / 100;
  const monthlyFeeFraction = annualFeeRate === 0 ? 0 : 1 - Math.pow(1 - annualFeeRate, 1 / 12);
  const annualInflationRate = inputs.inflationRatePct / 100;
  const stepUpRate = inputs.annualStepUpPct / 100;
  const taxRate = inputs.capitalGainsTaxPct / 100;

  let balance = inputs.initialPrincipal;
  let cumulativeInvested = inputs.initialPrincipal;
  let lastNominal = inputs.initialPrincipal;

  const totalMaxMonths = clampedMaxYears * 12;
  for (let month = 1; month <= totalMaxMonths; month++) {
    const yearIndex = Math.floor((month - 1) / 12);
    const monthInYear = ((month - 1) % 12) + 1;
    const stepUpFactor = yearIndex === 0 ? 1 : Math.pow(1 + stepUpRate, yearIndex);

    if (isContributionMonth(monthInYear, inputs.contributionFrequency)) {
      const deposit = inputs.recurringContribution * stepUpFactor;
      balance += deposit;
      cumulativeInvested += deposit;
    }

    if (monthlyGrossRate > 0 && balance > 0) {
      balance += balance * monthlyGrossRate;
    }
    if (monthlyFeeFraction > 0 && balance > 0) {
      balance = Math.max(0, balance - balance * monthlyFeeFraction);
    }

    const preTaxGain = balance - cumulativeInvested;
    const exitTax = preTaxGain > 0 && taxRate > 0 ? preTaxGain * taxRate : 0;
    const netNominal = Math.max(0, balance - exitTax);
    lastNominal = netNominal;

    if (netNominal >= targetCorpus) {
      const elapsedYears = month / 12;
      const inflFactor =
        annualInflationRate === 0 ? 1 : Math.pow(1 + annualInflationRate, elapsedYears);
      const netReal = inflFactor > 0 ? netNominal / inflFactor : netNominal;

      return {
        targetCorpus,
        reachable: true,
        years: Math.floor(month / 12),
        months: month % 12,
        totalMonths: month,
        projectedNominalAtGoal: netNominal,
        projectedRealAtGoal: netReal,
        totalInvestedAtGoal: cumulativeInvested,
        maxHorizonProjectedNominal: netNominal,
      };
    }
  }

  return {
    targetCorpus,
    reachable: false,
    years: clampedMaxYears,
    months: 0,
    totalMonths: totalMaxMonths,
    projectedNominalAtGoal: lastNominal,
    projectedRealAtGoal:
      annualInflationRate === 0
        ? lastNominal
        : lastNominal / Math.pow(1 + annualInflationRate, clampedMaxYears),
    totalInvestedAtGoal: cumulativeInvested,
    maxHorizonProjectedNominal: lastNominal,
  };
}
