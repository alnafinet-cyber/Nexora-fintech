import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  HardDrive,
  Leaf,
  Loader2,
  Rocket,
  Save,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateInvestmentSchedule,
  CURRENCY_META,
  formatCalcCurrency,
  InvestmentCalcInputs,
  InvestmentCurrency,
  SavedInvestmentScenario,
  solveRequiredMonthlyContribution,
  TemplatePresetKey,
} from '../../lib/investmentCalculator';
import {
  deleteInvestmentScenario,
  listInvestmentScenarios,
  saveInvestmentScenario,
} from '../../services/investmentScenariosService';

interface InvestmentCalculatorModuleProps {
  userId?: string;
  isFirebaseUser?: boolean;
  defaultCurrencyCode?: string;
  onOpenProfile?: () => void;
}

type ContributionMode = 'monthly' | 'one-time';
type RiskStyleId = 'safe' | 'balanced' | 'growth' | 'custom';

const STUDENT_BUDGET_PILLS: Record<InvestmentCurrency, number[]> = {
  USD: [10, 25, 50, 100, 250],
  BDT: [500, 1000, 2500, 5000, 10000],
  EUR: [10, 25, 50, 100, 250],
  GBP: [10, 25, 50, 100, 250],
};

const DEFAULT_GOAL_BY_CURRENCY: Record<InvestmentCurrency, number> = {
  USD: 10000,
  BDT: 500000,
  EUR: 10000,
  GBP: 10000,
};

const TIME_HORIZON_PILLS = [1, 3, 5, 10, 20];

const RISK_STYLE_CARDS: Array<{
  id: Exclude<RiskStyleId, 'custom'>;
  title: string;
  rate: number;
  desc: string;
  template: TemplatePresetKey;
  icon: 'leaf' | 'scale' | 'rocket';
}> = [
  {
    id: 'safe',
    title: 'Safe & Steady',
    rate: 5,
    desc: 'Lower risk, steady growth',
    template: 'dividend-yield',
    icon: 'leaf',
  },
  {
    id: 'balanced',
    title: 'Balanced',
    rate: 8,
    desc: 'Mix of safety and growth',
    template: 'balanced',
    icon: 'scale',
  },
  {
    id: 'growth',
    title: 'Long-Term Growth',
    rate: 10,
    desc: 'Higher potential over time',
    template: 'index-etf',
    icon: 'rocket',
  },
];

function resolveInitialCurrency(code?: string): InvestmentCurrency {
  if (code === 'BDT' || code === 'EUR' || code === 'GBP' || code === 'USD') {
    return code;
  }
  return 'USD';
}

function getDefaultBudgetForCurrency(currency: InvestmentCurrency, mode: ContributionMode): number {
  const pills = STUDENT_BUDGET_PILLS[currency];
  if (mode === 'one-time') {
    return pills[pills.length - 1] * 4; // e.g., $1,000 or ৳40,000
  }
  return pills[2]; // e.g., $50 or ৳2,500
}

function parseNumeric(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/,/g, '').trim();
  if (cleaned === '') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function riskIdFromRate(rate: number): RiskStyleId {
  if (Math.abs(rate - 5) < 0.001) return 'safe';
  if (Math.abs(rate - 8) < 0.001) return 'balanced';
  if (Math.abs(rate - 10) < 0.001) return 'growth';
  return 'custom';
}

function templateFromRisk(risk: RiskStyleId): TemplatePresetKey {
  if (risk === 'safe') return 'dividend-yield';
  if (risk === 'balanced') return 'balanced';
  if (risk === 'growth') return 'index-etf';
  return 'custom';
}

interface TooltipPayloadItem {
  dataKey: string;
  name: string;
  value: number;
  color: string;
}

interface SimpleChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  currency: InvestmentCurrency;
}

const SimpleChartTooltip: React.FC<SimpleChartTooltipProps> = ({
  active,
  payload,
  label,
  currency,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const totalEntry = payload.find((p) => p.dataKey === 'totalValue');
  const putInEntry = payload.find((p) => p.dataKey === 'moneyPutIn');
  const profit = (totalEntry?.value ?? 0) - (putInEntry?.value ?? 0);

  return (
    <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 py-2.5 shadow-2xl backdrop-blur-md">
      <p className="mb-1.5 text-[11px] font-semibold text-[var(--nx-text-secondary)]">
        {Number(label) === 0 ? 'Starting Today' : `After ${label} ${Number(label) === 1 ? 'Year' : 'Years'}`}
      </p>
      <div className="space-y-1 text-xs">
        {totalEntry && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--nx-text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              Total Value
            </span>
            <span className="font-mono-num font-bold text-[#047857] dark:text-[#10B981]">
              {formatCalcCurrency(totalEntry.value, currency)}
            </span>
          </div>
        )}
        {putInEntry && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--nx-text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[#06B6D4]" />
              Money You Put In
            </span>
            <span className="font-mono-num font-semibold text-[#0E7490] dark:text-[#06B6D4]">
              {formatCalcCurrency(putInEntry.value, currency)}
            </span>
          </div>
        )}
        {profit > 0 && (
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-[#1E2B45] pt-1 text-[11px]">
            <span className="text-slate-400">Estimated Profit</span>
            <span className="font-mono-num font-semibold text-[#10B981]">
              +{formatCalcCurrency(profit, currency)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const InvestmentCalculatorModule: React.FC<InvestmentCalculatorModuleProps> = ({
  userId,
  isFirebaseUser = false,
  defaultCurrencyCode,
  onOpenProfile,
}) => {
  const initialCurrency = resolveInitialCurrency(defaultCurrencyCode);

  // Step 1: Budget-first state
  const [currency, setCurrency] = useState<InvestmentCurrency>(initialCurrency);
  const [mode, setMode] = useState<ContributionMode>('monthly');
  const [budgetInput, setBudgetInput] = useState<string>(() =>
    String(getDefaultBudgetForCurrency(initialCurrency, 'monthly'))
  );

  // Step 2: Time horizon
  const [years, setYears] = useState<number>(10);

  // Step 3: Risk style
  const [riskStyle, setRiskStyle] = useState<RiskStyleId>('balanced');
  const [annualReturnPct, setAnnualReturnPct] = useState<number>(8);
  const [showCustomRate, setShowCustomRate] = useState<boolean>(false);

  // Optional "More Options" (collapsed by default)
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const [startingAmountInput, setStartingAmountInput] = useState<string>('0');
  const [adjustForInflation, setAdjustForInflation] = useState<boolean>(false);
  const [inflationRatePct, setInflationRatePct] = useState<number>(2.5);
  const [goalInput, setGoalInput] = useState<string>(() =>
    String(DEFAULT_GOAL_BY_CURRENCY[initialCurrency])
  );

  // Save & saved plans state
  const [planNameInput, setPlanNameInput] = useState<string>('');
  const [showSaveDrawer, setShowSaveDrawer] = useState<boolean>(false);
  const [savedPlans, setSavedPlans] = useState<SavedInvestmentScenario[]>([]);
  const [plansLoading, setPlansLoading] = useState<boolean>(false);
  const [storageMode, setStorageMode] = useState<'firestore' | 'local'>('local');
  const [saveBusy, setSaveBusy] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [noticeMsg, setNoticeMsg] = useState<string>('');
  const [showSavedList, setShowSavedList] = useState<boolean>(false);

  // Load saved budget plans from Firestore (with local fallback)
  useEffect(() => {
    let active = true;
    const load = async () => {
      setPlansLoading(true);
      try {
        const res = await listInvestmentScenarios(userId, isFirebaseUser);
        if (!active) return;
        setSavedPlans(res.items);
        setStorageMode(res.storageMode);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not load your saved budget plans.'
        );
      } finally {
        if (active) setPlansLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [userId, isFirebaseUser]);

  const budgetAmount = useMemo(() => parseNumeric(budgetInput, 0), [budgetInput]);
  const startingAmount = useMemo(() => parseNumeric(startingAmountInput, 0), [startingAmountInput]);
  const goalAmount = useMemo(() => parseNumeric(goalInput, 0), [goalInput]);
  const currencyMeta = CURRENCY_META[currency];
  const budgetPills = STUDENT_BUDGET_PILLS[currency];

  // Build pure calculator inputs (zero hidden fees/taxes so numbers match plain English rate)
  const calcInputs: InvestmentCalcInputs = useMemo(
    () => ({
      currency,
      initialPrincipal: mode === 'one-time' ? budgetAmount : startingAmount,
      recurringContribution: mode === 'monthly' ? budgetAmount : 0,
      contributionFrequency: 'monthly',
      annualStepUpPct: 0,
      timeHorizonYears: years,
      expectedAnnualReturnPct: annualReturnPct,
      compoundingFrequency: 'monthly',
      inflationRatePct: adjustForInflation ? inflationRatePct : 0,
      expenseRatioPct: 0,
      capitalGainsTaxPct: 0,
      activeScenario: 'base',
      template: templateFromRisk(riskStyle),
    }),
    [
      currency,
      mode,
      budgetAmount,
      startingAmount,
      years,
      annualReturnPct,
      adjustForInflation,
      inflationRatePct,
      riskStyle,
    ]
  );

  const result = useMemo(() => calculateInvestmentSchedule(calcInputs), [calcInputs]);

  // Displayed hero numbers (switches cleanly to today's buying power when toggle is ON)
  const displayTotalValue = adjustForInflation
    ? result.projectedRealValue
    : result.projectedNominalValue;
  const displayBudgetPutIn = result.totalInvested;
  const displayProfit = displayTotalValue - displayBudgetPutIn;
  const positiveBase = Math.max(displayTotalValue, displayBudgetPutIn, 1);
  const putInPct = Math.min(100, Math.max(0, (displayBudgetPutIn / positiveBase) * 100));
  const profitPct = displayProfit > 0 ? Math.min(100 - putInPct, (displayProfit / positiveBase) * 100) : 0;

  // Chart data comparing "Money You Put In" vs "Total Value" over time
  const chartData = useMemo(() => {
    const startCash = mode === 'one-time' ? budgetAmount : startingAmount;
    return [
      {
        year: 0,
        moneyPutIn: Math.round(startCash),
        totalValue: Math.round(startCash),
      },
      ...result.rows.map((row) => ({
        year: row.year,
        moneyPutIn: Math.round(row.totalInvested),
        totalValue: Math.round(adjustForInflation ? row.realEndValue : row.nominalEndValue),
      })),
    ];
  }, [result.rows, mode, budgetAmount, startingAmount, adjustForInflation]);

  // Reverse Mode calculation (when user expands More Options)
  const reverseResult = useMemo(() => {
    const reverseInputs: InvestmentCalcInputs = {
      ...calcInputs,
      initialPrincipal: mode === 'monthly' ? startingAmount : 0,
      contributionFrequency: 'monthly',
    };
    return solveRequiredMonthlyContribution(reverseInputs, goalAmount);
  }, [calcInputs, mode, startingAmount, goalAmount]);

  // Automatically keep calculator currency aligned with the user's profile country/currency
  useEffect(() => {
    const nextCurrency = resolveInitialCurrency(defaultCurrencyCode);
    setCurrency((prevCurrency) => {
      if (prevCurrency === nextCurrency) return prevCurrency;
      setBudgetInput((prevBudget) => {
        const prevVal = parseNumeric(prevBudget, 0);
        const oldPills = STUDENT_BUDGET_PILLS[prevCurrency];
        if (oldPills.includes(prevVal) || prevVal === getDefaultBudgetForCurrency(prevCurrency, mode)) {
          return String(getDefaultBudgetForCurrency(nextCurrency, mode));
        }
        return prevBudget;
      });
      setGoalInput((prevGoal) => {
        const prevGoalVal = parseNumeric(prevGoal, 0);
        if (prevGoalVal === DEFAULT_GOAL_BY_CURRENCY[prevCurrency]) {
          return String(DEFAULT_GOAL_BY_CURRENCY[nextCurrency]);
        }
        return prevGoal;
      });
      return nextCurrency;
    });
  }, [defaultCurrencyCode, mode]);

  const handleModeChange = (nextMode: ContributionMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === 'one-time' && budgetAmount < STUDENT_BUDGET_PILLS[currency][2]) {
      setBudgetInput(String(getDefaultBudgetForCurrency(currency, 'one-time')));
    } else if (nextMode === 'monthly' && budgetAmount >= STUDENT_BUDGET_PILLS[currency][4] * 4) {
      setBudgetInput(String(getDefaultBudgetForCurrency(currency, 'monthly')));
    }
  };

  const handleSelectRiskStyle = (id: Exclude<RiskStyleId, 'custom'>, rate: number) => {
    setRiskStyle(id);
    setAnnualReturnPct(rate);
    setShowCustomRate(false);
  };

  const handleCustomRateChange = (rawValue: string) => {
    const next = Math.min(30, Math.max(0, parseNumeric(rawValue, 0)));
    setAnnualReturnPct(next);
    setRiskStyle(riskIdFromRate(next));
  };

  const handleUseReverseBudget = () => {
    if (!reverseResult.reachable) return;
    setMode('monthly');
    setBudgetInput(String(reverseResult.requiredMonthlyContribution));
    setNoticeMsg(
      `Updated your monthly budget to ${formatCalcCurrency(reverseResult.requiredMonthlyContribution, currency)}/month to aim for ${formatCalcCurrency(goalAmount, currency)}.`
    );
    setErrorMsg('');
  };

  const suggestedPlanName = useMemo(() => {
    const freqLabel = mode === 'monthly' ? '/mo' : ' once';
    const styleLabel =
      riskStyle === 'safe'
        ? 'Safe & Steady'
        : riskStyle === 'balanced'
          ? 'Balanced'
          : riskStyle === 'growth'
            ? 'Growth'
            : `${annualReturnPct}% Custom`;
    return `${formatCalcCurrency(budgetAmount, currency)}${freqLabel} · ${years} Yrs · ${styleLabel}`;
  }, [budgetAmount, currency, mode, years, riskStyle, annualReturnPct]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    const finalName = (planNameInput.trim() || suggestedPlanName).slice(0, 120);

    const tempId = `temp_${Date.now()}`;
    const optimistic: SavedInvestmentScenario = {
      ...calcInputs,
      id: tempId,
      userId: userId || 'local',
      name: finalName,
      projectedNominal: result.projectedNominalValue,
      projectedReal: result.projectedRealValue,
      totalInvested: result.totalInvested,
      effectiveCagrPct: result.effectiveCagrPct,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: isFirebaseUser && userId ? 'firestore' : 'local',
    };

    setSaveBusy(true);
    setSavedPlans((prev) => [optimistic, ...prev]);
    setPlanNameInput('');
    setShowSaveDrawer(false);
    setShowSavedList(true);

    try {
      const saved = await saveInvestmentScenario(finalName, calcInputs, userId, isFirebaseUser);
      setSavedPlans((prev) => [saved.item, ...prev.filter((item) => item.id !== tempId)]);
      setStorageMode(saved.storageMode);
      setNoticeMsg(
        saved.warning ||
          `Saved "${saved.item.name}" to your ${saved.storageMode === 'firestore' ? 'account' : 'device'}.`
      );
    } catch (err) {
      setSavedPlans((prev) => prev.filter((item) => item.id !== tempId));
      setErrorMsg(err instanceof Error ? err.message : 'Could not save your budget plan.');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleLoadPlan = (plan: SavedInvestmentScenario) => {
    setCurrency(plan.currency);
    const isOneTime = plan.recurringContribution === 0 && plan.initialPrincipal > 0;
    setMode(isOneTime ? 'one-time' : 'monthly');
    setBudgetInput(String(isOneTime ? plan.initialPrincipal : plan.recurringContribution));
    setStartingAmountInput(String(isOneTime ? 0 : plan.initialPrincipal));
    setYears(plan.timeHorizonYears);
    setAnnualReturnPct(plan.expectedAnnualReturnPct);
    const nextRisk = riskIdFromRate(plan.expectedAnnualReturnPct);
    setRiskStyle(nextRisk);
    setShowCustomRate(nextRisk === 'custom');
    const hasInflation = plan.inflationRatePct > 0;
    setAdjustForInflation(hasInflation);
    if (hasInflation) setInflationRatePct(plan.inflationRatePct);
    setNoticeMsg(`Loaded "${plan.name}".`);
    setErrorMsg('');
  };

  const handleDeletePlan = async (plan: SavedInvestmentScenario) => {
    setErrorMsg('');
    setNoticeMsg('');
    const prevList = savedPlans;
    setDeletingId(plan.id);
    setSavedPlans((prev) => prev.filter((p) => p.id !== plan.id));
    setConfirmDeleteId(null);

    try {
      await deleteInvestmentScenario(plan, userId, isFirebaseUser);
      setNoticeMsg(`Removed "${plan.name}".`);
    } catch (err) {
      setSavedPlans(prevList);
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove that plan.');
    } finally {
      setDeletingId(null);
    }
  };

  const renderRiskIcon = (icon: 'leaf' | 'scale' | 'rocket', active: boolean) => {
    const colorClass = active ? 'text-[#10B981]' : 'text-slate-400';
    if (icon === 'leaf') return <Leaf className={`h-4 w-4 ${colorClass}`} />;
    if (icon === 'scale') return <Scale className={`h-4 w-4 ${colorClass}`} />;
    return <Rocket className={`h-4 w-4 ${colorClass}`} />;
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#1E2B45] bg-[#070B14] p-3.5 text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:p-5">
      {/* STEP 1 (Hero Input): What is Your Investment Budget? */}
      <section aria-labelledby="budget-hero-heading" className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#06B6D4]">
            Step 1 · Start With Your Budget
          </p>
          <h2
            id="budget-hero-heading"
            className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            What is Your Investment Budget?
          </h2>
        </div>

        {/* Big Bold Centerpiece Budget Input Card */}
        <div className="rounded-2xl border border-[#06B6D4]/35 bg-gradient-to-br from-[#0D1424] via-[#131D33] to-[#0D1424] p-4 shadow-[0_0_28px_rgba(6,182,212,0.12)] sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor="nx-student-budget-input"
              className="flex items-center gap-2 text-sm font-semibold text-slate-200"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#06B6D4]/15 text-[#06B6D4] ring-1 ring-[#06B6D4]/30">
                <Wallet className="h-4 w-4" />
              </span>
              How much can you invest?
            </label>

            {/* Every Month vs One-Time Toggle */}
            <div
              role="radiogroup"
              aria-label="How often you invest"
              className="inline-flex w-full rounded-xl border border-[#1E2B45] bg-[#070B14] p-1 sm:w-auto"
            >
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'monthly'}
                onClick={() => handleModeChange('monthly')}
                className={`min-h-[38px] flex-1 rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap sm:flex-initial ${
                  mode === 'monthly'
                    ? 'bg-[#06B6D4] text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Every Month
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'one-time'}
                onClick={() => handleModeChange('one-time')}
                className={`min-h-[38px] flex-1 rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap sm:flex-initial ${
                  mode === 'one-time'
                    ? 'bg-[#06B6D4] text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                One-Time
              </button>
            </div>
          </div>

          {/* Big Numeric Input */}
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#1E2B45] bg-[#070B14] px-4 py-3 transition-colors focus-within:border-[#06B6D4]">
            <span className="font-mono-num text-3xl font-bold text-[#06B6D4] sm:text-4xl">
              {currencyMeta.symbol}
            </span>
            <input
              id="nx-student-budget-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="50"
              aria-label="Investment budget amount"
              className="font-mono-num w-full min-w-0 bg-transparent text-3xl font-bold text-white outline-none placeholder:text-slate-600 sm:text-4xl"
            />
            <span className="shrink-0 text-xs font-semibold text-slate-400 sm:text-sm">
              {mode === 'monthly' ? '/ month' : 'once'}
            </span>
          </div>

          {/* Quick-Tap Student Budget Pills */}
          <div className="mt-3.5">
            <p className="mb-2 text-[11px] font-medium text-slate-400">
              Tap a quick budget to test it instantly:
            </p>
            <div className="flex flex-wrap gap-2">
              {budgetPills.map((amount) => {
                const selected = budgetAmount === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setBudgetInput(String(amount))}
                    className={`font-mono-num min-h-[44px] min-w-[72px] flex-1 rounded-xl border px-2.5 text-sm font-bold whitespace-nowrap transition-all active:scale-[0.97] ${
                      selected
                        ? 'border-[#06B6D4] bg-[#06B6D4] text-[#070B14] shadow-[0_0_16px_rgba(6,182,212,0.3)]'
                        : 'border-[#1E2B45] bg-[#070B14] text-slate-200 hover:border-[#06B6D4]/50 hover:text-white'
                    }`}
                  >
                    {formatCalcCurrency(amount, currency)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Banners (Friendly error / info feedback) */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            {errorMsg}
          </span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setErrorMsg('')}
            className="text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-emerald-100">
          <span className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
            {noticeMsg}
          </span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setNoticeMsg('')}
            className="text-emerald-200 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* STEP 2: Instant Growth Preview (Live Updates) */}
      <section aria-labelledby="growth-preview-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
              Step 2 · Instant Growth Preview
            </p>
            <h3 id="growth-preview-heading" className="mt-0.5 text-base font-bold text-white sm:text-lg">
              See what your budget can grow into
            </h3>
          </div>
          <span className="font-mono-num text-xs font-semibold text-slate-300">
            In {years} {years === 1 ? 'Year' : 'Years'}
          </span>
        </div>

        {/* Time Horizon Quick Pills + Smooth Slider */}
        <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1424] p-3.5">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {TIME_HORIZON_PILLS.map((yr) => {
              const active = years === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setYears(yr)}
                  className={`min-h-[42px] rounded-xl border text-xs font-bold transition-all active:scale-[0.97] sm:text-sm ${
                    active
                      ? 'border-[#10B981] bg-[#10B981]/18 text-[#10B981] ring-1 ring-[#10B981]/40'
                      : 'border-[#1E2B45] bg-[#070B14] text-slate-300 hover:border-slate-500/50 hover:text-white'
                  }`}
                >
                  {yr} {yr === 1 ? 'Yr' : 'Yrs'}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="nx-horizon-slider" className="sr-only">
              Years to invest
            </label>
            <span className="text-[11px] font-medium text-slate-400">1 Yr</span>
            <input
              id="nx-horizon-slider"
              type="range"
              min="1"
              max="40"
              step="1"
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
              className="h-2.5 flex-1 cursor-pointer appearance-none rounded-lg bg-[#1E2B45] accent-[#10B981]"
            />
            <span className="text-[11px] font-medium text-slate-400">40 Yrs</span>
          </div>
        </div>

        {/* ONE Big Hero Result Card */}
        <div className="overflow-hidden rounded-2xl border border-[#10B981]/35 bg-gradient-to-br from-[#0D1424] via-[#0E1A22] to-[#0D1424] p-4 shadow-[0_0_32px_rgba(16,185,129,0.12)] sm:p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              <span>Estimated Total Value</span>
              {adjustForInflation && (
                <span className="rounded border border-[#06B6D4]/30 bg-[#06B6D4]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#06B6D4]">
                  Today&apos;s Money
                </span>
              )}
            </span>
            <p
              translate="no"
              data-no-translate="true"
              dir="ltr"
              className="notranslate font-mono-num max-w-full break-words text-[clamp(1.55rem,7.2vw,3rem)] font-extrabold leading-tight tracking-tight text-[#10B981]"
            >
              {formatCalcCurrency(displayTotalValue, currency)}
            </p>
            {adjustForInflation && (
              <p className="text-[11px] text-slate-400">
                Before inflation adjustment:{' '}
                <span
                  translate="no"
                  className="notranslate font-mono-num font-semibold text-slate-200"
                  dir="ltr"
                >
                  {formatCalcCurrency(result.projectedNominalValue, currency)}
                </span>
              </p>
            )}
          </div>

          {/* Proportional Visual Bar */}
          <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#070B14] ring-1 ring-[#1E2B45]">
            <div
              className="h-full bg-[#06B6D4] transition-all duration-300"
              style={{ width: `${putInPct}%` }}
            />
            <div
              className="h-full bg-[#10B981] transition-all duration-300"
              style={{ width: `${profitPct}%` }}
            />
          </div>

          {/* Cyan vs Emerald Breakdown — stacks cleanly on phones so large amounts never overflow */}
          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
            <div className="min-w-0 overflow-hidden rounded-xl border border-[#06B6D4]/25 bg-[#070B14]/80 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#06B6D4]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#06B6D4]" />
                <span className="min-w-0 break-words">Your Budget Put In</span>
              </p>
              <p
                translate="no"
                data-no-translate="true"
                dir="ltr"
                className="notranslate font-mono-num mt-1 max-w-full break-words text-[clamp(1.05rem,5vw,1.35rem)] font-bold leading-snug text-white"
              >
                {formatCalcCurrency(displayBudgetPutIn, currency)}
              </p>
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-[#10B981]/25 bg-[#070B14]/80 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#10B981]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                <span className="min-w-0 break-words">Estimated Profit</span>
              </p>
              <p
                translate="no"
                data-no-translate="true"
                dir="ltr"
                className="notranslate font-mono-num mt-1 max-w-full break-words text-[clamp(1.05rem,5vw,1.35rem)] font-bold leading-snug text-[#10B981]"
              >
                {displayProfit >= 0 ? '+' : ''}
                {formatCalcCurrency(displayProfit, currency)}
              </p>
            </div>
          </div>

          {/* Clean Simple Area Chart */}
          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-300">Growth Over Time</span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-[#06B6D4]" />
                  Money You Put In
                </span>
                <span className="flex items-center gap-1.5 text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  Total Value
                </span>
              </div>
            </div>
            <div className="h-[210px] w-full sm:h-[245px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="bfTotalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="bfPutInGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    stroke="var(--nx-text-muted)"
                    tick={{ fontSize: 11, fill: 'var(--nx-text-secondary)' }}
                    tickFormatter={(v) => (v === 0 ? 'Now' : `Y${v}`)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="var(--nx-text-muted)"
                    tick={{ fontSize: 11, fill: 'var(--nx-text-secondary)' }}
                    tickFormatter={(v) => formatCalcCurrency(Number(v), currency, true)}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <Tooltip content={<SimpleChartTooltip currency={currency} />} />
                  <Area
                    type="monotone"
                    dataKey="totalValue"
                    name="Total Value"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#bfTotalGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="moneyPutIn"
                    name="Money You Put In"
                    stroke="#06B6D4"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#bfPutInGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 3: Risk Style Presets (No Guessing Rates!) */}
      <section aria-labelledby="risk-style-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#06B6D4]">
              Step 3 · Pick Your Growth Style
            </p>
            <h3 id="risk-style-heading" className="mt-0.5 text-base font-bold text-white sm:text-lg">
              No guessing rates needed
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowCustomRate((v) => !v)}
            className="text-xs font-semibold text-[#06B6D4] underline-offset-4 hover:underline"
          >
            {showCustomRate ? 'Hide Custom %' : 'Custom %'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {RISK_STYLE_CARDS.map((card) => {
            const active = riskStyle === card.id;
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectRiskStyle(card.id, card.rate)}
                className={`flex min-h-[82px] flex-col justify-between rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                  active
                    ? 'border-[#10B981] bg-[#131D33] shadow-[0_0_20px_rgba(16,185,129,0.16)]'
                    : 'border-[#1E2B45] bg-[#0D1424] hover:border-slate-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-white">
                    {renderRiskIcon(card.icon, active)}
                    {card.title}
                  </span>
                  <span
                    className={`font-mono-num rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      active
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : 'bg-[#070B14] text-slate-300'
                    }`}
                  >
                    {card.rate}%/yr
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{card.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Inline Custom Rate Input (only shown when user taps "Custom %") */}
        {showCustomRate && (
          <div className="rounded-2xl border border-[#06B6D4]/30 bg-[#0D1424] p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="nx-custom-rate" className="font-semibold text-slate-200">
                Custom yearly growth rate (%)
              </label>
              <span className="font-mono-num font-bold text-[#06B6D4]">
                {annualReturnPct.toFixed(1)}% / year
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="20"
                step="0.5"
                aria-label="Custom yearly growth rate slider"
                value={Math.min(20, annualReturnPct)}
                onChange={(e) => handleCustomRateChange(e.target.value)}
                className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-[#1E2B45] accent-[#06B6D4]"
              />
              <input
                id="nx-custom-rate"
                type="number"
                min="0"
                max="30"
                step="0.1"
                value={annualReturnPct}
                onChange={(e) => handleCustomRateChange(e.target.value)}
                className="font-mono-num min-h-[40px] w-[78px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-2 text-center text-sm font-bold text-white outline-none focus:border-[#06B6D4]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Optional "Smart Extras" (Collapsed Accordion by default) */}
      <div className="overflow-hidden rounded-2xl border border-[#1E2B45] bg-[#0D1424]">
        <button
          type="button"
          id="more-options-toggle"
          aria-expanded={moreOpen}
          aria-controls="more-options-panel"
          onClick={() => setMoreOpen((v) => !v)}
          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#131D33]/70"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#131D33] text-[#06B6D4] ring-1 ring-[#1E2B45]">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-sm font-bold text-white">More Options</span>
              <span className="block text-[11px] text-slate-400">
                Starting amount, inflation view &amp; goal finder
              </span>
            </span>
          </span>
          {moreOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {moreOpen && (
          <div
            id="more-options-panel"
            role="region"
            aria-labelledby="more-options-toggle"
            className="space-y-4 border-t border-[#1E2B45] px-4 py-4"
          >
            {/* Starting Amount */}
            <div>
              <label
                htmlFor="nx-starting-amount"
                className="mb-1.5 block text-xs font-semibold text-slate-200"
              >
                Starting Amount (optional cash already saved)
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-[#1E2B45] bg-[#070B14] px-3 focus-within:border-[#06B6D4]">
                <span className="font-mono-num text-sm font-semibold text-[#06B6D4]">
                  {currencyMeta.symbol}
                </span>
                <input
                  id="nx-starting-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  disabled={mode === 'one-time'}
                  value={mode === 'one-time' ? '0' : startingAmountInput}
                  onChange={(e) => setStartingAmountInput(e.target.value)}
                  className="font-mono-num min-h-[42px] w-full bg-transparent text-sm font-semibold text-white outline-none disabled:opacity-50"
                />
              </div>
              {mode === 'one-time' && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Switch to &ldquo;Every Month&rdquo; to combine a starting lump sum with monthly deposits.
                </p>
              )}
            </div>

            {/* Inflation Toggle */}
            <div className="rounded-xl border border-[#1E2B45] bg-[#070B14] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="nx-inflation-toggle"
                    className="block text-xs font-semibold text-white"
                  >
                    Show in today&apos;s buying power
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Adjusts future value for rising prices ({inflationRatePct.toFixed(1)}%/yr).
                  </p>
                </div>
                <button
                  id="nx-inflation-toggle"
                  type="button"
                  role="switch"
                  aria-checked={adjustForInflation}
                  onClick={() => setAdjustForInflation((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    adjustForInflation ? 'bg-[#06B6D4]' : 'bg-[#1E2B45]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      adjustForInflation ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              {adjustForInflation && (
                <div className="mt-3 flex items-center gap-2 border-t border-[#1E2B45] pt-3 text-xs">
                  <label htmlFor="nx-inflation-rate" className="text-slate-400">
                    Estimated inflation %/yr:
                  </label>
                  <input
                    id="nx-inflation-rate"
                    type="number"
                    min="0"
                    max="25"
                    step="0.5"
                    value={inflationRatePct}
                    onChange={(e) =>
                      setInflationRatePct(Math.min(25, Math.max(0, parseNumeric(e.target.value, 0))))
                    }
                    className="font-mono-num min-h-[36px] w-[72px] rounded-lg border border-[#1E2B45] bg-[#0D1424] px-2 text-center font-semibold text-white outline-none focus:border-[#06B6D4]"
                  />
                </div>
              )}
            </div>

            {/* Reverse Mode: Goal Finder */}
            <div className="rounded-xl border border-[#10B981]/25 bg-[#131D33]/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#10B981]">
                <Target className="h-4 w-4" />
                I have a specific goal — tell me my needed monthly budget
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="nx-goal-amount"
                    className="mb-1 block text-[11px] font-medium text-slate-300"
                  >
                    Goal amount in {years} {years === 1 ? 'year' : 'years'} ({currencyMeta.symbol})
                  </label>
                  <div className="flex items-center gap-1.5 rounded-xl border border-[#1E2B45] bg-[#070B14] px-3 focus-within:border-[#10B981]">
                    <span className="font-mono-num text-sm text-[#10B981]">
                      {currencyMeta.symbol}
                    </span>
                    <input
                      id="nx-goal-amount"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      className="font-mono-num min-h-[42px] w-full bg-transparent text-sm font-bold text-white outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-[#1E2B45] bg-[#070B14] p-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Needed Monthly Budget
                    </p>
                    {reverseResult.alreadyCoveredByPrincipal ? (
                      <p className="mt-0.5 text-xs font-semibold text-[#10B981]">
                        Your starting cash already covers this goal!
                      </p>
                    ) : reverseResult.reachable ? (
                      <p
                        translate="no"
                        dir="ltr"
                        className="notranslate font-mono-num mt-0.5 break-words text-lg font-bold text-[#10B981] sm:text-xl"
                      >
                        {formatCalcCurrency(reverseResult.requiredMonthlyContribution, currency)}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">/mo</span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-rose-300">
                        Try picking a longer timeline or smaller goal.
                      </p>
                    )}
                  </div>

                  {reverseResult.reachable && !reverseResult.alreadyCoveredByPrincipal && (
                    <button
                      type="button"
                      onClick={handleUseReverseBudget}
                      className="mt-2.5 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#070B14] transition-opacity hover:opacity-90"
                    >
                      Use This Monthly Budget
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Save My Budget Plan CTA & Saved Plans List */}
      <div className="space-y-3">
        {!showSaveDrawer ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => setShowSaveDrawer(true)}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#06B6D4] px-5 text-sm font-extrabold text-[#070B14] shadow-[0_8px_24px_rgba(6,182,212,0.28)] transition-all hover:opacity-95 active:scale-[0.99]"
            >
              <Save className="h-4 w-4" />
              Save My Budget Plan
            </button>

            <button
              type="button"
              onClick={() => setShowSavedList((v) => !v)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#1E2B45] bg-[#0D1424] px-4 text-xs font-bold text-slate-200 transition-colors hover:border-[#06B6D4]/50 hover:text-white"
            >
              <Bookmark className="h-4 w-4 text-[#06B6D4]" />
              Saved Plans ({savedPlans.length})
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSavePlan}
            className="space-y-2.5 rounded-2xl border border-[#06B6D4]/40 bg-[#0D1424] p-3.5"
          >
            <label htmlFor="nx-plan-name" className="block text-xs font-bold text-white">
              Give your budget plan a quick name
            </label>
            <input
              id="nx-plan-name"
              type="text"
              maxLength={120}
              value={planNameInput}
              onChange={(e) => setPlanNameInput(e.target.value)}
              placeholder={suggestedPlanName}
              className="min-h-[44px] w-full rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm font-medium text-white placeholder:text-slate-500 outline-none focus:border-[#06B6D4]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saveBusy}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#06B6D4] px-4 text-xs font-extrabold text-[#070B14] disabled:opacity-60"
              >
                {saveBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Save Plan
              </button>
              <button
                type="button"
                onClick={() => setShowSaveDrawer(false)}
                className="min-h-[42px] rounded-xl border border-[#1E2B45] px-4 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Saved Plans Drawer */}
        {showSavedList && (
          <div className="space-y-2.5 rounded-2xl border border-[#1E2B45] bg-[#0D1424] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                {storageMode === 'firestore' ? (
                  <Cloud className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <HardDrive className="h-3.5 w-3.5 text-[#06B6D4]" />
                )}
                {storageMode === 'firestore' ? 'Synced to your account' : 'Saved on this device'}
              </span>
              {!userId && onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="text-[11px] font-semibold text-[#06B6D4] hover:underline"
                >
                  Sign in to sync
                </button>
              )}
            </div>

            {plansLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#06B6D4]" />
                Loading your plans...
              </div>
            ) : savedPlans.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#1E2B45] bg-[#070B14] px-3 py-5 text-center text-xs text-slate-400">
                No saved budget plans yet. Tap <strong className="text-white">Save My Budget Plan</strong> above to keep your favorite scenario.
              </p>
            ) : (
              <div className="divide-y divide-[#1E2B45] rounded-xl border border-[#1E2B45] bg-[#070B14]">
                {savedPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{plan.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {plan.timeHorizonYears} yrs · Est. value:{' '}
                        <span className="font-mono-num font-semibold text-[#10B981]">
                          {formatCalcCurrency(plan.projectedNominal, plan.currency)}
                        </span>{' '}
                        <span className="text-slate-500">
                          · {plan.source === 'firestore' ? 'Cloud' : 'Local'}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadPlan(plan)}
                        className="min-h-[34px] rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/10 px-3 text-[11px] font-bold text-[#06B6D4] hover:bg-[#06B6D4]/20"
                      >
                        Load
                      </button>
                      {confirmDeleteId === plan.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === plan.id}
                            onClick={() => handleDeletePlan(plan)}
                            className="min-h-[34px] rounded-lg bg-rose-500 px-2.5 text-[11px] font-bold text-white"
                          >
                            {deletingId === plan.id ? '...' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] rounded-lg border border-[#1E2B45] px-2 text-[11px] text-slate-300"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete plan ${plan.name}`}
                          onClick={() => setConfirmDeleteId(plan.id)}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#1E2B45] text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Small Friendly Footer Disclaimer */}
      <p className="pt-1 text-center text-[11px] text-slate-500">
        Educational estimate only, not financial advice. Currency switching changes display format only.
      </p>
    </div>
  );
};
