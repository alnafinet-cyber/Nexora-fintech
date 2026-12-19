import React, { useMemo, useState } from 'react';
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
import { Bookmark, History, RotateCcw, Trash2 } from 'lucide-react';
import { getCurrencyByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import {
  computeCompoundInterest,
  computeLoan,
  computeSavingsProjection,
  formatCompactNumber,
  formatMoney,
  roundMoney,
} from '../lib/money';
import { CalculatorRecord, CalculatorType } from '../types';
import { CalculateScene } from './MotionScenes';

interface CalculatePillarProps {
  defaultCurrency: string;
  history: CalculatorRecord[];
  onHistoryChange: (records: CalculatorRecord[]) => void;
  onOpenProfile: () => void;
}

const CALCULATOR_TABS: Array<{ id: CalculatorType; label: string }> = [
  { id: 'income-expense', label: 'Income & Expense' },
  { id: 'budget', label: 'Budget' },
  { id: 'savings', label: 'Savings' },
  { id: 'compound-interest', label: 'Compound Interest' },
  { id: 'loan', label: 'Loan' },
  { id: 'net-worth', label: 'Net Worth' },
];

const parseNonNeg = (val: string): number => {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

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
        <span className="pointer-events-none absolute left-3 text-xs font-medium text-[var(--nx-text-muted)]">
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
        className={`font-mono-num min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] py-2 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)] ${
          prefix ? 'pl-11' : 'pl-3'
        } ${suffix ? 'pr-12' : 'pr-3'}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3 text-xs font-medium text-[var(--nx-text-muted)]">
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
  const [active, setActive] = useState<CalculatorType>('income-expense');
  const currency = defaultCurrency || 'USD';
  const currencyInfo = getCurrencyByCode(currency);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  // A. Income & Expense
  const [ieIncome, setIeIncome] = useState('4200');
  const [ieExtra, setIeExtra] = useState('600');
  const [ieHousing, setIeHousing] = useState('1400');
  const [ieFood, setIeFood] = useState('520');
  const [ieTransport, setIeTransport] = useState('260');
  const [ieUtilities, setIeUtilities] = useState('210');
  const [ieOther, setIeOther] = useState('340');

  // B. Budget
  const [bTotal, setBTotal] = useState('3000');
  const [bNeeds, setBNeeds] = useState('1500');
  const [bWants, setBWants] = useState('750');
  const [bSavings, setBSavings] = useState('500');
  const [bDebt, setBDebt] = useState('250');

  // C. Savings
  const [sInitial, setSInitial] = useState('2500');
  const [sMonthly, setSMonthly] = useState('450');
  const [sTarget, setSTarget] = useState('15000');

  // D. Compound Interest
  const [cInitial, setCInitial] = useState('5000');
  const [cMonthly, setCMonthly] = useState('300');
  const [cRate, setCRate] = useState('7');
  const [cYears, setCYears] = useState('15');
  const [cFreq, setCFreq] = useState<1 | 4 | 12 | 365>(12);

  // E. Loan
  const [lAmount, setLAmount] = useState('25000');
  const [lRate, setLRate] = useState('6.5');
  const [lYears, setLYears] = useState('5');

  // F. Net Worth
  const [nwCash, setNwCash] = useState('4500');
  const [nwBank, setNwBank] = useState('12000');
  const [nwInvestments, setNwInvestments] = useState('18500');
  const [nwProperty, setNwProperty] = useState('140000');
  const [nwOtherAssets, setNwOtherAssets] = useState('3000');
  const [nwLoans, setNwLoans] = useState('92000');
  const [nwDebts, setNwDebts] = useState('3800');
  const [nwOtherLiab, setNwOtherLiab] = useState('1200');



  // Computed outputs
  const ieResult = useMemo(() => {
    const totalIncome = roundMoney(parseNonNeg(ieIncome) + parseNonNeg(ieExtra));
    const cats = [
      { name: 'Housing', value: roundMoney(parseNonNeg(ieHousing)) },
      { name: 'Food', value: roundMoney(parseNonNeg(ieFood)) },
      { name: 'Transport', value: roundMoney(parseNonNeg(ieTransport)) },
      { name: 'Utilities', value: roundMoney(parseNonNeg(ieUtilities)) },
      { name: 'Other', value: roundMoney(parseNonNeg(ieOther)) },
    ];
    const totalExpenses = roundMoney(cats.reduce((acc, c) => acc + c.value, 0));
    const remaining = roundMoney(totalIncome - totalExpenses);
    return { totalIncome, totalExpenses, remaining, cats };
  }, [ieIncome, ieExtra, ieHousing, ieFood, ieTransport, ieUtilities, ieOther]);

  const budgetResult = useMemo(() => {
    const limit = roundMoney(parseNonNeg(bTotal));
    const items = [
      { name: 'Essentials', value: roundMoney(parseNonNeg(bNeeds)) },
      { name: 'Lifestyle', value: roundMoney(parseNonNeg(bWants)) },
      { name: 'Savings', value: roundMoney(parseNonNeg(bSavings)) },
      { name: 'Debt payoff', value: roundMoney(parseNonNeg(bDebt)) },
    ];
    const allocated = roundMoney(items.reduce((s, i) => s + i.value, 0));
    const remaining = roundMoney(limit - allocated);
    return { limit, allocated, remaining, overspent: remaining < 0, items };
  }, [bTotal, bNeeds, bWants, bSavings, bDebt]);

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

  const handleReset = () => {
    setSaveMessage('');
    if (active === 'income-expense') {
      setIeIncome('0'); setIeExtra('0'); setIeHousing('0'); setIeFood('0');
      setIeTransport('0'); setIeUtilities('0'); setIeOther('0');
    } else if (active === 'budget') {
      setBTotal('0'); setBNeeds('0'); setBWants('0'); setBSavings('0'); setBDebt('0');
    } else if (active === 'savings') {
      setSInitial('0'); setSMonthly('0'); setSTarget('0');
    } else if (active === 'compound-interest') {
      setCInitial('0'); setCMonthly('0'); setCRate('0'); setCYears('10'); setCFreq(12);
    } else if (active === 'loan') {
      setLAmount('0'); setLRate('0'); setLYears('5');
    } else {
      setNwCash('0'); setNwBank('0'); setNwInvestments('0'); setNwProperty('0');
      setNwOtherAssets('0'); setNwLoans('0'); setNwDebts('0'); setNwOtherLiab('0');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      let title = '';
      let summary: Record<string, string | number> = {};
      let inputs: Record<string, unknown> = {};

      if (active === 'income-expense') {
        title = 'Income & Expense Snapshot';
        inputs = { ieIncome, ieExtra, ieHousing, ieFood, ieTransport, ieUtilities, ieOther };
        summary = {
          'Total Income': formatMoney(ieResult.totalIncome, currency),
          'Total Expenses': formatMoney(ieResult.totalExpenses, currency),
          Remaining: formatMoney(ieResult.remaining, currency),
        };
      } else if (active === 'budget') {
        title = 'Monthly Budget Plan';
        inputs = { bTotal, bNeeds, bWants, bSavings, bDebt };
        summary = {
          Budget: formatMoney(budgetResult.limit, currency),
          Allocated: formatMoney(budgetResult.allocated, currency),
          Remaining: formatMoney(budgetResult.remaining, currency),
        };
      } else if (active === 'savings') {
        title = 'Savings Goal Plan';
        inputs = { sInitial, sMonthly, sTarget };
        summary = {
          Target: formatMoney(parseNonNeg(sTarget), currency),
          Progress: `${savingsResult.progressPct}%`,
          'Est. Completion': savingsResult.estimatedDate || 'Needs contribution',
        };
      } else if (active === 'compound-interest') {
        title = `Compound Interest (${cYears} yrs)`;
        inputs = { cInitial, cMonthly, cRate, cYears, cFreq };
        summary = {
          'Future Value': formatMoney(compoundResult.futureValue, currency),
          Principal: formatMoney(compoundResult.totalPrincipal, currency),
          Interest: formatMoney(compoundResult.totalInterest, currency),
        };
      } else if (active === 'loan') {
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
        body: JSON.stringify({ calculatorType: active, title, currencyCode: currency, inputs, summary }),
      });
      onHistoryChange([res.record, ...history]);
      setSaveMessage('Saved to your calculation history.');
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Unable to save calculation.');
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

  return (
    <div className="space-y-6">
      <CalculateScene />

      {/* Toolbar: 6 Calculator tabs + currency + history */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap gap-1.5 rounded-lg bg-[var(--nx-bg-secondary)] p-1 border border-[var(--nx-border)]">
          {CALCULATOR_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActive(tab.id);
                setSaveMessage('');
              }}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active === tab.id
                  ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                  : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[var(--nx-text-muted)]">
            Currency: {currencyInfo.code} ({currencyInfo.symbol}){' '}
            <button
              type="button"
              onClick={onOpenProfile}
              className="ml-1 font-medium text-[var(--nx-emerald)] hover:underline"
            >
              Profile
            </button>
          </span>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-emerald)] whitespace-nowrap shrink-0"
          >
            <History className="h-3.5 w-3.5" />
            History ({history.length})
          </button>
        </div>
      </div>

      {/* Main Calculator Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Inputs */}
        <section className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--nx-border-subtle)]">
            <h2 className="text-base font-semibold text-[var(--nx-text)]">
              {CALCULATOR_TABS.find((t) => t.id === active)?.label} inputs
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nx-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nx-emerald)] px-2.5 py-1.5 text-xs font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
              >
                <Bookmark className="h-3 w-3" />
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>

          {saveMessage && (
            <p className="mt-3 text-xs font-medium text-[var(--nx-emerald)]" role="status">
              {saveMessage}
            </p>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {active === 'income-expense' && (
              <>
                <NumField id="ie-income" label="Monthly income" prefix={currency} value={ieIncome} onChange={setIeIncome} />
                <NumField id="ie-extra" label="Additional income" prefix={currency} value={ieExtra} onChange={setIeExtra} />
                <NumField id="ie-housing" label="Housing" prefix={currency} value={ieHousing} onChange={setIeHousing} />
                <NumField id="ie-food" label="Food & groceries" prefix={currency} value={ieFood} onChange={setIeFood} />
                <NumField id="ie-transport" label="Transport" prefix={currency} value={ieTransport} onChange={setIeTransport} />
                <NumField id="ie-utilities" label="Utilities" prefix={currency} value={ieUtilities} onChange={setIeUtilities} />
                <NumField id="ie-other" label="Other expenses" prefix={currency} value={ieOther} onChange={setIeOther} />
              </>
            )}

            {active === 'budget' && (
              <>
                <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                  <NumField id="b-total" label="Monthly budget limit" prefix={currency} value={bTotal} onChange={setBTotal} />
                </div>
                <NumField id="b-needs" label="Essentials" prefix={currency} value={bNeeds} onChange={setBNeeds} />
                <NumField id="b-wants" label="Lifestyle & discretionary" prefix={currency} value={bWants} onChange={setBWants} />
                <NumField id="b-savings" label="Planned savings" prefix={currency} value={bSavings} onChange={setBSavings} />
                <NumField id="b-debt" label="Debt payments" prefix={currency} value={bDebt} onChange={setBDebt} />
              </>
            )}

            {active === 'savings' && (
              <>
                <NumField id="s-init" label="Initial savings" prefix={currency} value={sInitial} onChange={setSInitial} />
                <NumField id="s-monthly" label="Monthly contribution" prefix={currency} value={sMonthly} onChange={setSMonthly} />
                <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                  <NumField id="s-target" label="Savings target" prefix={currency} value={sTarget} onChange={setSTarget} />
                </div>
              </>
            )}

            {active === 'compound-interest' && (
              <>
                <NumField id="c-init" label="Initial principal" prefix={currency} value={cInitial} onChange={setCInitial} />
                <NumField id="c-monthly" label="Monthly contribution" prefix={currency} value={cMonthly} onChange={setCMonthly} />
                <NumField id="c-rate" label="Annual interest rate" suffix="%" max={100} value={cRate} onChange={setCRate} />
                <NumField id="c-years" label="Duration (years)" suffix="yrs" max={60} step="1" value={cYears} onChange={setCYears} />
                <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                  <label htmlFor="c-freq" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Compounding frequency
                  </label>
                  <select
                    id="c-freq"
                    value={cFreq}
                    onChange={(e) => setCFreq(Number(e.target.value) as 1 | 4 | 12 | 365)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value={1}>Annually (1× / year)</option>
                    <option value={4}>Quarterly (4× / year)</option>
                    <option value={12}>Monthly (12× / year)</option>
                    <option value={365}>Daily (365× / year)</option>
                  </select>
                </div>
              </>
            )}

            {active === 'loan' && (
              <>
                <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                  <NumField id="l-amount" label="Loan amount" prefix={currency} value={lAmount} onChange={setLAmount} />
                </div>
                <NumField id="l-rate" label="Annual interest rate" suffix="%" max={100} value={lRate} onChange={setLRate} />
                <NumField id="l-years" label="Loan duration (years)" suffix="yrs" max={50} value={lYears} onChange={setLYears} />
              </>
            )}

            {active === 'net-worth' && (
              <>
                <p className="sm:col-span-2 lg:col-span-1 xl:col-span-2 text-xs font-semibold text-[var(--nx-emerald)]">Assets</p>
                <NumField id="nw-cash" label="Cash on hand" prefix={currency} value={nwCash} onChange={setNwCash} />
                <NumField id="nw-bank" label="Bank balances" prefix={currency} value={nwBank} onChange={setNwBank} />
                <NumField id="nw-inv" label="Investments" prefix={currency} value={nwInvestments} onChange={setNwInvestments} />
                <NumField id="nw-prop" label="Property" prefix={currency} value={nwProperty} onChange={setNwProperty} />
                <NumField id="nw-oasset" label="Other assets" prefix={currency} value={nwOtherAssets} onChange={setNwOtherAssets} />
                <p className="sm:col-span-2 lg:col-span-1 xl:col-span-2 pt-2 text-xs font-semibold text-[var(--nx-error)]">Liabilities</p>
                <NumField id="nw-loans" label="Loans / mortgages" prefix={currency} value={nwLoans} onChange={setNwLoans} />
                <NumField id="nw-debts" label="Credit card & debts" prefix={currency} value={nwDebts} onChange={setNwDebts} />
                <NumField id="nw-oliab" label="Other liabilities" prefix={currency} value={nwOtherLiab} onChange={setNwOtherLiab} />
              </>
            )}
          </div>
        </section>

        {/* Results + Chart */}
        <section className="flex flex-col gap-5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 lg:col-span-7">
          {active === 'income-expense' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Total income" value={formatMoney(ieResult.totalIncome, currency)} tone="emerald" />
                <MetricBlock label="Total expenses" value={formatMoney(ieResult.totalExpenses, currency)} />
                <MetricBlock
                  label="Remaining balance"
                  value={formatMoney(ieResult.remaining, currency)}
                  tone={ieResult.remaining >= 0 ? 'emerald' : 'error'}
                  hint={ieResult.remaining < 0 ? 'Expenses exceed income' : 'Available cash flow'}
                />
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Income', amount: ieResult.totalIncome },
                      { name: 'Expenses', amount: ieResult.totalExpenses },
                      ...ieResult.cats,
                    ]}
                    margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactNumber} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), currency)} />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                      <Cell fill="#00C982" />
                      <Cell fill="#F05D62" />
                      {ieResult.cats.map((c) => (
                        <Cell key={c.name} fill="#24342B" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ExplanationBox text="Remaining balance equals Total Income (monthly + additional) minus the sum of all five expense categories, rounded to two decimal places using standard currency rounding." />
            </>
          )}

          {active === 'budget' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Monthly budget" value={formatMoney(budgetResult.limit, currency)} />
                <MetricBlock label="Planned allocation" value={formatMoney(budgetResult.allocated, currency)} />
                <MetricBlock
                  label={budgetResult.overspent ? 'Over budget by' : 'Unallocated remaining'}
                  value={formatMoney(Math.abs(budgetResult.remaining), currency)}
                  tone={budgetResult.overspent ? 'error' : 'emerald'}
                  hint={budgetResult.overspent ? 'Reduce category allocations' : 'Within budget limit'}
                />
              </div>
              {budgetResult.overspent && (
                <div role="alert" className="rounded-lg border border-[var(--nx-warning)] bg-[var(--nx-warning-soft)] px-4 py-2.5 text-xs font-medium text-[var(--nx-warning)]">
                  Warning: Your planned spending exceeds your monthly budget by {formatMoney(Math.abs(budgetResult.remaining), currency)}.
                </div>
              )}
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={budgetResult.items} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--nx-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactNumber} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), currency)} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} fill="#00C982" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ExplanationBox text="Budget remaining is calculated by subtracting Essentials, Lifestyle, Planned Savings, and Debt Payments from your total monthly budget limit." />
            </>
          )}

          {active === 'savings' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Current savings" value={formatMoney(savingsResult.currentSavings, currency)} tone="emerald" />
                <MetricBlock label="Remaining amount" value={formatMoney(savingsResult.remainingAmount, currency)} />
                <MetricBlock
                  label="Progress"
                  value={`${savingsResult.progressPct}%`}
                  tone="emerald"
                  hint={savingsResult.estimatedDate ? `Est. ${savingsResult.estimatedDate}` : 'Add monthly contribution'}
                />
              </div>
              <div className="space-y-2 py-4">
                <div className="flex items-center justify-between text-xs text-[var(--nx-text-secondary)]">
                  <span>Progress toward {formatMoney(parseNonNeg(sTarget), currency)}</span>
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
                    ? 'You have already reached your stated savings target.'
                    : savingsResult.monthsToTarget !== null
                    ? `At ${formatMoney(parseNonNeg(sMonthly), currency)} per month, you will reach your goal in approximately ${savingsResult.monthsToTarget} month${savingsResult.monthsToTarget === 1 ? '' : 's'} (${savingsResult.estimatedDate}).`
                    : 'Enter a positive monthly contribution to estimate your completion date.'}
                </p>
              </div>
              <ExplanationBox text="This savings projection assumes straight-line contributions with 0% interest earned so you can see the conservative baseline timeline." />
            </>
          )}

          {active === 'compound-interest' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Estimated future value" value={formatMoney(compoundResult.futureValue, currency)} tone="emerald" />
                <MetricBlock label="Total principal" value={formatMoney(compoundResult.totalPrincipal, currency)} />
                <MetricBlock
                  label="Estimated interest"
                  value={formatMoney(compoundResult.totalInterest, currency)}
                  tone="emerald"
                  hint={`Effective annual: ${compoundResult.effectiveAnnualRate}%`}
                />
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={compoundResult.schedule} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(v) => `Yr ${v}`} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactNumber} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), currency)} labelFormatter={(l) => `Year ${l}`} />
                    <Area type="monotone" dataKey="principal" stackId="1" stroke="#98A69E" fill="#24342B" fillOpacity={0.75} name="Principal" />
                    <Area type="monotone" dataKey="interest" stackId="1" stroke="#00C982" fill="#00C982" fillOpacity={0.35} name="Interest" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <ExplanationBox text="Assumptions: Constant annual nominal rate compounded at the selected frequency (converted to its equivalent effective monthly rate), fixed end-of-month contributions, before taxes, fees, or inflation. Hypothetical math illustration only—not a return forecast." />
            </>
          )}

          {active === 'loan' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Est. monthly payment" value={formatMoney(loanResult.monthlyPayment, currency)} tone="emerald" />
                <MetricBlock label="Total interest" value={formatMoney(loanResult.totalInterest, currency)} tone="warning" />
                <MetricBlock label="Total repayment" value={formatMoney(loanResult.totalRepayment, currency)} />
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={loanResult.schedule} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(v) => `Yr ${v}`} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactNumber} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), currency)} labelFormatter={(l) => `Year ${l}`} />
                    <Area type="monotone" dataKey="balance" stroke="#00C982" fill="#00C982" fillOpacity={0.22} name="Remaining Balance" />
                    <Area type="monotone" dataKey="interestPaid" stroke="#F4B942" fill="#F4B942" fillOpacity={0.18} name="Cumulative Interest" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <ExplanationBox text="Uses the standard fixed-rate monthly amortization formula: M = P × [r(1+r)^n] / [(1+r)^n − 1]. Assumes fixed interest rate, equal monthly payments, and excludes lender origination fees or insurance." />
            </>
          )}

          {active === 'net-worth' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricBlock label="Total assets" value={formatMoney(netWorthResult.assets, currency)} tone="emerald" />
                <MetricBlock label="Total liabilities" value={formatMoney(netWorthResult.liabilities, currency)} tone="error" />
                <MetricBlock
                  label="Net worth"
                  value={formatMoney(netWorthResult.netWorth, currency)}
                  tone={netWorthResult.netWorth >= 0 ? 'emerald' : 'error'}
                />
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Total Assets', amount: netWorthResult.assets },
                      { name: 'Total Liabilities', amount: netWorthResult.liabilities },
                      { name: 'Net Worth', amount: netWorthResult.netWorth },
                    ]}
                    margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid stroke="var(--nx-border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--nx-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactNumber} tick={{ fill: 'var(--nx-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v), currency)} />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                      <Cell fill="#00C982" />
                      <Cell fill="#F05D62" />
                      <Cell fill={netWorthResult.netWorth >= 0 ? '#0A9F6B' : '#F05D62'} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ExplanationBox text="Net Worth equals Total Assets (cash, bank accounts, investments, property, and other assets) minus Total Liabilities (loans, debts, and other financial obligations)." />
            </>
          )}
        </section>
      </div>

      {/* Saved calculation history */}
      {showHistory && (
        <section className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Saved calculation history</h3>
          {history.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--nx-text-secondary)]">
              No saved records yet. Click Save on any calculator above to keep a snapshot here.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--nx-border-subtle)]">
              {history.map((rec) => (
                <div key={rec.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--nx-text)] truncate">{rec.title}</p>
                    <p className="text-xs text-[var(--nx-text-muted)]">
                      {new Date(rec.createdAt).toLocaleString()} · {rec.currencyCode}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex flex-wrap gap-3 text-xs">
                      {Object.entries(rec.summary).map(([k, v]) => (
                        <span key={k} className="text-[var(--nx-text-secondary)]">
                          {k}: <span className="font-mono-num font-semibold text-[var(--nx-text)]">{String(v)}</span>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(rec.id)}
                      aria-label={`Delete ${rec.title}`}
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

const ExplanationBox: React.FC<{ text: string }> = ({ text }) => (
  <div className="mt-auto rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] px-4 py-3 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
    <strong className="font-semibold text-[var(--nx-text)]">How this is calculated: </strong>
    {text}
  </div>
);
