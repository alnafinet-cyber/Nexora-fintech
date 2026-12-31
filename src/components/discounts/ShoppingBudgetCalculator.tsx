import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Calculator,
  Check,
  Clock,
  ExternalLink,
  Minus,
  Newspaper,
  Percent,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { getCurrencyByCode } from '../../data/countries';
import { roundMoney } from '../../lib/money';
import {
  fetchMarketNews,
  formatRelativeTime,
  type MarketNewsItem,
  type PriceNewsTag,
  sanitizeNewsUrl,
} from '../../services/marketNewsService';
import { ShoppingCalculatorEmblem } from '../icons/OptionEmblems';
import { DiscountLiveMotion } from '../motion/OptionMotionVisuals';

interface ShoppingBudgetCalculatorProps {
  userId?: string;
  countryCode: string;
  currencyCode: string;
}

type CalcCategory = 'grocery' | 'medicine' | 'clothes';
type ActiveTab = 'calculator' | 'prices_news';
type PriceFilter = 'All' | PriceNewsTag;

interface CalcItem {
  id: string;
  name: string;
  category: CalcCategory;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
  checked: boolean;
}

interface StoredBudgetState {
  budget: string;
  taxPct: string;
  extraFee: string;
  couponOff: string;
  items: CalcItem[];
}

interface CategoryMeta {
  id: CalcCategory;
  label: string;
  newsTag: PriceNewsTag;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBtnClass: string;
  badgeClass: string;
  barClass: string;
}

const CATEGORIES: ReadonlyArray<CategoryMeta> = [
  {
    id: 'grocery',
    label: 'Grocery',
    newsTag: 'Grocery',
    placeholder: 'e.g. Rice, Milk, Eggs, Oil',
    icon: ShoppingBasket,
    activeBtnClass:
      'border-[#0F766E] bg-[#0F766E]/12 text-[#0F766E] shadow-sm dark:border-[#34E89E] dark:bg-[#34E89E]/15 dark:text-[#6EE7B7]',
    badgeClass:
      'bg-[#0F766E]/12 text-[#0F766E] border-[#0F766E]/25 dark:bg-[#34E89E]/15 dark:text-[#6EE7B7] dark:border-[#34E89E]/30',
    barClass: 'from-[#0F766E] to-[#14B8A6] dark:from-[#10B981] dark:to-[#34E89E]',
  },
  {
    id: 'medicine',
    label: 'Medicine',
    newsTag: 'Medicine',
    placeholder: 'e.g. Paracetamol, Vitamins',
    icon: Pill,
    activeBtnClass:
      'border-[#1D4ED8] bg-[#1D4ED8]/12 text-[#1D4ED8] shadow-sm dark:border-[#38BDF8] dark:bg-[#38BDF8]/15 dark:text-[#7DD3FC]',
    badgeClass:
      'bg-[#1D4ED8]/12 text-[#1D4ED8] border-[#1D4ED8]/25 dark:bg-[#38BDF8]/15 dark:text-[#7DD3FC] dark:border-[#38BDF8]/30',
    barClass: 'from-[#1D4ED8] to-[#0284C7] dark:from-[#2563EB] dark:to-[#38BDF8]',
  },
  {
    id: 'clothes',
    label: 'Clothes',
    newsTag: 'Clothes',
    placeholder: 'e.g. Shirt, Panjabi, Shoes',
    icon: Shirt,
    activeBtnClass:
      'border-[#B45309] bg-[#D97706]/14 text-[#92400E] shadow-sm dark:border-[#FBBF24] dark:bg-[#FBBF24]/15 dark:text-[#FCD34D]',
    badgeClass:
      'bg-[#D97706]/12 text-[#92400E] border-[#D97706]/25 dark:bg-[#FBBF24]/15 dark:text-[#FCD34D] dark:border-[#FBBF24]/30',
    barClass: 'from-[#D97706] to-[#F59E0B] dark:from-[#F59E0B] dark:to-[#FCD34D]',
  },
] as const;

const CATEGORY_META_MAP: Record<CalcCategory, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CalcCategory, CategoryMeta>
);

const PRICE_TAG_TO_CAT: Record<PriceNewsTag, CalcCategory> = {
  Grocery: 'grocery',
  Medicine: 'medicine',
  Clothes: 'clothes',
};

const UNIT_OPTIONS = ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box', 'dozen', 'strip'] as const;

const INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-white/[0.14] dark:bg-[#050C1B] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#38BDF8] dark:focus:bg-[#0A1830]';

const INPUT_COMPACT_CLASS =
  'min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-white/[0.14] dark:bg-[#08142B] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#38BDF8] dark:focus:bg-[#0D1E3A]';

function mapLegacyCategory(raw: unknown): CalcCategory {
  if (raw === 'grocery' || raw === 'medicine' || raw === 'clothes') return raw;
  if (raw === 'clothing') return 'clothes';
  return 'grocery';
}

function getStorageKey(userId: string | undefined, currencyCode: string): string {
  return `nexora_shopping_budget_calc_v1_${userId || 'guest'}_${currencyCode.toUpperCase()}`;
}

function getDecimals(currencyCode: string): number {
  const zero = new Set(['BDT', 'JPY', 'KRW', 'VND', 'IDR', 'PKR', 'INR', 'NGN']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

function parsePositive(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function clampPct(raw: string | number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100, n);
}

function computeLineTotal(item: Pick<CalcItem, 'quantity' | 'unitPrice' | 'discountPct'>): number {
  const gross = item.quantity * item.unitPrice;
  const discount = gross * (clampPct(item.discountPct) / 100);
  return roundMoney(Math.max(0, gross - discount), 2);
}

function loadState(storageKey: string): StoredBudgetState {
  if (typeof window === 'undefined') {
    return { budget: '', taxPct: '', extraFee: '', couponOff: '', items: [] };
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { budget: '', taxPct: '', extraFee: '', couponOff: '', items: [] };
    const parsed = JSON.parse(raw) as Partial<StoredBudgetState>;
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (it): it is CalcItem =>
            Boolean(it) &&
            typeof it.id === 'string' &&
            typeof it.name === 'string' &&
            Number.isFinite(Number(it.quantity)) &&
            Number.isFinite(Number(it.unitPrice))
        )
      : [];
    return {
      budget: typeof parsed.budget === 'string' ? parsed.budget : '',
      taxPct: typeof parsed.taxPct === 'string' ? parsed.taxPct : '',
      extraFee: typeof parsed.extraFee === 'string' ? parsed.extraFee : '',
      couponOff: typeof parsed.couponOff === 'string' ? parsed.couponOff : '',
      items: items.map((it) => ({
        ...it,
        quantity: Math.max(0.1, Number(it.quantity) || 1),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        discountPct: clampPct(it.discountPct),
        checked: Boolean(it.checked),
        unit: typeof it.unit === 'string' && it.unit.trim() ? it.unit : 'pcs',
        category: mapLegacyCategory(it.category),
      })),
    };
  } catch {
    return { budget: '', taxPct: '', extraFee: '', couponOff: '', items: [] };
  }
}

export const ShoppingBudgetCalculator: React.FC<ShoppingBudgetCalculatorProps> = ({
  userId,
  countryCode,
  currencyCode,
}) => {
  const activeCurrency = (currencyCode || 'USD').toUpperCase();
  const activeCountry = (countryCode || 'US').toUpperCase();
  const currency = getCurrencyByCode(activeCurrency);
  const symbol = currency.symbol || '$';
  const decimals = getDecimals(activeCurrency);
  const storageKey = useMemo(() => getStorageKey(userId, activeCurrency), [userId, activeCurrency]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [state, setState] = useState<StoredBudgetState>(() => loadState(storageKey));

  // New item inputs
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CalcCategory>('grocery');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [unitPrice, setUnitPrice] = useState('');
  const [discountPct, setDiscountPct] = useState('');
  const [formError, setFormError] = useState('');

  // Inline edit / confirmations
  const [showExtras, setShowExtras] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceDraft, setEditingPriceDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Prices News state
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('All');
  const [priceNews, setPriceNews] = useState<MarketNewsItem[]>([]);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [pricesError, setPricesError] = useState('');
  const [pricesCountryName, setPricesCountryName] = useState('');
  const [pricesLoadedKey, setPricesLoadedKey] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<MarketNewsItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const newsAbortRef = useRef<AbortController | null>(null);

  // Sync if user or currency changes
  useEffect(() => {
    setState(loadState(storageKey));
    setEditingPriceId(null);
    setConfirmClear(false);
  }, [storageKey]);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, state]);

  // Cleanup any in-flight news request on unmount
  useEffect(() => {
    return () => {
      newsAbortRef.current?.abort();
    };
  }, []);

  // Load live price news
  const loadPriceNews = useCallback(
    async (tag: PriceFilter, refresh = false) => {
      newsAbortRef.current?.abort();
      const controller = new AbortController();
      newsAbortRef.current = controller;

      setPricesLoading(true);
      setPricesError('');
      try {
        const result = await fetchMarketNews({
          scope: 'prices',
          countryCode: activeCountry,
          priceTag: tag,
          refresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setPriceNews(result.items);
        setPricesCountryName(result.countryName || activeCountry);
        setPricesLoadedKey(`${activeCountry}:${tag}`);
        setBrokenImages({});
      } catch (err) {
        if (controller.signal.aborted) return;
        setPricesError(
          err instanceof Error ? err.message : 'Unable to load live price updates right now.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setPricesLoading(false);
        }
      }
    },
    [activeCountry]
  );

  useEffect(() => {
    if (activeTab !== 'prices_news') return;
    const key = `${activeCountry}:${priceFilter}`;
    if (pricesLoadedKey === key && priceNews.length > 0) return;
    void loadPriceNews(priceFilter, false);
  }, [activeTab, activeCountry, priceFilter, pricesLoadedKey, priceNews.length, loadPriceNews]);

  const formatAmount = useMemo(() => {
    const fmt = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return (value: number) => `${symbol}${fmt.format(Number.isFinite(value) ? value : 0)}`;
  }, [symbol, decimals]);

  const draftLineTotal = useMemo(() => {
    const q = parsePositive(quantity);
    const p = parsePositive(unitPrice);
    if (q <= 0 || p <= 0) return 0;
    return computeLineTotal({ quantity: q, unitPrice: p, discountPct: clampPct(discountPct) });
  }, [quantity, unitPrice, discountPct]);

  const totals = useMemo(() => {
    let itemsSubtotal = 0;
    let itemsDiscountSaved = 0;
    let checkedSubtotal = 0;
    let checkedCount = 0;
    const categoryMap = new Map<CalcCategory, number>();

    for (const item of state.items) {
      const gross = item.quantity * item.unitPrice;
      const line = computeLineTotal(item);
      itemsSubtotal += line;
      itemsDiscountSaved += Math.max(0, gross - line);
      if (item.checked) {
        checkedSubtotal += line;
        checkedCount += 1;
      }
      categoryMap.set(item.category, (categoryMap.get(item.category) || 0) + line);
    }

    const couponOff = Math.min(itemsSubtotal, parsePositive(state.couponOff));
    const afterCoupon = Math.max(0, itemsSubtotal - couponOff);
    const taxPct = clampPct(state.taxPct);
    const taxAmount = afterCoupon * (taxPct / 100);
    const extraFee = parsePositive(state.extraFee);
    const grandTotal = roundMoney(afterCoupon + taxAmount + extraFee, 2);
    const remainingItems = Math.max(0, roundMoney(itemsSubtotal - checkedSubtotal, 2));

    const budgetNum = parsePositive(state.budget);
    const hasBudget = budgetNum > 0;
    const budgetDelta = hasBudget ? roundMoney(budgetNum - grandTotal, 2) : null;
    const budgetPct = hasBudget ? Math.min(100, Math.round((grandTotal / budgetNum) * 100)) : 0;
    const budgetStatus: 'safe' | 'near' | 'over' = !hasBudget
      ? 'safe'
      : grandTotal > budgetNum
      ? 'over'
      : grandTotal >= budgetNum * 0.85
      ? 'near'
      : 'safe';

    const byCategory = Array.from(categoryMap.entries())
      .map(([cat, total]) => ({
        category: cat,
        total: roundMoney(total, 2),
        sharePct: itemsSubtotal > 0 ? Math.round((total / itemsSubtotal) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    return {
      itemsSubtotal: roundMoney(itemsSubtotal, 2),
      itemsDiscountSaved: roundMoney(itemsDiscountSaved, 2),
      couponOff: roundMoney(couponOff, 2),
      taxAmount: roundMoney(taxAmount, 2),
      taxPct,
      extraFee: roundMoney(extraFee, 2),
      grandTotal,
      checkedSubtotal: roundMoney(checkedSubtotal, 2),
      checkedCount,
      remainingItems,
      totalSavings: roundMoney(itemsDiscountSaved + couponOff, 2),
      budgetNum: hasBudget ? budgetNum : null,
      budgetDelta,
      budgetPct,
      budgetStatus,
      byCategory,
    };
  }, [state]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const q = parsePositive(quantity);
    const p = Number(unitPrice);
    const d = clampPct(discountPct);

    if (!cleanName) {
      setFormError('Enter an item name.');
      return;
    }
    if (q <= 0) {
      setFormError('Quantity must be greater than 0.');
      return;
    }
    if (!Number.isFinite(p) || p < 0 || unitPrice.trim() === '') {
      setFormError('Enter a valid unit price.');
      return;
    }

    const newItem: CalcItem = {
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName.slice(0, 80),
      category,
      quantity: roundMoney(q, 2),
      unit,
      unitPrice: roundMoney(p, 2),
      discountPct: d,
      checked: false,
    };

    setState((prev) => ({ ...prev, items: [newItem, ...prev.items] }));
    setName('');
    setQuantity('1');
    setUnitPrice('');
    setDiscountPct('');
    setFormError('');
  };

  const toggleChecked = (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it)),
    }));
  };

  const adjustQty = (id: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) => {
        if (it.id !== id) return it;
        const step = it.unit === 'kg' || it.unit === 'L' ? 0.5 : 1;
        const next = roundMoney(Math.max(step, it.quantity + delta * step), 2);
        return { ...it, quantity: next };
      }),
    }));
  };

  const saveEditedPrice = (id: string) => {
    const val = Number(editingPriceDraft);
    if (Number.isFinite(val) && val >= 0) {
      setState((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === id ? { ...it, unitPrice: roundMoney(val, 2) } : it)),
      }));
    }
    setEditingPriceId(null);
  };

  const removeItem = (id: string) => {
    setState((prev) => ({ ...prev, items: prev.items.filter((it) => it.id !== id) }));
  };

  const handleClearAll = () => {
    setState((prev) => ({ ...prev, items: [], couponOff: '', taxPct: '', extraFee: '' }));
    setConfirmClear(false);
  };

  const hasExtras = totals.couponOff > 0 || totals.taxPct > 0 || totals.extraFee > 0;
  const activeCatMeta = CATEGORY_META_MAP[category];
  const leadArticle = priceNews.length > 0 ? priceNews[0] : null;
  const restArticles = priceNews.length > 1 ? priceNews.slice(1) : [];

  const renderArticleImage = (
    article: MarketNewsItem,
    aspectClass: string,
    compact = false
  ) => {
    const safeImg = sanitizeNewsUrl(article.imageUrl);
    const hasFailed = Boolean(brokenImages[article.id]);
    const catKey = article.priceTag ? PRICE_TAG_TO_CAT[article.priceTag] : 'grocery';
    const meta = CATEGORY_META_MAP[catKey];
    const FallbackIcon = meta.icon;

    if (safeImg && !hasFailed) {
      return (
        <div className={`relative overflow-hidden bg-[#E2E8F0] dark:bg-[#0B1B36] ${aspectClass}`}>
          <img
            src={safeImg}
            alt={article.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() =>
              setBrokenImages((prev) => (prev[article.id] ? prev : { ...prev, [article.id]: true }))
            }
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/50 to-transparent" />
        </div>
      );
    }

    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] dark:from-[#0A1E3E] dark:to-[#07152B] ${aspectClass}`}
      >
        <FallbackIcon
          className={`${compact ? 'h-7 w-7' : 'h-12 w-12'} text-[#1D4ED8]/60 dark:text-[#38BDF8]/65`}
        />
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 pb-28 pt-2 sm:px-6 lg:pb-12">
      {/* Animated Header Stage */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="space-y-3 rounded-2xl border border-[#CBD5E1] bg-white p-3.5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#08142B] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ShoppingCalculatorEmblem badge animated size={42} />
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-[#0F172A] dark:text-white sm:text-xl">
                Shopping Calculator
              </h1>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Track Grocery, Medicine &amp; Clothes budgets plus live price news.
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1 text-xs font-bold text-[#0F172A] dark:border-white/[0.12] dark:bg-[#050C1B] dark:text-[#7DD3FC]">
            <span>{symbol}</span>
            <span>{activeCurrency}</span>
          </span>
        </div>

        {/* Restored Live Motion Stage */}
        <DiscountLiveMotion
          variant="stage"
          active={activeTab === 'prices_news' ? pricesLoading : state.items.length > 0}
          className="!h-[116px] sm:!h-[138px]"
        />

        {/* 2-Tab Switcher: Calculator | Prices News */}
        <div
          role="tablist"
          aria-label="Shopping Calculator Sections"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] p-1 dark:border-white/[0.08] dark:bg-[#050C1B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calculator'}
            onClick={() => setActiveTab('calculator')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold transition-all sm:text-sm ${
              activeTab === 'calculator'
                ? 'bg-[#1D4ED8] text-white shadow-sm dark:bg-[#38BDF8] dark:text-[#041226]'
                : 'text-[#334155] hover:bg-white/70 dark:text-slate-300 dark:hover:bg-white/[0.05]'
            }`}
          >
            <Calculator className="h-4 w-4 shrink-0" />
            <span className="truncate">Calculator</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'prices_news'}
            onClick={() => setActiveTab('prices_news')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold transition-all sm:text-sm ${
              activeTab === 'prices_news'
                ? 'bg-[#1D4ED8] text-white shadow-sm dark:bg-[#38BDF8] dark:text-[#041226]'
                : 'text-[#334155] hover:bg-white/70 dark:text-slate-300 dark:hover:bg-white/[0.05]'
            }`}
          >
            <Newspaper className="h-4 w-4 shrink-0" />
            <span className="truncate">Prices News</span>
          </button>
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        {activeTab === 'calculator' ? (
          <motion.div
            key="tab-calculator"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="space-y-4"
          >
            {/* Budget Target + KPI Summary */}
            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#08142B] sm:p-5">
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 dark:border-white/[0.08] dark:bg-[#050C1B]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="shop-calc-budget"
                    className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200"
                  >
                    <Wallet className="h-4 w-4 text-[#0F766E] dark:text-[#38BDF8]" />
                    <span>My Shopping Budget ({activeCurrency})</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <input
                      id="shop-calc-budget"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step={decimals === 0 ? '50' : '1'}
                      value={state.budget}
                      onChange={(e) => setState((prev) => ({ ...prev, budget: e.target.value }))}
                      placeholder="Enter budget..."
                      className="min-h-[42px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-bold tabular-nums text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-white/[0.14] dark:bg-[#08142B] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#38BDF8] dark:focus:bg-[#0D1E3A] sm:w-44"
                    />
                    {state.budget && (
                      <button
                        type="button"
                        onClick={() => setState((prev) => ({ ...prev, budget: '' }))}
                        aria-label="Reset budget"
                        className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569] hover:text-[#0F172A] dark:border-white/[0.12] dark:bg-[#08142B] dark:text-slate-400 dark:hover:text-white"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {totals.budgetNum !== null && totals.budgetDelta !== null && (
                  <div className="mt-3 space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-white/[0.08]">
                      <motion.div
                        initial={false}
                        animate={{ width: `${totals.budgetPct}%` }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className={`h-full rounded-full ${
                          totals.budgetStatus === 'over'
                            ? 'bg-[#DC2626] dark:bg-rose-400'
                            : totals.budgetStatus === 'near'
                            ? 'bg-[#D97706] dark:bg-amber-300'
                            : 'bg-[#0F766E] dark:bg-[#38BDF8]'
                        }`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="tabular-nums text-[#475569] dark:text-slate-400">
                        {totals.budgetPct}% of {formatAmount(totals.budgetNum)} budget used
                      </span>
                      <span
                        className={`whitespace-nowrap font-bold tabular-nums ${
                          totals.budgetStatus === 'over'
                            ? 'text-[#DC2626] dark:text-rose-400'
                            : totals.budgetStatus === 'near'
                            ? 'text-[#B45309] dark:text-amber-300'
                            : 'text-[#0F766E] dark:text-[#34E89E]'
                        }`}
                      >
                        {totals.budgetDelta >= 0
                          ? `${formatAmount(totals.budgetDelta)} remaining under budget`
                          : `${formatAmount(Math.abs(totals.budgetDelta))} over budget`}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 3 Crisp KPI Cards */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#1D4ED8]/30 bg-[#EFF6FF] p-3.5 dark:border-[#38BDF8]/30 dark:bg-[#050C1B]">
                  <p className="text-[11px] font-semibold text-[#1E40AF] dark:text-slate-400">
                    Total Estimated Cost
                  </p>
                  <p className="mt-1 whitespace-nowrap text-2xl font-extrabold tabular-nums text-[#1D4ED8] dark:text-[#38BDF8]">
                    {formatAmount(totals.grandTotal)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] dark:text-slate-400">
                    {state.items.length} {state.items.length === 1 ? 'item' : 'items'}
                    {totals.totalSavings > 0 ? ` · Saved ${formatAmount(totals.totalSavings)}` : ''}
                  </p>
                </div>

                <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 dark:border-white/[0.08] dark:bg-[#050C1B]">
                  <p className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                    Purchased (Checked)
                  </p>
                  <p className="mt-1 whitespace-nowrap text-2xl font-extrabold tabular-nums text-[#0F766E] dark:text-[#34E89E]">
                    {formatAmount(totals.checkedSubtotal)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] dark:text-slate-400">
                    {totals.checkedCount} of {state.items.length} completed
                  </p>
                </div>

                <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 dark:border-white/[0.08] dark:bg-[#050C1B]">
                  <p className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                    Remaining to Buy
                  </p>
                  <p className="mt-1 whitespace-nowrap text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                    {formatAmount(totals.remainingItems)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#475569] dark:text-slate-400">
                    Unchecked items subtotal
                  </p>
                </div>
              </div>
            </section>

            {/* Fast Add Item Form */}
            <form
              onSubmit={handleAddItem}
              className="space-y-3.5 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#08142B] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
                  <Plus className="h-4 w-4 text-[#1D4ED8] dark:text-[#38BDF8]" />
                  <span>Add Item to Calculator</span>
                </h2>
                {draftLineTotal > 0 && (
                  <span className="whitespace-nowrap rounded-full bg-[#0F766E]/12 px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#0F766E] dark:bg-[#34E89E]/15 dark:text-[#6EE7B7]">
                    Item total: {formatAmount(draftLineTotal)}
                  </span>
                )}
              </div>

              {/* ONLY 3 Categories with Logos/Icons: Grocery, Medicine, Clothes */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                  Category
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        aria-pressed={isSelected}
                        className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition-all sm:flex-row sm:gap-2 sm:text-sm ${
                          isSelected
                            ? cat.activeBtnClass
                            : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#94A3B8] hover:bg-white dark:border-white/[0.1] dark:bg-[#050C1B] dark:text-slate-300 dark:hover:border-white/[0.22]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="sc-name"
                    className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                  >
                    Item Name
                  </label>
                  <input
                    id="sc-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={activeCatMeta.placeholder}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="sc-qty"
                    className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                  >
                    Qty &amp; Unit
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="sc-qty"
                      type="number"
                      inputMode="decimal"
                      min="0.1"
                      step="any"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className={`${INPUT_CLASS} px-2.5 font-semibold tabular-nums`}
                    />
                    <select
                      aria-label="Unit"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="min-h-[44px] w-[76px] shrink-0 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-white/[0.14] dark:bg-[#050C1B] dark:text-white dark:focus:border-[#38BDF8] dark:focus:bg-[#0A1830]"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option
                          key={u}
                          value={u}
                          className="bg-white text-[#0F172A] dark:bg-[#08142B] dark:text-white"
                        >
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sc-price"
                    className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                  >
                    Price / {unit} ({symbol})
                  </label>
                  <input
                    id="sc-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0"
                    className={`${INPUT_CLASS} font-semibold tabular-nums`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="sc-disc"
                    className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                  >
                    Discount % (opt.)
                  </label>
                  <input
                    id="sc-disc"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="any"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    placeholder="0%"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowExtras((prev) => !prev)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] dark:text-[#7DD3FC] dark:hover:bg-white/[0.06]"
                >
                  <Percent className="h-3.5 w-3.5" />
                  <span>
                    {showExtras
                      ? 'Hide Coupon / Tax / Fee'
                      : 'Add Coupon, Tax / VAT or Delivery Fee'}
                  </span>
                </button>

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] dark:bg-[#38BDF8] dark:text-[#041226] dark:hover:bg-[#7DD3FC]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Item</span>
                </button>
              </div>

              {/* Optional Checkout Adjustments */}
              {(showExtras || hasExtras) && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 dark:border-white/[0.08] dark:bg-[#050C1B] sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="sc-coupon"
                      className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                    >
                      Extra Coupon Off ({symbol})
                    </label>
                    <input
                      id="sc-coupon"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={state.couponOff}
                      onChange={(e) => setState((prev) => ({ ...prev, couponOff: e.target.value }))}
                      placeholder="0"
                      className={INPUT_COMPACT_CLASS}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sc-tax"
                      className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                    >
                      Tax / VAT (%)
                    </label>
                    <input
                      id="sc-tax"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="any"
                      value={state.taxPct}
                      onChange={(e) => setState((prev) => ({ ...prev, taxPct: e.target.value }))}
                      placeholder="0%"
                      className={INPUT_COMPACT_CLASS}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sc-fee"
                      className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-slate-400"
                    >
                      Delivery / Bag Fee ({symbol})
                    </label>
                    <input
                      id="sc-fee"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={state.extraFee}
                      onChange={(e) => setState((prev) => ({ ...prev, extraFee: e.target.value }))}
                      placeholder="0"
                      className={INPUT_COMPACT_CLASS}
                    />
                  </div>
                </div>
              )}
            </form>

            {/* Item List */}
            <section className="space-y-2.5">
              {state.items.length === 0 ? (
                <div className="rounded-2xl border border-[#CBD5E1] bg-white px-6 py-10 text-center dark:border-white/[0.08] dark:bg-[#08142B]">
                  <ShoppingBag className="mx-auto mb-2.5 h-8 w-8 text-[#64748B] dark:text-slate-500" />
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    No items added yet
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-[#475569] dark:text-slate-400">
                    Pick Grocery, Medicine, or Clothes above and enter prices to track your budget.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      Tap a unit price to edit it directly.
                    </p>
                    {!confirmClear ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                      >
                        Clear All
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[#DC2626] dark:text-rose-300">
                          Clear all items?
                        </span>
                        <button
                          type="button"
                          onClick={handleClearAll}
                          className="min-h-[34px] rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="min-h-[34px] rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium text-[#334155] dark:border-white/15 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {state.items.map((item) => {
                      const lineTotal = computeLineTotal(item);
                      const isEditing = editingPriceId === item.id;
                      const meta = CATEGORY_META_MAP[item.category];
                      const CatIcon = meta.icon;

                      return (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ duration: 0.2 }}
                          className={`rounded-2xl border p-3.5 transition-colors ${
                            item.checked
                              ? 'border-[#0F766E]/30 bg-[#F0FDFA] opacity-85 dark:border-[#34E89E]/25 dark:bg-[#08142B]/65'
                              : 'border-[#CBD5E1] bg-white dark:border-white/[0.08] dark:bg-[#08142B]'
                          }`}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleChecked(item.id)}
                                aria-label={
                                  item.checked
                                    ? `Uncheck ${item.name}`
                                    : `Mark ${item.name} bought`
                                }
                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                  item.checked
                                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#34E89E] dark:bg-[#34E89E] dark:text-[#041810]'
                                    : 'border-[#94A3B8] bg-[#F8FAFC] text-transparent hover:border-[#1D4ED8] dark:border-white/25 dark:bg-[#050C1B] dark:hover:border-[#38BDF8]'
                                }`}
                              >
                                <Check className="h-4 w-4 stroke-[3]" />
                              </button>

                              <div className="min-w-0">
                                <p
                                  className={`truncate text-sm font-bold ${
                                    item.checked
                                      ? 'text-[#64748B] line-through dark:text-slate-400'
                                      : 'text-[#0F172A] dark:text-white'
                                  }`}
                                >
                                  {item.name}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#475569] dark:text-slate-400">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold ${meta.badgeClass}`}
                                  >
                                    <CatIcon className="h-3 w-3" />
                                    {meta.label}
                                  </span>

                                  {isEditing ? (
                                    <span className="inline-flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="any"
                                        value={editingPriceDraft}
                                        onChange={(e) => setEditingPriceDraft(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') saveEditedPrice(item.id);
                                          if (e.key === 'Escape') setEditingPriceId(null);
                                        }}
                                        autoFocus
                                        className="w-24 rounded-md border border-[#1D4ED8] bg-white px-2 py-0.5 text-xs tabular-nums text-[#0F172A] focus:bg-white focus:outline-none dark:border-[#38BDF8] dark:bg-[#050C1B] dark:text-white dark:focus:bg-[#0A1830]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => saveEditedPrice(item.id)}
                                        className="rounded bg-[#1D4ED8] px-2 py-0.5 text-[11px] font-bold text-white dark:bg-[#38BDF8] dark:text-[#041226]"
                                      >
                                        Save
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPriceId(item.id);
                                        setEditingPriceDraft(String(item.unitPrice));
                                      }}
                                      className="whitespace-nowrap rounded-md border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#1D4ED8] hover:border-[#1D4ED8] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#38BDF8]"
                                    >
                                      {formatAmount(item.unitPrice)} / {item.unit}
                                    </button>
                                  )}

                                  {item.discountPct > 0 && (
                                    <span className="rounded-md bg-[#0F766E]/12 px-1.5 py-0.5 text-[10.5px] font-bold text-[#0F766E] dark:bg-[#34E89E]/15 dark:text-[#6EE7B7]">
                                      -{item.discountPct}%
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                              <div className="flex items-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 dark:border-white/[0.12] dark:bg-[#050C1B]">
                                <button
                                  type="button"
                                  onClick={() => adjustQty(item.id, -1)}
                                  aria-label={`Decrease quantity of ${item.name}`}
                                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#334155] hover:bg-[#E2E8F0] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[58px] px-1.5 text-center text-xs font-bold tabular-nums text-[#0F172A] dark:text-white">
                                  {item.quantity} {item.unit}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustQty(item.id, 1)}
                                  aria-label={`Increase quantity of ${item.name}`}
                                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#334155] hover:bg-[#E2E8F0] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <p className="min-w-[78px] whitespace-nowrap text-end text-sm font-extrabold tabular-nums text-[#1D4ED8] dark:text-[#38BDF8]">
                                {formatAmount(lineTotal)}
                              </p>

                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                aria-label={`Delete ${item.name}`}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#CBD5E1] text-[#64748B] hover:border-red-300 hover:bg-red-50 hover:text-[#DC2626] dark:border-white/[0.1] dark:text-slate-400 dark:hover:border-rose-400/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {/* Checkout Breakdown Summary */}
                  {(totals.itemsDiscountSaved > 0 || hasExtras) && (
                    <div className="space-y-1.5 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-xs dark:border-white/[0.08] dark:bg-[#08142B]">
                      <div className="flex justify-between text-[#475569] dark:text-slate-400">
                        <span>Items Subtotal</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-[#0F172A] dark:text-white">
                          {formatAmount(totals.itemsSubtotal)}
                        </span>
                      </div>
                      {totals.itemsDiscountSaved > 0 && (
                        <div className="flex justify-between text-[#0F766E] dark:text-[#6EE7B7]">
                          <span>Item Discounts Saved</span>
                          <span className="whitespace-nowrap font-semibold tabular-nums">
                            -{formatAmount(totals.itemsDiscountSaved)}
                          </span>
                        </div>
                      )}
                      {totals.couponOff > 0 && (
                        <div className="flex justify-between text-[#0F766E] dark:text-[#6EE7B7]">
                          <span>Coupon Applied</span>
                          <span className="whitespace-nowrap font-semibold tabular-nums">
                            -{formatAmount(totals.couponOff)}
                          </span>
                        </div>
                      )}
                      {totals.taxPct > 0 && (
                        <div className="flex justify-between text-[#475569] dark:text-slate-400">
                          <span>Tax / VAT ({totals.taxPct}%)</span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-[#0F172A] dark:text-white">
                            +{formatAmount(totals.taxAmount)}
                          </span>
                        </div>
                      )}
                      {totals.extraFee > 0 && (
                        <div className="flex justify-between text-[#475569] dark:text-slate-400">
                          <span>Delivery / Bag Fee</span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-[#0F172A] dark:text-white">
                            +{formatAmount(totals.extraFee)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-[#E2E8F0] pt-2 text-sm font-extrabold text-[#0F172A] dark:border-white/[0.08] dark:text-white">
                        <span>Final Estimated Total</span>
                        <span className="whitespace-nowrap tabular-nums text-[#1D4ED8] dark:text-[#38BDF8]">
                          {formatAmount(totals.grandTotal)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Category Spend Breakdown */}
                  {totals.byCategory.length > 0 && (
                    <div className="space-y-2.5 rounded-2xl border border-[#CBD5E1] bg-white p-4 dark:border-white/[0.08] dark:bg-[#08142B]">
                      <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                        Category Breakdown
                      </h3>
                      <div className="space-y-2.5">
                        {totals.byCategory.map((row) => {
                          const meta = CATEGORY_META_MAP[row.category];
                          const CatIcon = meta.icon;
                          return (
                            <div key={row.category} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155] dark:text-slate-200">
                                  <CatIcon className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#38BDF8]" />
                                  {meta.label}
                                </span>
                                <span className="whitespace-nowrap tabular-nums text-[#475569] dark:text-slate-300">
                                  <strong className="text-[#0F172A] dark:text-white">
                                    {formatAmount(row.total)}
                                  </strong>{' '}
                                  ({row.sharePct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-white/[0.08]">
                                <motion.div
                                  initial={false}
                                  animate={{ width: `${row.sharePct}%` }}
                                  transition={{ duration: 0.35, ease: 'easeOut' }}
                                  className={`h-full rounded-full bg-gradient-to-r ${meta.barClass}`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </motion.div>
        ) : (
          <motion.section
            key="tab-prices-news"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="space-y-4"
          >
            {/* Prices News Toolbar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#08142B] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white sm:text-base">
                  <Newspaper className="h-4 w-4 shrink-0 text-[#1D4ED8] dark:text-[#38BDF8]" />
                  <span>Live Prices News{pricesCountryName ? ` · ${pricesCountryName}` : ''}</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                  Real-time Grocery, Medicine &amp; Clothes price updates with original official links.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadPriceNews(priceFilter, true)}
                disabled={pricesLoading}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-xs font-bold text-[#0F172A] transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-60 dark:border-white/[0.14] dark:bg-[#050C1B] dark:text-white dark:hover:border-[#38BDF8] dark:hover:text-[#38BDF8]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${pricesLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Category Filter Chips: All | Grocery | Medicine | Clothes */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPriceFilter('All')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-all ${
                  priceFilter === 'All'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm dark:border-[#38BDF8] dark:bg-[#38BDF8] dark:text-[#041226]'
                    : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#94A3B8] dark:border-white/[0.1] dark:bg-[#08142B] dark:text-slate-300'
                }`}
              >
                <span>All</span>
              </button>

              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = priceFilter === cat.newsTag;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPriceFilter(cat.newsTag)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-all ${
                      isSelected
                        ? cat.activeBtnClass
                        : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#94A3B8] dark:border-white/[0.1] dark:bg-[#08142B] dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Loading Skeleton */}
            {pricesLoading && (
              <div className="space-y-3">
                <div className="overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white dark:border-white/[0.08] dark:bg-[#08142B]">
                  <div className="aspect-[16/9] w-full animate-pulse bg-[#E2E8F0] dark:bg-white/[0.06]" />
                  <div className="space-y-2 p-4">
                    <div className="h-4 w-24 animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.08]" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.08]" />
                    <div className="h-3.5 w-full animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.06]" />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="flex gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-3 dark:border-white/[0.08] dark:bg-[#08142B]"
                    >
                      <div className="h-24 w-24 shrink-0 animate-pulse rounded-xl bg-[#E2E8F0] dark:bg-white/[0.06]" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-3.5 w-1/3 animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.08]" />
                        <div className="h-4 w-full animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.08]" />
                        <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#E2E8F0] dark:bg-white/[0.06]" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error State */}
            {!pricesLoading && pricesError && (
              <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-rose-500/30 dark:bg-rose-500/10 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-rose-300" />
                  <p className="text-xs font-medium text-[#991B1B] dark:text-rose-200">
                    {pricesError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadPriceNews(priceFilter, true)}
                  className="shrink-0 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* Empty State */}
            {!pricesLoading && !pricesError && priceNews.length === 0 && (
              <div className="rounded-2xl border border-[#CBD5E1] bg-white px-6 py-10 text-center dark:border-white/[0.08] dark:bg-[#08142B]">
                <Newspaper className="mx-auto mb-2.5 h-8 w-8 text-[#64748B] dark:text-slate-500" />
                <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                  No price news found for {priceFilter}
                </p>
                <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
                  Try switching to All or hit Refresh to fetch the latest stories.
                </p>
              </div>
            )}

            {/* Live Price News Feed */}
            {!pricesLoading && !pricesError && leadArticle && (
              <div className="space-y-3">
                {/* Lead Feature Card */}
                {(() => {
                  const safeUrl = sanitizeNewsUrl(leadArticle.url);
                  const catKey = leadArticle.priceTag
                    ? PRICE_TAG_TO_CAT[leadArticle.priceTag]
                    : 'grocery';
                  const meta = CATEGORY_META_MAP[catKey];
                  const CatIcon = meta.icon;
                  return (
                    <article className="group overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm transition-colors hover:border-[#1D4ED8]/60 dark:border-[#1E3A5F] dark:bg-[#08142B] dark:hover:border-[#38BDF8]/50">
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(leadArticle)}
                        className="block w-full text-start"
                      >
                        {renderArticleImage(leadArticle, 'aspect-[16/9] w-full')}
                      </button>

                      <div className="space-y-2.5 p-4">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold ${meta.badgeClass}`}
                          >
                            <CatIcon className="h-3 w-3" />
                            {leadArticle.priceTag || meta.label}
                          </span>
                          <span className="font-semibold text-[#334155] dark:text-slate-300">
                            {leadArticle.source}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(leadArticle.publishedAt)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedArticle(leadArticle)}
                          className="block w-full text-start text-base font-extrabold leading-snug text-[#0F172A] transition-colors hover:text-[#1D4ED8] dark:text-white dark:hover:text-[#38BDF8] sm:text-lg"
                        >
                          {leadArticle.title}
                        </button>

                        <p className="line-clamp-3 text-xs leading-relaxed text-[#475569] dark:text-slate-300 sm:text-[13px]">
                          {leadArticle.summary}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setSelectedArticle(leadArticle)}
                            className="inline-flex min-h-[36px] items-center rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-bold text-[#0F172A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-white/[0.12] dark:bg-[#050C1B] dark:text-slate-200 dark:hover:border-[#38BDF8] dark:hover:text-[#38BDF8]"
                          >
                            Read Details
                          </button>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-bold text-white hover:bg-[#1E40AF] dark:bg-[#38BDF8] dark:text-[#041226] dark:hover:bg-[#7DD3FC]"
                            >
                              <span>
                                Original · {leadArticle.sourceDomain || leadArticle.source}
                              </span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })()}

                {/* Remaining Live Price Stories */}
                {restArticles.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {restArticles.map((article) => {
                      const safeUrl = sanitizeNewsUrl(article.url);
                      const catKey = article.priceTag
                        ? PRICE_TAG_TO_CAT[article.priceTag]
                        : 'grocery';
                      const meta = CATEGORY_META_MAP[catKey];
                      const CatIcon = meta.icon;

                      return (
                        <article
                          key={article.id}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm transition-colors hover:border-[#1D4ED8]/50 dark:border-white/[0.08] dark:bg-[#08142B] dark:hover:border-[#38BDF8]/45"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedArticle(article)}
                            className="block w-full text-start"
                          >
                            {renderArticleImage(article, 'aspect-[16/10] w-full', true)}
                          </button>

                          <div className="flex flex-1 flex-col gap-2 p-3.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-bold ${meta.badgeClass}`}
                              >
                                <CatIcon className="h-2.5 w-2.5" />
                                {article.priceTag || meta.label}
                              </span>
                              <span className="truncate font-semibold text-[#334155] dark:text-slate-300">
                                {article.source}
                              </span>
                              <span className="text-[#64748B] dark:text-slate-400">
                                · {formatRelativeTime(article.publishedAt)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedArticle(article)}
                              className="line-clamp-2 text-start text-sm font-bold leading-snug text-[#0F172A] hover:text-[#1D4ED8] dark:text-white dark:hover:text-[#38BDF8]"
                            >
                              {article.title}
                            </button>

                            <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-[#475569] dark:text-slate-400">
                              {article.summary}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedArticle(article)}
                                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-white/[0.12] dark:bg-[#050C1B] dark:text-slate-200 dark:hover:border-[#38BDF8]"
                              >
                                Details
                              </button>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-full items-center gap-1 rounded-lg bg-[#1D4ED8]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white dark:bg-[#38BDF8]/15 dark:text-[#7DD3FC] dark:hover:bg-[#38BDF8] dark:hover:text-[#041226]"
                                >
                                  <span className="truncate">
                                    Official · {article.sourceDomain || article.source}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Price News Detail Modal */}
      <AnimatePresence>
        {selectedArticle && (
          <motion.div
            key="price-news-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedArticle(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={selectedArticle.title}
              className="relative max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-[#1E3A5F] dark:bg-[#08142B]"
            >
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Close news details"
                className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>

              {renderArticleImage(selectedArticle, 'aspect-[16/9] w-full')}

              <div className="space-y-3 p-4 sm:p-5">
                {(() => {
                  const catKey = selectedArticle.priceTag
                    ? PRICE_TAG_TO_CAT[selectedArticle.priceTag]
                    : 'grocery';
                  const meta = CATEGORY_META_MAP[catKey];
                  const CatIcon = meta.icon;
                  return (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold ${meta.badgeClass}`}
                      >
                        <CatIcon className="h-3.5 w-3.5" />
                        {selectedArticle.priceTag || meta.label}
                      </span>
                      <span className="font-semibold text-[#334155] dark:text-slate-200">
                        {selectedArticle.source}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        {formatRelativeTime(selectedArticle.publishedAt)}
                      </span>
                    </div>
                  );
                })()}

                <h3 className="text-lg font-extrabold leading-snug text-[#0F172A] dark:text-white">
                  {selectedArticle.title}
                </h3>

                <p className="text-sm leading-relaxed text-[#334155] dark:text-slate-300">
                  {selectedArticle.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E2E8F0] pt-3 dark:border-white/[0.08]">
                  {sanitizeNewsUrl(selectedArticle.url) && (
                    <a
                      href={sanitizeNewsUrl(selectedArticle.url) as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-[#1E40AF] dark:bg-[#38BDF8] dark:text-[#041226] dark:hover:bg-[#7DD3FC]"
                    >
                      <span>
                        Open Original · {selectedArticle.sourceDomain || selectedArticle.source}
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(null)}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-[#CBD5E1] px-4 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9] dark:border-white/[0.14] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
