import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  ImageOff,
  MapPin,
  RefreshCw,
  Search,
  Store,
} from 'lucide-react';
import {
  getCountryShoppingConfig,
  getRetailerSearchUrl,
  listSelectableCountries,
} from '../../data/countryRetailers';
import {
  fetchLiveDealIntelligence,
  formatDealCurrency,
  formatRelativeCheckTime,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaUrl,
  smartSearchDeals,
  type DealListing,
  type DealSortMode,
  type LiveDealIntelligenceResponse,
  type SmartSearchResponse,
} from '../../services/dealSearchService';
import {
  listSavedDeals,
  removeSavedDeal,
  saveDealBookmark,
  type SavedDealRecord,
} from '../../services/dealFirestoreService';
import { SavedProduct } from '../../types';
import { isAbortOrCancelError } from '../../lib/api';
import { useLanguage } from '../../i18n';
import { NexoraLogoMark } from '../NexoraBrand';
import { DealResultCard } from './DealResultCard';
import { NearbyDiscountsSheet } from './NearbyDiscountsSheet';
import { ProductDetailModal } from './ProductDetailModal';
import { DiscountLiveMotion } from '../motion/OptionMotionVisuals';

interface DealsSearchEngineProps {
  userId?: string;
  isFirebaseUser?: boolean;
  countryCode: string;
  currencyCode: string;
  savedProducts: SavedProduct[];
  onSavedProductsChange: (items: SavedProduct[]) => void;
  onOpenProfile: () => void;
}

const CATEGORY_TABS: Array<{ id: string; label: string; query: string }> = [
  { id: 'all', label: 'All Deals', query: '' },
  { id: 'phones', label: 'Mobile Phones', query: 'mobile phone' },
  { id: 'laptops', label: 'Laptops', query: 'laptop' },
  { id: 'audio', label: 'Audio', query: 'wireless headphones' },
  { id: 'watches', label: 'Smartwatches', query: 'smartwatch' },
  { id: 'tablets', label: 'Tablets', query: 'tablet' },
  { id: 'monitors', label: 'Monitors', query: 'monitor' },
];

export const DealsSearchEngine: React.FC<DealsSearchEngineProps> = ({
  userId,
  isFirebaseUser = false,
  countryCode,
  currencyCode,
}) => {
  const { t } = useLanguage();
  const effectiveUserId = userId || 'local_guest';

  const [shoppingCountryCode, setShoppingCountryCode] = useState(
    (countryCode || 'GB').toUpperCase()
  );
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const countryMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setShoppingCountryCode((countryCode || 'GB').toUpperCase());
  }, [countryCode]);

  useEffect(() => {
    if (!countryMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (countryMenuRef.current && !countryMenuRef.current.contains(e.target as Node)) {
        setCountryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [countryMenuOpen]);

  const countryConfig = useMemo(
    () =>
      getCountryShoppingConfig(
        shoppingCountryCode,
        undefined,
        shoppingCountryCode === (countryCode || '').toUpperCase() ? currencyCode : undefined
      ),
    [shoppingCountryCode, countryCode, currencyCode]
  );

  const selectableCountries = useMemo(() => listSelectableCountries(), []);

  // Search form state (budget is completely optional and uncapped)
  const [query, setQuery] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [sortBy, setSortBy] = useState<DealSortMode>('best_deal');
  const [activeView, setActiveView] = useState<'discover' | 'saved'>('discover');

  // Results state
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchMeta, setSearchMeta] = useState<SmartSearchResponse | null>(null);
  const [results, setResults] = useState<DealListing[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [lastSearchedBudget, setLastSearchedBudget] = useState<number | null>(null);

  // Live deal intelligence state
  const [liveIntel, setLiveIntel] = useState<LiveDealIntelligenceResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');

  // Product detail modal & nearby sheet
  const [selectedProduct, setSelectedProduct] = useState<DealListing | null>(null);
  const [nearbyOpen, setNearbyOpen] = useState(false);

  // Saved deals
  const [savedDeals, setSavedDeals] = useState<SavedDealRecord[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void listSavedDeals(effectiveUserId, isFirebaseUser, 30)
      .then((rows) => {
        if (active) setSavedDeals(rows);
      })
      .catch(() => {
        // leave current list intact
      });
    return () => {
      active = false;
    };
  }, [effectiveUserId, isFirebaseUser]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      liveAbortRef.current?.abort();
    };
  }, []);

  const savedByUrl = useMemo(() => {
    const map = new Map<string, SavedDealRecord>();
    for (const s of savedDeals) {
      if (s.productUrl) map.set(s.productUrl, s);
    }
    return map;
  }, [savedDeals]);

  const executeSearch = useCallback(
    async (opts?: {
      overrideQuery?: string;
      overrideSort?: DealSortMode;
      overrideCountry?: string;
      overrideBudget?: string | null;
      refresh?: boolean;
    }) => {
      const targetQuery = (opts?.overrideQuery !== undefined ? opts.overrideQuery : query).trim();
      if (targetQuery.length < 2) {
        setSearchError('Enter a product name, brand, or category to search.');
        return;
      }

      const targetCountryCode = (opts?.overrideCountry || shoppingCountryCode).toUpperCase();
      const targetCfg = getCountryShoppingConfig(targetCountryCode);
      const targetSort = opts?.overrideSort || sortBy;
      const trimmedBudget =
        opts?.overrideBudget !== undefined
          ? String(opts.overrideBudget ?? '').trim()
          : budgetInput.trim();

      let parsedBudget: number | null = null;
      if (trimmedBudget !== '') {
        const n = Number(trimmedBudget.replace(/,/g, ''));
        if (!Number.isFinite(n) || n <= 0) {
          setSearchError('Enter a valid positive budget or leave the budget field empty.');
          return;
        }
        parsedBudget = n;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setActiveView('discover');
      setHasSearched(true);
      setSearchLoading(true);
      setSearchError('');
      setLastSearchedBudget(parsedBudget);

      try {
        const data = await smartSearchDeals({
          query: targetQuery,
          budget: parsedBudget,
          countryCode: targetCfg.countryCode,
          currencyCode: targetCfg.currencyCode,
          sortBy: targetSort,
          refresh: opts?.refresh,
          signal: controller.signal,
        });
        setSearchMeta(data);
        setResults(data.items);
      } catch (err) {
        if (isAbortOrCancelError(err)) return;
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Deal search is temporarily unavailable. Please try again.'
        );
        setResults([]);
      } finally {
        if (searchAbortRef.current === controller) {
          setSearchLoading(false);
        }
      }
    },
    [query, shoppingCountryCode, sortBy, budgetInput]
  );

  const loadLiveIntelligence = useCallback(
    async (refresh = false, overrideCountry?: string) => {
      const code = (overrideCountry || shoppingCountryCode).toUpperCase();
      const cfg = getCountryShoppingConfig(code);

      liveAbortRef.current?.abort();
      const controller = new AbortController();
      liveAbortRef.current = controller;

      setLiveLoading(true);
      setLiveError('');

      try {
        const data = await fetchLiveDealIntelligence({
          countryCode: cfg.countryCode,
          currencyCode: cfg.currencyCode,
          refresh,
          signal: controller.signal,
        });
        setLiveIntel(data);
      } catch (err) {
        if (isAbortOrCancelError(err)) return;
        setLiveError('Could not load live deals right now. Tap refresh to try again.');
      } finally {
        if (liveAbortRef.current === controller) {
          setLiveLoading(false);
        }
      }
    },
    [shoppingCountryCode]
  );

  useEffect(() => {
    void loadLiveIntelligence(false, shoppingCountryCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shoppingCountryCode]);

  const handleToggleSave = async (listing: DealListing) => {
    setSavingId(listing.id);
    try {
      const existing = savedByUrl.get(listing.productUrl);
      if (existing) {
        await removeSavedDeal(effectiveUserId, isFirebaseUser, existing.id);
        setSavedDeals((prev) => prev.filter((item) => item.id !== existing.id));
      } else {
        const created = await saveDealBookmark(effectiveUserId, isFirebaseUser, listing);
        setSavedDeals((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      }
    } catch {
      setSearchError('Could not update saved deals right now.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch();
  };

  const handleCategoryClick = (cat: (typeof CATEGORY_TABS)[number]) => {
    setActiveCategory(cat.id);
    if (cat.id === 'all') {
      setQuery('');
      setHasSearched(false);
      setSearchMeta(null);
      setSearchError('');
      setResults([]);
      setLastSearchedBudget(null);
      return;
    }
    setQuery(cat.query);
    void executeSearch({ overrideQuery: cat.query });
  };

  const handleSelectCountry = (nextCode: string) => {
    setCountryMenuOpen(false);
    setShoppingCountryCode(nextCode);
    if (hasSearched && query.trim().length >= 2) {
      void executeSearch({ overrideCountry: nextCode });
    }
  };

  const handleSortChange = (nextSort: DealSortMode) => {
    setSortBy(nextSort);
    if (hasSearched && query.trim().length >= 2) {
      void executeSearch({ overrideSort: nextSort });
    }
  };

  const featuredDeal = liveIntel?.featuredDeal || null;
  const featuredImgUrl = featuredDeal ? sanitizeSafeMediaUrl(featuredDeal.imageUrl) : '';
  const featuredProductUrl = featuredDeal ? sanitizeSafeExternalUrl(featuredDeal.productUrl) : '';
  const featuredCurrPrice = featuredDeal
    ? featuredDeal.currentPrice && featuredDeal.currentPrice > 0
      ? featuredDeal.currentPrice
      : featuredDeal.originalPrice > 0
      ? featuredDeal.originalPrice
      : null
    : null;
  const featuredHasGenuineDiscount = Boolean(
    featuredDeal &&
      featuredCurrPrice &&
      featuredDeal.originalListPrice &&
      featuredDeal.originalListPrice > featuredCurrPrice &&
      featuredDeal.discountPercent &&
      featuredDeal.discountPercent >= 2 &&
      !featuredDeal.flags?.includes('possible_inflated_price')
  );
  const featuredHighlights = featuredDeal?.highlights?.slice(0, 4).join(' · ') || '';

  const savedListings: DealListing[] = useMemo(
    () =>
      savedDeals.map((s) => ({
        id: s.id,
        title: s.title,
        originalPrice: s.originalPrice,
        currentPrice: s.originalPrice > 0 ? s.originalPrice : null,
        priceDisplay: s.priceDisplay,
        currencyCode: s.currencyCode,
        shopName: s.shopName,
        productUrl: s.productUrl,
        imageUrl: s.imageUrl,
        qualityLevel: s.qualityLevel,
        rating: s.rating,
        reviewCount: s.reviewCount,
        verificationStatus: s.originalPrice > 0 ? 'estimated' : 'unverified',
        lastVerifiedAt: s.savedAt,
      })),
    [savedDeals]
  );

  const displayedMatches: DealListing[] =
    hasSearched ? results : liveIntel?.deals?.slice(featuredDeal ? 1 : 0, 7) || [];

  const rejectedOverBudget = searchMeta?.counts?.rejectedOverBudget ?? 0;

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#090C12] text-white">
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        {/* 1. Editorial Header Bar with Live Deal Radar & Price Scanner */}
        <header className="relative rounded-2xl border border-white/[0.08] bg-[linear-gradient(155deg,#0B1622_0%,#090C12_65%,#081218_100%)] p-4 sm:p-5">
          <div className="grid items-center gap-4 lg:grid-cols-[1.2fr_0.95fr]">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <NexoraLogoMark size={36} />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#22D3EE]">
                    Nexora Deals
                  </p>
                  <h1 className="text-lg font-semibold tracking-[-0.02em] text-white sm:text-xl">
                    Product Discovery &amp; Price Check
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Country dropdown */}
                <div ref={countryMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setCountryMenuOpen((o) => !o)}
                    aria-expanded={countryMenuOpen}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.1] bg-[#10141C] px-3 text-xs font-medium text-slate-100 transition-colors hover:border-white/25"
                  >
                    <span className="text-sm leading-none" aria-hidden="true">
                      {countryConfig.flag}
                    </span>
                    <span>{countryConfig.countryName}</span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      {countryConfig.currencyCode}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {countryMenuOpen && (
                    <div className="absolute left-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-white/[0.12] bg-[#10141C] shadow-2xl">
                      {selectableCountries.map((c) => {
                        const active = c.code === countryConfig.countryCode;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => handleSelectCountry(c.code)}
                            className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#10B981]/12 text-[#10B981]'
                                : 'text-slate-200 hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="text-base">{c.flag}</span>
                            <span className="flex-1 truncate">{c.name}</span>
                            <span className="font-mono-num text-[10px] text-slate-400">
                              {c.currencyCode}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Discover / Saved view toggle */}
                <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#10141C] p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveView('discover')}
                    className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                      activeView === 'discover'
                        ? 'bg-white/[0.1] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Discover
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('saved')}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                      activeView === 'saved'
                        ? 'bg-white/[0.1] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>Saved</span>
                    {savedDeals.length > 0 && (
                      <span className="font-mono-num text-[10px] text-[#10B981]">
                        {savedDeals.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <DiscountLiveMotion
              variant="stage"
              active={searchLoading}
              className="mx-auto w-full max-w-[460px] lg:mx-0 lg:justify-self-end"
            />
          </div>

          {/* Honest active-search scan indicator hairline */}
          {searchLoading && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] overflow-hidden rounded-b-2xl bg-white/[0.06]"
            >
              <span
                className="nx-hairline-flow block h-full w-1/3 bg-gradient-to-r from-transparent via-[#22D3EE] to-transparent"
                style={{ animationDuration: '1.2s' }}
              />
            </span>
          )}
        </header>

        {activeView === 'discover' && (
          <>
            {/* 2. Search & Max Budget Studio */}
            <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#10141C] p-4 sm:p-5">
              <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_200px_auto]"
              >
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search mobile phones, laptops, brands, or specs..."
                    aria-label="Search products"
                    className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#090C12] pl-10 pr-3 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 font-mono-num text-xs font-medium text-slate-400">
                    Max {countryConfig.currencySymbol}
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="Any budget"
                    aria-label={`Maximum budget in ${countryConfig.currencyCode}`}
                    className="h-11 w-full rounded-lg border border-white/[0.1] bg-[#090C12] pl-[4.5rem] pr-3 font-mono-num text-sm text-white placeholder:text-slate-500 transition-colors focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={searchLoading}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#10B981] px-6 text-sm font-semibold text-[#06110D] transition-colors hover:bg-[#34D399] disabled:opacity-60"
                >
                  {searchLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  <span>Search</span>
                </button>
              </form>

              {/* Category quick-tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Product categories">
                  {CATEGORY_TABS.map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleCategoryClick(cat)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#10B981]/60 bg-[#10B981]/12 text-[#10B981]'
                            : 'border-white/[0.07] bg-[#090C12] text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {budgetInput.trim() && (
                  <button
                    type="button"
                    onClick={() => setBudgetInput('')}
                    className="text-xs font-medium text-slate-400 hover:text-white"
                  >
                    Clear budget
                  </button>
                )}
              </div>
            </section>

            {/* 3. Country Retailers Strip + Nearby Stores button */}
            <section className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#10141C]/60 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.1em] text-slate-500">
                  {countryConfig.countryName} Stores
                </span>
                {countryConfig.retailers.map((retailer) => (
                  <a
                    key={retailer.id}
                    href={getRetailerSearchUrl(retailer, query)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#090C12] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white"
                      style={{ backgroundColor: retailer.accentHex }}
                    >
                      {retailer.monogram}
                    </span>
                    <span>{retailer.shortLabel}</span>
                    <ExternalLink className="h-3 w-3 text-slate-500" />
                  </a>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setNearbyOpen(true)}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#090C12] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#10B981]/60 hover:text-white"
              >
                <MapPin className="h-3.5 w-3.5 text-[#10B981]" />
                <span>Nearby Stores</span>
              </button>
            </section>

            {/* 4. Search Loading / Error / Typo Banner */}
            {searchLoading && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-xs font-medium text-slate-300">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
                  <span>
                    Checking matching products in {countryConfig.countryName}
                    {budgetInput.trim()
                      ? ` under ${countryConfig.currencySymbol}${budgetInput.trim()}`
                      : ''}
                    …
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-80 animate-pulse rounded-xl border border-white/[0.06] bg-[#10141C]"
                    />
                  ))}
                </div>
              </div>
            )}

            {searchError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{searchError}</span>
              </div>
            )}

            {hasSearched && !searchLoading && searchMeta?.intent?.wasCorrected && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.1] bg-[#10141C] px-4 py-2.5 text-xs text-slate-300">
                <span>
                  Showing results for{' '}
                  <strong className="text-white">“{searchMeta.intent.correctedQuery}”</strong>{' '}
                  <span className="text-slate-500">(searched: {searchMeta.intent.rawQuery})</span>
                </span>
                {searchMeta.counts.verified > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-[#10B981]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {searchMeta.counts.verified} verified
                  </span>
                )}
              </div>
            )}

            {/* 5. Featured Deal Spotlight (Editorial Horizontal Card — real live data only) */}
            {!hasSearched && (
              <section aria-labelledby="featured-deal-heading" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 id="featured-deal-heading" className="text-sm font-semibold text-white">
                      Featured Offer in {countryConfig.countryName}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {liveLoading
                        ? 'Checking live listings…'
                        : formatRelativeCheckTime(liveIntel?.checkedAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadLiveIntelligence(true)}
                    disabled={liveLoading}
                    aria-label="Refresh featured deals"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#10141C] px-3 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${liveLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {liveLoading && !featuredDeal ? (
                  <div className="h-56 animate-pulse rounded-xl border border-white/[0.06] bg-[#10141C]" />
                ) : liveError && !featuredDeal ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#10141C] p-5 text-xs text-slate-300">
                    <span>{liveError}</span>
                    <button
                      type="button"
                      onClick={() => void loadLiveIntelligence(true)}
                      className="rounded-lg border border-white/20 px-3 py-1.5 font-medium text-white hover:border-[#10B981]"
                    >
                      Retry
                    </button>
                  </div>
                ) : featuredDeal ? (
                  <article className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#10141C]">
                    <div className="grid grid-cols-1 md:grid-cols-[280px_1fr]">
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(featuredDeal)}
                        className="relative flex h-56 items-center justify-center border-b border-white/[0.06] bg-[#F4F5F7] p-6 md:h-auto md:border-b-0 md:border-r"
                        aria-label={`View details for ${featuredDeal.title}`}
                      >
                        {featuredImgUrl ? (
                          <img
                            src={featuredImgUrl}
                            alt={featuredDeal.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                            className="h-full max-h-52 w-full object-contain"
                          />
                        ) : (
                          <ImageOff className="h-8 w-8 text-slate-400 opacity-50" />
                        )}
                        {featuredHasGenuineDiscount && (
                          <span className="absolute left-3.5 top-3.5 rounded bg-[#10B981] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#06110D]">
                            -{featuredDeal.discountPercent}%
                          </span>
                        )}
                      </button>

                      <div className="flex flex-col justify-between p-5 sm:p-6">
                        <div>
                          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
                            <span className="text-slate-400">
                              {featuredDeal.brand || featuredDeal.shopName}
                            </span>
                            {featuredDeal.verificationStatus === 'verified' && (
                              <>
                                <span className="text-slate-700">•</span>
                                <span className="inline-flex items-center gap-1 text-[#10B981]">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Verified Price
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.015em] text-white sm:text-xl">
                            {featuredDeal.title}
                          </h3>

                          {featuredHighlights && (
                            <p className="mt-2 text-xs font-medium text-slate-300">
                              {featuredHighlights}
                            </p>
                          )}

                          {featuredDeal.whyThisPrice && (
                            <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-400">
                              {featuredDeal.whyThisPrice}
                            </p>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-white/[0.07] pt-4">
                          <div>
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <span className="font-mono-num text-2xl font-bold tracking-tight text-white">
                                {featuredCurrPrice
                                  ? featuredDeal.priceDisplay ||
                                    formatDealCurrency(featuredCurrPrice, featuredDeal.currencyCode)
                                  : 'See price on site'}
                              </span>
                              {featuredHasGenuineDiscount && featuredDeal.originalListPrice && (
                                <span className="font-mono-num text-sm text-slate-500 line-through">
                                  {formatDealCurrency(
                                    featuredDeal.originalListPrice,
                                    featuredDeal.currencyCode
                                  )}
                                </span>
                              )}
                              {featuredHasGenuineDiscount && featuredDeal.savingsAmount ? (
                                <span className="font-mono-num text-xs font-semibold text-[#10B981]">
                                  Save{' '}
                                  {formatDealCurrency(
                                    featuredDeal.savingsAmount,
                                    featuredDeal.currencyCode
                                  )}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                              <Store className="h-3 w-3 text-slate-500" />
                              <span>{featuredDeal.shopName}</span>
                              {featuredDeal.availability && (
                                <>
                                  <span>•</span>
                                  <span className="text-[#10B981]">{featuredDeal.availability}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(featuredDeal)}
                              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#10B981] px-5 text-xs font-semibold text-[#06110D] transition-colors hover:bg-[#34D399]"
                            >
                              View Details
                            </button>
                            {featuredProductUrl && (
                              <a
                                href={featuredProductUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#090C12] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                              >
                                <span>Store</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                ) : (
                  <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-6 text-center">
                    <p className="text-sm font-medium text-white">
                      No featured live listing available for {countryConfig.countryName} yet
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Search a product or pick a category above to compare listings directly from local stores.
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* 6. Results / Trending Product Grid */}
            <section aria-labelledby="matches-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h2 id="matches-heading" className="text-base font-semibold text-white">
                    {hasSearched ? 'Matching Products' : `More in ${countryConfig.countryName}`}
                  </h2>
                  {hasSearched && !searchLoading && (
                    <span className="font-mono-num text-xs text-slate-400">
                      {results.length} {results.length === 1 ? 'result' : 'results'}
                      {lastSearchedBudget
                        ? ` within ${formatDealCurrency(lastSearchedBudget, countryConfig.currencyCode)}`
                        : ''}
                    </span>
                  )}
                </div>

                {hasSearched && results.length > 1 && (
                  <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#10141C] p-0.5">
                    {(
                      [
                        ['best_deal', 'Best Value'],
                        ['lowest_price', 'Lowest Price'],
                        ['relevance', 'Relevance'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleSortChange(mode)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          sortBy === mode
                            ? 'bg-white/[0.1] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {displayedMatches.length > 0 && !searchLoading ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {displayedMatches.map((item) => (
                    <DealResultCard
                      key={item.id}
                      listing={item}
                      isSaved={savedByUrl.has(item.productUrl)}
                      isSaving={savingId === item.id}
                      onToggleSave={(l) => void handleToggleSave(l)}
                      onInspectDetails={(l) => setSelectedProduct(l)}
                    />
                  ))}
                </div>
              ) : hasSearched && !searchLoading ? (
                <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-8 text-center">
                  <Search className="mx-auto h-6 w-6 text-slate-500" />
                  <h3 className="mt-3 text-sm font-semibold text-white">
                    No exact matches found in {countryConfig.countryName}
                    {lastSearchedBudget
                      ? ` under ${formatDealCurrency(lastSearchedBudget, countryConfig.currencyCode)}`
                      : ''}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    {rejectedOverBudget > 0
                      ? `${rejectedOverBudget} matching ${
                          rejectedOverBudget === 1 ? 'item was' : 'items were'
                        } excluded because the price exceeded your budget.`
                      : 'Try a broader product name, clear the budget limit, or browse the local store links above.'}
                  </p>
                  {budgetInput.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetInput('');
                        void executeSearch({ overrideBudget: '' });
                      }}
                      className="mt-4 inline-flex h-9 items-center justify-center rounded-lg border border-[#10B981]/60 bg-[#10B981]/10 px-4 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/20"
                    >
                      Clear budget &amp; retry
                    </button>
                  )}
                </div>
              ) : null}

              {/* Honest summary strip */}
              {hasSearched && !searchLoading && searchMeta && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#10141C]/60 px-4 py-2.5 text-[11px] text-slate-400">
                  <span>
                    {searchMeta.counts.verified} verified
                    {searchMeta.counts.estimated > 0 ? ` · ${searchMeta.counts.estimated} estimated` : ''}
                    {searchMeta.counts.unverified > 0 ? ` · ${searchMeta.counts.unverified} check price on site` : ''}
                    {searchMeta.counts.excludedIrrelevant > 0
                      ? ` · ${searchMeta.counts.excludedIrrelevant} unrelated excluded`
                      : ''}
                    {rejectedOverBudget > 0 ? ` · ${rejectedOverBudget} over budget excluded` : ''}
                    {searchMeta.counts.removedDuplicates > 0
                      ? ` · ${searchMeta.counts.removedDuplicates} duplicates removed`
                      : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatRelativeCheckTime(searchMeta.checkedAt)}
                  </span>
                </div>
              )}

              {/* Direct store comparison links after search */}
              {hasSearched && query.trim().length >= 2 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-400">
                  <span>Compare directly on {countryConfig.countryName} stores:</span>
                  {countryConfig.retailers.map((ret) => (
                    <a
                      key={ret.id}
                      href={getRetailerSearchUrl(ret, query)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#10141C] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <span>{ret.shortLabel}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Saved Deals View */}
        {activeView === 'saved' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Saved Products</h2>
                <p className="text-xs text-slate-400">{t('discount.savedEmptyHint')}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('discover')}
                className="h-9 rounded-lg border border-white/[0.1] bg-[#10141C] px-3.5 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white"
              >
                Back to Search
              </button>
            </div>

            {savedListings.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {savedListings.map((item) => (
                  <DealResultCard
                    key={item.id}
                    listing={item}
                    isSaved={true}
                    isSaving={savingId === item.id}
                    onToggleSave={(l) => void handleToggleSave(l)}
                    onInspectDetails={(l) => setSelectedProduct(l)}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-10 text-center">
                <Bookmark className="mx-auto h-7 w-7 text-slate-500" />
                <p className="mt-3 text-sm font-semibold text-white">No saved products yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Bookmark any product listing to track it here.
                </p>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Product Detail Modal */}
      <ProductDetailModal
        listing={selectedProduct}
        countryCode={countryConfig.countryCode}
        searchedBudget={hasSearched ? lastSearchedBudget : null}
        isSaved={selectedProduct ? savedByUrl.has(selectedProduct.productUrl) : false}
        isSaving={selectedProduct ? savingId === selectedProduct.id : false}
        onToggleSave={(l) => void handleToggleSave(l)}
        onClose={() => setSelectedProduct(null)}
      />

      {/* Nearby Shops Sheet */}
      <NearbyDiscountsSheet
        open={nearbyOpen}
        onClose={() => setNearbyOpen(false)}
        countryCode={countryConfig.countryCode}
        countryName={countryConfig.countryName}
        initialQuery={query}
      />
    </div>
  );
};
