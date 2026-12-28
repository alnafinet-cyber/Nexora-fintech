import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bookmark,
  Briefcase,
  Check,
  Clock,
  GraduationCap,
  History,
  Laptop,
  Minus,
  PieChart as PieChartIcon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { getCurrencyByCode } from '../data/countries';
import {
  CATEGORY_COLOR_PALETTE,
  type CalcPeriod,
  type CalcPersonaId,
  type ExpenseCategoryItem,
  type IncomeFieldItem,
  PERSONA_CONFIGS,
  buildDefaultPersonaState,
  getNextAvailableColor,
  getPeriodDays,
  getPeriodLabel,
  getPersonaConfig,
} from '../data/calculatorPersonas';
import { apiRequest } from '../lib/api';
import {
  computeCompoundInterest,
  computeLoan,
  computeSavingsProjection,
  formatCompactNumber,
  formatMoney,
  roundMoney,
} from '../lib/money';
import { SEO_ROUTES, applyDocumentSeo } from '../lib/seo';
import { CalculatorRecord, CalculatorType } from '../types';
import { ExpenseDonutChart } from './calculator/ExpenseDonutChart';
import { CalculateLiveMotion } from './motion/OptionMotionVisuals';
import { MoneyCalculatedEmblem, SavingsEmblem } from './icons/OptionEmblems';
import { useLanguage } from '../i18n';

interface CalculatePillarProps {
  defaultCurrency: string;
  history: CalculatorRecord[];
  onHistoryChange: (records: CalculatorRecord[]) => void;
  onOpenProfile: () => void;
}

type PrimaryView = 'planner' | 'tools';
type ClassicToolId = Exclude<CalculatorType, 'income-expense'>;

const CLASSIC_TOOL_TABS: Array<{ id: ClassicToolId; labelKey: string }> = [
  { id: 'budget', labelKey: 'calculate.budget' },
  { id: 'savings', labelKey: 'calculate.savings' },
  { id: 'compound-interest', labelKey: 'calculate.compoundInterest' },
  { id: 'loan', labelKey: 'calculate.loan' },
  { id: 'net-worth', labelKey: 'calculate.netWorth' },
];

const PERIOD_OPTIONS: Array<{ id: CalcPeriod; label: string }> = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'daily', label: 'Daily' },
];

const TIP_PRESETS = [0, 5, 10, 15];

const PERSONA_STORAGE_KEY = 'nexora_calc_v2_persona';

function getStateStorageKey(currency: string, personaId: CalcPersonaId): string {
  return `nexora_calc_v2_${currency.toUpperCase()}_${personaId}`;
}

interface StoredPlannerState {
  incomes: IncomeFieldItem[];
  categories: ExpenseCategoryItem[];
  period: CalcPeriod;
}

function readStoredPersona(): CalcPersonaId {
  try {
    const raw = window.localStorage.getItem(PERSONA_STORAGE_KEY);
    if (raw === 'student' || raw === 'part-time' || raw === 'job-holder' || raw === 'professional') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'student';
}

function readStoredPlannerState(currency: string, personaId: CalcPersonaId): StoredPlannerState {
  const defaults = buildDefaultPersonaState(personaId, currency);
  try {
    const raw = window.localStorage.getItem(getStateStorageKey(currency, personaId));
    if (!raw) {
      return { ...defaults, period: 'monthly' };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPlannerState>;
    const validIncomes = Array.isArray(parsed.incomes)
      ? parsed.incomes
          .filter((i): i is IncomeFieldItem => Boolean(i && typeof i.id === 'string' && typeof i.label === 'string'))
          .map((i) => ({
            id: i.id,
            label: i.label,
            amount: Number.isFinite(Number(i.amount)) && Number(i.amount) >= 0 ? Number(i.amount) : 0,
          }))
      : defaults.incomes;
    const validCategories = Array.isArray(parsed.categories)
      ? parsed.categories
          .filter((c): c is ExpenseCategoryItem => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string'))
          .map((c, idx) => ({
            id: c.id,
            name: c.name,
            amount: Number.isFinite(Number(c.amount)) && Number(c.amount) >= 0 ? Number(c.amount) : 0,
            color:
              typeof c.color === 'string' && c.color.startsWith('#')
                ? c.color
                : CATEGORY_COLOR_PALETTE[idx % CATEGORY_COLOR_PALETTE.length],
            isCustom: Boolean(c.isCustom),
          }))
      : defaults.categories;
    const validPeriod: CalcPeriod =
      parsed.period === 'weekly' || parsed.period === 'daily' || parsed.period === 'monthly'
        ? parsed.period
        : 'monthly';

    return {
      incomes: validIncomes.length > 0 ? validIncomes : defaults.incomes,
      categories: validCategories.length > 0 ? validCategories : defaults.categories,
      period: validPeriod,
    };
  } catch {
    return { ...defaults, period: 'monthly' };
  }
}

function writeStoredPlannerState(
  currency: string,
  personaId: CalcPersonaId,
  state: StoredPlannerState
): void {
  try {
    window.localStorage.setItem(getStateStorageKey(currency, personaId), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

const parseNonNeg = (val: string): number => {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function getPersonaIcon(id: CalcPersonaId) {
  switch (id) {
    case 'student':
      return GraduationCap;
    case 'part-time':
      return Clock;
    case 'job-holder':
      return Briefcase;
    case 'professional':
      return Laptop;
  }
}

function getPercentTintColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

interface NumFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  step?: string;
  max?: number;
}

const NumField: React.FC<NumFieldProps> = ({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  step = 'any',
  max,
}) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
      {label}
    </label>
    <div className="relative flex items-center">
      {prefix && (
        <span className="pointer-events-none absolute start-3 text-xs font-medium text-[var(--nx-text-muted)]">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="number"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        dir="ltr"
        className={`font-mono-num bidi-isolate min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] py-2 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)] ${
          prefix ? 'ps-11' : 'ps-3'
        } ${suffix ? 'pe-12' : 'pe-3'}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute end-3 text-xs font-medium text-[var(--nx-text-muted)]">
          {suffix}
        </span>
      )}
    </div>
  </div>
);

export const CalculatePillar: React.FC<CalculatePillarProps> = ({
  defaultCurrency,
  history,
  onHistoryChange,
  onOpenProfile,
}) => {
  const { t, locale, formatDateTime } = useLanguage();
  const currency = defaultCurrency || 'USD';
  const currencyInfo = getCurrencyByCode(currency);

  const [view, setView] = useState<PrimaryView>('planner');
  const [activeTool, setActiveTool] = useState<ClassicToolId>('budget');
  const [showHistory, setShowHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveTone, setSaveTone] = useState<'ok' | 'err'>('ok');

  // --- Persona-based Student & Professional Expense Planner state ---
  const [personaId, setPersonaId] = useState<CalcPersonaId>(() => readStoredPersona());
  const initialPlanner = useMemo(
    () => readStoredPlannerState(currency, readStoredPersona()),
    // Only compute initial state on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [period, setPeriod] = useState<CalcPeriod>(initialPlanner.period);
  const [incomes, setIncomes] = useState<IncomeFieldItem[]>(initialPlanner.incomes);
  const [categories, setCategories] = useState<ExpenseCategoryItem[]>(initialPlanner.categories);

  // Add new income source inline
  const [showAddIncome, setShowAddIncome] = useState(false);
  const [newIncomeLabel, setNewIncomeLabel] = useState('');
  const [newIncomeAmount, setNewIncomeAmount] = useState('');

  // Add new expense category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatAmount, setNewCatAmount] = useState('');
  const [newCatColor, setNewCatColor] = useState<string>(() =>
    getNextAvailableColor(initialPlanner.categories.map((c) => c.color))
  );
  const [newCatError, setNewCatError] = useState('');
  const [focusCatId, setFocusCatId] = useState<string | null>(null);
  const amountInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Easy Bill Splitter (for students/roommates/friends)
  const [billTotal, setBillTotal] = useState('120');
  const [billPeople, setBillPeople] = useState(4);
  const [billTipPct, setBillTipPct] = useState(0);

  // Track which currency::persona key the current in-memory state matches
  const [stateKey, setStateKey] = useState(`${currency}::${personaId}`);

  useEffect(() => {
    applyDocumentSeo(SEO_ROUTES.calculate);
  }, []);

  // Load saved state whenever user switches currency or persona
  useEffect(() => {
    const nextKey = `${currency}::${personaId}`;
    if (stateKey === nextKey) return;
    const loaded = readStoredPlannerState(currency, personaId);
    setIncomes(loaded.incomes);
    setCategories(loaded.categories);
    setPeriod(loaded.period);
    setNewCatColor(getNextAvailableColor(loaded.categories.map((c) => c.color)));
    setNewCatError('');
    setSaveMessage('');
    setStateKey(nextKey);
  }, [currency, personaId, stateKey]);

  // Persist active persona choice
  useEffect(() => {
    try {
      window.localStorage.setItem(PERSONA_STORAGE_KEY, personaId);
    } catch {
      // ignore storage errors
    }
  }, [personaId]);

  // Persist planner inputs automatically (only when in-memory state matches active key)
  useEffect(() => {
    const currentKey = `${currency}::${personaId}`;
    if (stateKey !== currentKey) return;
    writeStoredPlannerState(currency, personaId, { incomes, categories, period });
  }, [currency, personaId, stateKey, incomes, categories, period]);

  // Focus newly quick-added expense row amount input
  useEffect(() => {
    if (!focusCatId) return;
    const el = amountInputRefs.current[focusCatId];
    if (el) {
      el.focus();
      el.select();
    }
    setFocusCatId(null);
  }, [focusCatId, categories]);

  // --- Classic 5 preserved calculators state ---
  const [bTotal, setBTotal] = useState('3000');
  const [bNeeds, setBNeeds] = useState('1500');
  const [bWants, setBWants] = useState('750');
  const [bSavings, setBSavings] = useState('500');
  const [bDebt, setBDebt] = useState('250');

  const [sInitial, setSInitial] = useState('2500');
  const [sMonthly, setSMonthly] = useState('450');
  const [sTarget, setSTarget] = useState('15000');

  const [cInitial, setCInitial] = useState('5000');
  const [cMonthly, setCMonthly] = useState('300');
  const [cRate, setCRate] = useState('7');
  const [cYears, setCYears] = useState('15');
  const [cFreq, setCFreq] = useState<1 | 4 | 12 | 365>(12);

  const [lAmount, setLAmount] = useState('25000');
  const [lRate, setLRate] = useState('6.5');
  const [lYears, setLYears] = useState('5');

  const [nwCash, setNwCash] = useState('4500');
  const [nwBank, setNwBank] = useState('12000');
  const [nwInvestments, setNwInvestments] = useState('18500');
  const [nwProperty, setNwProperty] = useState('140000');
  const [nwOtherAssets, setNwOtherAssets] = useState('3000');
  const [nwLoans, setNwLoans] = useState('92000');
  const [nwDebts, setNwDebts] = useState('3800');
  const [nwOtherLiab, setNwOtherLiab] = useState('1200');

  // --- Computed Planner Metrics ---
  const personaCfg = useMemo(() => getPersonaConfig(personaId), [personaId]);
  const periodDays = getPeriodDays(period);
  const periodLabel = getPeriodLabel(period);

  const plannerSummary = useMemo(() => {
    const totalIncome = roundMoney(
      incomes.reduce((acc, item) => acc + (Number.isFinite(item.amount) ? item.amount : 0), 0)
    );
    const totalExpenses = roundMoney(
      categories.reduce((acc, item) => acc + (Number.isFinite(item.amount) ? item.amount : 0), 0)
    );
    const remaining = roundMoney(totalIncome - totalExpenses);
    const dailySafeSpend = remaining > 0 ? roundMoney(remaining / periodDays) : 0;
    const savingsRatePct =
      totalIncome > 0 ? Math.round((remaining / totalIncome) * 1000) / 10 : 0;

    const topCategory = categories
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount)[0] || null;
    const topCategoryPct =
      topCategory && totalExpenses > 0
        ? Math.round((topCategory.amount / totalExpenses) * 1000) / 10
        : 0;

    return {
      totalIncome,
      totalExpenses,
      remaining,
      dailySafeSpend,
      savingsRatePct,
      topCategory,
      topCategoryPct,
      isOverBudget: remaining < 0,
    };
  }, [incomes, categories, periodDays]);

  const availableQuickAdds = useMemo(() => {
    const existingNames = new Set(categories.map((c) => c.name.trim().toLowerCase()));
    return personaCfg.quickAdds.filter(
      (preset) => !existingNames.has(preset.name.trim().toLowerCase())
    );
  }, [personaCfg, categories]);

  const billSplitResult = useMemo(() => {
    const base = parseNonNeg(billTotal);
    const tipAmount = roundMoney((base * billTipPct) / 100);
    const grandTotal = roundMoney(base + tipAmount);
    const safePeople = Math.max(2, billPeople);
    const perPerson = roundMoney(grandTotal / safePeople);
    return { base, tipAmount, grandTotal, perPerson };
  }, [billTotal, billPeople, billTipPct]);

  // --- Planner Handlers ---
  const handleUpdateIncomeAmount = (id: string, raw: string) => {
    const nextVal = parseNonNeg(raw);
    setIncomes((prev) => prev.map((item) => (item.id === id ? { ...item, amount: nextVal } : item)));
  };

  const handleUpdateIncomeLabel = (id: string, label: string) => {
    setIncomes((prev) => prev.map((item) => (item.id === id ? { ...item, label } : item)));
  };

  const handleRemoveIncome = (id: string) => {
    setIncomes((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newIncomeLabel.trim();
    if (!label) return;
    const id = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setIncomes((prev) => [...prev, { id, label, amount: parseNonNeg(newIncomeAmount) }]);
    setNewIncomeLabel('');
    setNewIncomeAmount('');
    setShowAddIncome(false);
  };

  const handleUpdateCategoryAmount = (id: string, raw: string) => {
    const nextVal = parseNonNeg(raw);
    setCategories((prev) =>
      prev.map((cat) => (cat.id === id ? { ...cat, amount: nextVal } : cat))
    );
  };

  const handleUpdateCategoryName = (id: string, name: string) => {
    setCategories((prev) => prev.map((cat) => (cat.id === id ? { ...cat, name } : cat)));
  };

  const handleCycleCategoryColor = (id: string) => {
    setCategories((prev) =>
      prev.map((cat) => {
        if (cat.id !== id) return cat;
        const currentIdx = CATEGORY_COLOR_PALETTE.findIndex(
          (hex) => hex.toUpperCase() === cat.color.toUpperCase()
        );
        const nextHex = CATEGORY_COLOR_PALETTE[(currentIdx + 1) % CATEGORY_COLOR_PALETTE.length];
        return { ...cat, color: nextHex };
      })
    );
  };

  const handleRemoveCategory = (id: string) => {
    setCategories((prev) => (prev.length > 1 ? prev.filter((cat) => cat.id !== id) : prev));
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setNewCatError('Please enter a category name (e.g. Coaching, Books, Coffee).');
      return;
    }
    const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextItem: ExpenseCategoryItem = {
      id,
      name: trimmed,
      amount: parseNonNeg(newCatAmount),
      color: newCatColor,
      isCustom: true,
    };
    setCategories((prev) => {
      const updated = [...prev, nextItem];
      setNewCatColor(getNextAvailableColor(updated.map((c) => c.color)));
      return updated;
    });
    setNewCatName('');
    setNewCatAmount('');
    setNewCatError('');
  };

  const handleQuickAddPreset = (name: string, color: string) => {
    const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setCategories((prev) => {
      const updated = [...prev, { id, name, amount: 0, color, isCustom: true }];
      setNewCatColor(getNextAvailableColor(updated.map((c) => c.color)));
      return updated;
    });
    setFocusCatId(id);
  };

  const handleResetPlanner = () => {
    const defaults = buildDefaultPersonaState(personaId, currency);
    setIncomes(defaults.incomes);
    setCategories(defaults.categories);
    setNewCatColor(getNextAvailableColor(defaults.categories.map((c) => c.color)));
    setNewCatError('');
    setSaveTone('ok');
    setSaveMessage(`Reset to default ${personaCfg.label.toLowerCase()} template.`);
  };

  const handleSavePlanner = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      const title = `${personaCfg.label} Expense Plan (${periodLabel})`;
      const inputs = {
        personaId,
        period,
        incomes,
        categories,
      };
      const summary: Record<string, string | number> = {
        'Total Income': formatMoney(plannerSummary.totalIncome, currency),
        'Total Expenses': formatMoney(plannerSummary.totalExpenses, currency),
        'Money Left': formatMoney(plannerSummary.remaining, currency),
        'Savings Rate': `${plannerSummary.savingsRatePct}%`,
      };
      const res = await apiRequest<{ record: CalculatorRecord }>('/api/calculators/history', {
        method: 'POST',
        body: JSON.stringify({
          calculatorType: 'income-expense',
          title,
          currencyCode: currency,
          inputs,
          summary,
        }),
      });
      onHistoryChange([res.record, ...history]);
      setSaveTone('ok');
      setSaveMessage(t('ui.calc.savedNotice'));
    } catch (err) {
      setSaveTone('err');
      setSaveMessage(err instanceof Error ? err.message : t('ui.calc.saveError'));
    } finally {
      setSaving(false);
    }
  };

  // --- Classic 5 Tool Computations ---
  const budgetResult = useMemo(() => {
    const limit = roundMoney(parseNonNeg(bTotal));
    const items = [
      { name: t('ui.calc.essentials'), value: roundMoney(parseNonNeg(bNeeds)) },
      { name: t('ui.calc.lifestyleShort'), value: roundMoney(parseNonNeg(bWants)) },
      { name: t('calculate.savings'), value: roundMoney(parseNonNeg(bSavings)) },
      { name: t('ui.calc.debtPayoff'), value: roundMoney(parseNonNeg(bDebt)) },
    ];
    const allocated = roundMoney(items.reduce((s, i) => s + i.value, 0));
    const remaining = roundMoney(limit - allocated);
    return { limit, allocated, remaining, overspent: remaining < 0, items };
  }, [bTotal, bNeeds, bWants, bSavings, bDebt, t]);

  const savingsResult = useMemo(
    () =>
      computeSavingsProjection({
        initialSavings: parseNonNeg(sInitial),
        monthlyContribution: parseNonNeg(sMonthly),
        targetAmount: parseNonNeg(sTarget),
      }),
    [sInitial, sMonthly, sTarget]
  );

  const compoundResult = useMemo(
    () =>
      computeCompoundInterest({
        initialPrincipal: parseNonNeg(cInitial),
        monthlyContribution: parseNonNeg(cMonthly),
        annualRatePct: Math.min(100, parseNonNeg(cRate)),
        years: Math.max(1, Math.min(60, parseNonNeg(cYears) || 1)),
        compoundsPerYear: cFreq,
      }),
    [cInitial, cMonthly, cRate, cYears, cFreq]
  );

  const loanResult = useMemo(
    () =>
      computeLoan({
        principal: parseNonNeg(lAmount),
        annualRatePct: Math.min(100, parseNonNeg(lRate)),
        years: Math.max(0.5, Math.min(50, parseNonNeg(lYears) || 1)),
      }),
    [lAmount, lRate, lYears]
  );

  const netWorthResult = useMemo(() => {
    const assets = roundMoney(
      parseNonNeg(nwCash) +
        parseNonNeg(nwBank) +
        parseNonNeg(nwInvestments) +
        parseNonNeg(nwProperty) +
        parseNonNeg(nwOtherAssets)
    );
    const liabilities = roundMoney(
      parseNonNeg(nwLoans) + parseNonNeg(nwDebts) + parseNonNeg(nwOtherLiab)
    );
    return {
      assets,
      liabilities,
      netWorth: roundMoney(assets - liabilities),
    };
  }, [nwCash, nwBank, nwInvestments, nwProperty, nwOtherAssets, nwLoans, nwDebts, nwOtherLiab]);

  const handleResetTool = () => {
    setSaveMessage('');
    if (activeTool === 'budget') {
      setBTotal('0'); setBNeeds('0'); setBWants('0'); setBSavings('0'); setBDebt('0');
    } else if (activeTool === 'savings') {
      setSInitial('0'); setSMonthly('0'); setSTarget('0');
    } else if (activeTool === 'compound-interest') {
      setCInitial('0'); setCMonthly('0'); setCRate('0'); setCYears('10'); setCFreq(12);
    } else if (activeTool === 'loan') {
      setLAmount('0'); setLRate('0'); setLYears('5');
    } else {
      setNwCash('0'); setNwBank('0'); setNwInvestments('0'); setNwProperty('0');
      setNwOtherAssets('0'); setNwLoans('0'); setNwDebts('0'); setNwOtherLiab('0');
    }
  };

  const handleSaveTool = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      let title = '';
      let summary: Record<string, string | number> = {};
      let inputs: Record<string, unknown> = {};

      if (activeTool === 'budget') {
        title = 'Monthly Budget Plan';
        inputs = { bTotal, bNeeds, bWants, bSavings, bDebt };
        summary = {
          Budget: formatMoney(budgetResult.limit, currency),
          Allocated: formatMoney(budgetResult.allocated, currency),
          Remaining: formatMoney(budgetResult.remaining, currency),
        };
      } else if (activeTool === 'savings') {
        title = 'Savings Goal Plan';
        inputs = { sInitial, sMonthly, sTarget };
        summary = {
          Target: formatMoney(parseNonNeg(sTarget), currency),
          Progress: `${savingsResult.progressPct}%`,
          'Est. Completion': savingsResult.estimatedDate || 'Needs contribution',
        };
      } else if (activeTool === 'compound-interest') {
        title = `Compound Interest (${cYears} yrs)`;
        inputs = { cInitial, cMonthly, cRate, cYears, cFreq };
        summary = {
          'Future Value': formatMoney(compoundResult.futureValue, currency),
          Principal: formatMoney(compoundResult.totalPrincipal, currency),
          Interest: formatMoney(compoundResult.totalInterest, currency),
        };
      } else if (activeTool === 'loan') {
        title = `Loan Repayment (${lYears} yrs)`;
        inputs = { lAmount, lRate, lYears };
        summary = {
          'Monthly Payment': formatMoney(loanResult.monthlyPayment, currency),
          'Total Interest': formatMoney(loanResult.totalInterest, currency),
          'Total Repayment': formatMoney(loanResult.totalRepayment, currency),
        };
      } else {
        title = 'Net Worth Snapshot';
        inputs = { nwCash, nwBank, nwInvestments, nwProperty, nwOtherAssets, nwLoans, nwDebts, nwOtherLiab };
        summary = {
          Assets: formatMoney(netWorthResult.assets, currency),
          Liabilities: formatMoney(netWorthResult.liabilities, currency),
          'Net Worth': formatMoney(netWorthResult.netWorth, currency),
        };
      }

      const res = await apiRequest<{ record: CalculatorRecord }>('/api/calculators/history', {
        method: 'POST',
        body: JSON.stringify({
          calculatorType: activeTool,
          title,
          currencyCode: currency,
          inputs,
          summary,
        }),
      });
      onHistoryChange([res.record, ...history]);
      setSaveTone('ok');
      setSaveMessage(t('ui.calc.savedNotice'));
    } catch (err) {
      setSaveTone('err');
      setSaveMessage(err instanceof Error ? err.message : t('ui.calc.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await apiRequest(`/api/calculators/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onHistoryChange(history.filter((r) => r.id !== id));
    } catch {
      // ignore silently
    }
  };

  const tooltipStyle = {
    backgroundColor: 'var(--nx-card)',
    border: '1px solid var(--nx-border)',
    borderRadius: '8px',
    color: 'var(--nx-text)',
    fontSize: '12px',
  };

  const fmt = (amount: number) => formatMoney(amount, currency, 2, locale);
  const fmtShort = useCallback(
    (amount: number) => formatMoney(amount, currency, Math.abs(amount) >= 1000 ? 0 : 2, locale),
    [currency, locale]
  );
  const fmtCompact = (v: number) => formatCompactNumber(v, locale);
  const activeToolLabel = t(
    CLASSIC_TOOL_TABS.find((tab) => tab.id === activeTool)?.labelKey || 'calculate.budget'
  );

  // Student-friendly savings feedback copy
  const healthMessage = useMemo(() => {
    if (plannerSummary.totalIncome <= 0) {
      return {
        tone: 'muted' as const,
        headline: 'Enter your income to see your savings health',
        detail: 'Add pocket money, scholarship, part-time wages, or salary in Step 1.',
      };
    }
    if (plannerSummary.isOverBudget) {
      return {
        tone: 'error' as const,
        headline: `Spending exceeds income by ${fmtShort(Math.abs(plannerSummary.remaining))}`,
        detail: plannerSummary.topCategory
          ? `Your largest slice is ${plannerSummary.topCategory.name} (${plannerSummary.topCategoryPct.toFixed(1)}%). Trim a little there first.`
          : 'Try lowering one or two optional categories to balance your budget.',
      };
    }
    if (plannerSummary.savingsRatePct >= personaCfg.recommendedSavingsPct) {
      return {
        tone: 'emerald' as const,
        headline: `Great habit! Saving ${plannerSummary.savingsRatePct.toFixed(1)}% of your money`,
        detail: `Above the ${personaCfg.recommendedSavingsPct}% target for a ${personaCfg.label.toLowerCase()}. Keep going!`,
      };
    }
    return {
      tone: 'warning' as const,
      headline: `Saving ${plannerSummary.savingsRatePct.toFixed(1)}% — aim for ${personaCfg.recommendedSavingsPct}%`,
      detail: `Setting aside ${fmtShort(
        Math.max(0, (plannerSummary.totalIncome * personaCfg.recommendedSavingsPct) / 100 - plannerSummary.remaining)
      )} more helps build a strong safety cushion.`,
    };
  }, [plannerSummary, personaCfg, fmtShort]);

  const savingsProgressWidth = Math.max(
    0,
    Math.min(100, (plannerSummary.savingsRatePct / Math.max(1, personaCfg.recommendedSavingsPct)) * 100)
  );

  return (
    <section aria-labelledby="calculate-page-heading" className="relative isolate space-y-5">
      {/* Unified living ambient aura behind entire Calculate option */}
      <div
        aria-hidden="true"
        className="nx-page-glow-drift pointer-events-none fixed inset-x-0 top-12 -z-10 h-[360px] bg-[radial-gradient(ellipse_60%_70%_at_70%_20%,rgba(16,185,129,0.12),rgba(6,182,212,0.06)_50%,transparent_80%)]"
      />
      {/* Classic, Friendly Top Header with live Calculation Engine visual */}
      <div className="relative overflow-hidden rounded-2xl border border-[#1E4439] bg-[linear-gradient(155deg,#071314_0%,#070B14_65%,#08141A_100%)] p-5 text-white sm:p-6">
        <div className="grid items-center gap-5 lg:grid-cols-[1.25fr_0.95fr]">
          <div className="min-w-0 space-y-3">
            <div>
              <div className="flex items-center gap-2.5">
                <MoneyCalculatedEmblem badge animated size={36} />
                <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-[#34E89E]">
                  <span className="font-semibold text-white">Money Calculated</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>Student &amp; Personal Planner</span>
                </div>
              </div>
              <h1
                id="calculate-page-heading"
                className="mt-2.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Money &amp; Expense Calculator
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#A6BAB5] sm:text-sm">
                Built for students, part-time workers, job holders, and professionals. Add custom categories and see every dollar clearly in your Donut Chart.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0B171D] px-3 py-2 text-xs text-[#A6BAB5]">
                <span className="font-semibold text-white">
                  {currencyInfo.code} ({currencyInfo.symbol})
                </span>
                <span aria-hidden="true" className="text-white/20">|</span>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="font-semibold text-[#34E89E] hover:underline"
                >
                  Change
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  showHistory
                    ? 'border-[#34E89E] bg-[#34E89E]/15 text-[#34E89E]'
                    : 'border-white/[0.12] bg-[#0B171D] text-white hover:border-[#34E89E]'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                History ({history.length})
              </button>
            </div>
          </div>

          <CalculateLiveMotion variant="stage" className="mx-auto w-full max-w-[460px] lg:mx-0 lg:justify-self-end" />
        </div>
      </div>

      {/* Primary View Switcher: Expense Planner vs More Calculators */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setView('planner');
              setSaveMessage('');
            }}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:flex-none ${
              view === 'planner'
                ? 'bg-[var(--nx-card)] text-[var(--nx-text)] shadow-sm ring-1 ring-[var(--nx-border)]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
            }`}
          >
            <PieChartIcon className="h-3.5 w-3.5 text-[var(--nx-emerald)]" />
            Expense Planner
          </button>
          <button
            type="button"
            onClick={() => {
              setView('tools');
              setSaveMessage('');
            }}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:flex-none ${
              view === 'tools'
                ? 'bg-[var(--nx-card)] text-[var(--nx-text)] shadow-sm ring-1 ring-[var(--nx-border)]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--nx-emerald)]" />
            More Calculators (5)
          </button>
        </div>

        {view === 'planner' && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-1 sm:justify-start">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:flex-none ${
                  period === opt.id
                    ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                    : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* =====================================================================
          VIEW 1: STUDENT & PERSONAL EXPENSE PLANNER (DEFAULT)
          ===================================================================== */}
      {view === 'planner' && (
        <div className="space-y-5">
          {/* Profile Selector: Student | Part-Time Job | Job Holder | Professional */}
          <div>
            <p className="mb-2.5 text-xs font-semibold text-[var(--nx-text-secondary)]">
              Choose your profile to load matching categories:
            </p>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {PERSONA_CONFIGS.map((p) => {
                const Icon = getPersonaIcon(p.id);
                const selected = p.id === personaId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPersonaId(p.id)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-[var(--nx-emerald)] bg-[var(--nx-card)] shadow-sm ring-1 ring-[var(--nx-emerald)]/35'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]/70 hover:border-[var(--nx-text-muted)] hover:bg-[var(--nx-card)]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                          selected
                            ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                            : 'bg-[var(--nx-card)] text-[var(--nx-text-secondary)] border border-[var(--nx-border-subtle)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      {selected && (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--nx-emerald)]/15 text-[var(--nx-emerald)]">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <span className="mt-2.5 text-sm font-bold text-[var(--nx-text)]">
                      {p.label}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--nx-text-muted)]">
                      {p.tagline}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Instant KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              label={`${periodLabel} Income`}
              value={fmtShort(plannerSummary.totalIncome)}
              hint={`${incomes.length} income ${incomes.length === 1 ? 'source' : 'sources'}`}
              tone="emerald"
            />
            <SummaryCard
              label={`${periodLabel} Expenses`}
              value={fmtShort(plannerSummary.totalExpenses)}
              hint={`${categories.length} categories`}
              tone="default"
            />
            <SummaryCard
              label={plannerSummary.isOverBudget ? 'Over Budget' : 'Money Left'}
              value={fmtShort(Math.abs(plannerSummary.remaining))}
              hint={
                plannerSummary.isOverBudget
                  ? 'Expenses exceed income'
                  : `${plannerSummary.savingsRatePct.toFixed(1)}% saved`
              }
              tone={plannerSummary.isOverBudget ? 'error' : 'emerald'}
            />
            <SummaryCard
              label="Daily Safe Spend"
              value={fmtShort(plannerSummary.dailySafeSpend)}
              hint={
                plannerSummary.dailySafeSpend > 0
                  ? `Safe per day (${periodDays}d)`
                  : 'Adjust budget to free cash'
              }
              tone={plannerSummary.dailySafeSpend > 0 ? 'accent' : 'warning'}
            />
          </div>

          {/* Main 2-Column Workspace */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: Easy Step-by-Step Inputs */}
            <div className="space-y-5 lg:col-span-6">
              {/* STEP 1: Money In (Income) */}
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[var(--nx-border-subtle)]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--nx-emerald)]">
                      Step 1 · Money In
                    </p>
                    <h2 className="text-base font-bold text-[var(--nx-text)]">
                      Your {periodLabel} Income
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddIncome((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 py-1.5 text-xs font-semibold text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--nx-emerald)]" />
                    Add Income
                  </button>
                </div>

                <div className="mt-4 space-y-2.5">
                  {incomes.map((inc) => (
                    <div
                      key={inc.id}
                      className="flex flex-col gap-2 rounded-xl border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]/60 p-2.5 sm:flex-row sm:items-center"
                    >
                      <input
                        type="text"
                        value={inc.label}
                        onChange={(e) => handleUpdateIncomeLabel(inc.id, e.target.value)}
                        aria-label={`Income label ${inc.label}`}
                        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-[var(--nx-text)] focus:border-[var(--nx-border)] focus:bg-[var(--nx-card)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative flex items-center w-36 sm:w-40">
                          <span className="pointer-events-none absolute start-3 text-xs font-semibold text-[var(--nx-text-muted)]">
                            {currencyInfo.symbol}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            dir="ltr"
                            value={inc.amount === 0 ? '' : String(inc.amount)}
                            placeholder="0"
                            onChange={(e) => handleUpdateIncomeAmount(inc.id, e.target.value)}
                            aria-label={`${inc.label} amount`}
                            className="font-mono-num bidi-isolate min-h-[38px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] ps-8 pe-3 text-sm font-semibold text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                          />
                        </div>
                        {incomes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveIncome(inc.id)}
                            aria-label={`Remove ${inc.label}`}
                            className="rounded-lg p-2 text-[var(--nx-text-muted)] hover:bg-[var(--nx-error-soft)] hover:text-[var(--nx-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {showAddIncome && (
                  <form
                    onSubmit={handleAddIncome}
                    className="mt-3 flex flex-col gap-2 rounded-xl border border-dashed border-[var(--nx-emerald)]/50 bg-[var(--nx-bg-secondary)] p-3 sm:flex-row"
                  >
                    <input
                      type="text"
                      value={newIncomeLabel}
                      onChange={(e) => setNewIncomeLabel(e.target.value)}
                      placeholder="Income source (e.g. Freelance, Bonus)"
                      className="min-h-[38px] flex-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      dir="ltr"
                      value={newIncomeAmount}
                      onChange={(e) => setNewIncomeAmount(e.target.value)}
                      placeholder={`Amount (${currencyInfo.symbol})`}
                      className="font-mono-num min-h-[38px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none sm:w-32"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-lg bg-[var(--nx-emerald)] px-3.5 text-xs font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)]"
                    >
                      Add
                    </button>
                  </form>
                )}
              </div>

              {/* STEP 2: Expenses & Custom Category Creator */}
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--nx-border-subtle)]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--nx-emerald)]">
                      Step 2 · Money Out
                    </p>
                    <h2 className="text-base font-bold text-[var(--nx-text)]">
                      Your Expense Categories
                    </h2>
                  </div>
                  <span className="rounded-md bg-[var(--nx-bg-secondary)] px-2.5 py-1 font-mono-num text-xs font-semibold text-[var(--nx-text-secondary)]">
                    Total: {fmtShort(plannerSummary.totalExpenses)}
                  </span>
                </div>

                {/* Category Rows */}
                <div className="mt-4 space-y-2.5">
                  {categories.map((cat) => {
                    const pct =
                      plannerSummary.totalExpenses > 0 && cat.amount > 0
                        ? (cat.amount / plannerSummary.totalExpenses) * 100
                        : 0;
                    return (
                      <div
                        key={cat.id}
                        className="flex flex-col gap-2 rounded-xl border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]/55 p-2.5 transition-colors hover:border-[var(--nx-border)] sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCycleCategoryColor(cat.id)}
                            title="Tap to change category color"
                            aria-label={`Change color for ${cat.name}`}
                            className="h-4 w-4 shrink-0 rounded-full ring-2 ring-[var(--nx-card)] transition-transform hover:scale-110"
                            style={{ backgroundColor: cat.color }}
                          />
                          <input
                            type="text"
                            value={cat.name}
                            onChange={(e) => handleUpdateCategoryName(cat.id, e.target.value)}
                            aria-label={`Category name ${cat.name}`}
                            className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-[var(--nx-text)] focus:border-[var(--nx-border)] focus:bg-[var(--nx-card)] focus:outline-none"
                          />
                          {pct > 0 && (
                            <span
                              className="hidden shrink-0 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold sm:inline-block"
                              style={{
                                backgroundColor: cat.color,
                                color: getPercentTintColor(cat.color),
                              }}
                            >
                              {pct.toFixed(1)}%
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {pct > 0 && (
                            <span
                              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold sm:hidden"
                              style={{
                                backgroundColor: cat.color,
                                color: getPercentTintColor(cat.color),
                              }}
                            >
                              {pct.toFixed(1)}%
                            </span>
                          )}
                          <div className="relative flex flex-1 items-center sm:w-36 sm:flex-none">
                            <span className="pointer-events-none absolute start-3 text-xs font-semibold text-[var(--nx-text-muted)]">
                              {currencyInfo.symbol}
                            </span>
                            <input
                              ref={(el) => {
                                amountInputRefs.current[cat.id] = el;
                              }}
                              type="number"
                              min={0}
                              step="any"
                              dir="ltr"
                              value={cat.amount === 0 ? '' : String(cat.amount)}
                              placeholder="0"
                              onChange={(e) => handleUpdateCategoryAmount(cat.id, e.target.value)}
                              aria-label={`${cat.name} amount`}
                              className="font-mono-num bidi-isolate min-h-[38px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] ps-8 pe-3 text-sm font-semibold text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                            />
                          </div>
                          {categories.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCategory(cat.id)}
                              aria-label={`Remove ${cat.name}`}
                              className="rounded-lg p-2 text-[var(--nx-text-muted)] hover:bg-[var(--nx-error-soft)] hover:text-[var(--nx-error)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick-Add Popular Presets */}
                {availableQuickAdds.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[var(--nx-border-subtle)]">
                    <p className="mb-2 text-[11px] font-semibold text-[var(--nx-text-muted)]">
                      Quick add common {personaCfg.label.toLowerCase()} expenses:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableQuickAdds.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => handleQuickAddPreset(preset.name, preset.color)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 py-1 text-xs font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:bg-[var(--nx-card)]"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: preset.color }}
                          />
                          + {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dedicated "+ Add New Category" Form with 12-Color Picker */}
                <form
                  onSubmit={handleAddCategory}
                  className="mt-5 rounded-xl border border-dashed border-[var(--nx-emerald)]/45 bg-[var(--nx-bg-secondary)]/80 p-4"
                >
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--nx-text)]">
                    <Plus className="h-4 w-4 text-[var(--nx-emerald)]" />
                    Add New Expense Category
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--nx-text-secondary)]">
                    Pick a custom name, starting amount, and unique color for your Donut Chart.
                  </p>

                  <div className="mt-3 grid gap-2.5 sm:grid-cols-[1fr_140px]">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => {
                        setNewCatName(e.target.value);
                        if (newCatError) setNewCatError('');
                      }}
                      placeholder="Category name (e.g. Lab Fees, Coffee)"
                      className="min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                    />
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute start-3 text-xs font-semibold text-[var(--nx-text-muted)]">
                        {currencyInfo.symbol}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        dir="ltr"
                        value={newCatAmount}
                        onChange={(e) => setNewCatAmount(e.target.value)}
                        placeholder="Amount"
                        className="font-mono-num min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] ps-8 pe-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                      />
                    </div>
                  </div>

                  {/* Color Swatch Picker */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose category color">
                      {CATEGORY_COLOR_PALETTE.map((hex) => {
                        const selected = hex.toUpperCase() === newCatColor.toUpperCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setNewCatColor(hex)}
                            aria-label={`Select color ${hex}`}
                            aria-pressed={selected}
                            className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${
                              selected
                                ? 'scale-110 ring-2 ring-[var(--nx-text)] ring-offset-2 ring-offset-[var(--nx-bg-secondary)]'
                                : 'opacity-80 hover:opacity-100 hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                          >
                            {selected && (
                              <Check
                                className="h-3.5 w-3.5"
                                style={{ color: getPercentTintColor(hex) }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="submit"
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[var(--nx-emerald)] px-4 text-xs font-bold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Category
                    </button>
                  </div>

                  {newCatError && (
                    <p className="mt-2 text-xs font-medium text-[var(--nx-error)]" role="alert">
                      {newCatError}
                    </p>
                  )}
                </form>

                {/* Save / Reset Action Bar */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--nx-border-subtle)]">
                  <button
                    type="button"
                    onClick={handleResetPlanner}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-xs font-semibold text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Defaults
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePlanner}
                    disabled={saving}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--nx-emerald)] px-4 text-xs font-bold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    {saving ? t('common.saving') : 'Save Snapshot'}
                  </button>
                </div>

                {saveMessage && (
                  <p
                    role="status"
                    className={`mt-2.5 text-xs font-medium ${
                      saveTone === 'err' ? 'text-[var(--nx-error)]' : 'text-[var(--nx-emerald)]'
                    }`}
                  >
                    {saveMessage}
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Interactive Donut Pie Chart + Health Check + Bill Splitter */}
            <div className="space-y-5 lg:col-span-6">
              {/* Donut Pie Chart Card */}
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-[var(--nx-border-subtle)]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--nx-emerald)]">
                      Visual Breakdown
                    </p>
                    <h2 className="text-base font-bold text-[var(--nx-text)]">
                      Where Your Money Goes
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
                      Tap or hover any slice or category to inspect exact amount and percentage.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--nx-text-secondary)]">
                    Donut Chart
                  </span>
                </div>

                <div className="mt-5">
                  <ExpenseDonutChart
                    categories={categories}
                    totalExpenses={plannerSummary.totalExpenses}
                    formatAmount={fmtShort}
                    periodLabel={periodLabel}
                  />
                </div>
              </div>

              {/* Savings Health Check Card */}
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--nx-emerald)]/15 text-[var(--nx-emerald)]">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-[var(--nx-text)]">
                        Smart Savings Health Check
                      </h3>
                      <p className="text-[11px] text-[var(--nx-text-muted)]">
                        Recommended target for {personaCfg.label}: {personaCfg.recommendedSavingsPct}%
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-bold ${
                      healthMessage.tone === 'emerald'
                        ? 'text-[var(--nx-emerald)]'
                        : healthMessage.tone === 'error'
                        ? 'text-[var(--nx-error)]'
                        : healthMessage.tone === 'warning'
                        ? 'text-[var(--nx-warning)]'
                        : 'text-[var(--nx-text-muted)]'
                    }`}
                  >
                    {plannerSummary.totalIncome > 0
                      ? `${plannerSummary.savingsRatePct.toFixed(1)}%`
                      : '—'}
                  </span>
                </div>

                <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--nx-bg-secondary)] border border-[var(--nx-border-subtle)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      healthMessage.tone === 'emerald'
                        ? 'bg-[var(--nx-emerald)]'
                        : healthMessage.tone === 'error'
                        ? 'bg-[var(--nx-error)]'
                        : 'bg-[var(--nx-warning)]'
                    }`}
                    style={{ width: `${savingsProgressWidth}%` }}
                  />
                </div>

                <p className="mt-3 text-xs font-semibold text-[var(--nx-text)]">
                  {healthMessage.headline}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  {healthMessage.detail}
                </p>

                {plannerSummary.topCategory && (
                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]/70 px-3 py-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[var(--nx-text-secondary)]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: plannerSummary.topCategory.color }}
                      />
                      Biggest slice:{' '}
                      <strong className="truncate font-semibold text-[var(--nx-text)]">
                        {plannerSummary.topCategory.name}
                      </strong>
                    </span>
                    <span className="shrink-0 font-mono-num font-bold text-[var(--nx-text)]">
                      {fmtShort(plannerSummary.topCategory.amount)} ({plannerSummary.topCategoryPct.toFixed(1)}%)
                    </span>
                  </div>
                )}
              </div>

              {/* Easy Bill Splitter (Hostel / Mess / Roommates / Friends) */}
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                <div className="flex items-center gap-2.5 pb-3.5 border-b border-[var(--nx-border-subtle)]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--nx-bg-secondary)] text-[var(--nx-emerald)] border border-[var(--nx-border-subtle)]">
                    <Users className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--nx-text)]">
                      Quick Bill Splitter
                    </h3>
                    <p className="text-[11px] text-[var(--nx-text-secondary)]">
                      Split hostel mess, shared rent, groceries, or dinner with friends.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="bill-total"
                      className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
                    >
                      Total Bill ({currencyInfo.symbol})
                    </label>
                    <input
                      id="bill-total"
                      type="number"
                      min={0}
                      step="any"
                      dir="ltr"
                      value={billTotal}
                      onChange={(e) => setBillTotal(e.target.value)}
                      className="font-mono-num min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm font-semibold text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                    />
                  </div>

                  <div>
                    <span className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]">
                      Split Between
                    </span>
                    <div className="flex min-h-[40px] items-center justify-between rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2">
                      <button
                        type="button"
                        onClick={() => setBillPeople((n) => Math.max(2, n - 1))}
                        aria-label="Decrease people"
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono-num text-sm font-bold text-[var(--nx-text)]">
                        {billPeople} people
                      </span>
                      <button
                        type="button"
                        onClick={() => setBillPeople((n) => Math.min(50, n + 1))}
                        aria-label="Increase people"
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--nx-text-secondary)]">
                    Tip / Service Charge:
                  </span>
                  <div className="flex gap-1.5">
                    {TIP_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setBillTipPct(pct)}
                        className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-semibold transition-colors ${
                          billTipPct === pct
                            ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                            : 'border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--nx-emerald)]/30 bg-[var(--nx-emerald)]/10 px-4 py-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--nx-text-secondary)]">
                      Each Person Pays
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">
                      Total {fmtShort(billSplitResult.grandTotal)}
                      {billTipPct > 0 ? ` (incl. ${fmtShort(billSplitResult.tipAmount)} tip)` : ''}
                    </p>
                  </div>
                  <p className="font-mono-num text-2xl font-bold tracking-tight text-[var(--nx-emerald)]">
                    {fmt(billSplitResult.perPerson)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 2: PRESERVED CLASSIC 5 FINANCIAL CALCULATORS
          ===================================================================== */}
      {view === 'tools' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-[var(--nx-bg-secondary)] p-1 border border-[var(--nx-border)]">
            {CLASSIC_TOOL_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTool(tab.id);
                  setSaveMessage('');
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === tab.id
                    ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                    : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
                }`}
              >
                {tab.id === 'savings' && <SavingsEmblem className="h-3.5 w-3.5" />}
                {t(tab.labelKey)}
              </button>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Inputs */}
            <section className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--nx-border-subtle)]">
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--nx-text)]">
                  {activeTool === 'savings' && (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBBF24]/15 text-[#FBBF24] ring-1 ring-[#FBBF24]/30">
                      <SavingsEmblem className="h-4 w-4" animated />
                    </span>
                  )}
                  {activeToolLabel}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetTool}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nx-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t('common.reset')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTool}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nx-emerald)] px-2.5 py-1.5 text-xs font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
                  >
                    <Bookmark className="h-3 w-3" />
                    {saving ? t('common.saving') : t('common.save')}
                  </button>
                </div>
              </div>

              {saveMessage && (
                <p
                  role="status"
                  className={`mt-3 text-xs font-medium ${
                    saveTone === 'err' ? 'text-[var(--nx-error)]' : 'text-[var(--nx-emerald)]'
                  }`}
                >
                  {saveMessage}
                </p>
              )}

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {activeTool === 'budget' && (
                  <>
                    <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                      <NumField id="b-total" label={t('ui.calc.monthlyBudgetLimit')} prefix={currency} value={bTotal} onChange={setBTotal} />
                    </div>
                    <NumField id="b-needs" label={t('ui.calc.essentials')} prefix={currency} value={bNeeds} onChange={setBNeeds} />
                    <NumField id="b-wants" label={t('ui.calc.lifestyleDiscretionary')} prefix={currency} value={bWants} onChange={setBWants} />
                    <NumField id="b-savings" label={t('ui.calc.plannedSavings')} prefix={currency} value={bSavings} onChange={setBSavings} />
                    <NumField id="b-debt" label={t('ui.calc.debtPayments')} prefix={currency} value={bDebt} onChange={setBDebt} />
                  </>
                )}

                {activeTool === 'savings' && (
                  <>
                    <NumField id="s-init" label={t('calculate.initialAmount')} prefix={currency} value={sInitial} onChange={setSInitial} />
                    <NumField id="s-monthly" label={t('calculate.monthlyContribution')} prefix={currency} value={sMonthly} onChange={setSMonthly} />
                    <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                      <NumField id="s-target" label={t('calculate.targetAmount')} prefix={currency} value={sTarget} onChange={setSTarget} />
                    </div>
                  </>
                )}

                {activeTool === 'compound-interest' && (
                  <>
                    <NumField id="c-init" label={t('calculate.initialAmount')} prefix={currency} value={cInitial} onChange={setCInitial} />
                    <NumField id="c-monthly" label={t('calculate.monthlyContribution')} prefix={currency} value={cMonthly} onChange={setCMonthly} />
                    <NumField id="c-rate" label={t('calculate.annualRate')} suffix="%" max={100} value={cRate} onChange={setCRate} />
                    <NumField id="c-years" label={t('ui.calc.durationYears')} suffix={t('ui.calc.yrsSuffix')} max={60} step="1" value={cYears} onChange={setCYears} />
                    <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                      <label htmlFor="c-freq" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                        {t('ui.calc.compoundingFrequency')}
                      </label>
                      <select
                        id="c-freq"
                        value={cFreq}
                        onChange={(e) => setCFreq(Number(e.target.value) as 1 | 4 | 12 | 365)}
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                      >
                        <option value={1}>{t('ui.calc.freqAnnual')}</option>
                        <option value={4}>{t('ui.calc.freqQuarterly')}</option>
                        <option value={12}>{t('ui.calc.freqMonthly')}</option>
                        <option value={365}>{t('ui.calc.freqDaily')}</option>
                      </select>
                    </div>
                  </>
                )}

                {activeTool === 'loan' && (
                  <>
                    <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                      <NumField id="l-amount" label={t('ui.calc.loanAmount')} prefix={currency} value={lAmount} onChange={setLAmount} />
                    </div>
                    <NumField id="l-rate" label={t('calculate.annualRate')} suffix="%" max={100} value={lRate} onChange={setLRate} />
                    <NumField id="l-years" label={t('ui.calc.loanDuration')} suffix={t('ui.calc.yrsSuffix')} max={50} value={lYears} onChange={setLYears} />
                  </>
                )}

                {activeTool === 'net-worth' && (
                  <>
                    <p className="sm:col-span-2 lg:col-span-1 xl:col-span-2 text-xs font-semibold text-[var(--nx-emerald)]">{t('ui.calc.assets')}</p>
                    <NumField id="nw-cash" label={t('ui.calc.cashOnHand')} prefix={currency} value={nwCash} onChange={setNwCash} />
                    <NumField id="nw-bank" label={t('ui.calc.bankBalances')} prefix={currency} value={nwBank} onChange={setNwBank} />
                    <NumField id="nw-inv" label={t('ui.calc.investments')} prefix={currency} value={nwInvestments} onChange={setNwInvestments} />
                    <NumField id="nw-prop" label={t('ui.calc.property')} prefix={currency} value={nwProperty} onChange={setNwProperty} />
                    <NumField id="nw-oasset" label={t('ui.calc.otherAssets')} prefix={currency} value={nwOtherAssets} onChange={setNwOtherAssets} />
                    <p className="sm:col-span-2 lg:col-span-1 xl:col-span-2 pt-2 text-xs font-semibold text-[var(--nx-error)]">{t('ui.calc.liabilities')}</p>
                    <NumField id="nw-loans" label={t('ui.calc.loansMortgages')} prefix={currency} value={nwLoans} onChange={setNwLoans} />
                    <NumField id="nw-debts" label={t('ui.calc.creditCardDebts')} prefix={currency} value={nwDebts} onChange={setNwDebts} />
                    <NumField id="nw-oliab" label={t('ui.calc.otherLiabilities')} prefix={currency} value={nwOtherLiab} onChange={setNwOtherLiab} />
                  </>
                )}
              </div>
            </section>

            {/* Results + Chart */}
            <section className="flex flex-col gap-5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 lg:col-span-7">
              {activeTool === 'budget' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <MetricBlock label={t('ui.calc.monthlyBudget')} value={fmt(budgetResult.limit)} />
                    <MetricBlock label={t('ui.calc.plannedAllocation')} value={fmt(budgetResult.allocated)} />
                    <MetricBlock
                      label={budgetResult.overspent ? t('ui.calc.overBudgetBy') : t('ui.calc.unallocatedRemaining')}
                      value={fmt(Math.abs(budgetResult.remaining))}
                      tone={budgetResult.overspent ? 'error' : 'emerald'}
                      hint={budgetResult.overspent ? t('ui.calc.reduceAllocations') : t('ui.calc.withinBudgetLimit')}
                    />
                  </div>
                  {budgetResult.overspent && (
                    <div role="alert" className="rounded-lg border border-[var(--nx-warning)] bg-[var(--nx-warning-soft)] px-4 py-2.5 text-xs font-medium text-[var(--nx-warning)]">
                      {t('ui.calc.overBudgetWarning', { amount: fmt(Math.abs(budgetResult.remaining)) })}
                    </div>
                  )}
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={budgetResult.items} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                        <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: 'var(--nx-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={fmtCompact} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(Number(v))} />
                        <Bar dataKey="value" radius={[4, 4, 0, 0]} fill="#10B981" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ExplanationBox prefix={t('ui.calc.howCalculated')} text={t('ui.calc.expBudget')} />
                </>
              )}

              {activeTool === 'savings' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <MetricBlock label={t('ui.calc.currentSavings')} value={fmt(savingsResult.currentSavings)} tone="emerald" />
                    <MetricBlock label={t('ui.calc.remainingAmount')} value={fmt(savingsResult.remainingAmount)} />
                    <MetricBlock
                      label={t('calculate.progress')}
                      value={`${savingsResult.progressPct}%`}
                      tone="emerald"
                      hint={savingsResult.estimatedDate ? `${savingsResult.estimatedDate}` : t('ui.calc.addMonthlyContribution')}
                    />
                  </div>
                  <div className="space-y-2 py-4">
                    <div className="flex items-center justify-between text-xs text-[var(--nx-text-secondary)]">
                      <span>{t('ui.calc.progressToward', { target: fmt(parseNonNeg(sTarget)) })}</span>
                      <span className="font-mono-num font-semibold text-[var(--nx-text)]">{savingsResult.progressPct}%</span>
                    </div>
                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--nx-bg-secondary)] border border-[var(--nx-border)]">
                      <div
                        className="h-full rounded-full bg-[var(--nx-emerald)] transition-all duration-300"
                        style={{ width: `${savingsResult.progressPct}%` }}
                      />
                    </div>
                    <p className="pt-2 text-sm text-[var(--nx-text-secondary)]">
                      {savingsResult.monthsToTarget === 0
                        ? t('ui.calc.goalAlreadyReached')
                        : savingsResult.monthsToTarget !== null
                        ? t('ui.calc.monthsEstimate', {
                            monthly: fmt(parseNonNeg(sMonthly)),
                            months: savingsResult.monthsToTarget,
                            date: savingsResult.estimatedDate || '',
                          })
                        : t('ui.calc.enterPositiveContribution')}
                    </p>
                  </div>
                  <ExplanationBox prefix={t('ui.calc.howCalculated')} text={t('ui.calc.expSavings')} />
                </>
              )}

              {activeTool === 'compound-interest' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <MetricBlock label={t('calculate.futureValue')} value={fmt(compoundResult.futureValue)} tone="emerald" />
                    <MetricBlock label={t('calculate.principal')} value={fmt(compoundResult.totalPrincipal)} />
                    <MetricBlock
                      label={t('calculate.interest')}
                      value={fmt(compoundResult.totalInterest)}
                      tone="emerald"
                      hint={t('ui.calc.effectiveAnnual', { rate: compoundResult.effectiveAnnualRate })}
                    />
                  </div>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={compoundResult.schedule} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                        <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="year" tickFormatter={(v) => t('ui.calc.yearShort', { year: v })} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={fmtCompact} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(Number(v))} labelFormatter={(l) => t('ui.calc.yearLabel', { year: String(l ?? '') })} />
                        <Area type="monotone" dataKey="principal" stackId="1" stroke="#64748B" fill="#334155" fillOpacity={0.5} name={t('calculate.principal')} />
                        <Area type="monotone" dataKey="interest" stackId="1" stroke="#10B981" fill="#10B981" fillOpacity={0.35} name={t('calculate.interest')} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <ExplanationBox prefix={t('ui.calc.howCalculated')} text={t('ui.calc.expCompound')} />
                </>
              )}

              {activeTool === 'loan' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <MetricBlock label={t('calculate.monthlyPayment')} value={fmt(loanResult.monthlyPayment)} tone="emerald" />
                    <MetricBlock label={t('calculate.interest')} value={fmt(loanResult.totalInterest)} tone="warning" />
                    <MetricBlock label={t('calculate.total')} value={fmt(loanResult.totalRepayment)} />
                  </div>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={loanResult.schedule} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                        <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="year" tickFormatter={(v) => t('ui.calc.yearShort', { year: v })} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={fmtCompact} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(Number(v))} labelFormatter={(l) => t('ui.calc.yearLabel', { year: String(l ?? '') })} />
                        <Area type="monotone" dataKey="balance" stroke="#10B981" fill="#10B981" fillOpacity={0.22} name={t('ui.calc.remainingBalance')} />
                        <Area type="monotone" dataKey="interestPaid" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.18} name={t('ui.calc.cumulativeInterest')} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <ExplanationBox prefix={t('ui.calc.howCalculated')} text={t('ui.calc.expLoan')} />
                </>
              )}

              {activeTool === 'net-worth' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <MetricBlock label={t('ui.calc.totalAssets')} value={fmt(netWorthResult.assets)} tone="emerald" />
                    <MetricBlock label={t('ui.calc.totalLiabilities')} value={fmt(netWorthResult.liabilities)} tone="error" />
                    <MetricBlock
                      label={t('calculate.netWorth')}
                      value={fmt(netWorthResult.netWorth)}
                      tone={netWorthResult.netWorth >= 0 ? 'emerald' : 'error'}
                    />
                  </div>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { name: t('ui.calc.totalAssets'), amount: netWorthResult.assets },
                          { name: t('ui.calc.totalLiabilities'), amount: netWorthResult.liabilities },
                          { name: t('calculate.netWorth'), amount: netWorthResult.netWorth },
                        ]}
                        margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: 'var(--nx-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={fmtCompact} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(Number(v))} />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                          <Cell fill="#10B981" />
                          <Cell fill="#F43F5E" />
                          <Cell fill={netWorthResult.netWorth >= 0 ? '#0A9F6B' : '#F43F5E'} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ExplanationBox prefix={t('ui.calc.howCalculated')} text={t('ui.calc.expNetWorth')} />
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Saved Calculation History */}
      {showHistory && (
        <section className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
          <h2 className="text-sm font-bold text-[var(--nx-text)]">{t('calculate.savedHistory')}</h2>
          {history.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--nx-text-secondary)]">
              {t('calculate.noHistory')}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--nx-border-subtle)]">
              {history.map((rec) => (
                <div key={rec.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--nx-text)] truncate">{rec.title}</p>
                    <p className="text-xs text-[var(--nx-text-muted)]">
                      {formatDateTime(rec.createdAt)} · {rec.currencyCode}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex flex-wrap gap-3 text-xs">
                      {Object.entries(rec.summary).map(([k, v]) => (
                        <span key={k} className="text-[var(--nx-text-secondary)]">
                          {k}:{' '}
                          <span className="font-mono-num bidi-isolate font-semibold text-[var(--nx-text)]" dir="ltr">
                            {String(v)}
                          </span>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(rec.id)}
                      aria-label={t('ui.calc.deleteLabel', { title: rec.title })}
                      className="rounded-md p-1.5 text-[var(--nx-text-muted)] hover:bg-[var(--nx-error-soft)] hover:text-[var(--nx-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  );
};

const SummaryCard: React.FC<{
  label: string;
  value: string;
  hint: string;
  tone: 'default' | 'emerald' | 'warning' | 'error' | 'accent';
}> = ({ label, value, hint, tone }) => {
  const valueClass =
    tone === 'emerald'
      ? 'text-[var(--nx-emerald)]'
      : tone === 'error'
      ? 'text-[var(--nx-error)]'
      : tone === 'warning'
      ? 'text-[var(--nx-warning)]'
      : tone === 'accent'
      ? 'text-sky-500'
      : 'text-[var(--nx-text)]';
  const borderClass =
    tone === 'emerald'
      ? 'border-[var(--nx-emerald)]/30'
      : tone === 'error'
      ? 'border-[var(--nx-error)]/35'
      : 'border-[var(--nx-border)]';

  return (
    <div className={`rounded-2xl border ${borderClass} bg-[var(--nx-card)] p-4`}>
      <p className="text-[11px] font-semibold text-[var(--nx-text-secondary)]">{label}</p>
      <p className={`mt-1.5 font-mono-num text-lg font-bold tracking-tight truncate sm:text-xl ${valueClass}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--nx-text-muted)] truncate">{hint}</p>
    </div>
  );
};

const MetricBlock: React.FC<{
  label: string;
  value: string;
  tone?: 'default' | 'emerald' | 'warning' | 'error';
  hint?: string;
}> = ({ label, value, tone = 'default', hint }) => {
  const valueClass =
    tone === 'emerald'
      ? 'text-[var(--nx-emerald)]'
      : tone === 'warning'
      ? 'text-[var(--nx-warning)]'
      : tone === 'error'
      ? 'text-[var(--nx-error)]'
      : 'text-[var(--nx-text)]';
  return (
    <div className="rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] px-4 py-3">
      <p className="text-xs text-[var(--nx-text-secondary)]">{label}</p>
      <p className={`mt-1 font-mono-num text-xl font-bold tracking-tight truncate ${valueClass}`}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">{hint}</p>}
    </div>
  );
};

const ExplanationBox: React.FC<{ prefix: string; text: string }> = ({ prefix, text }) => (
  <div className="mt-auto rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] px-4 py-3 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
    <strong className="font-semibold text-[var(--nx-text)]">{prefix}</strong>
    {text}
  </div>
);
