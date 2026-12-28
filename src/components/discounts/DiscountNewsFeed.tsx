import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ExternalLink,
  Globe,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Store,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  getCountryFlagEmoji,
  listSelectableCountries,
} from '../../data/countryRetailers';
import {
  CATEGORY_META,
  DISCOUNT_NEWS_LIMITS,
  VALID_NEWS_CATEGORIES,
  checkUserIsAdminDoc,
  createDiscountNewsItem,
  deleteDiscountNewsItem,
  fetchLiveDiscountNews,
  formatNewsPublishedDate,
  getSourceDomainLabel,
  importDiscountNewsBatch,
  isAuthorizedNewsAdmin,
  isPriceOrDiscountNewsItem,
  listDiscountNews,
  matchesCountryFilter,
  mergeDiscountNewsStreams,
  parseDiscountNewsJsonImport,
  validateDiscountNewsDraft,
  type DiscountNewsDraft,
} from '../../services/discountNewsService';
import type { DiscountNewsCategory, DiscountNewsItem } from '../../types';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { isFirestoreOfflineError } from '../../lib/firebase';
import { NexoraLogoMark } from '../NexoraBrand';
import { DiscountLiveMotion } from '../motion/OptionMotionVisuals';

interface DiscountNewsFeedProps {
  userId?: string;
  userEmail?: string | null;
  emailVerified?: boolean;
  isFirebaseUser?: boolean;
  countryCode: string;
}

type DealTypeFilter = 'all' | 'discount' | 'general';

const PROVIDED_BD_UPDATES_JSON = JSON.stringify(
  [
    {
      id: 'ecom-dec-2026-001',
      title: 'Year-End Electronics Sale Launches Across Major Online Platforms',
      summary:
        'Leading e-commerce marketplaces in Bangladesh have announced discounts of up to 25% on smartphones, laptops, and small home appliances through the end of December.',
      category: 'ecommerce',
      country: 'Bangladesh',
      impactTag: 'Up to 25% Off',
      sourceName: 'Tech & Market News',
      sourceUrl: 'https://example.com/news/year-end-electronics-sale-2026',
      publishedAt: '2026-12-25T10:30:00Z',
    },
    {
      id: 'market-dec-2026-002',
      title: 'Major Supermarket Chains Introduce Winter Bundle Discounts',
      summary:
        'Several retail chains are offering 10% to 15% flat discounts on packaged staples, cooking essentials, and personal care items for weekend shoppers.',
      category: 'market',
      country: 'Bangladesh',
      impactTag: '10%–15% Flat Off',
      sourceName: 'Retail Update BD',
      sourceUrl: 'https://example.com/news/supermarket-winter-discounts-2026',
      publishedAt: '2026-12-24T14:15:00Z',
    },
    {
      id: 'grocery-dec-2026-003',
      title: 'Winter Vegetable Prices Drop by Around 12% in Local Markets',
      summary:
        'Increased seasonal supply has lowered retail prices for potatoes, cabbage, cauliflower, and tomatoes across major kitchen markets compared to last week.',
      category: 'grocery',
      country: 'Bangladesh',
      impactTag: 'Price Drop: -12%',
      sourceName: 'Daily Market Bulletin',
      sourceUrl: 'https://example.com/news/winter-vegetable-prices-drop-2026',
      publishedAt: '2026-12-25T07:00:00Z',
    },
  ],
  null,
  2
);

const CATEGORY_ICONS: Record<DiscountNewsCategory, React.ElementType> = {
  ecommerce: ShoppingBag,
  market: Store,
  grocery: ShoppingBasket,
};

function getRegionLabel(
  code: string,
  countries: Array<{ code: string; name: string; flag: string }>
): { label: string; flag: string } {
  const normalized = (code || 'GLOBAL').toUpperCase();
  if (normalized === 'GLOBAL') {
    return { label: 'Global', flag: '🌍' };
  }
  const match = countries.find((c) => c.code === normalized);
  if (match) {
    return { label: match.name, flag: match.flag };
  }
  return { label: normalized, flag: getCountryFlagEmoji(normalized) };
}

export const DiscountNewsFeed: React.FC<DiscountNewsFeedProps> = ({
  userId,
  userEmail,
  emailVerified = false,
  isFirebaseUser = false,
  countryCode,
}) => {
  const selectableCountries = useMemo(() => listSelectableCountries(), []);

  // Filter state
  const [activeCategory, setActiveCategory] = useState<DiscountNewsCategory>('ecommerce');
  const [dealTypeFilter, setDealTypeFilter] = useState<DealTypeFilter>('all');
  const [regionFilter, setRegionFilter] = useState<string>(
    (countryCode || 'GLOBAL').toUpperCase()
  );
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const regionMenuRef = useRef<HTMLDivElement | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);
  const hasAutoSelectedTab = useRef(false);

  // Two real data streams merged seamlessly: Firestore `discount_news` + Live Web News
  const [firestoreItems, setFirestoreItems] = useState<DiscountNewsItem[]>([]);
  const [liveItems, setLiveItems] = useState<DiscountNewsItem[]>([]);
  const [fsLoading, setFsLoading] = useState(true);
  const [liveLoading, setLiveLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [liveFetchedAt, setLiveFetchedAt] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [liveErrorMsg, setLiveErrorMsg] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  // Admin state (verified owner email OR /admins/{uid} doc)
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const isAdmin =
    isAuthorizedNewsAdmin({ id: userId, email: userEmail, emailVerified }, isFirebaseUser) ||
    (isFirebaseUser && emailVerified && hasAdminDoc);

  // Composer modal state (admin only)
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'single' | 'json'>('single');
  const [jsonInput, setJsonInput] = useState('');
  const [importSuccessMsg, setImportSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [draft, setDraft] = useState<DiscountNewsDraft>({
    title: '',
    summary: '',
    category: 'ecommerce',
    country: (countryCode || 'GLOBAL').toUpperCase(),
    impactTag: '',
    sourceName: '',
    sourceUrl: '',
  });

  // Delete confirmation state (inline two-tap, no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setRegionFilter((countryCode || 'GLOBAL').toUpperCase());
  }, [countryCode]);

  useEffect(() => {
    if (!regionMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (regionMenuRef.current && !regionMenuRef.current.contains(e.target as Node)) {
        setRegionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [regionMenuOpen]);

  useEffect(() => {
    let active = true;
    if (!isFirebaseUser || !userId || !emailVerified) {
      setHasAdminDoc(false);
      return;
    }
    if (isAuthorizedNewsAdmin({ id: userId, email: userEmail, emailVerified }, isFirebaseUser)) {
      setHasAdminDoc(true);
      return;
    }
    void checkUserIsAdminDoc(userId).then((exists) => {
      if (active) setHasAdminDoc(exists);
    });
    return () => {
      active = false;
    };
  }, [isFirebaseUser, userId, userEmail, emailVerified]);

  const loadFirestoreFeed = useCallback(
    async (append = false, nextCursor?: QueryDocumentSnapshot<DocumentData> | null) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setFsLoading(true);
        setErrorMsg('');
      }

      try {
        const page = await listDiscountNews({
          pageSize: 36,
          cursor: append ? nextCursor || null : null,
        });

        setFirestoreItems((prev) => {
          if (!append) return page.items;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...page.items.filter((i) => !seen.has(i.id))];
        });
        setHasMore(page.hasMore);
        setCursor(page.cursor);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          setErrorMsg('Saved updates are temporarily offline. Showing live web news.');
        } else {
          setErrorMsg('Could not sync saved database updates right now.');
        }
      } finally {
        setFsLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  const loadLiveNews = useCallback(async (targetCountry: string, refresh = false) => {
    liveAbortRef.current?.abort();
    const ctrl = new AbortController();
    liveAbortRef.current = ctrl;
    setLiveLoading(true);
    setLiveErrorMsg('');

    try {
      const apiCountry = targetCountry === 'ALL' ? 'GLOBAL' : targetCountry;
      const res = await fetchLiveDiscountNews({
        countryCode: apiCountry,
        refresh,
        signal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return;
      setLiveItems(res.items);
      setLiveFetchedAt(res.fetchedAt);
      if (res.items.length === 0 && res.error) {
        setLiveErrorMsg('Live news search timed out. Tap Refresh to try again.');
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const name = (err as { name?: string })?.name;
      if (name === 'AbortError') return;
      setLiveErrorMsg('Unable to fetch live news updates right now.');
    } finally {
      if (!ctrl.signal.aborted) {
        setLiveLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadFirestoreFeed(false);
  }, [loadFirestoreFeed]);

  useEffect(() => {
    void loadLiveNews(regionFilter, false);
    return () => {
      liveAbortRef.current?.abort();
    };
  }, [loadLiveNews, regionFilter]);

  const handleRefreshAll = useCallback(() => {
    void loadFirestoreFeed(false);
    void loadLiveNews(regionFilter, true);
  }, [loadFirestoreFeed, loadLiveNews, regionFilter]);

  // Combined deduplicated stream filtered strictly to discount prices and real market prices
  const combinedItems = useMemo(
    () => mergeDiscountNewsStreams(firestoreItems, liveItems).filter(isPriceOrDiscountNewsItem),
    [firestoreItems, liveItems]
  );

  // Auto-select first category containing updates once initial data arrives
  useEffect(() => {
    if (hasAutoSelectedTab.current || combinedItems.length === 0) return;
    hasAutoSelectedTab.current = true;
    if (!combinedItems.some((item) => item.category === activeCategory)) {
      const firstNonEmpty = VALID_NEWS_CATEGORIES.find((cat) =>
        combinedItems.some((item) => item.category === cat)
      );
      if (firstNonEmpty) setActiveCategory(firstNonEmpty);
    }
  }, [combinedItems, activeCategory]);

  const isInitialLoading = fsLoading && liveLoading && combinedItems.length === 0;
  const isRefreshing = fsLoading || liveLoading;

  // Region & search filtering
  const regionAndSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedItems.filter((item) => {
      if (!matchesCountryFilter(item.country, regionFilter)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.impactTag.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        (item.sourceName || '').toLowerCase().includes(q)
      );
    });
  }, [combinedItems, regionFilter, searchQuery]);

  // Counts per category respecting region & search
  const countsByCategory = useMemo(() => {
    const counts: Record<DiscountNewsCategory, number> = {
      ecommerce: 0,
      market: 0,
      grocery: 0,
    };
    for (const item of regionAndSearchMatches) {
      counts[item.category] += 1;
    }
    return counts;
  }, [regionAndSearchMatches]);

  // Category items before discount/general filter so sub-counts stay transparent
  const categoryItems = useMemo(
    () => regionAndSearchMatches.filter((item) => item.category === activeCategory),
    [regionAndSearchMatches, activeCategory]
  );

  const discountCountInTab = useMemo(
    () => categoryItems.filter((item) => item.hasDiscount).length,
    [categoryItems]
  );
  const generalCountInTab = useMemo(
    () => categoryItems.filter((item) => !item.hasDiscount).length,
    [categoryItems]
  );

  const visibleItems = useMemo(() => {
    if (dealTypeFilter === 'discount') {
      return categoryItems.filter((item) => item.hasDiscount);
    }
    if (dealTypeFilter === 'general') {
      return categoryItems.filter((item) => !item.hasDiscount);
    }
    return categoryItems;
  }, [categoryItems, dealTypeFilter]);

  const tickerItems = useMemo(
    () => regionAndSearchMatches.slice(0, 10),
    [regionAndSearchMatches]
  );

  const otherRegionCountForCategory = useMemo(() => {
    if (regionFilter === 'ALL') return 0;
    return combinedItems.filter((item) => item.category === activeCategory).length;
  }, [combinedItems, activeCategory, regionFilter]);

  const currentRegionDisplay = useMemo(() => {
    if (regionFilter === 'ALL') return { label: 'All Regions', flag: '' };
    return getRegionLabel(regionFilter, selectableCountries);
  }, [regionFilter, selectableCountries]);

  const handleOpenComposer = (mode: 'single' | 'json' = 'single') => {
    setFormError('');
    setImportSuccessMsg('');
    setComposerMode(mode);
    setDraft({
      title: '',
      summary: '',
      category: activeCategory,
      country: regionFilter === 'ALL' ? 'GLOBAL' : regionFilter,
      impactTag: '',
      sourceName: '',
      sourceUrl: '',
    });
    setComposerOpen(true);
  };

  const handleImportJson = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = parseDiscountNewsJsonImport(jsonInput);
    if (!parsed.valid) {
      setFormError(parsed.error);
      return;
    }
    setSubmitting(true);
    try {
      const saved = await importDiscountNewsBatch(parsed.items);
      setFirestoreItems((prev) => {
        const savedIds = new Set(saved.map((s) => s.id));
        return [...saved, ...prev.filter((p) => !savedIds.has(p.id))];
      });
      setImportSuccessMsg(
        `Saved ${saved.length} ${saved.length === 1 ? 'update' : 'updates'} to Firestore discount_news.`
      );
      setJsonInput('');
      setComposerOpen(false);
      if (saved[0]) {
        setActiveCategory(saved[0].category);
      }
      setDealTypeFilter('all');
    } catch (err) {
      setFormError(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'Could not import JSON batch. Confirm you are signed in with a verified admin account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const checked = validateDiscountNewsDraft(draft);
    if (!checked.valid) {
      setFormError(checked.error);
      return;
    }
    setSubmitting(true);
    try {
      const created = await createDiscountNewsItem(checked.normalized);
      setFirestoreItems((prev) => [created, ...prev]);
      setActiveCategory(created.category);
      setDealTypeFilter('all');
      setComposerOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'Could not publish this update. Confirm you are signed in with a verified admin account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (newsId: string) => {
    setDeletingId(newsId);
    try {
      await deleteDiscountNewsItem(newsId);
      setFirestoreItems((prev) => prev.filter((item) => item.id !== newsId));
      setConfirmDeleteId(null);
    } catch {
      setErrorMsg('Failed to remove update. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full rounded-2xl border border-white/[0.08] bg-[#070B14] text-white">
      <div className="space-y-5 p-4 sm:p-6 lg:p-8">
        {/* Header — intentionally NO overflow-hidden so region dropdown never clips */}
        <header className="relative rounded-2xl border border-white/[0.08] bg-[linear-gradient(155deg,#0B1424_0%,#070B14_62%,#08161B_100%)] p-4 sm:p-5">
          <div className="grid items-center gap-5 lg:grid-cols-[1.15fr_0.95fr]">
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <NexoraLogoMark size={38} />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium tracking-[0.06em] text-[#22D3EE]">
                    Live Discount &amp; Market Prices
                  </p>
                  <h1 className="mt-0.5 text-xl font-semibold tracking-[-0.02em] text-white sm:text-2xl [text-wrap:balance]">
                    Discount &amp; Price Updates
                  </h1>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-300">
                    Real market prices, grocery price shifts, and discount updates only — built to help you spend smarter and manage your budget.
                  </p>
                </div>
              </div>

              {/* Compact toolbar: Region selector + Refresh + Admin Post */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div ref={regionMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setRegionMenuOpen((o) => !o)}
                    aria-expanded={regionMenuOpen}
                    aria-haspopup="listbox"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#0B1220] px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-[#22D3EE]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
                  >
                    {currentRegionDisplay.flag ? (
                      <span className="text-sm leading-none" aria-hidden="true">
                        {currentRegionDisplay.flag}
                      </span>
                    ) : (
                      <Globe className="h-4 w-4 text-[#22D3EE]" />
                    )}
                    <span className="whitespace-nowrap">{currentRegionDisplay.label}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {regionMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Filter updates by country or region"
                      className="absolute left-0 top-full z-50 mt-2 max-h-72 w-60 overflow-y-auto rounded-xl border border-white/[0.12] bg-[#0B1220] p-1 shadow-2xl"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={regionFilter === 'ALL'}
                        onClick={() => {
                          setRegionFilter('ALL');
                          setRegionMenuOpen(false);
                        }}
                        className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium transition-colors ${
                          regionFilter === 'ALL'
                            ? 'bg-[#22D3EE]/15 text-[#22D3EE]'
                            : 'text-slate-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <Globe className="h-4 w-4 shrink-0" />
                        <span className="flex-1 truncate">All Regions</span>
                      </button>
                      <button
                        type="button"
                        role="option"
                        aria-selected={regionFilter === 'GLOBAL'}
                        onClick={() => {
                          setRegionFilter('GLOBAL');
                          setRegionMenuOpen(false);
                        }}
                        className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium transition-colors ${
                          regionFilter === 'GLOBAL'
                            ? 'bg-[#22D3EE]/15 text-[#22D3EE]'
                            : 'text-slate-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="text-base leading-none" aria-hidden="true">
                          🌍
                        </span>
                        <span className="flex-1 truncate">Global Updates</span>
                      </button>
                      <div className="my-1 border-t border-white/[0.06]" />
                      {selectableCountries.map((c) => {
                        const active = regionFilter === c.code;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setRegionFilter(c.code);
                              setRegionMenuOpen(false);
                            }}
                            className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#10B981]/15 text-[#34E89E]'
                                : 'text-slate-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="text-base leading-none" aria-hidden="true">
                              {c.flag}
                            </span>
                            <span className="flex-1 truncate">{c.name}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums">{c.code}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleRefreshAll}
                  disabled={isRefreshing}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#0B1220] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#34E89E]/50 hover:text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#34E89E]' : ''}`} />
                  <span className="whitespace-nowrap">
                    {isRefreshing ? 'Updating...' : 'Refresh Live'}
                  </span>
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenComposer('single')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-xs font-semibold text-[#03150E] transition-colors hover:bg-[#34E89E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#67FFD0]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.4} />
                    <span className="whitespace-nowrap">Post Update</span>
                  </button>
                )}
              </div>
            </div>

            {/* Unified live Nexora emerald-cyan studio animation — ALWAYS VISIBLE on mobile AND desktop */}
            <div className="w-full">
              <DiscountLiveMotion variant="stage" active={isRefreshing} />
            </div>
          </div>
        </header>

        {/* Smooth Live Headlines Ticker (scrolling continuously when live news arrives) */}
        {tickerItems.length > 0 && (
          <div
            aria-label="Latest headlines ticker"
            className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B1220]"
          >
            <div className="nx-news-marquee items-center gap-8 py-2.5 pl-4">
              {[...tickerItems, ...tickerItems].map((item, idx) => (
                <a
                  key={`${item.id}-${idx}`}
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 text-xs text-slate-200 transition-colors hover:text-[#34E89E]"
                >
                  <span
                    className={`font-semibold tabular-nums ${
                      item.hasDiscount ? 'text-[#34E89E]' : 'text-[#22D3EE]'
                    }`}
                  >
                    {item.impactTag}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="max-w-[260px] truncate">{item.title}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Controls row: 3 simple category tabs + instant client-side search */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Discount news categories"
            className="grid grid-cols-1 gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0B1220] p-1.5 sm:grid-cols-3 lg:inline-flex lg:w-auto"
          >
            {VALID_NEWS_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const isActive = activeCategory === cat;
              const count = countsByCategory[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(cat)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] sm:text-[13px] ${
                    isActive
                      ? 'bg-[#10242A] text-[#34E89E] ring-1 ring-[#34E89E]/45'
                      : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#22D3EE]' : 'text-slate-400'}`}
                  />
                  <span>{CATEGORY_META[cat].label}</span>
                  {!isInitialLoading && count > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        isActive ? 'text-[#22D3EE]' : 'text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter headlines or items..."
              aria-label="Filter discount news headlines"
              className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#0B1220] pl-10 pr-9 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-[#22D3EE]/60 focus:outline-none focus:ring-2 focus:ring-[#22D3EE]/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search filter"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Secondary toggle: Both (All) / With Discount / Market News (No Discount) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
          <div
            role="group"
            aria-label="Filter by discount prices or real market prices"
            className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0B1220] p-1"
          >
            {(
              [
                { id: 'all', label: 'All Prices', count: categoryItems.length },
                { id: 'discount', label: 'Discount Prices', count: discountCountInTab },
                { id: 'general', label: 'Market Prices', count: generalCountInTab },
              ] as const
            ).map((opt) => {
              const active = dealTypeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDealTypeFilter(opt.id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? opt.id === 'discount'
                        ? 'bg-[#10B981]/18 text-[#34E89E]'
                        : 'bg-[#22D3EE]/16 text-[#67E8F9]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{opt.label}</span>
                  {!isInitialLoading && opt.count > 0 && (
                    <span className="tabular-nums opacity-80">{opt.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="hidden sm:inline">{CATEGORY_META[activeCategory].description}</span>
            {liveFetchedAt && (
              <span className="tabular-nums text-slate-500">
                Updated {formatNewsPublishedDate(liveFetchedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Success banner after batch import */}
        {importSuccessMsg && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#34E89E]/35 bg-[#10B981]/10 px-4 py-3 text-sm text-[#67FFD0]"
          >
            <span>{importSuccessMsg}</span>
            <button
              type="button"
              onClick={() => setImportSuccessMsg('')}
              aria-label="Dismiss confirmation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#67FFD0]/80 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Non-blocking notices */}
        {(errorMsg || liveErrorMsg) && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <p>{liveErrorMsg || errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-rose-400/40 px-4 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Loading skeleton cards */}
        {isInitialLoading && (
          <div
            aria-label="Loading live discount and market news"
            aria-busy="true"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="flex h-52 animate-pulse flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0B1220] p-5"
              >
                <div className="space-y-3">
                  <div className="h-3.5 w-44 rounded bg-white/[0.08]" />
                  <div className="h-5 w-full rounded bg-white/[0.1]" />
                  <div className="h-5 w-4/5 rounded bg-white/[0.08]" />
                  <div className="h-3.5 w-full rounded bg-white/[0.06]" />
                </div>
                <div className="flex items-center justify-between pt-3">
                  <div className="h-4 w-24 rounded bg-[#10B981]/20" />
                  <div className="h-9 w-28 rounded-xl bg-white/[0.08]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Live News Alert Cards Grid with smooth Framer Motion transitions */}
        {!isInitialLoading && visibleItems.length > 0 && (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeCategory}-${dealTypeFilter}-${regionFilter}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {visibleItems.map((item, idx) => {
                const region = getRegionLabel(item.country, selectableCountries);
                const domainLabel = item.sourceName || getSourceDomainLabel(item.sourceUrl);
                const confirmingDelete = confirmDeleteId === item.id;
                const isLead = idx === 0;
                const isDiscount = Boolean(item.hasDiscount);
                const canDelete = isAdmin && item.source === 'firestore';

                const cardInner = (
                  <article
                    className={`group flex h-full flex-col justify-between bg-[#0B1220] p-5 transition-colors duration-200 ${
                      isLead
                        ? 'rounded-[15px]'
                        : 'rounded-2xl border border-white/[0.08] hover:border-[#34E89E]/45'
                    }`}
                  >
                    <div>
                      {/* Quiet unboxed metadata line: Category · Country · Date · Type */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        <span className="font-medium text-[#22D3EE]">
                          {CATEGORY_META[item.category].shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <span aria-hidden="true" className="text-[13px] leading-none">
                            {region.flag}
                          </span>
                          <span>{item.country === 'GLOBAL' ? 'Global' : item.country}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={item.publishedAt} className="tabular-nums text-slate-400">
                          {formatNewsPublishedDate(item.publishedAt)}
                        </time>
                      </div>

                      {/* Clear factual headline */}
                      <h2 className="mt-3 text-[16px] font-semibold leading-snug tracking-[-0.01em] text-white sm:text-[17px] [text-wrap:balance]">
                        {item.title}
                      </h2>

                      {/* 1–2 line summary */}
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-300">
                        {item.summary}
                      </p>
                    </div>

                    {/* Card Footer: Emerald for discount news, Cyan for general market news + Read Source */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                      <div
                        className={`flex min-w-0 items-center gap-1.5 text-xs font-semibold ${
                          isDiscount ? 'text-[#34E89E]' : 'text-[#22D3EE]'
                        }`}
                      >
                        {isDiscount ? (
                          <TrendingDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Newspaper className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate tabular-nums">{item.impactTag}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {canDelete &&
                          (confirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDelete(item.id)}
                                disabled={deletingId === item.id}
                                className="inline-flex min-h-[38px] items-center rounded-lg bg-rose-600 px-2.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-60"
                              >
                                {deletingId === item.id ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-[38px] items-center rounded-lg border border-white/[0.14] px-2.5 text-xs text-slate-300 hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Remove update: ${item.title}`}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/[0.08] text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ))}

                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Read source on ${domainLabel}: ${item.title}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#22D3EE]/35 bg-[#081922] px-3.5 text-xs font-semibold text-[#67E8F9] transition-colors hover:border-[#34E89E] hover:bg-[#0D2824] hover:text-[#67FFD0] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
                        >
                          <span>Read Source</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </article>
                );

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: Math.min(idx * 0.04, 0.24),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={
                      isLead
                        ? 'relative overflow-hidden rounded-2xl p-[1px] shadow-[0_14px_34px_rgba(0,0,0,0.45)]'
                        : 'h-full'
                    }
                  >
                    {isLead && (
                      <span
                        aria-hidden="true"
                        className="nx-border-sweep pointer-events-none absolute -inset-[80%] opacity-90"
                        style={{
                          background:
                            'conic-gradient(from 0deg, transparent 0deg, rgba(16,185,129,0.85) 55deg, rgba(34,211,238,0.85) 95deg, transparent 150deg, transparent 220deg, rgba(52,232,158,0.45) 280deg, transparent 360deg)',
                        }}
                      />
                    )}
                    <div className={isLead ? 'relative h-full' : 'h-full'}>{cardInner}</div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        )}

        {/* Subtle inline indicator when live stream is still syncing behind Firestore items */}
        {!isInitialLoading && liveLoading && (
          <div className="flex items-center justify-center gap-2 py-2 text-xs text-[#22D3EE]">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            <span>Syncing live web news for {currentRegionDisplay.label}...</span>
          </div>
        )}

        {/* Load more Firestore pagination */}
        {!isInitialLoading && hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => void loadFirestoreFeed(true, cursor)}
              disabled={loadingMore}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#0B1220] px-5 text-xs font-medium text-slate-100 transition-colors hover:border-[#22D3EE]/50 hover:text-white disabled:opacity-60"
            >
              {loadingMore && <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />}
              <span>{loadingMore ? 'Loading...' : 'Load More Saved Updates'}</span>
            </button>
          </div>
        )}

        {/* Empty state */}
        {!isInitialLoading && !liveLoading && visibleItems.length === 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B1220] px-5 py-10 text-center sm:px-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#22D3EE]/30 bg-[#081922] text-[#22D3EE]">
              {React.createElement(CATEGORY_ICONS[activeCategory], { className: 'h-5 w-5' })}
            </div>
            <h2 className="mt-4 text-base font-semibold text-white">
              No matching {CATEGORY_META[activeCategory].label} updates found
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-400">
              {dealTypeFilter !== 'all'
                ? 'Try switching to All News to see both discount alerts and general market updates.'
                : searchQuery.trim()
                ? 'Clear the search filter to view all live updates in this category.'
                : otherRegionCountForCategory > 0
                ? `There are ${otherRegionCountForCategory} updates in this category for other regions.`
                : 'Tap Refresh Live to fetch the latest discount and market news updates.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {dealTypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDealTypeFilter('all')}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#22D3EE]/40 bg-[#081922] px-4 text-xs font-semibold text-[#67E8F9] hover:border-[#34E89E]"
                >
                  Show All News
                </button>
              )}
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-white/[0.14] px-4 text-xs font-medium text-slate-100 hover:border-white/30"
                >
                  Clear Search
                </button>
              )}
              {otherRegionCountForCategory > 0 && regionFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setRegionFilter('ALL')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#22D3EE]/40 bg-[#081922] px-4 text-xs font-semibold text-[#67E8F9] hover:border-[#34E89E] hover:text-[#67FFD0]"
                >
                  <Globe className="h-4 w-4" />
                  <span>Show All Regions</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefreshAll}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.14] bg-[#070B14] px-4 text-xs font-medium text-slate-100 hover:border-[#34E89E]/50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Live</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleOpenComposer('json')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-xs font-semibold text-[#03150E] hover:bg-[#34E89E]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.4} />
                  <span>Post or Import</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Clear editorial disclaimer */}
        <footer className="border-t border-white/[0.06] pt-4 text-xs leading-relaxed text-slate-500">
          Nexora fin-calculator tracks both discount alerts and general market price news for personal budgeting awareness. We do not sell products or process purchases—use <strong className="font-medium text-slate-300">Read Source</strong> to verify details directly with the original publisher.
        </footer>
      </div>

      {/* Admin-Only Composer Modal */}
      <AnimatePresence>
        {composerOpen && isAdmin && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => !submitting && setComposerOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="news-composer-title"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/[0.12] bg-[#0B1220] p-5 text-white shadow-2xl sm:rounded-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div>
                  <h2 id="news-composer-title" className="text-lg font-semibold text-white">
                    Publish Discount or Price Update
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Writes directly to the Firestore <span className="font-mono text-[#22D3EE]">discount_news</span> collection.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  aria-label="Close modal"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/[0.06] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 inline-flex w-full rounded-xl border border-white/[0.08] bg-[#070B14] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setComposerMode('single');
                  }}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    composerMode === 'single'
                      ? 'bg-[#10242A] text-[#34E89E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Single Update
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setComposerMode('json');
                  }}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    composerMode === 'json'
                      ? 'bg-[#10242A] text-[#22D3EE]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Import JSON
                </button>
              </div>

              {composerMode === 'json' ? (
                <form onSubmit={handleImportJson} className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="dn-json" className="text-xs font-medium text-slate-200">
                      JSON Array (up to {DISCOUNT_NEWS_LIMITS.maxImportBatch} updates)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError('');
                        setJsonInput(PROVIDED_BD_UPDATES_JSON);
                      }}
                      className="text-xs font-medium text-[#22D3EE] hover:text-[#67FFD0]"
                    >
                      Load 3 Bangladesh Updates
                    </button>
                  </div>
                  <textarea
                    id="dn-json"
                    required
                    rows={10}
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    placeholder='[{"id":"ecom-dec-2026-001","title":"...","summary":"...","category":"ecommerce","country":"Bangladesh","impactTag":"Up to 25% Off","sourceName":"...","sourceUrl":"https://..."}]'
                    className="w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                  />
                  <p className="text-xs text-slate-400">
                    Country names like <span className="text-slate-200">Bangladesh</span> are automatically normalized to ISO code <span className="text-[#34E89E]">BD</span>, and <span className="font-mono">publishedAt</span> uses Firestore server time.
                  </p>

                  {formError && (
                    <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                      {formError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      disabled={submitting}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-slate-200 hover:bg-white/[0.05] disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-xs font-semibold text-[#03150E] hover:bg-[#34E89E] disabled:opacity-60"
                    >
                      {submitting ? 'Importing...' : 'Save to Firestore'}
                    </button>
                  </div>
                </form>
              ) : (
              <form onSubmit={handlePublish} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="dn-title" className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-200">
                    <span>Headline</span>
                    <span className="tabular-nums text-slate-500">
                      {draft.title.length}/{DISCOUNT_NEWS_LIMITS.titleMax}
                    </span>
                  </label>
                  <input
                    id="dn-title"
                    type="text"
                    required
                    maxLength={DISCOUNT_NEWS_LIMITS.titleMax}
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    placeholder="Example: Major electronics platforms cut laptop prices up to 22%"
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="dn-summary" className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-200">
                    <span>Summary (1–2 lines)</span>
                    <span className="tabular-nums text-slate-500">
                      {draft.summary.length}/{DISCOUNT_NEWS_LIMITS.summaryMax}
                    </span>
                  </label>
                  <textarea
                    id="dn-summary"
                    required
                    rows={3}
                    maxLength={DISCOUNT_NEWS_LIMITS.summaryMax}
                    value={draft.summary}
                    onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
                    placeholder="Summarize the discount percentage, affected categories, or market price change."
                    className="w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="dn-category" className="mb-1.5 block text-xs font-medium text-slate-200">
                      Category
                    </label>
                    <select
                      id="dn-category"
                      value={draft.category}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, category: e.target.value as DiscountNewsCategory }))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3 text-sm text-white focus:border-[#22D3EE] focus:outline-none"
                    >
                      {VALID_NEWS_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="dn-country" className="mb-1.5 block text-xs font-medium text-slate-200">
                      Country / Region
                    </label>
                    <select
                      id="dn-country"
                      value={draft.country}
                      onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3 text-sm text-white focus:border-[#22D3EE] focus:outline-none"
                    >
                      <option value="GLOBAL">Global</option>
                      {selectableCountries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="dn-impact" className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-200">
                      <span>Impact Tag</span>
                      <span className="tabular-nums text-slate-500">
                        {draft.impactTag.length}/{DISCOUNT_NEWS_LIMITS.impactTagMax}
                      </span>
                    </label>
                    <input
                      id="dn-impact"
                      type="text"
                      required
                      maxLength={DISCOUNT_NEWS_LIMITS.impactTagMax}
                      value={draft.impactTag}
                      onChange={(e) => setDraft((d) => ({ ...d, impactTag: e.target.value }))}
                      placeholder="Up to 25% Off"
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#34E89E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="dn-source-name" className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-200">
                      <span>Source Name (optional)</span>
                      <span className="tabular-nums text-slate-500">
                        {(draft.sourceName || '').length}/{DISCOUNT_NEWS_LIMITS.sourceNameMax}
                      </span>
                    </label>
                    <input
                      id="dn-source-name"
                      type="text"
                      maxLength={DISCOUNT_NEWS_LIMITS.sourceNameMax}
                      value={draft.sourceName || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, sourceName: e.target.value }))}
                      placeholder="Daily Market Bulletin"
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="dn-url" className="mb-1.5 block text-xs font-medium text-slate-200">
                    Source URL
                  </label>
                  <input
                    id="dn-url"
                    type="url"
                    required
                    maxLength={DISCOUNT_NEWS_LIMITS.sourceUrlMax}
                    value={draft.sourceUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, sourceUrl: e.target.value }))}
                    placeholder="https://example.com/news/price-update"
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#070B14] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                  />
                </div>

                {formError && (
                  <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-slate-200 hover:bg-white/[0.05] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-xs font-semibold text-[#03150E] hover:bg-[#34E89E] disabled:opacity-60"
                  >
                    {submitting ? 'Publishing...' : 'Publish Update'}
                  </button>
                </div>
              </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
