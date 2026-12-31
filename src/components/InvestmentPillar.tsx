import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Info,
  Lightbulb,
  PieChart as PieChartIcon,
  RotateCcw,
  Scale,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import coinsPlantImg from '../assets/images/knowledge_budget_coins_1797848186140.jpg';
import { COUNTRIES, CURRENCIES, getCountryByCode, getCurrencyByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import { deleteFirestoreInvestment, saveFirestoreInvestment } from '../lib/firestore';
import {
  AllocationPercentages,
  buildInvestmentPlan,
  CategoryPlanResult,
  CountryInvestmentProductTemplate,
  INVESTMENT_GOALS,
  INVESTMENT_HORIZONS,
  InvestmentCategoryId,
  InvestmentGoal,
  InvestmentHorizon,
  PRESET_BUDGET_USD_STYLE,
  rebalancePercentages,
  RISK_COMFORT_OPTIONS,
  RiskComfort,
} from '../lib/investmentPlanner';
import { formatMoney } from '../lib/money';
import { SEO_ROUTES, applyDocumentSeo } from '../lib/seo';
import {
  CitationSource,
  InvestmentCategory,
  RiskTier,
  SavedInvestment,
} from '../types';
import { AllocationPieChart } from './investment/AllocationPieChart';
import { InvestmentCalculatorModule } from './investment/InvestmentCalculatorModule';
import { InvestmentDetailSheet } from './investment/InvestmentDetailSheet';
import { InvestmentLiveMotion } from './motion/OptionMotionVisuals';
import { InvestmentCalculatorEmblem } from './icons/OptionEmblems';
import { MarketSnapshotView } from './MarketSnapshotView';
import { OrbitalLoader } from './OrbitalLoader';
import { useLanguage } from '../i18n';

interface InvestmentPillarProps {
  userId?: string;
  isFirebaseUser?: boolean;
  countryCode: string;
  currencyCode: string;
  savedInvestments: SavedInvestment[];
  onSavedInvestmentsChange: (items: SavedInvestment[]) => void;
  onOpenProfile: () => void;
  onOpenAI?: () => void;
  initialView?: 'planner' | 'calculator' | 'market' | 'assistant' | 'saved';
}

interface SmartPlanResponse {
  liveSearchStatus: 'grounded' | 'ai_only' | 'directory_only';
  liveSearchNote: string;
  aiInsights: {
    countryNotes: string;
    safeHighlights: string;
    balancedHighlights: string;
    growthHighlights: string;
    feeAndTaxChecklist: string[];
    smallBudgetTip: string;
    verifiedVsUnverifiedNote: string;
  } | null;
  sources: Array<{ url: string; title: string }>;
  marketDataConfigured: boolean;
  cached: boolean;
  generatedAt: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: CitationSource[];
}

const PREFS_STORAGE_KEY = 'nexora_invest_planner_prefs_v1';

interface SavedPlannerPrefs {
  budget: string;
  countryCode: string;
  currencyCode: string;
  riskComfort: RiskComfort;
  goal: InvestmentGoal;
  horizon: InvestmentHorizon;
  hasEmergencyFund: boolean;
  hasHighInterestDebt: boolean;
}

function loadPrefs(fallbackCountry: string, fallbackCurrency: string): Partial<SavedPlannerPrefs> {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SavedPlannerPrefs>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return { countryCode: fallbackCountry, currencyCode: fallbackCurrency };
  }
}

const CategoryBgSilhouette: React.FC<{ id: InvestmentCategoryId }> = ({ id }) => {
  if (id === 'safe') {
    return (
      <svg
        viewBox="0 0 90 76"
        className="pointer-events-none absolute right-2 top-3 h-[74px] w-[86px] opacity-30"
        fill="none"
        aria-hidden="true"
      >
        <path d="M45 6 L82 24 H8 L45 6 Z" stroke="#FDE68A" strokeWidth="1.5" fill="#2B200D" />
        <rect x="15" y="27" width="8" height="33" rx="1" fill="#3A2B12" stroke="#FDE68A" strokeWidth="1" />
        <rect x="31" y="27" width="8" height="33" rx="1" fill="#3A2B12" stroke="#FDE68A" strokeWidth="1" />
        <rect x="47" y="27" width="8" height="33" rx="1" fill="#3A2B12" stroke="#FDE68A" strokeWidth="1" />
        <rect x="63" y="27" width="8" height="33" rx="1" fill="#3A2B12" stroke="#FDE68A" strokeWidth="1" />
        <rect x="8" y="61" width="74" height="6" rx="1.5" fill="#4D3816" stroke="#FDE68A" strokeWidth="1" />
      </svg>
    );
  }
  if (id === 'balanced') {
    return (
      <svg
        viewBox="0 0 90 76"
        className="pointer-events-none absolute right-2 top-4 h-[70px] w-[86px] opacity-35"
        fill="none"
        aria-hidden="true"
      >
        <rect x="10" y="48" width="11" height="22" rx="2" fill="#36230B" stroke="#F59E0B" strokeWidth="1" />
        <rect x="27" y="38" width="11" height="32" rx="2" fill="#4A300D" stroke="#F59E0B" strokeWidth="1" />
        <rect x="44" y="28" width="11" height="42" rx="2" fill="#633F10" stroke="#FBBF24" strokeWidth="1" />
        <rect x="61" y="18" width="11" height="52" rx="2" fill="#7D5014" stroke="#FDE68A" strokeWidth="1" />
        <path d="M12 42 L34 30 L52 20 L74 8" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M65 8 H76 V19" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 90 76"
      className="pointer-events-none absolute right-2 top-4 h-[70px] w-[86px] opacity-40"
      fill="none"
      aria-hidden="true"
    >
      <rect x="8" y="46" width="11" height="24" rx="2" fill="#3B1C0B" stroke="#EA580C" strokeWidth="1" />
      <rect x="25" y="35" width="11" height="35" rx="2" fill="#52250C" stroke="#EA580C" strokeWidth="1" />
      <rect x="42" y="24" width="11" height="46" rx="2" fill="#6B300E" stroke="#F97316" strokeWidth="1" />
      <rect x="59" y="12" width="11" height="58" rx="2" fill="#853B10" stroke="#FB923C" strokeWidth="1" />
      <path d="M10 40 L36 22 L54 14 L78 4" stroke="#FBBF24" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M68 4 H80 V16" stroke="#FBBF24" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const InvestmentPillar: React.FC<InvestmentPillarProps> = ({
  userId,
  isFirebaseUser = false,
  countryCode: profileCountryCode,
  currencyCode: profileCurrencyCode,
  savedInvestments,
  onSavedInvestmentsChange,
  onOpenProfile,
  onOpenAI,
  initialView = 'planner',
}) => {
  const { t, locale, languageInfo, formatDateTime } = useLanguage();
  const [view, setView] = useState<'planner' | 'calculator' | 'market' | 'assistant' | 'saved'>(
    initialView
  );

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    applyDocumentSeo(SEO_ROUTES.invest);
  }, []);

  // Load initial non-sensitive planner preferences once
  const initialPrefs = useMemo(
    () => loadPrefs(profileCountryCode, profileCurrencyCode),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [budgetInput, setBudgetInput] = useState<string>(initialPrefs.budget || '100');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(
    initialPrefs.countryCode || profileCountryCode || 'BD'
  );
  const [selectedCurrencyCode, setSelectedCurrencyCode] = useState<string>(
    initialPrefs.currencyCode || profileCurrencyCode || 'USD'
  );
  const [riskComfort, setRiskComfort] = useState<RiskComfort>(initialPrefs.riskComfort || 'balanced');
  const [goal, setGoal] = useState<InvestmentGoal>(initialPrefs.goal || 'long-term-wealth');
  const [horizon, setHorizon] = useState<InvestmentHorizon>(initialPrefs.horizon || 'long');
  const [hasEmergencyFund, setHasEmergencyFund] = useState<boolean>(
    initialPrefs.hasEmergencyFund ?? true
  );
  const [hasHighInterestDebt, setHasHighInterestDebt] = useState<boolean>(
    initialPrefs.hasHighInterestDebt ?? false
  );
  const [customPercentages, setCustomPercentages] = useState<AllocationPercentages | null>(null);

  // Interactive UI panels
  const [showBudgetPopover, setShowBudgetPopover] = useState(false);
  const [showCustomizePanel, setShowCustomizePanel] = useState(false);
  const [showAllocationInfo, setShowAllocationInfo] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  const [activeCategoryDetail, setActiveCategoryDetail] = useState<InvestmentCategoryId | null>(null);
  const [coinsImgFailed, setCoinsImgFailed] = useState(false);

  // AI country research state
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState('');
  const [smartResearch, setSmartResearch] = useState<SmartPlanResponse | null>(null);

  // Preserved Assistant tab state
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

  // Persist planner UI prefs locally (non-sensitive preferences only)
  useEffect(() => {
    try {
      const payload: SavedPlannerPrefs = {
        budget: budgetInput,
        countryCode: selectedCountryCode,
        currencyCode: selectedCurrencyCode,
        riskComfort,
        goal,
        horizon,
        hasEmergencyFund,
        hasHighInterestDebt,
      };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    budgetInput,
    selectedCountryCode,
    selectedCurrencyCode,
    riskComfort,
    goal,
    horizon,
    hasEmergencyFund,
    hasHighInterestDebt,
  ]);

  const numericBudget = useMemo(() => {
    const cleaned = Number(budgetInput.replace(/,/g, ''));
    return Number.isFinite(cleaned) && cleaned > 0 ? cleaned : 0;
  }, [budgetInput]);

  const selectedCountry = useMemo(() => getCountryByCode(selectedCountryCode), [selectedCountryCode]);
  const selectedCurrency = useMemo(() => getCurrencyByCode(selectedCurrencyCode), [selectedCurrencyCode]);

  const plan = useMemo(
    () =>
      buildInvestmentPlan(
        {
          budget: numericBudget > 0 ? numericBudget : 100,
          countryCode: selectedCountry.code,
          currencyCode: selectedCurrency.code,
          riskComfort,
          goal,
          horizon,
          hasEmergencyFund,
          hasHighInterestDebt,
          customPercentages: customPercentages || undefined,
        },
        selectedCountry.name,
        (amt, cur) => formatMoney(amt, cur, ['JPY', 'KRW', 'VND'].includes(cur) ? 0 : 2, locale)
      ),
    [
      numericBudget,
      selectedCountry.code,
      selectedCountry.name,
      selectedCurrency.code,
      riskComfort,
      goal,
      horizon,
      hasEmergencyFund,
      hasHighInterestDebt,
      customPercentages,
      locale,
    ]
  );

  const activeCategoryObj = useMemo(
    () => plan.categories.find((c) => c.id === activeCategoryDetail) || null,
    [plan.categories, activeCategoryDetail]
  );

  const aiNoteForActiveCategory = useMemo(() => {
    if (!smartResearch?.aiInsights || !activeCategoryDetail) return undefined;
    if (activeCategoryDetail === 'safe') return smartResearch.aiInsights.safeHighlights;
    if (activeCategoryDetail === 'balanced') return smartResearch.aiInsights.balancedHighlights;
    return smartResearch.aiInsights.growthHighlights;
  }, [smartResearch, activeCategoryDetail]);

  const handleCountryChange = (newCode: string) => {
    setSelectedCountryCode(newCode);
    const info = getCountryByCode(newCode);
    // Automatically align currency to user-confirmed country's local currency
    setSelectedCurrencyCode(info.currencyCode);
    setSmartResearch(null);
  };

  const handleSliderChange = (catId: InvestmentCategoryId, nextValue: number) => {
    setCustomPercentages(rebalancePercentages(plan.percentages, catId, nextValue));
  };

  const handleResetCustomSliders = () => {
    setCustomPercentages(null);
  };

  const handleRunSmartResearch = async () => {
    setResearchError('');
    if (numericBudget <= 0) {
      setResearchError('Please enter a valid positive investment budget first.');
      return;
    }
    if (!userId) {
      setResearchError('Sign in to run live AI country research and save plans to your watchlist.');
      return;
    }

    setResearchLoading(true);
    try {
      const res = await apiRequest<SmartPlanResponse>('/api/investment/smart-plan', {
        method: 'POST',
        body: JSON.stringify({
          budget: numericBudget,
          countryCode: selectedCountry.code,
          countryName: selectedCountry.name,
          currencyCode: selectedCurrency.code,
          riskComfort,
          goal,
          horizon,
          language: languageInfo.name,
          hasEmergencyFund,
          hasHighInterestDebt,
          customPercentages: customPercentages || undefined,
        }),
      });
      setSmartResearch(res);
    } catch (err) {
      setResearchError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch country research right now. Your deterministic allocation plan remains accurate.'
      );
    } finally {
      setResearchLoading(false);
    }
  };

  const handleAskNexoraAI = () => {
    const prompt = `Review my ${formatMoney(plan.budget, selectedCurrency.code)} investment plan in ${selectedCountry.name} (${selectedCurrency.code}): Lower Risk ${plan.percentages.safe}% (${formatMoney(plan.amounts.safe, selectedCurrency.code)}), Balanced ${plan.percentages.balanced}% (${formatMoney(plan.amounts.balanced, selectedCurrency.code)}), Higher Risk ${plan.percentages.growth}% (${formatMoney(plan.amounts.growth, selectedCurrency.code)}). Goal: ${goal}, Horizon: ${horizon}, Risk comfort: ${riskComfort}. What key fees, taxes, minimum investment rules, and risks should I double-check?`;
    try {
      sessionStorage.setItem('nexora_ai_prefill', prompt);
    } catch {
      // ignore
    }
    if (onOpenAI) {
      onOpenAI();
    } else {
      setView('assistant');
      setChatInput(prompt);
    }
  };

  const mapCategory = (catId: InvestmentCategoryId): InvestmentCategory => {
    if (catId === 'safe') return 'Mutual Funds';
    if (catId === 'balanced') return 'Mutual Funds';
    return 'ETFs';
  };

  const mapRiskTier = (catId: InvestmentCategoryId): RiskTier => {
    if (catId === 'safe') return 'Safe';
    if (catId === 'balanced') return 'Medium';
    return 'High Risk';
  };

  const handleAddWatchlist = async (item: {
    assetName: string;
    symbol?: string;
    category: InvestmentCategory;
    riskLevel: string;
    horizon?: string;
    notes?: string;
    sourceUrl?: string;
  }) => {
    if (!userId) {
      onOpenProfile();
      return;
    }
    if (isFirebaseUser) {
      const saved = await saveFirestoreInvestment(userId, item);
      onSavedInvestmentsChange([saved, ...savedInvestments]);
    } else {
      const res = await apiRequest<{ item: SavedInvestment }>('/api/investments/saved', {
        method: 'POST',
        body: JSON.stringify(item),
      });
      onSavedInvestmentsChange([res.item, ...savedInvestments]);
    }
  };

  const handleSaveProductFromSheet = async (
    product: CountryInvestmentProductTemplate,
    category: CategoryPlanResult
  ) => {
    await handleAddWatchlist({
      assetName: product.name,
      category: mapCategory(category.id),
      riskLevel: mapRiskTier(category.id),
      horizon: product.typicalDuration,
      notes: `${selectedCountry.name} · ${category.percentage}% (${formatMoney(category.amount, selectedCurrency.code)})`,
      sourceUrl: product.officialUrl,
    });
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      if (isFirebaseUser && userId) {
        await deleteFirestoreInvestment(userId, id);
      } else {
        await apiRequest(`/api/investments/saved/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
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
    <section aria-labelledby="invest-page-heading" className="relative isolate space-y-4 sm:space-y-5">
      {/* Unified living ambient aura matched to the active Investment view */}
      <div
        aria-hidden="true"
        className={`nx-page-glow-drift pointer-events-none fixed inset-x-0 top-12 -z-10 h-[380px] ${
          view === 'calculator'
            ? 'bg-[radial-gradient(ellipse_62%_72%_at_55%_22%,rgba(6,182,212,0.13),rgba(16,185,129,0.08)_52%,transparent_80%)]'
            : 'bg-[radial-gradient(ellipse_62%_72%_at_68%_22%,rgba(251,191,36,0.14),rgba(217,119,6,0.07)_52%,transparent_80%)]'
        }`}
      />

      {/* Warm Champagne-Gold Wealth Hero (shown on Planner / Market / AI / Watchlist; hidden on Calculator so Budget-First centerpiece stays above the fold without color clash) */}
      {view !== 'calculator' ? (
        <div className="relative overflow-hidden rounded-2xl border border-[#FBBF24]/25 bg-gradient-to-br from-[#191207] via-[#0F0B06] to-[#0A0806] px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
          <div className="grid items-center gap-4 md:grid-cols-12">
            <div className="z-10 space-y-2.5 md:col-span-5">
              <button
                type="button"
                onClick={() => setView('planner')}
                className="inline-flex min-h-[38px] items-center gap-2.5 rounded-xl border border-[#FBBF24]/35 bg-[#1B1307]/85 px-3 text-xs font-semibold text-white transition-colors hover:border-[#FBBF24] whitespace-nowrap"
              >
                <InvestmentCalculatorEmblem badge animated size={26} />
                <span>{t('investment.eyebrow')}</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#FBBF24] rtl-flip" />
              </button>

              <h1
                id="invest-page-heading"
                className="text-[28px] font-bold leading-[1.08] tracking-[-0.02em] text-white sm:text-[34px] lg:text-[38px]"
              >
                {t('investment.heroLine1')}
                <br />
                <span className="bg-gradient-to-r from-[#92400E] via-[#B45309] to-[#D97706] bg-clip-text text-transparent dark:from-[#F59E0B] dark:via-[#FBBF24] dark:to-[#FEF3C7]">
                  {t('investment.heroLine2')}
                </span>
              </h1>

              <p className="max-w-xs text-xs leading-relaxed text-[#CFC3A8] sm:text-sm">
                {t('investment.heroSubtitle')}
              </p>
              <div className="h-1 w-16 rounded-full bg-gradient-to-r from-[#FBBF24] via-[#D97706] to-transparent" />
            </div>

            <div className="md:col-span-7">
              <InvestmentLiveMotion variant="stage" className="mx-auto max-w-[480px] md:max-w-none" />
            </div>
          </div>
        </div>
      ) : (
        <h1 id="invest-page-heading" className="sr-only">
          Investment Budget Calculator
        </h1>
      )}

      {/* Clean Single-Row Mobile-Scrollable Navigation Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          className={`flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border p-1 no-scrollbar ${
            view === 'calculator'
              ? 'border-[#1E2B45] bg-[#0D1424]'
              : 'border-[#3A2B14] bg-[#120D06]'
          }`}
        >
          {(
            [
              ['planner', t('investment.tabPlanner')],
              ['calculator', 'Calculator'],
              ['market', t('investment.tabMarket')],
              ['assistant', t('investment.tabAssistant')],
              ['saved', `${t('investment.tabSaved')} (${savedInvestments.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                view === id
                  ? id === 'calculator'
                    ? 'bg-[#06B6D4] text-[#070B14] shadow-[0_0_14px_rgba(6,182,212,0.28)]'
                    : 'bg-[#FBBF24] text-[#140E06]'
                  : view === 'calculator'
                    ? 'text-slate-300 hover:bg-[#131D33] hover:text-white'
                    : 'text-[#CFC3A8] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className={`self-end text-[11px] font-medium transition-colors whitespace-nowrap sm:self-auto ${
            view === 'calculator'
              ? 'text-slate-400 hover:text-[#06B6D4]'
              : 'text-[#B8AA8D] hover:text-[#FBBF24]'
          }`}
        >
          {t('nav.profile')}: {getCountryByCode(profileCountryCode).flag} {profileCurrencyCode}
        </button>
      </div>

      {view === 'calculator' && (
        <InvestmentCalculatorModule
          userId={userId}
          isFirebaseUser={isFirebaseUser}
          defaultCurrencyCode={selectedCurrency.code}
          onOpenProfile={onOpenProfile}
        />
      )}

      {view === 'market' && (
        <MarketSnapshotView
          countryCode={profileCountryCode}
          onAddToWatchlist={handleAddWatchlist}
        />
      )}

      {view === 'planner' && (
        <div className="space-y-4">
          {/* 1. Budget & User-Confirmed Country Bar (Reference focal bar) */}
          <div className="relative rounded-2xl border border-[#604820] bg-gradient-to-r from-[#20170A] via-[#150F07] to-[#1D150A] p-3.5 shadow-[0_0_24px_rgba(251,191,36,0.1)] sm:px-5 sm:py-4">
            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
              {/* Budget Control */}
              <div className="flex flex-1 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FBBF24]/25 to-[#D97706]/20 text-[#FBBF24] ring-1 ring-[#FBBF24]/30">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#FBBF24]">
                    <label htmlFor="nx-budget-input">{t('investment.yourBudget')}</label>
                    <button
                      type="button"
                      onClick={() => setShowBudgetPopover((v) => !v)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#CFC3A8] hover:text-white"
                      aria-expanded={showBudgetPopover}
                    >
                      <span>{t('ui.invest.presets')}</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="font-mono-num text-xl font-bold text-[#CFC3A8] sm:text-2xl">
                      {selectedCurrency.symbol}
                    </span>
                    <input
                      id="nx-budget-input"
                      type="number"
                      min="0.5"
                      step="any"
                      inputMode="decimal"
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      className="font-mono-num w-full max-w-[170px] bg-transparent text-xl font-bold tracking-tight text-white outline-none focus:text-[#FBBF24] sm:text-2xl"
                      aria-label={t('ui.invest.budgetAmountLabel')}
                    />
                  </div>
                </div>
              </div>

              {/* Divider */}
              <div className="hidden h-10 w-px bg-[#49371A] sm:block" aria-hidden="true" />
              <div className="h-px w-full bg-[#3B2C14] sm:hidden" aria-hidden="true" />

              {/* User-Confirmed Country & Currency Control */}
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2.5 sm:justify-end">
                <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#271C0C] text-lg ring-1 ring-[#503C1C]"
                    aria-hidden="true"
                  >
                    {selectedCountry.flag}
                  </span>
                  <div className="min-w-0 flex-1 sm:w-[155px]">
                    <span className="block text-[10px] font-medium text-[#B8AA8D]">
                      {t('ui.invest.confirmCountry')}
                    </span>
                    <select
                      aria-label={t('ui.invest.confirmCountry')}
                      value={selectedCountryCode}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full cursor-pointer truncate bg-transparent text-sm font-semibold text-white outline-none"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#161007] text-white">
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="inline-flex min-h-[38px] shrink-0 items-center rounded-full border border-[#B48422] bg-[#23190A] px-3 text-xs font-semibold text-white">
                  <select
                    aria-label={t('ui.invest.selectCurrency')}
                    value={selectedCurrencyCode}
                    onChange={(e) => setSelectedCurrencyCode(e.target.value)}
                    className="cursor-pointer bg-transparent font-mono-num text-xs font-semibold text-white outline-none"
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code} className="bg-[#161007] text-white">
                        {cur.code} {cur.symbol}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Quick Budget Presets Drawer ($1 to $100,000+) */}
            {showBudgetPopover && (
              <div className="mt-3 border-t border-[#3D2E15] pt-3">
                <p className="mb-2 text-[11px] font-medium text-[#CFC3A8]">
                  Quick budget presets ({selectedCurrency.code}):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BUDGET_USD_STYLE.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setBudgetInput(String(amt));
                        setShowBudgetPopover(false);
                      }}
                      className={`font-mono-num min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                        numericBudget === amt
                          ? 'border-[#FBBF24] bg-[#FBBF24]/20 text-[#FBBF24]'
                          : 'border-[#4A371A] bg-[#140E07] text-[#E6DBC2] hover:border-[#FBBF24]/60'
                      }`}
                    >
                      {selectedCurrency.symbol}
                      {amt.toLocaleString('en-US')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 2 & 3 Guided Personalization Toggle */}
          <div className="rounded-xl border border-[#382A13] bg-[#120D06]">
            <button
              type="button"
              onClick={() => setShowCustomizePanel((v) => !v)}
              aria-expanded={showCustomizePanel}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 px-4 text-left text-xs"
            >
              <span className="flex items-center gap-2 font-semibold text-[#EDE3CD]">
                <SlidersHorizontal className="h-4 w-4 text-[#FBBF24]" />
                <span>
                  Personalize Plan: {RISK_COMFORT_OPTIONS.find((r) => r.id === riskComfort)?.label} ·{' '}
                  {INVESTMENT_GOALS.find((g) => g.id === goal)?.label} ·{' '}
                  {INVESTMENT_HORIZONS.find((h) => h.id === horizon)?.yearsNote}
                </span>
              </span>
              {showCustomizePanel ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#CFC3A8]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#CFC3A8]" />
              )}
            </button>

            {showCustomizePanel && (
              <div className="space-y-4 border-t border-[#322511] p-4 text-xs">
                {/* Goal */}
                <div>
                  <span className="mb-2 block font-semibold text-white">1. Primary goal</span>
                  <div className="flex flex-wrap gap-1.5">
                    {INVESTMENT_GOALS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGoal(g.id);
                          setCustomPercentages(null);
                        }}
                        className={`min-h-[36px] rounded-lg border px-3 font-medium transition-colors ${
                          goal === g.id
                            ? 'border-[#FBBF24] bg-[#FBBF24] text-[#140E06]'
                            : 'border-[#423117] bg-[#1A1308] text-[#E6DBC2] hover:border-[#FBBF24]/50'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Risk comfort + Horizon */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <span className="mb-2 block font-semibold text-white">2. Risk comfort</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {RISK_COMFORT_OPTIONS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setRiskComfort(r.id);
                            setCustomPercentages(null);
                          }}
                          className={`min-h-[38px] rounded-lg border px-2 text-center font-medium transition-colors ${
                            riskComfort === r.id
                              ? 'border-[#FBBF24] bg-[#FBBF24]/20 text-[#FBBF24]'
                              : 'border-[#423117] bg-[#1A1308] text-[#E6DBC2] hover:border-[#FBBF24]/50'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block font-semibold text-white">3. Time horizon</span>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {INVESTMENT_HORIZONS.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => {
                            setHorizon(h.id);
                            setCustomPercentages(null);
                          }}
                          className={`min-h-[38px] rounded-lg border px-2 text-center font-medium transition-colors ${
                            horizon === h.id
                              ? 'border-[#FBBF24] bg-[#FBBF24]/20 text-[#FBBF24]'
                              : 'border-[#423117] bg-[#1A1308] text-[#E6DBC2] hover:border-[#FBBF24]/50'
                          }`}
                        >
                          {h.yearsNote}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Readiness checks */}
                <div className="flex flex-wrap gap-4 border-t border-[#322511] pt-3">
                  <label className="flex cursor-pointer items-center gap-2 text-[#EDE3CD]">
                    <input
                      type="checkbox"
                      checked={hasEmergencyFund}
                      onChange={(e) => {
                        setHasEmergencyFund(e.target.checked);
                        setCustomPercentages(null);
                      }}
                      className="h-4 w-4 accent-[#FBBF24]"
                    />
                    <span>{t('ui.invest.hasEmergencyReserve')}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[#EDE3CD]">
                    <input
                      type="checkbox"
                      checked={hasHighInterestDebt}
                      onChange={(e) => {
                        setHasHighInterestDebt(e.target.checked);
                        setCustomPercentages(null);
                      }}
                      className="h-4 w-4 accent-[#FBBF24]"
                    />
                    <span>{t('ui.invest.hasHighDebt')}</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Safety Readiness Alerts */}
          {plan.readinessAlerts.length > 0 && (
            <div className="space-y-2">
              {plan.readinessAlerts.map((alert) => (
                <div
                  key={alert.title}
                  className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                    alert.level === 'warning'
                      ? 'border-orange-500/45 bg-orange-500/12 text-orange-100'
                      : 'border-[#57411F] bg-[#1C1509] text-[#EDE3CD]'
                  }`}
                >
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      alert.level === 'warning' ? 'text-orange-400' : 'text-[#FBBF24]'
                    }`}
                  />
                  <div>
                    <p className="font-semibold text-white">{alert.title}</p>
                    <p className="mt-0.5 leading-relaxed opacity-90">{alert.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 2. Your Investment Allocation Card (Pie + Interactive % + Why This Plan?) */}
          <div className="rounded-2xl border border-[#4A371A] bg-gradient-to-br from-[#1B1408] via-[#140E07] to-[#171108] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PieChartIcon className="h-5 w-5 text-[#FBBF24]" />
                <h2 className="text-base font-bold text-white sm:text-lg">
                  {t('investment.allocationTitle')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAllocationInfo((v) => !v)}
                  aria-label={t('ui.invest.explainAllocation')}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#CFC3A8] transition-colors hover:bg-[#2B1F0D] hover:text-white"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                {customPercentages && (
                  <button
                    type="button"
                    onClick={handleResetCustomSliders}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#523D1D] px-2.5 text-[11px] font-medium text-[#CFC3A8] hover:border-[#FBBF24] hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSliders((v) => !v)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#523D1D] bg-[#20170A] px-2.5 text-[11px] font-semibold text-[#FBBF24] hover:border-[#FBBF24]"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  {showSliders ? 'Hide Sliders' : 'Adjust %'}
                </button>
              </div>
            </div>

            {showAllocationInfo && (
              <p className="mb-3 rounded-lg border border-[#463418] bg-[#100B05] px-3 py-2 text-[11px] leading-relaxed text-[#E6DBC2]">
                This chart shows how your money is divided across three risk buckets (always totaling
                exactly 100%). It does <strong>not</strong> represent the probability of losing money.
              </p>
            )}

            <div className="grid items-center gap-5 md:grid-cols-12">
              {/* Donut Chart */}
              <div className="md:col-span-4">
                <AllocationPieChart
                  categories={plan.categories}
                  totalBudget={plan.budget}
                  currencyCode={selectedCurrency.code}
                  currencySymbol={selectedCurrency.symbol}
                  selectedId={activeCategoryDetail}
                  onSelectCategory={(id) => setActiveCategoryDetail(id)}
                />
              </div>

              {/* Legend + Interactive Sliders */}
              <div className="space-y-3 md:col-span-5">
                {plan.categories.map((cat) => {
                  const Icon =
                    cat.id === 'safe' ? ShieldCheck : cat.id === 'balanced' ? Scale : TrendingUp;
                  return (
                    <div key={cat.id} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveCategoryDetail(cat.id)}
                        className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-left transition-opacity hover:opacity-90"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm text-[#F5EFE0]">
                          <Icon className="h-4 w-4 shrink-0" style={{ color: cat.color }} />
                          <span className="truncate font-medium">{cat.shortLabel}</span>
                        </span>
                        <span translate="no" className="notranslate flex shrink-0 items-center gap-2.5 sm:gap-3">
                          <span className="font-mono-num text-sm font-bold text-white">
                            {cat.percentage}%
                          </span>
                          <span className="font-mono-num bidi-isolate min-w-[74px] text-end text-sm font-semibold text-[#EDE3CD]" dir="ltr">
                            {formatMoney(
                              cat.amount,
                              selectedCurrency.code,
                              ['JPY', 'KRW', 'VND'].includes(selectedCurrency.code) ? 0 : 2,
                              locale
                            )}
                          </span>
                        </span>
                      </button>

                      {showSliders && (
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={cat.percentage}
                          onChange={(e) => handleSliderChange(cat.id, Number(e.target.value))}
                          aria-label={`${cat.shortLabel} allocation percentage`}
                          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#382A13]"
                          style={{ accentColor: cat.color }}
                        />
                      )}
                    </div>
                  );
                })}
                <p className="pt-0.5 text-[11px] text-[#B8AA8D]">
                  {t('investment.totalLabel')}: <span className="font-mono-num font-semibold text-white">100%</span> (
                  <span className="bidi-isolate" dir="ltr">
                    {formatMoney(
                      plan.budget,
                      selectedCurrency.code,
                      ['JPY', 'KRW', 'VND'].includes(selectedCurrency.code) ? 0 : 2,
                      locale
                    )}
                  </span>
                  )
                </p>
              </div>

              {/* Why This Plan Box */}
              <div className="rounded-xl border border-[#49371A] bg-[#120C06]/90 p-3.5 md:col-span-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#FBBF24]">
                  <Lightbulb className="h-4 w-4 text-amber-300 shrink-0" />
                  <span>{t('investment.whyThisPlan')}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#EDE3CD]">{plan.whyThisPlan}</p>
              </div>
            </div>
          </div>

          {/* 3. Three Separate Category Cards */}
          <div className="grid gap-3.5 md:grid-cols-3">
            {plan.categories.map((cat) => {
              const Icon =
                cat.id === 'safe' ? ShieldCheck : cat.id === 'balanced' ? Scale : TrendingUp;
              const borderColor =
                cat.id === 'safe'
                  ? 'border-[#6B5422]'
                  : cat.id === 'balanced'
                  ? 'border-[#784E14]'
                  : 'border-[#7C3A16]';
              const badgeBorder =
                cat.id === 'safe'
                  ? 'border-[#FDE68A]/50 text-[#FDE68A]'
                  : cat.id === 'balanced'
                  ? 'border-[#F59E0B]/50 text-[#F59E0B]'
                  : 'border-[#F97316]/50 text-[#FDBA74]';

              return (
                <article
                  key={cat.id}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border ${borderColor} bg-gradient-to-b from-[#20170A] to-[#100B05] p-4 shadow-lg`}
                >
                  <CategoryBgSilhouette id={cat.id} />

                  <div className="relative z-10">
                    {/* Header Icon + Risk Label */}
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-6 w-6 shrink-0" style={{ color: cat.color }} />
                      <span
                        className={`inline-flex items-center rounded-full border ${badgeBorder} bg-[#120C06]/70 px-2.5 py-0.5 text-[11px] font-semibold`}
                      >
                        {cat.riskLabel}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold leading-snug text-white">{cat.label}</h3>

                    <div className="mt-2.5 flex items-baseline gap-2">
                      <span className="font-mono-num bidi-isolate text-2xl font-bold text-white" dir="ltr">
                        {formatMoney(
                          cat.amount,
                          selectedCurrency.code,
                          ['JPY', 'KRW', 'VND'].includes(selectedCurrency.code) ? 0 : 2,
                          locale
                        )}
                      </span>
                      <span className="font-mono-num text-sm font-medium text-[#CFC3A8]">
                        ({cat.percentage}%)
                      </span>
                    </div>

                    <ul className="mt-3.5 space-y-2 text-xs text-[#EDE3CD]">
                      {cat.facts.map((fact) => (
                        <li key={fact} className="flex items-center gap-2">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0"
                            style={{ color: cat.color }}
                          />
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveCategoryDetail(cat.id)}
                    className="relative z-10 mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full border border-[#7C5B20] bg-[#150F07]/90 px-4 text-xs font-semibold text-white transition-colors hover:border-[#FBBF24] hover:bg-[#261B0B]"
                  >
                    <span>{t('investment.viewDetails')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl-flip" />
                  </button>
                </article>
              );
            })}
          </div>

          {/* 4. Why This Plan is Best for You? Banner Card */}
          <div className="relative overflow-hidden rounded-2xl border border-[#543F1D] bg-gradient-to-r from-[#1F1609] via-[#161007] to-[#1E1509] p-4 sm:p-5">
            <div className="grid items-center gap-4 sm:grid-cols-12">
              <div className="space-y-2.5 sm:col-span-8">
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-400 shrink-0" />
                  <h2 className="text-base font-bold text-white sm:text-lg">
                    {t('investment.whyBestForYou')}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-[#EDE3CD] sm:text-sm">
                  {plan.bestForYouSummary}
                </p>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleRunSmartResearch}
                    disabled={researchLoading}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#FBBF24] px-4 text-xs font-semibold text-[#140E06] transition-colors hover:bg-[#FCD34D] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Search className="h-4 w-4" />
                    {researchLoading
                      ? t('investment.researching')
                      : t('investment.refreshResearch')}
                  </button>

                  <button
                    type="button"
                    onClick={handleAskNexoraAI}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#7C5B20] bg-[#171108] px-4 text-xs font-semibold text-white transition-colors hover:border-[#FBBF24] whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 text-[#FBBF24]" />
                    {t('home.askAiCta')}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-4">
                {!coinsImgFailed ? (
                  <div className="relative overflow-hidden rounded-xl border border-[#473519] bg-[#0D0904]">
                    <img
                      src={coinsPlantImg}
                      alt="Stacked coins with a growing plant symbolizing steady long-term planning"
                      onError={() => setCoinsImgFailed(true)}
                      className="h-28 w-full object-cover sm:h-32"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0904]/70 via-transparent to-transparent"
                    />
                  </div>
                ) : (
                  <div className="flex h-28 items-center justify-center rounded-xl border border-[#473519] bg-[#161007]">
                    <TrendingUp className="h-10 w-10 text-[#FBBF24]" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {researchError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
            >
              {researchError}
            </div>
          )}

          {researchLoading && (
            <OrbitalLoader compact label={`Checking ${selectedCountry.name} regulatory guidance…`} />
          )}

          {/* AI Country Research Results Panel */}
          {smartResearch && !researchLoading && (
            <div className="space-y-3 rounded-2xl border border-[#473519] bg-[#140E07] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  {selectedCountry.flag} {selectedCountry.name} Research Summary
                </h3>
                <span className="text-[11px] font-medium text-[#CFC3A8]">
                  {smartResearch.liveSearchStatus === 'grounded'
                    ? 'Live web citations included'
                    : smartResearch.liveSearchStatus === 'ai_only'
                    ? 'Educational overview'
                    : 'Official regulator directory'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#CFC3A8]">{smartResearch.liveSearchNote}</p>

              {smartResearch.aiInsights && (
                <div className="space-y-3 text-xs text-[#EDE3CD]">
                  <p className="leading-relaxed">{smartResearch.aiInsights.countryNotes}</p>

                  {smartResearch.aiInsights.smallBudgetTip && (
                    <div className="rounded-lg border border-[#3E2F16] bg-[#1C1509] p-3">
                      <p className="font-semibold text-[#FBBF24]">{t('ui.invest.budgetTip')}</p>
                      <p className="mt-1 leading-relaxed">{smartResearch.aiInsights.smallBudgetTip}</p>
                    </div>
                  )}

                  {smartResearch.aiInsights.feeAndTaxChecklist.length > 0 && (
                    <div>
                      <p className="font-semibold text-white">{t('investment.feesAndTaxes')}</p>
                      <ul className="mt-1.5 space-y-1 text-[#E6DBC2]">
                        {smartResearch.aiInsights.feeAndTaxChecklist.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Sources & Official Regulators */}
              <div className="border-t border-[#352712] pt-3">
                <p className="text-xs font-semibold text-white">{t('investment.officialRegulators')}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                  {smartResearch.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#FBBF24] hover:underline"
                    >
                      {src.title} <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[#B8AA8D]">
                  {formatDateTime(smartResearch.generatedAt)}
                </p>
              </div>
            </div>
          )}

          {/* Always-visible Official Regulators & Educational Disclaimer */}
          <div className="rounded-xl border border-[#342612] bg-[#100B05] px-4 py-3 text-[11px] leading-relaxed text-[#B8AA8D]">
            <p className="text-[#CFC3A8]">
              <strong className="text-white">{selectedCountry.name} · {t('investment.officialRegulators')}:</strong>{' '}
              {plan.regulators.map((r, idx) => (
                <React.Fragment key={r.url}>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#FBBF24] hover:underline"
                  >
                    {r.acronym}
                  </a>
                  {idx < plan.regulators.length - 1 ? ' · ' : ''}
                </React.Fragment>
              ))}{' '}
              · {plan.lastReviewed}
            </p>
            <p className="mt-1.5">{t('investment.disclaimer')}</p>
          </div>
        </div>
      )}

      {/* Preserved AI Research Assistant Tab */}
      {view === 'assistant' && (
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#423117] bg-[#161007]">
          <div className="border-b border-[#352712] px-5 py-4">
            <h2 className="text-base font-semibold text-white">{t('ui.invest.researchAssistantTitle')}</h2>
            <p className="mt-0.5 text-xs text-[#CFC3A8]">
              Educational explanations grounded in verified principles. Never guarantees returns.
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
                      ? 'bg-[#FBBF24] font-medium text-[#140E06]'
                      : 'border border-[#3C2D15] bg-[#1B1408] text-white'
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
                        className="text-[#FBBF24] hover:underline"
                      >
                        {s.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chatBusy && <p className="text-xs text-[#CFC3A8]">Researching your question…</p>}
          </div>
          {chatError && (
            <p className="px-5 pb-2 text-xs text-rose-400" role="alert">
              {chatError}
            </p>
          )}
          <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[#352712] p-4">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t('ui.invest.researchPlaceholder')}
              className="min-h-[44px] flex-1 rounded-xl border border-[#423117] bg-[#100B05] px-3.5 text-sm text-white placeholder:text-[#A89B7E] focus:border-[#FBBF24] focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatBusy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FBBF24] px-4 text-sm font-semibold text-[#140E06] hover:bg-[#FCD34D] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              Ask
            </button>
          </form>
        </section>
      )}

      {/* Preserved Watchlist Tab */}
      {view === 'saved' && (
        <section className="rounded-2xl border border-[#423117] bg-[#161007] p-5">
          <h2 className="text-sm font-semibold text-white">{t('investment.tabSaved')}</h2>
          {savedInvestments.length === 0 ? (
            <p className="mt-3 text-sm text-[#CFC3A8]">
              {t('investment.emptyWatchlist')}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#352712]">
              {savedInvestments.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {item.assetName} {item.symbol ? `(${item.symbol})` : ''}
                    </p>
                    <p className="text-xs text-[#CFC3A8]">
                      {item.category} · {item.riskLevel} {item.horizon ? `· ${item.horizon}` : ''}
                    </p>
                    {item.notes && <p className="mt-0.5 text-[11px] text-[#FBBF24]">{item.notes}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#4A371A] px-2.5 py-1.5 text-xs font-medium text-[#FBBF24] hover:border-[#FBBF24]"
                      >
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(item.id)}
                      aria-label={`Remove ${item.assetName}`}
                      className="rounded-lg p-2 text-[#B8AA8D] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Detail Modal / Bottom Sheet */}
      <InvestmentDetailSheet
        category={activeCategoryObj}
        countryName={selectedCountry.name}
        currencyCode={selectedCurrency.code}
        aiCategoryNote={aiNoteForActiveCategory}
        onClose={() => setActiveCategoryDetail(null)}
        onSaveProduct={handleSaveProductFromSheet}
      />
    </section>
  );
};
