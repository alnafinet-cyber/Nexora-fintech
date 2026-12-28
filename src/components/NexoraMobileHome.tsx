import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Menu,
  Newspaper,
  RefreshCw,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  TrendingDown,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
} from 'framer-motion';
import nexoraAiRobotImg from '../assets/images/nexora_ai_robot_1797848184159.jpg';
import knowledgeBudgetCoinsImg from '../assets/images/knowledge_budget_coins_1797848186140.jpg';
import { getCurrencyByCode } from '../data/countries';
import { getCountryShoppingConfig } from '../data/countryRetailers';
import { KNOWLEDGE_ARTICLES, type KnowledgeArticle } from '../data/knowledgeArticles';
import {
  CATEGORY_META,
  fetchLiveDiscountNews,
  formatNewsPublishedDate,
  getSourceDomainLabel,
  inferNewsHasDiscount,
  isPriceOrDiscountNewsItem,
  listDiscountNews,
  matchesCountryFilter,
  mergeDiscountNewsStreams,
  sanitizeNewsSourceUrl,
} from '../services/discountNewsService';
import type {
  AppPage,
  CalculatorRecord,
  DiscountNewsCategory,
  DiscountNewsItem,
  SavedInvestment,
  SavedProduct,
  SettingsTab,
  UserProfile,
} from '../types';
import { ArticleReaderModal } from './LearnView';
import { NexoraBrandBanner, NexoraWordmark } from './NexoraBrand';
import { AnimatedCounter } from './home/AnimatedCounter';
import { DailyMoneyUtility } from './home/HomeLiveTools';
import { getHeroTimeOfDay, NexoraHeroVault } from './home/NexoraHeroVault';
import { NexoraHomeAtmosphere } from './home/NexoraHomeAtmosphere';
import { SpotlightCard } from './home/SpotlightCard';
import {
  CalculateLiveMotion,
  DiscountLiveMotion,
  InvestmentLiveMotion,
} from './motion/OptionMotionVisuals';
import { SavingsEmblem } from './icons/OptionEmblems';
import { useLanguage } from '../i18n';

type TimeRange = 'this_month' | 'last_3_months' | 'all_time';

interface NexoraMobileHomeProps {
  user: UserProfile | null;
  calcHistory: CalculatorRecord[];
  savedProducts: SavedProduct[];
  savedInvestments: SavedInvestment[];
  onNavigate: (page: AppPage) => void;
  onOpenDealsSearch: (query: string) => void;
  onOpenAssistant: () => void;
  onOpenProfile: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onOpenMenu: () => void;
}

function getGreetingKey(
  date: Date = new Date()
): 'home.greetingMorning' | 'home.greetingAfternoon' | 'home.greetingEvening' {
  const phase = getHeroTimeOfDay(date);
  if (phase === 'morning') return 'home.greetingMorning';
  if (phase === 'afternoon') return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatClockLabel(date: Date, locale: string): string {
  try {
    const day = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
    const time = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
    return `${day} · ${time}`;
  } catch {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

function formatRelativeChecked(iso: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

function readLivePlannerTotals(currencyCode: string): {
  income: number;
  expenses: number;
  personaLabel: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const personaRaw = window.localStorage.getItem('nexora_calc_v2_persona') || 'student';
    const key = `nexora_calc_v2_${currencyCode.toUpperCase()}_${personaRaw}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      incomes?: Array<{ amount?: unknown }>;
      categories?: Array<{ amount?: unknown }>;
    };
    const income = Array.isArray(parsed.incomes)
      ? parsed.incomes.reduce((acc, item) => acc + toNum(item?.amount), 0)
      : 0;
    const expenses = Array.isArray(parsed.categories)
      ? parsed.categories.reduce((acc, item) => acc + toNum(item?.amount), 0)
      : 0;
    if (income <= 0 && expenses <= 0) return null;
    const labels: Record<string, string> = {
      student: 'Student',
      'part-time': 'Part-Time',
      'job-holder': 'Job Holder',
      professional: 'Professional',
    };
    return {
      income,
      expenses,
      personaLabel: labels[personaRaw] || 'Personal',
    };
  } catch {
    return null;
  }
}

const CARD_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const NexoraMobileHome: React.FC<NexoraMobileHomeProps> = ({
  user,
  calcHistory,
  savedProducts,
  savedInvestments,
  onNavigate,
  onOpenDealsSearch: _onOpenDealsSearch,
  onOpenAssistant,
  onOpenProfile,
  onOpenAuth,
  onOpenSettings,
  onOpenMenu,
}) => {
  const { t, locale, isRtl } = useLanguage();
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>('this_month');
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle | null>(null);
  const [articleIdx, setArticleIdx] = useState(0);
  const [nowTick, setNowTick] = useState(() => new Date());

  // Live Deals state (real backend feed for user's country — never invents fake deals)
  const countryCode = (user?.countryCode || 'US').toUpperCase();
  const currencyCode = (user?.currencyCode || 'USD').toUpperCase();
  const countryConfig = useMemo(() => getCountryShoppingConfig(countryCode), [countryCode]);
  const currency = getCurrencyByCode(currencyCode);
  const symbol = currency.symbol || '$';

  const [newsItems, setNewsItems] = useState<DiscountNewsItem[]>([]);
  const [newsCheckedAt, setNewsCheckedAt] = useState<string | null>(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsSlideIdx, setNewsSlideIdx] = useState(0);
  const [newsPaused, setNewsPaused] = useState(false);

  // Scroll-linked physical depth for the machined Hero Vault centerpiece
  const { scrollYProgress } = useScroll();

  // Real local clock update every 15s + instant sync when returning to the tab
  useEffect(() => {
    const syncClock = () => setNowTick(new Date());
    const id = window.setInterval(syncClock, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', syncClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', syncClock);
    };
  }, []);

  const fsNewsRef = useRef<DiscountNewsItem[]>([]);
  const liveNewsRef = useRef<DiscountNewsItem[]>([]);

  const applyMergedHomeNews = useCallback(
    (fetchedAtIso?: string) => {
      const merged = mergeDiscountNewsStreams(fsNewsRef.current, liveNewsRef.current).filter(
        isPriceOrDiscountNewsItem
      );
      const prioritized = [...merged].sort((a, b) => {
        const aMatch = matchesCountryFilter(a.country, countryCode) ? 1 : 0;
        const bMatch = matchesCountryFilter(b.country, countryCode) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      });
      setNewsItems(prioritized.slice(0, 6));
      if (fetchedAtIso) {
        setNewsCheckedAt(fetchedAtIso);
      }
      setNewsSlideIdx(0);
    },
    [countryCode]
  );

  // Load Firestore discount_news and live web news independently so updates appear instantly
  const loadDiscountNews = useCallback(
    async (refresh = false, signal?: AbortSignal) => {
      setNewsLoading(true);
      let pending = 2;
      const done = () => {
        pending -= 1;
        if (pending <= 0 && !signal?.aborted) {
          setNewsLoading(false);
        }
      };

      const fsTask = listDiscountNews({ pageSize: 12 })
        .then((page) => {
          if (signal?.aborted) return;
          fsNewsRef.current = page.items;
          applyMergedHomeNews(new Date().toISOString());
        })
        .catch(() => {
          // Keep live news cleanly if Firestore is temporarily unavailable
        })
        .finally(done);

      const liveTask = fetchLiveDiscountNews({ countryCode, refresh, signal })
        .then((res) => {
          if (signal?.aborted) return;
          liveNewsRef.current = res.items;
          applyMergedHomeNews(res.fetchedAt || new Date().toISOString());
        })
        .catch(() => {
          // Keep saved Firestore news cleanly if live web fails
        })
        .finally(done);

      await Promise.allSettled([fsTask, liveTask]);
    },
    [countryCode, applyMergedHomeNews]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadDiscountNews(false, ctrl.signal);
    return () => ctrl.abort();
  }, [loadDiscountNews]);

  // Smooth auto-rotate for news spotlight carousel (pauses on hover/focus)
  useEffect(() => {
    if (newsItems.length <= 1 || newsPaused) return;
    const id = window.setInterval(() => {
      setNewsSlideIdx((prev) => (prev + 1) % newsItems.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [newsItems.length, newsPaused]);

  const heroTimeOfDay = getHeroTimeOfDay(nowTick);
  const greetingPrefix = `${t(getGreetingKey(nowTick))},`;
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || '';
  const timeRangeLabels: Record<TimeRange, string> = useMemo(
    () => ({
      this_month: locale.startsWith('en') ? 'This Month' : '1M',
      last_3_months: locale.startsWith('en') ? 'Last 3 Months' : '3M',
      all_time: t('home.allTime'),
    }),
    [locale, t]
  );

  // Honest aggregation from saved calculator history (supports NEW Student Planner + legacy format)
  // and cleanly reflects live in-progress planner inputs when no saved snapshot exists yet.
  const metrics = useMemo(() => {
    const now = new Date();
    const filtered = calcHistory.filter((rec) => {
      if (timeRange === 'all_time') return true;
      const d = new Date(rec.createdAt);
      if (Number.isNaN(d.getTime())) return true;
      if (timeRange === 'this_month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      const cutoff = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      return d >= cutoff;
    });

    let income = 0;
    let expenses = 0;
    let savings = 0;
    let latestNetWorth: number | null = null;
    const points: number[] = [];

    for (const rec of filtered) {
      const inp = rec.inputs || {};
      if (rec.calculatorType === 'income-expense') {
        if (Array.isArray(inp.incomes) || Array.isArray(inp.categories)) {
          const inc = Array.isArray(inp.incomes)
            ? (inp.incomes as Array<{ amount?: unknown }>).reduce((s, x) => s + toNum(x?.amount), 0)
            : 0;
          const exp = Array.isArray(inp.categories)
            ? (inp.categories as Array<{ amount?: unknown }>).reduce((s, x) => s + toNum(x?.amount), 0)
            : 0;
          income += inc;
          expenses += exp;
          const net = Math.max(0, inc - exp);
          savings += net;
          points.push(inc - exp);
        } else {
          const inc = toNum(inp.ieIncome) + toNum(inp.ieExtra);
          const exp =
            toNum(inp.ieHousing) +
            toNum(inp.ieFood) +
            toNum(inp.ieTransport) +
            toNum(inp.ieUtilities) +
            toNum(inp.ieOther);
          income += inc;
          expenses += exp;
          points.push(inc - exp);
        }
      } else if (rec.calculatorType === 'savings') {
        const sav = toNum(inp.sInitial) + toNum(inp.sMonthly);
        savings += sav;
        points.push(sav);
      } else if (rec.calculatorType === 'budget') {
        const bSav = toNum(inp.bSavings);
        if (bSav > 0) savings += bSav;
      } else if (rec.calculatorType === 'net-worth' && latestNetWorth === null) {
        const assets =
          toNum(inp.nwCash) +
          toNum(inp.nwBank) +
          toNum(inp.nwInvestments) +
          toNum(inp.nwProperty) +
          toNum(inp.nwOtherAssets);
        const liab = toNum(inp.nwLoans) + toNum(inp.nwDebts) + toNum(inp.nwOtherLiab);
        latestNetWorth = Math.max(0, assets - liab);
      }
    }

    let sourceLabel = t('home.savedEstimate');
    let fromLivePlanner = false;

    if (filtered.length === 0) {
      const livePlan = readLivePlannerTotals(currencyCode);
      if (livePlan) {
        income = livePlan.income;
        expenses = livePlan.expenses;
        savings = Math.max(0, income - expenses);
        fromLivePlanner = true;
        sourceLabel = `Live from your ${livePlan.personaLabel} Expense Planner`;
      }
    }

    const netCash = Math.max(0, income - expenses);
    const balance = latestNetWorth !== null ? latestNetWorth : netCash;
    const spendRatioPct =
      income > 0 ? Math.min(100, Math.round((expenses / income) * 100)) : 0;

    return {
      balance,
      income,
      expenses,
      savings,
      spendRatioPct,
      points: points.reverse(),
      hasData: filtered.length > 0 || fromLivePlanner,
      fromLivePlanner,
      sourceLabel,
    };
  }, [calcHistory, timeRange, currencyCode, t]);

  // Smooth ascending sparkline
  const sparkline = useMemo(() => {
    const raw =
      metrics.points.length >= 3
        ? metrics.points.slice(-6)
        : metrics.income > 0
        ? [
            Math.max(5, metrics.income * 0.25),
            Math.max(8, metrics.expenses * 0.45),
            Math.max(10, metrics.income * 0.65),
            Math.max(6, metrics.balance * 0.8),
            Math.max(12, metrics.balance),
          ]
        : [14, 30, 22, 34, 46, 62];
    const min = Math.min(...raw);
    const max = Math.max(...raw);
    const span = max - min || 1;
    const width = 152;
    const height = 56;
    const coords = raw.map((val, idx) => {
      const x = (idx / (raw.length - 1)) * (width - 12) + 6;
      const normalized = (val - min) / span;
      const y = height - 8 - normalized * (height - 18);
      return { x, y };
    });

    let linePath = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpx = (prev.x + curr.x) / 2;
      linePath += ` C ${cpx} ${prev.y}, ${cpx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`;
    return { linePath, areaPath, coords, width, height };
  }, [metrics.points, metrics.income, metrics.expenses, metrics.balance]);

  const notificationsCount =
    calcHistory.slice(0, 2).length +
    savedProducts.filter((p) => p.priceAlertEnabled).length +
    savedInvestments.filter((i) => i.priceAlertEnabled).length;

  const activeNews = newsItems[newsSlideIdx] || null;
  const activeNewsHasDiscount = activeNews
    ? inferNewsHasDiscount(
        activeNews.hasDiscount,
        activeNews.title,
        activeNews.summary,
        activeNews.impactTag
      )
    : false;
  const activeNewsSafeUrl = activeNews ? sanitizeNewsSourceUrl(activeNews.sourceUrl) : null;
  const featuredArticle = KNOWLEDGE_ARTICLES[articleIdx % KNOWLEDGE_ARTICLES.length];

  const handleProfileClick = () => {
    if (user) {
      onOpenProfile();
    } else {
      onOpenAuth('login');
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="nx-home-canvas relative min-h-screen w-full overflow-x-clip text-white">
        {/* Architectural dot-matrix plane & subtle diagonal optical caustics */}
        <NexoraHomeAtmosphere />

        <div className="relative mx-auto w-full max-w-md px-4 pt-3 pb-28 sm:max-w-2xl sm:px-6 lg:max-w-5xl lg:px-8 lg:pt-6 lg:pb-12">
          {/* Top Mobile Header (hidden on md+ where desktop workspace header sits) */}
          <header className="mb-4 flex items-center justify-between md:hidden">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E]"
              aria-label="Nexora fin-calculator home"
            >
              <NexoraWordmark compact stacked />
            </button>

            <div className="flex items-center gap-0.5">

              <button
                type="button"
                aria-label={t('nav.notifications')}
                onClick={() => setNotificationsOpen(true)}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24]"
              >
                <Bell className="h-[20px] w-[20px]" strokeWidth={1.9} />
                {notificationsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[#B45309] ring-2 ring-white dark:bg-[#FBBF24] dark:ring-[#05080F]"
                  />
                )}
              </button>

              <button
                type="button"
                aria-label={user ? t('nav.profile') : t('auth.signInTitle')}
                onClick={handleProfileClick}
                className="inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[#1D4ED8]/30 bg-[#EEF4FC] text-[#0F172A] shadow-[0_4px_12px_rgba(15,23,42,0.08)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] dark:border-[#38BDF8]/45 dark:bg-[linear-gradient(135deg,#0B2438_0%,#0B2620_52%,#2A1F0D_100%)] dark:text-white dark:shadow-[0_0_16px_rgba(56,189,248,0.22)] dark:focus-visible:ring-[#34E89E]"
              >
                {user?.avatarDataUrl ? (
                  <img
                    src={user.avatarDataUrl}
                    alt={user.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-[18px] w-[18px] text-[#0F172A] dark:text-white" />
                )}
              </button>

              <button
                type="button"
                aria-label={t('nav.openMenu')}
                onClick={onOpenMenu}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/5 hover:text-[#34E89E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E]"
              >
                <Menu className="h-[21px] w-[21px]" strokeWidth={2} />
              </button>
            </div>
          </header>

          {/* Hero Section with Machined Nexora Infinity-Growth Vault */}
          <section className="relative grid grid-cols-[1.12fr_0.95fr] items-center gap-3 pb-4 pt-1 sm:grid-cols-[1.2fr_1fr] sm:gap-6 sm:pb-6 lg:grid-cols-[1.25fr_0.95fr] lg:pb-7">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: CARD_EASE }}
              className="relative z-10 min-w-0"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-medium text-[#9DD3E8]">
                <span>{formatClockLabel(nowTick, locale)}</span>
                <span aria-hidden="true" className="text-[#FBBF24]">·</span>
                <span className="text-[#DDE7F0]">{countryConfig.flag} {countryConfig.countryName}</span>
                <span aria-hidden="true" className="hidden text-[#34E89E] sm:inline">·</span>
                <span className="hidden font-mono-num text-[#FDE68A] sm:inline">{currencyCode}</span>
              </div>

              <p className="mt-1.5 text-[16px] font-medium leading-snug text-[#CBD8E6] sm:text-xl lg:text-[22px]">
                {greetingPrefix}
              </p>
              <h1 className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[29px] font-extrabold leading-[1.08] tracking-[-0.025em] text-[var(--nx-text)] sm:text-4xl lg:text-[46px]">
                <span className="max-w-full truncate bg-gradient-to-r from-[#0F766E] via-[#1D4ED8] to-[#B45309] bg-clip-text text-transparent dark:from-[#ECFDF5] dark:via-[#BAE6FD] dark:to-[#FEF3C7]">
                  {firstName ? `${firstName}!` : `${t('home.welcomeGuest')}!`}
                </span>
                <span
                  role="img"
                  aria-label="waving hand"
                  className="nx-wave-greet text-[25px] sm:text-[32px] lg:text-[38px]"
                >
                  👋
                </span>
              </h1>
              <p className="mt-2 max-w-[44ch] text-[13px] leading-[1.45] text-[#BCCBD9] sm:text-base">
                {t('home.heroTagline')}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5">
                <motion.button
                  whileHover={{ y: -1, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onNavigate('calculate')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[linear-gradient(110deg,#0F766E_0%,#1D4ED8_54%,#B45309_100%)] px-5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(29,78,216,0.22)] transition-shadow hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] dark:bg-[linear-gradient(110deg,#34E89E_0%,#38BDF8_52%,#FBBF24_100%)] dark:text-[#051018] dark:shadow-[0_8px_28px_rgba(56,189,248,0.28)] dark:hover:shadow-[0_10px_32px_rgba(251,191,36,0.34)] sm:min-h-[46px] sm:px-6 sm:text-sm"
                >
                  <span>Expense Planner</span>
                  <ArrowRight className="h-4 w-4 rtl-flip" strokeWidth={2.3} />
                </motion.button>
              </div>
            </motion.div>

            {/* Machined Obsidian-Glass Hero Centerpiece attached to the official Nexora emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.06, ease: CARD_EASE }}
              className="relative flex items-center justify-end"
            >
              <NexoraHeroVault timeOfDay={heroTimeOfDay} scrollProgress={scrollYProgress} />
            </motion.div>
          </section>

          {/* Main Content Grid */}
          <div className="space-y-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0">
            {/* LEFT COLUMN: Balance + Quick Actions + Daily Money Utility */}
            <div className="space-y-4 lg:col-span-7">
              {/* Animated Balance Card with surface-attached specular rim lighting */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.14, ease: CARD_EASE }}
              >
              <SpotlightCard
                as="section"
                ariaLabel="Your balance overview"
                accentColor="rgba(56, 189, 248, 0.55)"
                className="nx-home-balance-card border border-[#263C50] shadow-[0_14px_40px_rgba(0,0,0,0.48)]"
              >
                {/* Delicate tri-tone prism hairline uniting all three option colors */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none h-[2px] w-full bg-gradient-to-r from-[#34E89E] via-[#38BDF8] to-[#FBBF24]"
                />
                <div className="px-4 pb-3.5 pt-4 sm:px-5 sm:pt-5">
                  {/* Card top bar */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#34E89E_0%,#38BDF8_56%,#FBBF24_100%)] text-[#051018] shadow-[0_0_18px_rgba(56,189,248,0.34)]">
                        <Wallet className="h-[19px] w-[19px]" strokeWidth={2.2} />
                      </span>
                      <span className="text-[15.5px] font-semibold text-white">
                        {t('home.balanceTitle')}
                      </span>
                      <button
                        type="button"
                        aria-label={balanceHidden ? t('auth.showPassword') : t('auth.hidePassword')}
                        onClick={() => setBalanceHidden((v) => !v)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#B7C9C0] transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E]"
                      >
                        {balanceHidden ? (
                          <EyeOff className="h-[18px] w-[18px]" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" />
                        )}
                      </button>
                    </div>

                    {/* Timeframe dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={rangeMenuOpen}
                        onClick={() => setRangeMenuOpen((v) => !v)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#2C455C] bg-[#0B1524]/90 px-3 text-[12px] font-medium text-[#D6E6F5] transition-colors hover:border-[#38BDF8]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                      >
                        <span>{timeRangeLabels[timeRange]}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[#9BB4C9]" />
                      </button>
                      <AnimatePresence>
                        {rangeMenuOpen && (
                          <motion.div
                            role="listbox"
                            aria-label={t('home.balanceTitle')}
                            initial={{ opacity: 0, y: -4, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4, scale: 0.96 }}
                            transition={{ duration: 0.14 }}
                            className="absolute end-0 top-10 z-20 min-w-[144px] overflow-hidden rounded-xl border border-[#2C455C] bg-[#0B1322] p-1 shadow-2xl"
                          >
                            {(Object.keys(timeRangeLabels) as TimeRange[]).map((key) => (
                              <button
                                key={key}
                                type="button"
                                role="option"
                                aria-selected={timeRange === key}
                                onClick={() => {
                                  setTimeRange(key);
                                  setRangeMenuOpen(false);
                                }}
                                className={`flex w-full items-center rounded-lg px-3 py-2 text-start text-xs font-medium transition-colors ${
                                  timeRange === key
                                    ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                                    : 'text-[#CBD9E6] hover:bg-white/5'
                                }`}
                              >
                                {timeRangeLabels[key]}
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Animated counter + self-drawing glowing sparkline */}
                  <div className="mt-2.5 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[34px] font-bold leading-none tracking-[-0.03em] text-white sm:text-[42px]">
                        {balanceHidden ? (
                          <span className="tabular-nums bidi-isolate" dir="ltr">
                            {symbol} ••••
                          </span>
                        ) : (
                          <AnimatedCounter
                            value={metrics.balance}
                            symbol={symbol}
                            decimals={2}
                            locale={locale}
                          />
                        )}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#B7C7C0] sm:text-[12.5px]">
                        <span>{metrics.sourceLabel}</span>
                        {!metrics.hasData && (
                          <button
                            type="button"
                            onClick={() => onNavigate('calculate')}
                            className="font-semibold text-[#34E89E] hover:underline"
                          >
                            Set up →
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Self-drawing animated sparkline */}
                    <svg
                      viewBox={`0 0 ${sparkline.width} ${sparkline.height}`}
                      className="h-[54px] w-[124px] shrink-0 overflow-visible sm:h-[62px] sm:w-[164px]"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="nxSparkFill" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#34E89E" stopOpacity="0.24" />
                          <stop offset="52%" stopColor="#38BDF8" stopOpacity="0.2" />
                          <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.04" />
                        </linearGradient>
                        <linearGradient id="nxSparkStroke" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#34E89E" />
                          <stop offset="52%" stopColor="#38BDF8" />
                          <stop offset="100%" stopColor="#FBBF24" />
                        </linearGradient>
                        <filter id="nxSparkGlow" x="-20%" y="-20%" width="140%" height="140%">
                          <feGaussianBlur stdDeviation="2.4" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>
                      <motion.path
                        key={`area-${timeRange}-${metrics.balance}`}
                        d={sparkline.areaPath}
                        fill="url(#nxSparkFill)"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.65, delay: 0.18 }}
                      />
                      <motion.path
                        id="nx-balance-spark-path"
                        key={`line-${timeRange}-${metrics.balance}`}
                        d={sparkline.linePath}
                        fill="none"
                        stroke="url(#nxSparkStroke)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        filter="url(#nxSparkGlow)"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.95, ease: CARD_EASE }}
                      />
                      {/* True path-attached photon signal gliding along the exact spline */}
                      <circle r="3" fill="#FFFFFF" filter="url(#nxSparkGlow)">
                        <animateMotion dur="3.8s" repeatCount="indefinite" rotate="auto">
                          <mpath href="#nx-balance-spark-path" />
                        </animateMotion>
                      </circle>
                      {sparkline.coords.slice(1).map((pt, i) => {
                        const isLast = i === sparkline.coords.length - 2;
                        const dotColors = ['#34E89E', '#38BDF8', '#60A5FA', '#F59E0B', '#FBBF24'];
                        const dotColor = isLast ? '#FDE68A' : dotColors[i % dotColors.length];
                        return (
                          <motion.circle
                            key={`${timeRange}-${i}`}
                            cx={pt.x}
                            cy={pt.y}
                            r={isLast ? 3.8 : 2.1}
                            fill={dotColor}
                            filter="url(#nxSparkGlow)"
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: isLast ? 1 : 0.78 }}
                            transition={{ delay: 0.25 + i * 0.1, duration: 0.25 }}
                          />
                        );
                      })}
                      {/* Precision radar halo on latest golden coordinate */}
                      {(() => {
                        const last = sparkline.coords[sparkline.coords.length - 1];
                        return (
                          <motion.circle
                            cx={last.x}
                            cy={last.y}
                            r="4"
                            fill="none"
                            stroke="#FBBF24"
                            strokeWidth="1.2"
                            initial={{ scale: 1, opacity: 0.7 }}
                            animate={{ scale: 2.8, opacity: 0 }}
                            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
                            style={{ transformOrigin: `${last.x}px ${last.y}px` }}
                          />
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Spending ratio bar when user has income data */}
                  {metrics.income > 0 && !balanceHidden && (
                    <div className="mt-3 pt-2.5 border-t border-[#1A2F2A]/70">
                      <div className="flex items-center justify-between text-[11px] text-[#9FB8AE]">
                        <span>Spending Ratio</span>
                        <span className="font-mono-num font-semibold text-[#D6EAE2]">
                          {metrics.spendRatioPct}% of income spent
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#091220]">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.min(1, metrics.spendRatioPct / 100) }}
                          transition={{ duration: 0.75, ease: CARD_EASE }}
                          style={{ transformOrigin: 'left center' }}
                          className={`h-full rounded-full ${
                            metrics.spendRatioPct >= 95
                              ? 'bg-[#FF5C5F]'
                              : metrics.spendRatioPct >= 75
                              ? 'bg-[#FBBF24]'
                              : 'bg-gradient-to-r from-[#34E89E] via-[#38BDF8] to-[#FBBF24]'
                          }`}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3-Column Income (Emerald) / Expenses (Coral) / Savings (Champagne Gold) footer strip */}
                <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-[#060B15]/70 px-2 py-3 sm:px-4">
                  <div className="flex items-center justify-center gap-2 px-1">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#34E89E] text-[#051B12]">
                      <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] leading-tight text-[#A5B8C8]">{t('ui.calc.incomeLabel')}</p>
                      <p className="truncate text-[13.5px] font-bold text-white sm:text-[14.5px]">
                        {balanceHidden ? (
                          <span className="tabular-nums">{symbol} ••</span>
                        ) : (
                          <AnimatedCounter value={metrics.income} symbol={symbol} locale={locale} />
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 px-1">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FB7185] text-white">
                      <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] leading-tight text-[#A5B8C8]">{t('ui.calc.expensesLabel')}</p>
                      <p className="truncate text-[13.5px] font-bold text-white sm:text-[14.5px]">
                        {balanceHidden ? (
                          <span className="tabular-nums">{symbol} ••</span>
                        ) : (
                          <AnimatedCounter value={metrics.expenses} symbol={symbol} locale={locale} />
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 px-1">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FBBF24]/20 text-[#FBBF24] ring-1 ring-[#FBBF24]/35">
                      <SavingsEmblem className="h-[18px] w-[18px]" animated />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] leading-tight text-[#A5B8C8]">{t('calculate.savings')}</p>
                      <p className="truncate text-[13.5px] font-bold text-white sm:text-[14.5px]">
                        {balanceHidden ? (
                          <span className="tabular-nums">{symbol} ••</span>
                        ) : (
                          <AnimatedCounter value={metrics.savings} symbol={symbol} locale={locale} />
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
              </motion.div>

              {/* 3-Column Quick Action Cards — unified Nexora Emerald/Cyan animated borders + live scenes */}
              <section
                aria-label={t('home.quickActions')}
                className="grid grid-cols-3 gap-2.5 sm:gap-3.5"
              >
                {/* Calculate Money */}
                <motion.button
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.16, ease: CARD_EASE }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.975 }}
                  type="button"
                  onClick={() => onNavigate('calculate')}
                  className="group relative h-[162px] overflow-hidden rounded-[22px] p-[1px] text-start shadow-[0_14px_36px_rgba(0,0,0,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E] sm:h-[202px]"
                >
                  {/* Animated emerald-cyan glowing rim before click */}
                  <span
                    aria-hidden="true"
                    className="nx-border-sweep pointer-events-none absolute -inset-[85%] opacity-85"
                    style={{
                      background:
                        'conic-gradient(from 0deg, rgba(16,185,129,0.12) 0deg, rgba(52,232,158,0.92) 55deg, rgba(45,212,191,0.82) 105deg, rgba(16,185,129,0.12) 155deg, rgba(16,185,129,0.12) 360deg)',
                    }}
                  />
                  <div className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[21px] bg-[#061312] px-2.5 pb-2.5 pt-2 sm:p-3.5">
                    <div className="absolute inset-0">
                      <CalculateLiveMotion variant="compact" />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#040B0C] via-[#040B0C]/70 to-transparent"
                    />
                    <div className="relative z-10 flex items-end justify-between gap-1">
                      <span className="min-w-0 text-[10.5px] font-semibold leading-[1.16] tracking-[-0.015em] text-[#ECFDF5] drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-[13.5px]">
                        {t('nav.calculateFull')}
                      </span>
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#34E89E]/45 bg-[#041112]/70 text-[#A7F3D0] backdrop-blur-md transition-all duration-200 group-hover:translate-x-0.5 group-hover:border-[#34E89E] group-hover:bg-[#34E89E] group-hover:text-[#041810] sm:h-7 sm:w-7">
                        <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 rtl-flip" strokeWidth={2.2} />
                      </span>
                    </div>
                  </div>
                </motion.button>

                {/* Smart Discounts */}
                <motion.button
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.22, ease: CARD_EASE }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.975 }}
                  type="button"
                  onClick={() => onNavigate('discount')}
                  className="group relative h-[162px] overflow-hidden rounded-[22px] p-[1px] text-start shadow-[0_14px_36px_rgba(0,0,0,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] sm:h-[202px]"
                >
                  <span
                    aria-hidden="true"
                    className="nx-border-sweep pointer-events-none absolute -inset-[85%] opacity-85"
                    style={{
                      animationDelay: '-1.9s',
                      background:
                        'conic-gradient(from 0deg, rgba(37,99,235,0.14) 0deg, rgba(56,189,248,0.95) 55deg, rgba(96,165,250,0.85) 108deg, rgba(37,99,235,0.12) 155deg, rgba(37,99,235,0.12) 360deg)',
                    }}
                  />
                  <div className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[21px] bg-[#061022] px-2.5 pb-2.5 pt-2 sm:p-3.5">
                    <div className="absolute inset-0">
                      <DiscountLiveMotion variant="compact" />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#040915] via-[#040915]/70 to-transparent"
                    />
                    <div className="relative z-10 flex items-end justify-between gap-1">
                      <span className="min-w-0 text-[10.5px] font-semibold leading-[1.16] tracking-[-0.015em] text-[#E0F2FE] drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-[13.5px]">
                        {t('nav.dealsFull')}
                      </span>
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#38BDF8]/50 bg-[#051024]/70 text-[#BAE6FD] backdrop-blur-md transition-all duration-200 group-hover:translate-x-0.5 group-hover:border-[#38BDF8] group-hover:bg-[#38BDF8] group-hover:text-[#041226] sm:h-7 sm:w-7">
                        <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 rtl-flip" strokeWidth={2.2} />
                      </span>
                    </div>
                  </div>
                </motion.button>

                {/* Investment Insights */}
                <motion.button
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.28, ease: CARD_EASE }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.975 }}
                  type="button"
                  onClick={() => onNavigate('investment')}
                  className="group relative h-[162px] overflow-hidden rounded-[22px] p-[1px] text-start shadow-[0_14px_36px_rgba(0,0,0,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24] sm:h-[202px]"
                >
                  <span
                    aria-hidden="true"
                    className="nx-border-sweep pointer-events-none absolute -inset-[85%] opacity-85"
                    style={{
                      animationDelay: '-3.8s',
                      background:
                        'conic-gradient(from 0deg, rgba(217,119,6,0.14) 0deg, rgba(251,191,36,0.95) 55deg, rgba(254,243,199,0.78) 108deg, rgba(217,119,6,0.12) 155deg, rgba(217,119,6,0.12) 360deg)',
                    }}
                  />
                  <div className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[21px] bg-[#120D06] px-2.5 pb-2.5 pt-2 sm:p-3.5">
                    <div className="absolute inset-0">
                      <InvestmentLiveMotion variant="compact" />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#090705] via-[#090705]/70 to-transparent"
                    />
                    <div className="relative z-10 flex items-end justify-between gap-1">
                      <span className="min-w-0 text-[10.5px] font-semibold leading-[1.16] tracking-[-0.015em] text-[#FEF3C7] drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-[13.5px]">
                        {t('nav.investmentFull')}
                      </span>
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#FBBF24]/50 bg-[#140E06]/70 text-[#FDE68A] backdrop-blur-md transition-all duration-200 group-hover:translate-x-0.5 group-hover:border-[#FBBF24] group-hover:bg-[#FBBF24] group-hover:text-[#1C1204] sm:h-7 sm:w-7">
                        <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 rtl-flip" strokeWidth={2.2} />
                      </span>
                    </div>
                  </div>
                </motion.button>
              </section>

              {/* Daily Money Helper (Discount % & Daily Budget Limit) */}
              <DailyMoneyUtility
                symbol={symbol}
                locale={locale}
                suggestedCashLeft={metrics.balance}
                onOpenCalculator={() => onNavigate('calculate')}
              />
            </div>

            {/* RIGHT COLUMN: Nexora AI + Live Country Deals + Knowledge Carousel */}
            <div className="space-y-4 lg:col-span-5">
              {/* Nexora AI Assistant Banner with Path-Attached Neural Photon Conduits */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18, ease: CARD_EASE }}
              >
              <SpotlightCard
                as="section"
                ariaLabel="Nexora AI Assistant"
                accentColor="rgba(251, 191, 36, 0.52)"
                className="border border-[#2A3F54] shadow-[0_12px_32px_rgba(0,0,0,0.44)]"
                style={{
                  background:
                    'radial-gradient(ellipse 58% 82% at 14% 20%, rgba(56, 189, 248, 0.16), transparent 66%), radial-gradient(ellipse 62% 85% at 88% 82%, rgba(251, 191, 36, 0.16), transparent 68%), linear-gradient(112deg, #091326 0%, #0A1822 50%, #15120A 100%)',
                }}
              >
                {/* Path-attached SVG neural signal conduits uniting Emerald, Sapphire, and Gold */}
                <svg
                  viewBox="0 0 260 140"
                  className="pointer-events-none absolute right-0 top-0 h-full w-3/4 opacity-75"
                  aria-hidden="true"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <filter id="nxAiPhoton" x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation="2.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  <path
                    id="nx-ai-conduit-1"
                    d="M 16 138 C 88 122, 138 56, 260 22"
                    fill="none"
                    stroke="rgba(52,232,158,0.22)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 16 138 C 88 122, 138 56, 260 22"
                    fill="none"
                    stroke="#34E89E"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    className="nx-ribbon-flow"
                  />
                  <circle r="2.8" fill="#67FFD0" filter="url(#nxAiPhoton)">
                    <animateMotion dur="4.6s" repeatCount="indefinite">
                      <mpath href="#nx-ai-conduit-1" />
                    </animateMotion>
                  </circle>

                  <path
                    id="nx-ai-conduit-2"
                    d="M 52 142 C 132 128, 174 74, 265 44"
                    fill="none"
                    stroke="rgba(56,189,248,0.22)"
                    strokeWidth="1"
                  />
                  <path
                    d="M 52 142 C 132 128, 174 74, 265 44"
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    className="nx-ribbon-flow-slow"
                  />
                  <circle r="2.4" fill="#7DD3FC" filter="url(#nxAiPhoton)">
                    <animateMotion dur="5.8s" begin="-1.8s" repeatCount="indefinite">
                      <mpath href="#nx-ai-conduit-2" />
                    </animateMotion>
                  </circle>

                  <path
                    id="nx-ai-conduit-3"
                    d="M 96 140 C 164 118, 200 84, 268 72"
                    fill="none"
                    stroke="rgba(251,191,36,0.22)"
                    strokeWidth="1"
                  />
                  <circle r="2.4" fill="#FBBF24" filter="url(#nxAiPhoton)">
                    <animateMotion dur="6.2s" begin="-3.2s" repeatCount="indefinite">
                      <mpath href="#nx-ai-conduit-3" />
                    </animateMotion>
                  </circle>
                </svg>

                <div className="relative flex min-h-[126px] items-center justify-between gap-2 pl-0 pr-3.5 py-2 sm:min-h-[144px] sm:pr-5">
                  <div className="relative h-[126px] w-[142px] shrink-0 overflow-hidden sm:h-[144px] sm:w-[158px]">
                    <img
                      src={nexoraAiRobotImg}
                      alt="Nexora AI financial assistant mascot"
                      className="h-full w-full object-cover object-top mix-blend-lighten select-none"
                      style={{
                        maskImage:
                          'linear-gradient(90deg, black 64%, transparent 100%)',
                        WebkitMaskImage:
                          'linear-gradient(90deg, black 64%, transparent 100%)',
                      }}
                    />
                  </div>

                  <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start py-1.5">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-[18px] w-[18px] shrink-0 text-[#FBBF24]" />
                      <span className="bg-gradient-to-r from-[#0F766E] via-[#1D4ED8] to-[#B45309] bg-clip-text text-[19px] font-bold tracking-[-0.015em] text-transparent dark:from-[#34E89E] dark:via-[#7DD3FC] dark:to-[#FDE68A]">
                        {t('ai.title')}
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-[1.35] text-[#D8E2EC] sm:text-[13.5px]">
                      {t('home.askAiSubtitle')}
                    </p>
                    <motion.button
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={onOpenAssistant}
                      className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 self-end rounded-full bg-[linear-gradient(110deg,#0F766E_0%,#1D4ED8_54%,#B45309_100%)] px-4 text-[12.5px] font-bold text-white shadow-[0_6px_20px_rgba(29,78,216,0.22)] transition-shadow hover:brightness-105 dark:bg-[linear-gradient(110deg,#34E89E_0%,#38BDF8_54%,#FBBF24_100%)] dark:text-[#051018] dark:shadow-[0_6px_20px_rgba(56,189,248,0.28)] sm:mt-3"
                    >
                      <span>{t('home.askAiCta')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl-flip" strokeWidth={2.4} />
                    </motion.button>
                  </div>
                </div>
              </SpotlightCard>
              </motion.div>

              {/* Live Discount & Price Updates News Feed */}
              <motion.section
                aria-label="Discount & Price Updates"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.28, ease: CARD_EASE }}
                className="space-y-2.5 pt-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/14 text-[#38BDF8]">
                      <Newspaper className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="truncate text-[15.5px] font-bold text-white">
                      Discount &amp; Price Updates
                    </h2>
                    {newsCheckedAt && (
                      <span className="hidden truncate text-[11px] text-[#8DA4B8] sm:inline">
                        · {formatRelativeChecked(newsCheckedAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadDiscountNews(true)}
                      disabled={newsLoading}
                      aria-label="Refresh discount and price news"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#263C50] bg-[#091220] text-[#9EB8CE] transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('discount')}
                      className="inline-flex min-h-[34px] items-center gap-1 text-[12.5px] font-semibold text-[#38BDF8] transition-opacity hover:opacity-80"
                    >
                      <span>{t('common.viewAll')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl-flip" />
                    </button>
                  </div>
                </div>

                {/* Rotating live financial news card (Firestore + Live Web stream) */}
                {activeNews ? (
                  <div
                    onFocusCapture={() => setNewsPaused(true)}
                    onBlurCapture={() => setNewsPaused(false)}
                  >
                  <SpotlightCard
                    radiusClass="rounded-[20px]"
                    accentColor={activeNewsHasDiscount ? 'rgba(52, 232, 158, 0.45)' : 'rgba(56, 189, 248, 0.48)'}
                    onMouseEnter={() => setNewsPaused(true)}
                    onMouseLeave={() => setNewsPaused(false)}
                    className={`border bg-[#0A111F] p-3.5 ${
                      activeNewsHasDiscount ? 'border-[#244A47]' : 'border-[#223A54]'
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      <motion.article
                        key={activeNews.id}
                        initial={{ opacity: 0, x: 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -18 }}
                        transition={{ duration: 0.28, ease: CARD_EASE }}
                        className="space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex min-w-0 items-center gap-1.5 text-[#93A8B8]">
                            <span
                              className={`truncate font-semibold ${
                                activeNewsHasDiscount ? 'text-[#34E89E]' : 'text-[#38BDF8]'
                              }`}
                            >
                              {CATEGORY_META[activeNews.category].shortLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate font-medium text-slate-300">
                              {activeNews.country}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 tabular-nums text-[#7F94A5]">
                              {formatNewsPublishedDate(activeNews.publishedAt)}
                            </span>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-bold ${
                              activeNewsHasDiscount ? 'text-[#34E89E]' : 'text-[#FBBF24]'
                            }`}
                          >
                            {activeNewsHasDiscount ? (
                              <TrendingDown className="h-3 w-3" />
                            ) : (
                              <Newspaper className="h-3 w-3" />
                            )}
                            <span className="max-w-[116px] truncate">{activeNews.impactTag}</span>
                          </span>
                        </div>

                        <h3 className="line-clamp-2 text-[14px] font-bold leading-snug text-white">
                          {activeNews.title}
                        </h3>

                        <p className="line-clamp-2 text-[12px] leading-relaxed text-[#9DB1C0]">
                          {activeNews.summary}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="truncate text-[11px] text-[#7D95A5]">
                            {activeNews.sourceName || getSourceDomainLabel(activeNews.sourceUrl)}
                          </span>

                          {activeNewsSafeUrl ? (
                            <a
                              href={activeNewsSafeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                activeNewsHasDiscount
                                  ? 'border border-[#34E89E]/45 bg-[#34E89E]/12 text-[#5CF2B5] hover:bg-[#34E89E] hover:text-[#041810]'
                                  : 'border border-[#38BDF8]/45 bg-[#38BDF8]/12 text-[#7DD3FC] hover:bg-[#38BDF8] hover:text-[#041226]'
                              }`}
                            >
                              <span>Read Source</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </motion.article>
                    </AnimatePresence>

                    {newsItems.length > 1 && (
                      <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-2">
                        <div className="flex items-center gap-1.5">
                          {newsItems.map((item, idx) => (
                            <button
                              key={item.id}
                              type="button"
                              aria-label={`Show update ${idx + 1}`}
                              onClick={() => setNewsSlideIdx(idx)}
                              className={`h-1.5 rounded-full transition-all ${
                                idx === newsSlideIdx
                                  ? inferNewsHasDiscount(
                                      item.hasDiscount,
                                      item.title,
                                      item.summary,
                                      item.impactTag
                                    )
                                    ? 'w-5 bg-gradient-to-r from-[#34E89E] to-[#FBBF24]'
                                    : 'w-5 bg-gradient-to-r from-[#38BDF8] to-[#FBBF24]'
                                  : 'w-1.5 bg-white/20 hover:bg-white/40'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Previous news update"
                            onClick={() =>
                              setNewsSlideIdx(
                                (prev) => (prev - 1 + newsItems.length) % newsItems.length
                              )
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.1] text-[#9EB5C4] transition-colors hover:border-[#34E89E] hover:text-white"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next news update"
                            onClick={() =>
                              setNewsSlideIdx((prev) => (prev + 1) % newsItems.length)
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.1] text-[#9EB5C4] transition-colors hover:border-[#34E89E] hover:text-white"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </SpotlightCard>
                  </div>
                ) : newsLoading ? (
                  <div className="space-y-2.5 rounded-[20px] border border-white/[0.08] bg-[#0B1220] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3 w-36 animate-pulse rounded bg-[#162336]" />
                      <div className="h-3 w-20 animate-pulse rounded bg-[#162336]" />
                    </div>
                    <div className="h-4 w-11/12 animate-pulse rounded bg-[#162336]" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-[#162336]" />
                    <div className="flex items-center justify-between pt-1">
                      <div className="h-3 w-24 animate-pulse rounded bg-[#162336]" />
                      <div className="h-7 w-24 animate-pulse rounded-full bg-[#162336]" />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-[20px] border border-white/[0.08] bg-[#0B1220] p-4">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-white">
                        Track live discounts &amp; price changes
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#93A8B8]">
                        Open the full feed for e-commerce, market, and grocery alerts.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('discount')}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-[#34E89E] px-3.5 text-[11.5px] font-bold text-[#041810]"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3 rtl-flip" />
                    </button>
                  </div>
                )}

                {/* 3 News Category Quick Launchers matching the Discount News feed */}
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'ecommerce' as DiscountNewsCategory,
                        label: 'E-Commerce',
                        sub: 'Online news',
                        icon: ShoppingBag,
                        accent: '#38BDF8',
                      },
                      {
                        id: 'market' as DiscountNewsCategory,
                        label: 'Markets',
                        sub: 'Retail chains',
                        icon: Store,
                        accent: '#FBBF24',
                      },
                      {
                        id: 'grocery' as DiscountNewsCategory,
                        label: 'Grocery',
                        sub: 'Price shifts',
                        icon: ShoppingBasket,
                        accent: '#34E89E',
                      },
                    ] as const
                  ).map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <motion.button
                        key={cat.id}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => onNavigate('discount')}
                        className="group relative flex h-[78px] flex-col items-center justify-center gap-1 overflow-hidden rounded-[16px] border border-white/[0.09] px-2 text-center transition-colors hover:border-white/25"
                        style={{
                          background: `radial-gradient(circle at 20% 90%, ${cat.accent}24, transparent 66%), linear-gradient(155deg, #0E1626 0%, #080D18 100%)`,
                        }}
                      >
                        <Icon
                          className="h-4 w-4 transition-transform group-hover:scale-110"
                          style={{ color: cat.accent }}
                        />
                        <span className="max-w-full truncate text-[12px] font-bold tracking-tight text-white">
                          {cat.label}
                        </span>
                        <span className="max-w-full truncate text-[10px] font-medium text-[#8FA5B5]">
                          {cat.sub}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.section>

              {/* Interactive Financial Knowledge Carousel */}
              <motion.section
                aria-label={t('home.knowledgeTitle')}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.42, ease: CARD_EASE }}
                className="space-y-2.5 pt-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-[18px] w-[18px] text-[#FBBF24]" />
                    <h2 className="text-[15.5px] font-bold text-white">
                      {t('home.knowledgeTitle')}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous article"
                      onClick={() =>
                        setArticleIdx(
                          (prev) => (prev - 1 + KNOWLEDGE_ARTICLES.length) % KNOWLEDGE_ARTICLES.length
                        )
                      }
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#2B3E52] text-[#A2B6C9] hover:border-[#FBBF24] hover:text-white"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next article"
                      onClick={() =>
                        setArticleIdx((prev) => (prev + 1) % KNOWLEDGE_ARTICLES.length)
                      }
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#2B3E52] text-[#A2B6C9] hover:border-[#FBBF24] hover:text-white"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('learn')}
                      className="ms-1 inline-flex min-h-[34px] items-center gap-1 text-[12.5px] font-semibold text-[#FBBF24] transition-opacity hover:opacity-80"
                    >
                      <span>{t('common.viewAll')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl-flip" />
                    </button>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.button
                    key={featuredArticle.id}
                    type="button"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.22, ease: CARD_EASE }}
                    onClick={() => setActiveArticle(featuredArticle)}
                    className="group flex w-full items-center gap-3 overflow-hidden rounded-[20px] border border-[#2A3B4F] p-2 pe-3.5 text-start transition-colors hover:border-[#FBBF24]/55 active:scale-[0.99]"
                    style={{
                      background:
                        'radial-gradient(circle at 95% 20%, rgba(251, 191, 36, 0.1), transparent 55%), linear-gradient(125deg, #101726 0%, #0A101C 65%, #0B1018 100%)',
                    }}
                  >
                    <div className="h-[78px] w-[112px] shrink-0 overflow-hidden rounded-[14px] bg-[#0B1117] sm:h-[86px] sm:w-[128px]">
                      <img
                        src={knowledgeBudgetCoinsImg}
                        alt={featuredArticle.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="min-w-0 flex-1 py-1">
                      <h3 className="text-[14px] font-bold leading-[1.28] text-white sm:text-[15px]">
                        {featuredArticle.title}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-[#9FB0C2]">
                        <Clock className="h-3.5 w-3.5 text-[#FBBF24]/80" />
                        <span>{featuredArticle.readTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {articleIdx + 1}/{KNOWLEDGE_ARTICLES.length}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#FBBF24]/30 bg-[#1B1409] text-[#FDE68A] transition-colors group-hover:border-[#FBBF24] group-hover:bg-[#FBBF24] group-hover:text-[#140E06]">
                      <ArrowRight
                        className={`h-4 w-4 ${isRtl ? 'rtl-flip' : ''}`}
                        strokeWidth={2.2}
                      />
                    </span>
                  </motion.button>
                </AnimatePresence>
              </motion.section>
            </div>
          </div>

          {/* Official Nexora fin-calculator Brand Banner */}
          <motion.section
            aria-label="Nexora fin-calculator official banner"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.42, ease: CARD_EASE }}
            className="mt-5 lg:mt-8"
          >
            <NexoraBrandBanner />
          </motion.section>
        </div>

        {/* Notifications Sheet */}
        <AnimatePresence>
          {notificationsOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setNotificationsOpen(false)}
                className="fixed inset-0 bg-black/70 backdrop-blur-xs"
                aria-hidden="true"
              />
              <motion.div
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 30, opacity: 0 }}
                transition={{ duration: 0.2, ease: CARD_EASE }}
                className="relative z-10 w-full max-w-md rounded-t-3xl border border-[#263C50] bg-[#0A111F] p-5 pb-safe shadow-2xl sm:rounded-3xl"
              >
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-[#FBBF24]" />
                    <h2 className="text-base font-bold text-white">
                      {t('home.notificationsTitle')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label={t('common.close')}
                    onClick={() => setNotificationsOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#A5B8C8] hover:bg-white/5 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 max-h-[55vh] space-y-2.5 overflow-y-auto">
                  {!user ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-[#0F172A] p-4 text-center">
                      <p className="text-sm font-medium text-white">
                        {t('home.guestBannerBody')}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          onOpenAuth('login');
                        }}
                        className="mt-3 inline-flex min-h-[40px] items-center rounded-full bg-[linear-gradient(110deg,#34E89E_0%,#38BDF8_54%,#FBBF24_100%)] px-5 text-xs font-bold text-[#051018]"
                      >
                        {t('common.signIn')}
                      </button>
                    </div>
                  ) : notificationsCount === 0 ? (
                    <p className="py-6 text-center text-sm text-[#9FB0C2]">
                      {t('home.noNotifications')}
                    </p>
                  ) : (
                    <>
                      {calcHistory.slice(0, 2).map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-2xl border border-[#34E89E]/25 bg-[#0C1720] p-3.5"
                        >
                          <p className="text-xs font-semibold text-[#34E89E]">
                            Calculation Saved
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-white">
                            {rec.title}
                          </p>
                        </div>
                      ))}
                      {savedProducts
                        .filter((p) => p.priceAlertEnabled)
                        .slice(0, 3)
                        .map((p) => (
                          <div
                            key={p.id}
                            className="rounded-2xl border border-[#38BDF8]/25 bg-[#0B172B] p-3.5"
                          >
                            <p className="text-xs font-semibold text-[#38BDF8]">
                              Price Alert Active
                            </p>
                            <p className="mt-0.5 truncate text-sm font-medium text-white">
                              {p.name} — {p.priceText}
                            </p>
                          </div>
                        ))}
                      {savedInvestments
                        .filter((inv) => inv.priceAlertEnabled)
                        .slice(0, 2)
                        .map((inv) => (
                          <div
                            key={inv.id}
                            className="rounded-2xl border border-[#FBBF24]/25 bg-[#1B1409] p-3.5"
                          >
                            <p className="text-xs font-semibold text-[#FBBF24]">
                              Watchlist Alert Active
                            </p>
                            <p className="mt-0.5 truncate text-sm font-medium text-white">
                              {inv.assetName}
                            </p>
                          </div>
                        ))}
                    </>
                  )}
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      onOpenSettings('save');
                    }}
                    className="mt-4 flex min-h-[42px] w-full items-center justify-center rounded-full border border-[#2C455C] bg-[#0D1628] text-xs font-semibold text-[#7DD3FC] hover:border-[#38BDF8]"
                  >
                    Open App Settings
                  </button>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* In-app Article Reader */}
        <ArticleReaderModal
          article={activeArticle}
          onClose={() => setActiveArticle(null)}
          onAction={(page) => {
            setActiveArticle(null);
            onNavigate(page);
          }}
        />
      </div>
    </MotionConfig>
  );
};
