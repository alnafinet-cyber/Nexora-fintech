import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Newspaper,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { getCountryShoppingConfig } from '../data/countryRetailers';
import type { InvestmentCategory } from '../types';
import {
  fetchMarketNews,
  formatRelativeTime,
  NEWS_CATEGORIES,
  sanitizeNewsUrl,
  type ArticleCategory,
  type MarketNewsItem,
  type MarketNewsScope,
  type NewsCategory,
} from '../services/marketNewsService';
import { OrbitalLoader } from './OrbitalLoader';

interface MarketSnapshotViewProps {
  countryCode?: string;
  /** Kept optional for backwards compatibility with InvestmentPillar. */
  onAddToWatchlist?: (asset: {
    assetName: string;
    symbol: string;
    category: InvestmentCategory;
    riskLevel: string;
    notes?: string;
    sourceUrl?: string;
  }) => Promise<void>;
}

const CATEGORY_BADGE_STYLES: Record<ArticleCategory, string> = {
  Finance:
    'border border-[#0F766E]/30 bg-[#10B981]/12 text-[#0F766E] dark:border-[#34E89E]/35 dark:bg-[#34E89E]/12 dark:text-[#6EE7B7]',
  Crypto:
    'border border-[#B45309]/30 bg-[#FBBF24]/12 text-[#B45309] dark:border-[#FBBF24]/40 dark:bg-[#FBBF24]/12 dark:text-[#FDE68A]',
  Forex:
    'border border-[#1D4ED8]/30 bg-[#38BDF8]/12 text-[#1D4ED8] dark:border-[#38BDF8]/35 dark:bg-[#38BDF8]/12 dark:text-[#BAE6FD]',
  'Global Markets':
    'border border-[#1D4ED8]/25 bg-[#60A5FA]/14 text-[#1E40AF] dark:border-[#60A5FA]/35 dark:bg-[#60A5FA]/12 dark:text-[#BFDBFE]',
};

const ArticleThumb: React.FC<{
  src?: string | null;
  alt: string;
  className: string;
}> = ({ src, alt, className }) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeNewsUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#E2E8F0] text-[#1D4ED8] dark:bg-[#231B0E] dark:text-[#FBBF24]/80 ${className}`}
      >
        <Newspaper className="h-6 w-6 opacity-75" />
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};

export const MarketSnapshotView: React.FC<MarketSnapshotViewProps> = ({
  countryCode = 'US',
}) => {
  const countryCfg = useMemo(() => getCountryShoppingConfig(countryCode), [countryCode]);
  const [scope, setScope] = useState<MarketNewsScope>('global');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<NewsCategory>('All');
  const [items, setItems] = useState<MarketNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<MarketNewsItem | null>(null);

  const loadNews = useCallback(
    async (
      targetScope: MarketNewsScope,
      query: string,
      category: NewsCategory,
      refresh = false,
      signal?: AbortSignal
    ) => {
      setLoading(true);
      setError('');
      try {
        const result = await fetchMarketNews({
          scope: targetScope,
          countryCode: countryCfg.countryCode,
          query,
          category,
          refresh,
          signal,
        });
        if (signal?.aborted) return;
        setItems(result.items);
        if (result.items.length === 0 && result.error) {
          setError(result.error);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load live market news right now.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [countryCfg.countryCode]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadNews(scope, activeQuery, activeCategory, false, controller.signal);
    return () => controller.abort();
  }, [scope, activeQuery, activeCategory, loadNews]);

  useEffect(() => {
    if (!selectedArticle) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedArticle(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedArticle]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setActiveQuery('');
    setActiveCategory('All');
  };

  const hasActiveFilter = Boolean(activeQuery) || activeCategory !== 'All';
  const safeSelectedUrl = selectedArticle ? sanitizeNewsUrl(selectedArticle.url) : null;

  return (
    <div className="space-y-5">
      {/* Search Bar, Global/Country Switcher & Category Filter Pills */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#3A2B14] bg-[#161007] p-4 sm:p-5"
      >
        <div
          role="tablist"
          aria-label="News scope"
          className="grid grid-cols-2 gap-2 rounded-lg border border-[#3A2B14] bg-[#120C06] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'global'}
            onClick={() => setScope('global')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
              scope === 'global'
                ? 'bg-[#FBBF24] text-[#140E06]'
                : 'text-[#CFC3A8] hover:text-[var(--nx-text)]'
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Global Markets</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'country'}
            onClick={() => setScope('country')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
              scope === 'country'
                ? 'bg-[#FBBF24] text-[#140E06]'
                : 'text-[#CFC3A8] hover:text-[var(--nx-text)]'
            }`}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {countryCfg.flag} {countryCfg.countryName}
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A89B7E]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                const next = e.target.value;
                setSearchInput(next);
                if (!next.trim() && activeQuery) {
                  setActiveQuery('');
                }
              }}
              placeholder="Search finance, crypto, or global news..."
              aria-label="Search finance, crypto, or global news..."
              className="min-h-[44px] w-full rounded-lg border border-[#3A2B14] bg-[#120C06] ps-10 pe-9 text-sm text-[var(--nx-text)] placeholder:text-[#A89B7E] focus:border-[#FBBF24] focus:outline-none focus:ring-1 focus:ring-[#FBBF24]"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput('');
                  setActiveQuery('');
                }}
                className="absolute end-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#A89B7E] hover:bg-white/[0.08] hover:text-[var(--nx-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#FBBF24] px-5 text-sm font-semibold text-[#140E06] transition-colors hover:bg-[#FCD34D] disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>Search News</span>
          </button>
        </div>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label="Filter news by category"
          className="flex flex-wrap items-center gap-2"
        >
          {NEWS_CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category)}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24] ${
                  isActive
                    ? 'bg-[#FBBF24] text-[#140E06]'
                    : 'border border-[#3A2B14] bg-[#120C06] text-[#CFC3A8] hover:border-[#FBBF24]/60 hover:text-[var(--nx-text)]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </form>

      {/* Feed Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <Newspaper className="h-4 w-4 text-[#FBBF24]" />
          <h2 className="text-sm font-semibold text-[var(--nx-text)]">
            {scope === 'country'
              ? `${countryCfg.countryName} Market News`
              : activeCategory === 'All'
              ? 'Live Global Headlines'
              : `${activeCategory} News`}
          </h2>
          {!loading && (
            <span className="text-xs font-medium text-[#A89B7E]">
              ({items.length} {items.length === 1 ? 'story' : 'stories'})
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadNews(scope, activeQuery, activeCategory, true)}
          disabled={loading}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#3A2B14] bg-[#120C06] px-3 text-xs font-semibold text-[#CFC3A8] hover:border-[#FBBF24] hover:text-[#FBBF24] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-4 py-3 text-sm text-[var(--nx-error)]"
        >
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && <OrbitalLoader compact label="Loading live market news…" />}

      {/* Empty Search Result */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-[#3A2B14] bg-[#161007] px-5 py-10 text-center space-y-3">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#3A2B14] bg-[#120C06] text-[#FBBF24]">
            <Newspaper className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--nx-text)]">No matching stories found</p>
            <p className="mt-1 text-xs text-[#A89B7E]">
              Try a different keyword or switch back to All categories.
            </p>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#3A2B14] bg-[#120C06] px-4 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[#FBBF24] hover:text-[#FBBF24]"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Vertical News Feed Cards with Live Pictures & Original Source Links */}
      {!loading && !error && items.length > 0 && (
        <div className="flex flex-col gap-3.5">
          {items.map((article) => {
            const safeUrl = sanitizeNewsUrl(article.url);
            return (
              <article
                key={article.id}
                className="group flex flex-col gap-3 overflow-hidden rounded-xl border border-[#3A2B14] bg-[#161007] p-3.5 sm:flex-row sm:gap-4 sm:p-4 transition-colors hover:border-[#FBBF24]/50"
              >
                <button
                  type="button"
                  onClick={() => setSelectedArticle(article)}
                  className="aspect-[16/9] w-full shrink-0 overflow-hidden rounded-lg sm:h-[112px] sm:w-[164px] sm:aspect-auto"
                >
                  <ArticleThumb
                    src={article.imageUrl}
                    alt={article.title}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                </button>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.01em] ${CATEGORY_BADGE_STYLES[article.category]}`}
                      >
                        {article.category}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#A89B7E]">
                        <span className="font-medium text-[#CFC3A8]">{article.source}</span>
                        <span aria-hidden="true">·</span>
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatRelativeTime(article.publishedAt)}</span>
                      </span>
                    </div>

                    <h3 className="mt-2 text-[15px] font-bold leading-snug text-[var(--nx-text)] sm:text-base">
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(article)}
                        className="text-start transition-colors hover:text-[#FBBF24] focus-visible:outline-none focus-visible:underline"
                      >
                        {article.title}
                      </button>
                    </h3>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#CFC3A8] line-clamp-3 sm:text-[13px]">
                      {article.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(article)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FBBF24] transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24] rounded-sm"
                    >
                      <span>View details</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl-flip" />
                    </button>

                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3 py-1 text-[11px] font-semibold text-[#FDE68A] hover:bg-[#FBBF24] hover:text-[#140E06]"
                      >
                        <span className="truncate">
                          {article.isOfficialPublisher && article.sourceDomain
                            ? `Official · ${article.sourceDomain}`
                            : 'Official link'}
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

      {/* Article Preview Modal */}
      <AnimatePresence>
        {selectedArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSelectedArticle(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="news-modal-title"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#3A2B14] bg-[#161007] shadow-2xl sm:rounded-2xl"
            >
              <div className="relative aspect-[16/9] max-h-60 w-full shrink-0 overflow-hidden bg-[#120C06]">
                <ArticleThumb
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.title}
                  className="h-full w-full"
                />
                <button
                  type="button"
                  aria-label="Close article preview"
                  onClick={() => setSelectedArticle(null)}
                  className="absolute end-3 top-3 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm hover:bg-black/85"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto px-5 py-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${CATEGORY_BADGE_STYLES[selectedArticle.category]}`}
                  >
                    {selectedArticle.category}
                  </span>
                  <span className="text-xs text-[#A89B7E]">
                    {selectedArticle.source} · {formatRelativeTime(selectedArticle.publishedAt)}
                  </span>
                </div>

                <h2
                  id="news-modal-title"
                  className="text-lg font-bold leading-snug text-[var(--nx-text)] sm:text-xl"
                >
                  {selectedArticle.title}
                </h2>

                <p className="text-sm leading-relaxed text-[#CFC3A8]">
                  {selectedArticle.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2E2210] px-5 py-3.5">
                <span className="text-[11px] text-[#A89B7E]">
                  {new Date(selectedArticle.publishedAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  {selectedArticle.sourceDomain ? ` · ${selectedArticle.sourceDomain}` : ''}
                </span>
                <div className="flex items-center gap-2.5">
                  {safeSelectedUrl && (
                    <a
                      href={safeSelectedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FBBF24] px-4 text-xs font-semibold text-[#140E06] hover:bg-[#FCD34D]"
                    >
                      <span>Open official link</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(null)}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#3A2B14] bg-[#120C06] px-4 text-xs font-semibold text-[var(--nx-text)] hover:border-[#FBBF24] hover:text-[#FBBF24]"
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
