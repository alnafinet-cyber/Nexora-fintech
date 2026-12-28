import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Calculator,
  CalendarClock,
  Percent,
  Search,
  Sparkles,
} from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';

/* --------------------------------------------------------------------------
 * Safe deterministic instant-math evaluator (never uses eval / Function).
 * Handles: "20% off 1500", "25% of 800", "1200 / 4", "450 * 12", "500 + 250"
 * -------------------------------------------------------------------------- */
export interface QuickMathAnswer {
  headline: string;
  detail: string;
  numericValue: number;
}

export function tryEvaluateQuickMath(raw: string, symbol: string): QuickMathAnswer | null {
  const input = raw.trim().replace(/,/g, '');
  if (!input) return null;

  // Pattern 1: "20% off 1500" or "20% discount 1500"
  const offMatch = input.match(/^(\d+(?:\.\d+)?)\s*%\s*(?:off|discount(?:\s+on)?)\s*(\d+(?:\.\d+)?)$/i);
  if (offMatch) {
    const pct = Number(offMatch[1]);
    const price = Number(offMatch[2]);
    if (pct >= 0 && pct <= 100 && price >= 0) {
      const saved = (price * pct) / 100;
      const finalPrice = price - saved;
      return {
        headline: `${symbol} ${finalPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        detail: `Save ${symbol} ${saved.toLocaleString(undefined, { maximumFractionDigits: 2 })} (${pct}% off ${symbol} ${price.toLocaleString()})`,
        numericValue: finalPrice,
      };
    }
  }

  // Pattern 2: "15% of 2000"
  const ofMatch = input.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)$/i);
  if (ofMatch) {
    const pct = Number(ofMatch[1]);
    const base = Number(ofMatch[2]);
    const result = (base * pct) / 100;
    return {
      headline: `${symbol} ${result.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
      detail: `${pct}% of ${base.toLocaleString()}`,
      numericValue: result,
    };
  }

  // Pattern 3: "split 1200 by 4" or "1200 split 4"
  const splitMatch = input.match(/^(?:split\s+)?(\d+(?:\.\d+)?)\s*(?:split(?:\s+by|\s+into)?|by)\s*(\d+(?:\.\d+)?)$/i);
  if (splitMatch) {
    const total = Number(splitMatch[1]);
    const ways = Number(splitMatch[2]);
    if (ways > 0) {
      const each = total / ways;
      return {
        headline: `${symbol} ${each.toLocaleString(undefined, { maximumFractionDigits: 2 })} each`,
        detail: `${total.toLocaleString()} split ${ways} ways`,
        numericValue: each,
      };
    }
  }

  // Pattern 4: simple binary arithmetic "a + b", "a - b", "a * b", "a / b"
  const mathMatch = input.match(/^(\d+(?:\.\d+)?)\s*([+\-*/x×÷])\s*(\d+(?:\.\d+)?)$/i);
  if (mathMatch) {
    const a = Number(mathMatch[1]);
    const op = mathMatch[2].toLowerCase();
    const b = Number(mathMatch[3]);
    let res = 0;
    let label = op;
    if (op === '+') res = a + b;
    else if (op === '-') res = a - b;
    else if (op === '*' || op === 'x' || op === '×') {
      res = a * b;
      label = '×';
    } else if (op === '/' || op === '÷') {
      if (b === 0) return null;
      res = a / b;
      label = '÷';
    }
    return {
      headline: `${res.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
      detail: `${a.toLocaleString()} ${label} ${b.toLocaleString()}`,
      numericValue: res,
    };
  }

  return null;
}

/* --------------------------------------------------------------------------
 * HomeSmartBar — live interactive omni-bar (Deals / Quick Math / Ask AI)
 * -------------------------------------------------------------------------- */
type BarMode = 'deal' | 'math' | 'ai';

const PLACEHOLDERS_BY_MODE: Record<BarMode, string[]> = {
  deal: [
    'Search laptop deals in your country…',
    'Try “Samsung phone under budget”…',
    'Find wireless earbuds discounts…',
  ],
  math: [
    'Try “20% off 1500” or “split 900 by 3”…',
    'Try “15% of 2500” or “450 * 12”…',
    'Instant discount & bill math…',
  ],
  ai: [
    'Ask “How much should a student save?”…',
    'Ask “Best way to split my monthly budget?”…',
    'Ask anything about money…',
  ],
};

interface HomeSmartBarProps {
  symbol: string;
  countryName: string;
  onSearchDeal: (query: string) => void;
  onOpenAssistant: () => void;
  onOpenCalculator: () => void;
}

export const HomeSmartBar: React.FC<HomeSmartBarProps> = ({
  symbol,
  countryName,
  onSearchDeal,
  onOpenAssistant,
  onOpenCalculator,
}) => {
  const [mode, setMode] = useState<BarMode>('deal');
  const [query, setQuery] = useState('');
  const [hintIdx, setHintIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHintIdx((prev) => (prev + 1) % PLACEHOLDERS_BY_MODE[mode].length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [mode]);

  const liveMath = useMemo(() => {
    if (!query.trim()) return null;
    if (mode === 'math' || /^\d|^(?:split\s+\d)/i.test(query.trim())) {
      return tryEvaluateQuickMath(query, symbol);
    }
    return null;
  }, [query, mode, symbol]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (mode === 'ai') {
      onOpenAssistant();
      return;
    }
    if (mode === 'math') {
      if (!liveMath) onOpenCalculator();
      return;
    }
    if (liveMath) return;
    if (trimmed) {
      onSearchDeal(trimmed);
    } else {
      onSearchDeal('popular deals');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-[20px] border border-[#1E3B33] bg-[#0A1415]/90 p-2.5 shadow-[0_14px_36px_rgba(0,0,0,0.42)] backdrop-blur-md"
    >
      {/* Subtle sweeping shimmer along top edge */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1px] overflow-hidden">
        <div className="nx-shimmer-line h-full w-1/3 bg-gradient-to-r from-transparent via-[#34E89E]/75 to-transparent" />
      </div>

      {/* Mode switcher row */}
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#060E0E] p-0.5 border border-[#1A2F29]">
          {(
            [
              { id: 'deal', label: 'Find Deal', icon: Search },
              { id: 'math', label: 'Quick Math', icon: Calculator },
              { id: 'ai', label: 'Ask AI', icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setHintIdx(0);
                }}
                className={`relative inline-flex min-h-[30px] items-center gap-1.5 rounded-[9px] px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active ? 'text-[#041810]' : 'text-[#9CB0A7] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nx-home-bar-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-[9px] bg-[#34E89E]"
                  />
                )}
                <Icon className="relative z-10 h-3 w-3 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden truncate text-[11px] text-[#7F998E] sm:inline">
          {mode === 'deal' ? `Region: ${countryName}` : mode === 'math' ? 'Instant answers' : 'Financial helper'}
        </span>
      </div>

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex min-w-0 flex-1 items-center rounded-xl border border-[#223A33] bg-[#071010] px-3 transition-colors focus-within:border-[#34E89E]">
          {mode === 'deal' ? (
            <Search className="h-4 w-4 shrink-0 text-[#34E89E]" />
          ) : mode === 'math' ? (
            <Calculator className="h-4 w-4 shrink-0 text-[#34E89E]" />
          ) : (
            <Sparkles className="h-4 w-4 shrink-0 text-[#34E89E]" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={PLACEHOLDERS_BY_MODE[mode][hintIdx]}
            aria-label={mode === 'deal' ? 'Search product deals' : mode === 'math' ? 'Quick math expression' : 'Ask Nexora AI'}
            className="min-h-[42px] w-full bg-transparent px-2.5 text-[13px] text-white placeholder:text-[#6D857B] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          aria-label={mode === 'deal' ? 'Search deals' : mode === 'math' ? 'Open full calculator' : 'Open Nexora AI'}
          className="inline-flex h-[42px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[linear-gradient(180deg,#0D9488_0%,#0F766E_100%)] px-3.5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(15,118,110,0.26)] transition-transform hover:brightness-105 active:scale-95 dark:bg-[linear-gradient(180deg,#5CF2B5_0%,#2EE097_100%)] dark:text-[#041810] dark:shadow-[0_6px_18px_rgba(46,224,151,0.28)]"
        >
          <span className="hidden sm:inline">
            {mode === 'deal' ? 'Search' : mode === 'math' ? 'Open Calc' : 'Ask'}
          </span>
          <ArrowRight className="h-4 w-4 rtl-flip" strokeWidth={2.4} />
        </button>
      </form>

      {/* Live inline Quick Math answer drawer */}
      <AnimatePresence initial={false}>
        {liveMath && (
          <motion.div
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-[#234A3C] bg-[#0D211B] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#8ECDB3]">{liveMath.detail}</p>
                <p className="font-mono-num text-base font-bold text-[#4FF7B2]">
                  = {liveMath.headline}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCalculator}
                className="shrink-0 rounded-lg border border-[#2B6650] bg-[#133228] px-2.5 py-1.5 text-[11px] font-semibold text-[#C9F7E4] hover:border-[#34E89E]"
              >
                Full Planner
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

/* --------------------------------------------------------------------------
 * DailyMoneyUtility — Compact 2-tab everyday tool (Discount Check & Daily Budget)
 * -------------------------------------------------------------------------- */
const DISCOUNT_PRESETS = [10, 20, 30, 50];
const DAY_PRESETS = [7, 15, 30];

interface DailyMoneyUtilityProps {
  symbol: string;
  locale: string;
  suggestedCashLeft: number;
  onOpenCalculator: () => void;
}

export const DailyMoneyUtility: React.FC<DailyMoneyUtilityProps> = ({
  symbol,
  locale,
  suggestedCashLeft,
  onOpenCalculator,
}) => {
  const [tab, setTab] = useState<'discount' | 'daily'>('discount');
  const [price, setPrice] = useState('1500');
  const [pct, setPct] = useState(20);
  const [cashLeft, setCashLeft] = useState(() =>
    suggestedCashLeft > 0 ? String(Math.round(suggestedCashLeft)) : '600'
  );
  const [daysLeft, setDaysLeft] = useState(15);

  useEffect(() => {
    if (suggestedCashLeft > 0 && cashLeft === '600') {
      setCashLeft(String(Math.round(suggestedCashLeft)));
    }
  }, [suggestedCashLeft, cashLeft]);

  const parsedPrice = Math.max(0, Number(price) || 0);
  const savedAmount = Math.round(((parsedPrice * pct) / 100) * 100) / 100;
  const finalPrice = Math.max(0, parsedPrice - savedAmount);

  const parsedCash = Math.max(0, Number(cashLeft) || 0);
  const dailySafe = daysLeft > 0 ? parsedCash / daysLeft : 0;
  const ringPct = Math.min(100, Math.max(8, 100 - (daysLeft / 30) * 70));

  return (
    <motion.section
      aria-label="Quick daily money tool"
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="nx-home-helper-card relative overflow-hidden rounded-[22px] border border-[#24384E] p-4 shadow-[0_12px_34px_rgba(0,0,0,0.4)] sm:p-5"
    >
      {/* Subtle tri-tone prism top hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#34E89E]/75 via-[#38BDF8]/80 to-[#FBBF24]/75"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
              tab === 'discount'
                ? 'bg-[#38BDF8]/15 text-[#38BDF8] ring-1 ring-[#38BDF8]/30'
                : 'bg-[#FBBF24]/15 text-[#FBBF24] ring-1 ring-[#FBBF24]/30'
            }`}
          >
            {tab === 'discount' ? (
              <Percent className="h-4 w-4" strokeWidth={2.3} />
            ) : (
              <CalendarClock className="h-4 w-4" strokeWidth={2.1} />
            )}
          </span>
          <div>
            <h2 className="text-[14.5px] font-bold text-white">Today&apos;s Quick Helper</h2>
            <p className="text-[11px] text-[#98ADC2]">Instant shopping &amp; pocket check</p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.1] bg-[#050A14] p-0.5">
          <button
            type="button"
            onClick={() => setTab('discount')}
            className={`relative rounded-[9px] px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              tab === 'discount' ? 'text-[#041226]' : 'text-[#9CB2C7] hover:text-white'
            }`}
          >
            {tab === 'discount' && (
              <motion.span
                layoutId="nx-daily-tool-tab"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-[9px] bg-[#38BDF8]"
              />
            )}
            <span className="relative z-10">Discount %</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`relative rounded-[9px] px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              tab === 'daily' ? 'text-[#140E06]' : 'text-[#9CB2C7] hover:text-white'
            }`}
          >
            {tab === 'daily' && (
              <motion.span
                layoutId="nx-daily-tool-tab"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-[9px] bg-[#FBBF24]"
              />
            )}
            <span className="relative z-10">Daily Limit</span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'discount' ? (
          <motion.div
            key="discount"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
              <div>
                <label
                  htmlFor="home-disc-price"
                  className="mb-1 block text-[11px] font-medium text-[#9CB2C7]"
                >
                  Original Price ({symbol})
                </label>
                <input
                  id="home-disc-price"
                  type="number"
                  min={0}
                  step="any"
                  dir="ltr"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="font-mono-num min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#060C18] px-3 text-sm font-semibold text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                {DISCOUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPct(preset)}
                    className={`min-h-[40px] rounded-xl px-2.5 font-mono-num text-xs font-bold transition-colors ${
                      pct === preset
                        ? 'bg-[#38BDF8] text-[#041226]'
                        : 'border border-white/[0.1] bg-[#060C18] text-[#B8CAE0] hover:border-[#38BDF8]/60'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#38BDF8]/25 bg-[#08162B]/85 px-3.5 py-2.5">
              <div>
                <p className="text-[11px] text-[#9DD3F2]">Pay after {pct}% off</p>
                <AnimatedCounter
                  value={finalPrice}
                  symbol={symbol}
                  decimals={finalPrice >= 1000 ? 0 : 2}
                  locale={locale}
                  className="text-xl font-bold text-white"
                />
              </div>
              <div className="text-end">
                <p className="text-[11px] text-[#9DD3F2]">You save</p>
                <AnimatedCounter
                  value={savedAmount}
                  symbol={symbol}
                  decimals={savedAmount >= 1000 ? 0 : 2}
                  locale={locale}
                  className="text-sm font-bold text-[#34E89E]"
                />
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="daily"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
              <div>
                <label
                  htmlFor="home-daily-cash"
                  className="mb-1 block text-[11px] font-medium text-[#9CB2C7]"
                >
                  Money Left ({symbol})
                </label>
                <input
                  id="home-daily-cash"
                  type="number"
                  min={0}
                  step="any"
                  dir="ltr"
                  value={cashLeft}
                  onChange={(e) => setCashLeft(e.target.value)}
                  className="font-mono-num min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#060C18] px-3 text-sm font-semibold text-white focus:border-[#FBBF24] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                {DAY_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysLeft(d)}
                    className={`min-h-[40px] rounded-xl px-2.5 font-mono-num text-xs font-bold transition-colors ${
                      daysLeft === d
                        ? 'bg-[#FBBF24] text-[#140E06]'
                        : 'border border-white/[0.1] bg-[#060C18] text-[#B8CAE0] hover:border-[#FBBF24]/60'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FBBF24]/25 bg-[#1B1409]/80 px-3.5 py-2.5">
              <div>
                <p className="text-[11px] text-[#E6D6B0]">Safe to spend each day</p>
                <AnimatedCounter
                  value={dailySafe}
                  symbol={symbol}
                  decimals={dailySafe >= 1000 ? 0 : 2}
                  locale={locale}
                  className="text-xl font-bold text-[#FDE68A]"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="#3D2E16" strokeWidth="3.5" />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: ringPct / 100 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  />
                </svg>
                <button
                  type="button"
                  onClick={onOpenCalculator}
                  className="text-[11px] font-semibold text-[#34E89E] hover:underline whitespace-nowrap"
                >
                  Full Plan →
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
};
