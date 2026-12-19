import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  ExternalLink,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getCountryByCode, getCurrencyByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import { formatMoney, roundMoney } from '../lib/money';
import {
  BudgetInvestmentOption,
  CitationSource,
  InvestmentCategory,
  RiskTier,
  SavedInvestment,
} from '../types';
import { InvestmentScene } from './MotionScenes';
import { OrbitalLoader } from './OrbitalLoader';

interface InvestmentPillarProps {
  countryCode: string;
  currencyCode: string;
  savedInvestments: SavedInvestment[];
  onSavedInvestmentsChange: (items: SavedInvestment[]) => void;
  onOpenProfile: () => void;
}

const RISK_LEVELS: Array<{
  id: RiskTier;
  summary: string;
  warning: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  {
    id: 'Safe',
    summary: 'Lower-risk options focused on capital preservation.',
    warning: 'Modest potential upside; inflation and liquidity limits still apply. Returns are never promised.',
    icon: ShieldCheck,
    tone: 'var(--nx-emerald)',
  },
  {
    id: 'Medium',
    summary: 'Moderate-risk diversified options balancing stability and growth.',
    warning: 'Values fluctuate over market cycles and may decline during downturns.',
    icon: Scale,
    tone: 'var(--nx-warning)',
  },
  {
    id: 'High Risk',
    summary: 'Higher-risk, higher-volatility growth or speculative options.',
    warning: 'Significant price swings and substantial or total loss of capital are possible.',
    icon: AlertTriangle,
    tone: 'var(--nx-error)',
  },
];

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: CitationSource[];
}

export const InvestmentPillar: React.FC<InvestmentPillarProps> = ({
  countryCode,
  currencyCode,
  savedInvestments,
  onSavedInvestmentsChange,
  onOpenProfile,
}) => {
  const [view, setView] = useState<'planner' | 'assistant' | 'saved'>('planner');

  // Budget-based investment inputs
  const [availableMoney, setAvailableMoney] = useState('5000');
  const [investmentBudget, setInvestmentBudget] = useState('2500');
  const [periodValue, setPeriodValue] = useState('5');
  const [periodUnit, setPeriodUnit] = useState<'months' | 'years'>('years');
  const [goalNote, setGoalNote] = useState('');
  const [riskLevel, setRiskLevel] = useState<RiskTier>('Safe');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [analysisSummary, setAnalysisSummary] = useState('');
  const [riskDisclosure, setRiskDisclosure] = useState('');
  const [options, setOptions] = useState<BudgetInvestmentOption[]>([]);
  const [sources, setSources] = useState<CitationSource[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  // Assistant state (preserved secondary tab)
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Ask any question about investment risks, time horizons, diversification, or asset types. I separate verified facts from general educational analysis and never guarantee returns.',
    },
  ]);

  const country = getCountryByCode(countryCode);
  const currency = getCurrencyByCode(currencyCode);

  const budgetMath = useMemo(() => {
    const avail = Math.max(0, Number(availableMoney) || 0);
    const budget = Math.max(0, Number(investmentBudget) || 0);
    const exceeds = budget > avail && avail >= 0;
    const reserve = roundMoney(Math.max(0, avail - budget));
    const allocPct = avail > 0 ? roundMoney(Math.min(100, (budget / avail) * 100), 1) : 0;
    return { avail, budget, exceeds, reserve, allocPct };
  }, [availableMoney, investmentBudget]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (budgetMath.avail <= 0) {
      setError('Please enter your available investment money (greater than 0).');
      return;
    }
    if (budgetMath.budget <= 0) {
      setError('Please enter an investment budget greater than 0.');
      return;
    }
    if (budgetMath.exceeds) {
      setError('Investment budget cannot exceed your available investment money.');
      return;
    }
    const pVal = Number(periodValue);
    if (!Number.isFinite(pVal) || pVal <= 0) {
      setError('Please enter a valid preferred investment period.');
      return;
    }

    setLoading(true);
    setAnalysisSummary('');
    setRiskDisclosure('');
    setOptions([]);
    setSources([]);

    try {
      const res = await apiRequest<{
        analysisSummary: string;
        riskDisclosure: string;
        options: BudgetInvestmentOption[];
        sources: CitationSource[];
        updatedAt: string;
      }>('/api/investment/budget-plan', {
        method: 'POST',
        body: JSON.stringify({
          availableMoney: budgetMath.avail,
          investmentBudget: budgetMath.budget,
          periodValue: pVal,
          periodUnit,
          riskLevel,
          goalNote: goalNote.trim(),
          countryName: country.name,
        }),
      });
      setAnalysisSummary(res.analysisSummary);
      setRiskDisclosure(res.riskDisclosure);
      setOptions(res.options || []);
      setSources(res.sources || []);
      setUpdatedAt(res.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze investment options right now.');
    } finally {
      setLoading(false);
    }
  };

  const mapCategory = (raw: string): InvestmentCategory => {
    if (/etf/i.test(raw)) return 'ETFs';
    if (/mutual|fund|bond|treasury|money market/i.test(raw)) return 'Mutual Funds';
    if (/gold|metal/i.test(raw)) return 'Gold';
    if (/crypto|bitcoin|ethereum/i.test(raw)) return 'Cryptocurrency';
    return 'Stocks';
  };

  const handleSaveOption = async (opt: BudgetInvestmentOption) => {
    try {
      const res = await apiRequest<{ item: SavedInvestment }>('/api/investments/saved', {
        method: 'POST',
        body: JSON.stringify({
          assetName: opt.name,
          symbol: opt.symbol,
          category: mapCategory(opt.category),
          riskLevel,
          horizon: opt.horizonFit,
          notes: opt.suggestedAllocation,
          sourceUrl: sources[0]?.url,
        }),
      });
      onSavedInvestmentsChange([res.item, ...savedInvestments]);
    } catch {
      // ignore
    }
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      await apiRequest(`/api/investments/saved/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onSavedInvestmentsChange(savedInvestments.filter((i) => i.id !== id));
    } catch {
      // ignore
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatBusy) return;
    setChatError('');
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setChatInput('');
    setChatBusy(true);
    try {
      const res = await apiRequest<{ reply: string; sources: CitationSource[] }>('/api/investment/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, sources: res.sources },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach research assistant.');
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <InvestmentScene />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-1">
          {(
            [
              ['planner', 'Budget Analysis'],
              ['assistant', 'Research Assistant'],
              ['saved', `Saved (${savedInvestments.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                view === id
                  ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                  : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="text-xs text-[var(--nx-text-muted)]">
          Using profile: {country.flag} {country.name} · {currency.code} ({currency.symbol}){' '}
          <button
            type="button"
            onClick={onOpenProfile}
            className="ml-1 font-medium text-[var(--nx-emerald)] hover:underline"
          >
            Update in Profile
          </button>
        </p>
      </div>

      {view === 'planner' && (
        <>
          <form
            onSubmit={handleAnalyze}
            className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 space-y-6"
          >
            {/* Budget inputs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="inv-avail" className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Available investment money ({currency.code})
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-xs text-[var(--nx-text-muted)]">
                    {currency.symbol}
                  </span>
                  <input
                    id="inv-avail"
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={availableMoney}
                    onChange={(e) => setAvailableMoney(e.target.value)}
                    className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-10 pr-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="inv-budget" className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Investment budget ({currency.code})
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-xs text-[var(--nx-text-muted)]">
                    {currency.symbol}
                  </span>
                  <input
                    id="inv-budget"
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={investmentBudget}
                    onChange={(e) => setInvestmentBudget(e.target.value)}
                    className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-10 pr-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="inv-period" className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Preferred investment period
                </label>
                <div className="flex gap-2">
                  <input
                    id="inv-period"
                    type="number"
                    min="1"
                    max={periodUnit === 'months' ? 600 : 60}
                    required
                    value={periodValue}
                    onChange={(e) => setPeriodValue(e.target.value)}
                    className="font-mono-num min-h-[44px] w-24 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                  <select
                    aria-label="Investment period unit"
                    value={periodUnit}
                    onChange={(e) => setPeriodUnit(e.target.value as 'months' | 'years')}
                    className="min-h-[44px] flex-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="months">Months</option>
                    <option value="years">Years</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="inv-goal" className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Primary objective (optional)
                </label>
                <input
                  id="inv-goal"
                  type="text"
                  value={goalNote}
                  onChange={(e) => setGoalNote(e.target.value)}
                  placeholder="e.g. Preserve capital, long-term fund"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                />
              </div>
            </div>

            {/* Instant budget summary calculation */}
            <div className="grid gap-3 rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[var(--nx-text-secondary)]">Allocated investment budget</p>
                <p className="mt-0.5 font-mono-num text-lg font-bold text-[var(--nx-emerald)]">
                  {formatMoney(budgetMath.budget, currencyCode)}
                </p>
                <p className="text-[11px] text-[var(--nx-text-muted)]">
                  {budgetMath.allocPct}% of available money
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--nx-text-secondary)]">Kept unallocated (cash reserve)</p>
                <p className="mt-0.5 font-mono-num text-lg font-bold text-[var(--nx-text)]">
                  {formatMoney(budgetMath.reserve, currencyCode)}
                </p>
                <p className="text-[11px] text-[var(--nx-text-muted)]">Not included in risk analysis</p>
              </div>
              <div>
                <p className="text-xs text-[var(--nx-text-secondary)]">Period & risk profile</p>
                <p className="mt-0.5 text-lg font-bold text-[var(--nx-text)]">
                  {periodValue || '0'} {periodUnit} · {riskLevel}
                </p>
                {budgetMath.exceeds && (
                  <p className="text-[11px] font-medium text-[var(--nx-error)]">
                    Budget exceeds available money
                  </p>
                )}
              </div>
            </div>

            {/* EXACTLY THREE Risk-Level Choices */}
            <div>
              <span className="mb-2.5 block text-xs font-semibold text-[var(--nx-text)]">
                Choose your risk level (select one)
              </span>
              <div className="grid gap-3 md:grid-cols-3">
                {RISK_LEVELS.map((tier) => {
                  const Icon = tier.icon;
                  const active = riskLevel === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setRiskLevel(tier.id)}
                      className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                        active
                          ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]/60'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--nx-text)]">{tier.id}</span>
                        <Icon className="h-4 w-4 shrink-0" />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--nx-text)]">
                        {tier.summary}
                      </p>
                      <p className="mt-2 text-[11px] leading-relaxed text-[var(--nx-text-secondary)]">
                        {tier.warning}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--nx-text-muted)]">
                Educational budget analysis only—returns are never guaranteed and verified facts are separated from estimates.
              </p>
              <button
                type="submit"
                disabled={loading || budgetMath.exceeds}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-6 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Analyzing…' : `Analyze ${riskLevel} options`}
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-4 py-3 text-sm text-[var(--nx-error)]">
              {error}
            </div>
          )}

          {loading && (
            <OrbitalLoader compact label={`Evaluating ${riskLevel} options within ${formatMoney(budgetMath.budget, currencyCode)}…`} />
          )}

          {!loading && analysisSummary && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                <p className="text-sm leading-relaxed text-[var(--nx-text)]">{analysisSummary}</p>
                <p className="mt-2.5 text-xs font-medium text-[var(--nx-warning)]">{riskDisclosure}</p>
                {updatedAt && (
                  <p className="mt-1.5 text-xs text-[var(--nx-text-muted)]">
                    Last checked: {new Date(updatedAt).toLocaleString()}
                  </p>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {options.map((opt) => (
                  <article
                    key={`${opt.symbol}-${opt.name}`}
                    className="flex flex-col justify-between rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-[var(--nx-text)]">{opt.name}</h3>
                          <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
                            <span className="font-mono-num">{opt.symbol}</span> · {opt.category} · {riskLevel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveOption(opt)}
                          aria-label={`Save ${opt.name}`}
                          className="rounded-lg border border-[var(--nx-border)] p-2 text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)] shrink-0"
                        >
                          <Bookmark className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] p-3 text-xs">
                        <div>
                          <span className="text-[var(--nx-text-muted)]">Minimum entry</span>
                          <p className="mt-0.5 font-mono-num font-semibold text-[var(--nx-text)]">
                            {opt.minimumEntry}
                          </p>
                        </div>
                        <div>
                          <span className="text-[var(--nx-text-muted)]">Estimate within budget</span>
                          <p className="mt-0.5 font-mono-num font-semibold text-[var(--nx-emerald)]">
                            {opt.suggestedAllocation}
                          </p>
                        </div>
                      </div>

                      <dl className="mt-4 space-y-2.5 text-xs">
                        <div>
                          <dt className="font-semibold text-[var(--nx-text)]">Verified information</dt>
                          <dd className="mt-0.5 leading-relaxed text-[var(--nx-text-secondary)]">
                            {opt.verifiedFacts}
                          </dd>
                        </div>
                        {opt.estimatedRangeNote && (
                          <div>
                            <dt className="font-semibold text-[var(--nx-text)]">Estimate note</dt>
                            <dd className="mt-0.5 leading-relaxed text-[var(--nx-text-secondary)]">
                              {opt.estimatedRangeNote}
                            </dd>
                          </div>
                        )}
                        <div>
                          <dt className="font-semibold text-[var(--nx-emerald)]">Potential benefits</dt>
                          <dd className="mt-0.5 leading-relaxed text-[var(--nx-text-secondary)]">
                            {opt.potentialBenefits}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-[var(--nx-error)]">Risks & limitations</dt>
                          <dd className="mt-0.5 leading-relaxed text-[var(--nx-text-secondary)]">
                            {opt.risksAndLimitations}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--nx-border-subtle)] pt-3 text-xs text-[var(--nx-text-muted)]">
                      <span>{opt.horizonFit}</span>
                      <span>{opt.fees ? `Fees: ${opt.fees}` : opt.sourceLabel || 'Verified search'}</span>
                    </div>
                  </article>
                ))}
              </div>

              {sources.length > 0 && (
                <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  <p className="text-xs font-semibold text-[var(--nx-text)]">Information sources</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                    {sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--nx-emerald)] hover:underline"
                      >
                        {src.title} <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {view === 'assistant' && (
        <section className="flex flex-col overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)]">
          <div className="border-b border-[var(--nx-border)] px-5 py-4">
            <h3 className="text-base font-semibold text-[var(--nx-text)]">AI Investment Research Assistant</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
              Educational explanations grounded in live search. Verified facts are separated from estimates.
            </p>
          </div>
          <div className="max-h-[400px] min-h-[260px] space-y-4 overflow-y-auto p-5">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[var(--nx-emerald)] text-[#080C0A] font-medium'
                      : 'border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text)]'
                  }`}
                >
                  {m.content}
                </div>
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
                    {m.sources.slice(0, 4).map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--nx-emerald)] hover:underline"
                      >
                        {s.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chatBusy && <p className="text-xs text-[var(--nx-text-secondary)]">Researching your question…</p>}
          </div>
          {chatError && (
            <p className="px-5 pb-2 text-xs text-[var(--nx-error)]" role="alert">{chatError}</p>
          )}
          <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[var(--nx-border)] p-4">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about risk levels, diversification, fees, or volatility…"
              className="min-h-[42px] flex-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
            <button
              type="submit"
              disabled={chatBusy}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-4 text-sm font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              Ask
            </button>
          </form>
        </section>
      )}

      {view === 'saved' && (
        <section className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Saved investment options</h3>
          {savedInvestments.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--nx-text-secondary)]">
              No saved investment options yet. Bookmark options from Budget Analysis to revisit them here.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--nx-border-subtle)]">
              {savedInvestments.map((item) => (
                <div key={item.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--nx-text)]">
                      {item.assetName} {item.symbol ? `(${item.symbol})` : ''}
                    </p>
                    <p className="text-xs text-[var(--nx-text-secondary)]">
                      {item.category} · {item.riskLevel} {item.horizon ? `· ${item.horizon}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--nx-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--nx-emerald)] hover:border-[var(--nx-emerald)]"
                      >
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(item.id)}
                      aria-label={`Remove ${item.assetName}`}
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
