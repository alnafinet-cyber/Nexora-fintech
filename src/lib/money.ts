import { getCurrencyByCode } from '../data/countries';

// Exact rounding to avoid binary floating-point drift in monetary outputs
export function roundMoney(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(
  value: number,
  currencyCode: string,
  decimals = 2,
  locale = 'en-US'
): string {
  const safe = Number.isFinite(value) ? roundMoney(value, decimals) : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(safe);
  } catch {
    const info = getCurrencyByCode(currencyCode);
    let formatted: string;
    try {
      formatted = Math.abs(safe).toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    } catch {
      formatted = Math.abs(safe).toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    }
    return `${safe < 0 ? '-' : ''}${info.symbol}${formatted}`;
  }
}

export function formatCompactNumber(value: number, locale = 'en-US'): string {
  if (!Number.isFinite(value)) return '0';
  try {
    if (Math.abs(value) >= 1_000) {
      return new Intl.NumberFormat(locale, {
        notation: 'compact',
        maximumFractionDigits: Math.abs(value) >= 1_000_000 ? 2 : 1,
      }).format(value);
    }
    return roundMoney(value, 2).toLocaleString(locale);
  } catch {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
    if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return roundMoney(value, 2).toLocaleString('en-US');
  }
}

export interface CompoundResultPoint {
  year: number;
  principal: number;
  interest: number;
  total: number;
}

export function computeCompoundInterest(params: {
  initialPrincipal: number;
  monthlyContribution: number;
  annualRatePct: number;
  years: number;
  compoundsPerYear: 1 | 4 | 12 | 365;
}): {
  futureValue: number;
  totalPrincipal: number;
  totalInterest: number;
  effectiveAnnualRate: number;
  schedule: CompoundResultPoint[];
} {
  const P = Math.max(0, params.initialPrincipal);
  const PMT = Math.max(0, params.monthlyContribution);
  const r = Math.max(0, params.annualRatePct) / 100;
  const years = Math.max(1, Math.min(60, Math.round(params.years)));
  const n = params.compoundsPerYear;

  // Convert stated nominal rate with frequency n into an exact monthly effective rate
  // so monthly contributions compound faithfully at the selected frequency.
  const effectiveAnnualRate = r === 0 ? 0 : Math.pow(1 + r / n, n) - 1;
  const monthlyRate = r === 0 ? 0 : Math.pow(1 + effectiveAnnualRate, 1 / 12) - 1;

  let balance = P;
  let contributed = P;
  const schedule: CompoundResultPoint[] = [
    { year: 0, principal: roundMoney(P), interest: 0, total: roundMoney(P) },
  ];

  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      balance = balance * (1 + monthlyRate) + PMT;
      contributed += PMT;
    }
    const total = roundMoney(balance);
    const principal = roundMoney(contributed);
    schedule.push({
      year: y,
      principal,
      interest: roundMoney(Math.max(0, total - principal)),
      total,
    });
  }

  const final = schedule[schedule.length - 1];
  return {
    futureValue: final.total,
    totalPrincipal: final.principal,
    totalInterest: final.interest,
    effectiveAnnualRate: roundMoney(effectiveAnnualRate * 100, 3),
    schedule,
  };
}

export interface LoanSchedulePoint {
  year: number;
  balance: number;
  principalPaid: number;
  interestPaid: number;
}

export function computeLoan(params: {
  principal: number;
  annualRatePct: number;
  years: number;
}): {
  monthlyPayment: number;
  totalInterest: number;
  totalRepayment: number;
  schedule: LoanSchedulePoint[];
} {
  const P = Math.max(0, params.principal);
  const months = Math.max(1, Math.min(600, Math.round(params.years * 12)));
  const mr = Math.max(0, params.annualRatePct) / 100 / 12;

  const monthlyPayment =
    P === 0
      ? 0
      : mr === 0
      ? P / months
      : (P * (mr * Math.pow(1 + mr, months))) / (Math.pow(1 + mr, months) - 1);

  let balance = P;
  let totalInterest = 0;
  let totalPrincipalPaid = 0;
  const schedule: LoanSchedulePoint[] = [];

  for (let m = 1; m <= months; m++) {
    const interest = balance * mr;
    const principalPart = Math.min(balance, monthlyPayment - interest);
    balance = Math.max(0, balance - principalPart);
    totalInterest += interest;
    totalPrincipalPaid += principalPart;

    if (m % 12 === 0 || m === months) {
      schedule.push({
        year: Math.ceil(m / 12),
        balance: roundMoney(balance),
        principalPaid: roundMoney(totalPrincipalPaid),
        interestPaid: roundMoney(totalInterest),
      });
    }
  }

  return {
    monthlyPayment: roundMoney(monthlyPayment),
    totalInterest: roundMoney(totalInterest),
    totalRepayment: roundMoney(P + totalInterest),
    schedule,
  };
}

export function computeSavingsProjection(params: {
  initialSavings: number;
  monthlyContribution: number;
  targetAmount: number;
}): {
  currentSavings: number;
  remainingAmount: number;
  progressPct: number;
  monthsToTarget: number | null;
  estimatedDate: string | null;
} {
  const initial = Math.max(0, params.initialSavings);
  const monthly = Math.max(0, params.monthlyContribution);
  const target = Math.max(0, params.targetAmount);
  const remaining = Math.max(0, roundMoney(target - initial));
  const progressPct = target <= 0 ? 100 : roundMoney(Math.min(100, (initial / target) * 100), 1);

  if (remaining === 0) {
    return {
      currentSavings: roundMoney(initial),
      remainingAmount: 0,
      progressPct: 100,
      monthsToTarget: 0,
      estimatedDate: 'Goal reached',
    };
  }
  if (monthly <= 0) {
    return {
      currentSavings: roundMoney(initial),
      remainingAmount: remaining,
      progressPct,
      monthsToTarget: null,
      estimatedDate: null,
    };
  }

  const monthsToTarget = Math.ceil(remaining / monthly);
  const targetDate = new Date();
  targetDate.setMonth(targetDate.getMonth() + monthsToTarget);
  const estimatedDate = targetDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return {
    currentSavings: roundMoney(initial),
    remainingAmount: remaining,
    progressPct,
    monthsToTarget,
    estimatedDate,
  };
}
