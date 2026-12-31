import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Newspaper,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  fetchMarketNews,
  formatRelativeTime,
  sanitizeNewsUrl,
  type ArticleCategory,
  type MarketNewsItem,
  type MarketNewsScope,
} from '../../services/marketNewsService';

interface HomeMarketNewsSectionProps {
  countryCode: string;
  countryName: string;
  countryFlag: string;
  viewAllLabel: string;
  onOpenAllNews: () => void;
}

const CARD_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const CATEGORY_COLORS: Record<ArticleCategory, string> = {
  Finance:
    'border border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E] dark:border-[#34E89E]/35 dark:bg-[#34E89E]/12 dark:text-[#6EE7B7]',
  Crypto:
    'border border-[#B45309]/30 bg-[#B45309]/10 text-[#B45309] dark:border-[#FBBF24]/40 dark:bg-[#FBBF24]/14 dark:text-[#FDE68A]',
  Forex:
    'border border-[#1D4ED8]/30 bg-[#1D4ED8]/10 text-[#1D4ED8] dark:border-[#38BDF8]/35 dark:bg-[#38BDF8]/12 dark:text-[#BAE6FD]',
  'Global Markets':
    'border border-[#1D4ED8]/25 bg-[#1D4ED8]/10 text-[#1E40AF] dark:border-[#60A5FA]/35 dark:bg-[#60A5FA]/14 dark:text-[#BFDBFE]',
};

const NewsThumbnail: React.FC<{
  src?: string | null;
  alt: string;
  category: ArticleCategory;
  className: string;
  compact?: boolean;
}> = ({ src, alt, category, className, compact = false }) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeNewsUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[linear-gradient(135deg,#DBEAFE_0%,#E2E8F0_55%,#CCFBF1_100%)] text-[#1D4ED8] dark:bg-[linear-gradient(135deg,#0B1A2E_0%,#0B2220_55%,#1E170A_100%)] dark:text-[#38BDF8] ${className}`}
      >
        <Newspaper className={compact ? 'h-5 w-5 opacity-75' : 'h-8 w-8 opacity-75'} />
        {!compact && (
          <span className="mt-1.5 text-[11px] font-semibold tracking-wide text-[#0F172A]/70 dark:text-[#CBD8E6]/80">
            {category}
          </span>
        )}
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

export const HomeMarketNewsSection: React.FC<HomeMarketNewsSectionProps> = ({
  countryCode,
  countryName,
  countryFlag,
  viewAllLabel,
  onOpenAllNews,
}) => {
  const [scope, setScope] = useState<MarketNewsScope>('global');
  const [items, setItems] = useState<MarketNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<MarketNewsItem | null>(null);

  const loadFeed = useCallback(
    async (targetScope: MarketNewsScope, refresh = false, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchMarketNews({
          scope: targetScope,
          countryCode,
          refresh,
          signal,
        });
        if (signal?.aborted) return;
        setItems(res.items.slice(0, 4));
        setUpdatedAt(res.updatedAt);
        if (res.items.length === 0 && res.error) {
          setError(res.error);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setItems([]);
        setError(err instanceof Error ? err.message : 'Unable to load live market news.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [countryCode]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadFeed(scope, false, ctrl.signal);
    return () => ctrl.abort();
  }, [scope, loadFeed]);

  useEffect(() => {
    if (!selectedArticle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedArticle(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedArticle]);

  const leadArticle = items[0] || null;
  const secondaryArticles = items.slice(1, 4);
  const safeLeadUrl = leadArticle ? sanitizeNewsUrl(leadArticle.url) : null;
  const safeModalUrl = selectedArticle ? sanitizeNewsUrl(selectedArticle.url) : null;

  return (
    <motion.section
      aria-label="Live Market News"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.24, ease: CARD_EASE }}
      className="space-y-3 pt-1"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8]/12 text-[#1D4ED8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <Newspaper className="h-3.5 w-3.5" />
          </span>
          <h2 className="truncate text-[15.5px] font-bold text-[#0F172A] dark:text-white">
            Market News
          </h2>
          {updatedAt && !loading && (
            <span className="hidden truncate text-[11px] text-[#475569] dark:text-[#8DA4B8] sm:inline">
              · {formatRelativeTime(updatedAt)}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadFeed(scope, true)}
            disabled={loading}
            aria-label="Refresh market news"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#334155] transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-50 dark:border-[#263C50] dark:bg-[#091220] dark:text-[#9EB8CE] dark:hover:border-[#38BDF8] dark:hover:text-[#38BDF8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenAllNews}
            className="inline-flex min-h-[34px] items-center gap-1 text-[12.5px] font-semibold text-[#1D4ED8] transition-opacity hover:opacity-80 dark:text-[#38BDF8]"
          >
            <span>{viewAllLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl-flip" />
          </button>
        </div>
      </div>

      {/* Global / Country Segmented Switcher */}
      <div
        role="tablist"
        aria-label="News region"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#E2E8F0]/75 p-1 dark:border-[#223A54] dark:bg-[#07101E]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'global'}
          onClick={() => setScope('global')}
          className={`inline-flex min-h-[34px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-all ${
            scope === 'global'
              ? 'bg-white text-[#0F172A] shadow-sm dark:bg-[#14253B] dark:text-[#7DD3FC]'
              : 'text-[#475569] hover:text-[#0F172A] dark:text-[#93A8B8] dark:hover:text-white'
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
          className={`inline-flex min-h-[34px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-all ${
            scope === 'country'
              ? 'bg-white text-[#0F172A] shadow-sm dark:bg-[#14253B] dark:text-[#6EE7B7]'
              : 'text-[#475569] hover:text-[#0F172A] dark:text-[#93A8B8] dark:hover:text-white'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {countryFlag} {countryName}
          </span>
        </button>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-[20px] border border-[#CBD5E1] bg-white dark:border-[#223A54] dark:bg-[#0A111F]">
            <div className="aspect-[16/9] w-full animate-pulse bg-[#E2E8F0] dark:bg-[#162336]" />
            <div className="space-y-2 p-3.5">
              <div className="h-3 w-36 animate-pulse rounded bg-[#E2E8F0] dark:bg-[#162336]" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-[#E2E8F0] dark:bg-[#162336]" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-[#E2E8F0] dark:bg-[#162336]" />
            </div>
          </div>
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="flex gap-3 rounded-[16px] border border-[#CBD5E1] bg-white p-2.5 dark:border-[#223A54] dark:bg-[#0A111F]"
            >
              <div className="h-[68px] w-[88px] shrink-0 animate-pulse rounded-xl bg-[#E2E8F0] dark:bg-[#162336]" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3 w-24 animate-pulse rounded bg-[#E2E8F0] dark:bg-[#162336]" />
                <div className="h-3.5 w-full animate-pulse rounded bg-[#E2E8F0] dark:bg-[#162336]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error / Empty State */}
      {!loading && error && items.length === 0 && (
        <div className="rounded-[20px] border border-[#CBD5E1] bg-white p-4 text-center dark:border-[#223A54] dark:bg-[#0A111F]">
          <p className="text-[13px] font-semibold text-[#0F172A] dark:text-white">
            {error}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void loadFeed(scope, true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 text-[12px] font-semibold text-white dark:bg-[#38BDF8] dark:text-[#041226]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
            {scope === 'country' && (
              <button
                type="button"
                onClick={() => setScope('global')}
                className="inline-flex min-h-[34px] items-center rounded-full border border-[#CBD5E1] px-4 text-[12px] font-semibold text-[#334155] dark:border-[#2C455C] dark:text-[#CBD8E6]"
              >
                Switch to Global
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live News Feed */}
      {!loading && leadArticle && (
        <div className="space-y-2.5">
          {/* Featured Lead Story with full-width live picture */}
          <article className="overflow-hidden rounded-[20px] border border-[#CBD5E1] bg-white shadow-sm transition-colors hover:border-[#1D4ED8]/50 dark:border-[#223A54] dark:bg-[#0A111F] dark:hover:border-[#38BDF8]/55">
            <button
              type="button"
              onClick={() => setSelectedArticle(leadArticle)}
              className="group relative block w-full overflow-hidden text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#E2E8F0] dark:bg-[#0F1B2E]">
                <NewsThumbnail
                  src={leadArticle.imageUrl}
                  alt={leadArticle.title}
                  category={leadArticle.category}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 via-black/20 to-transparent"
                />
                <span className="absolute bottom-2.5 start-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-sm">
                  {scope === 'global' ? (
                    <Globe className="h-3 w-3 text-[#7DD3FC]" />
                  ) : (
                    <MapPin className="h-3 w-3 text-[#6EE7B7]" />
                  )}
                  <span>{scope === 'global' ? 'Global' : countryCode}</span>
                </span>
              </div>
            </button>

            <div className="space-y-2 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${CATEGORY_COLORS[leadArticle.category]}`}
                >
                  {leadArticle.category}
                </span>
                <span className="inline-flex min-w-0 items-center gap-1 text-[#475569] dark:text-[#93A8B8]">
                  <span className="max-w-[130px] truncate font-medium text-[#0F172A] dark:text-[#DDE7F0]">
                    {leadArticle.source}
                  </span>
                  <span aria-hidden="true">·</span>
                  <Clock className="h-3 w-3 shrink-0" />
                  <span className="shrink-0">{formatRelativeTime(leadArticle.publishedAt)}</span>
                </span>
              </div>

              <h3 className="text-[14.5px] font-bold leading-snug text-[#0F172A] dark:text-white">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(leadArticle)}
                  className="text-start transition-colors hover:text-[#1D4ED8] dark:hover:text-[#7DD3FC]"
                >
                  {leadArticle.title}
                </button>
              </h3>

              <p className="line-clamp-3 text-[12px] leading-relaxed text-[#334155] dark:text-[#9DB1C0]">
                {leadArticle.summary}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(leadArticle)}
                  className="text-[11.5px] font-semibold text-[#0F766E] hover:underline dark:text-[#34E89E]"
                >
                  View details
                </button>

                {safeLeadUrl && (
                  <a
                    href={safeLeadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[30px] max-w-full shrink-0 items-center gap-1.5 rounded-full border border-[#1D4ED8]/35 bg-[#1D4ED8]/10 px-3 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#1D4ED8] hover:text-white dark:border-[#38BDF8]/45 dark:bg-[#38BDF8]/12 dark:text-[#7DD3FC] dark:hover:bg-[#38BDF8] dark:hover:text-[#041226]"
                  >
                    <span className="truncate">
                      {leadArticle.isOfficialPublisher && leadArticle.sourceDomain
                        ? `Official · ${leadArticle.sourceDomain}`
                        : 'Official link'}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          </article>

          {/* Compact Live Headline Cards */}
          {secondaryArticles.length > 0 && (
            <div className="space-y-2">
              {secondaryArticles.map((article) => {
                const safeUrl = sanitizeNewsUrl(article.url);
                return (
                  <article
                    key={article.id}
                    className="group flex items-stretch gap-3 overflow-hidden rounded-[16px] border border-[#CBD5E1] bg-white p-2.5 transition-colors hover:border-[#1D4ED8]/45 dark:border-[#223A54] dark:bg-[#0A111F] dark:hover:border-[#38BDF8]/45"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(article)}
                      aria-label={`Read details: ${article.title}`}
                      className="h-[74px] w-[96px] shrink-0 overflow-hidden rounded-xl bg-[#E2E8F0] dark:bg-[#0F1B2E]"
                    >
                      <NewsThumbnail
                        src={article.imageUrl}
                        alt={article.title}
                        category={article.category}
                        compact
                        className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                      />
                    </button>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10.5px] text-[#475569] dark:text-[#8DA4B8]">
                          <span className="truncate font-semibold text-[#1D4ED8] dark:text-[#7DD3FC]">
                            {article.source}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">
                            {formatRelativeTime(article.publishedAt)}
                          </span>
                        </div>
                        <h3 className="mt-0.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-[#0F172A] dark:text-white">
                          <button
                            type="button"
                            onClick={() => setSelectedArticle(article)}
                            className="text-start transition-colors hover:text-[#1D4ED8] dark:hover:text-[#7DD3FC]"
                          >
                            {article.title}
                          </button>
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[#475569] dark:text-[#93A8B8]">
                          {article.summary}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="truncate text-[10.5px] font-medium text-[#0F766E] dark:text-[#6EE7B7]">
                          {article.category}
                        </span>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-[#1D4ED8] hover:underline dark:text-[#38BDF8]"
                          >
                            <span>
                              {article.isOfficialPublisher ? 'Official link' : 'Source link'}
                            </span>
                            <ExternalLink className="h-2.5 w-2.5" />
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

      {/* Article Details Modal */}
      <AnimatePresence>
        {selectedArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedArticle(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="home-news-modal-title"
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.2, ease: CARD_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-[#263C50] dark:bg-[#0A111F] sm:rounded-2xl"
            >
              <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#E2E8F0] dark:bg-[#0F1B2E]">
                <NewsThumbnail
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.title}
                  category={selectedArticle.category}
                  className="h-full w-full"
                />
                <button
                  type="button"
                  aria-label="Close news details"
                  onClick={() => setSelectedArticle(null)}
                  className="absolute end-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${CATEGORY_COLORS[selectedArticle.category]}`}
                  >
                    {selectedArticle.category}
                  </span>
                  <span className="font-semibold text-[#0F172A] dark:text-[#DDE7F0]">
                    {selectedArticle.source}
                  </span>
                  <span aria-hidden="true" className="text-[#64748B]">·</span>
                  <span className="text-[#475569] dark:text-[#93A8B8]">
                    {formatRelativeTime(selectedArticle.publishedAt)}
                  </span>
                </div>

                <h3
                  id="home-news-modal-title"
                  className="text-[17px] font-bold leading-snug text-[#0F172A] dark:text-white"
                >
                  {selectedArticle.title}
                </h3>

                <p className="text-[13.5px] leading-relaxed text-[#334155] dark:text-[#CBD8E6]">
                  {selectedArticle.summary}
                </p>

                <p className="text-[11px] text-[#64748B] dark:text-[#7F94A5]">
                  Published{' '}
                  {new Date(selectedArticle.publishedAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  {selectedArticle.sourceDomain ? ` · Official domain: ${selectedArticle.sourceDomain}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] px-4 py-3 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(null)}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-[#CBD5E1] px-4 text-xs font-semibold text-[#334155] hover:border-[#1D4ED8] dark:border-[#2C455C] dark:text-[#CBD8E6]"
                >
                  Close
                </button>
                {safeModalUrl && (
                  <a
                    href={safeModalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#1D4ED8] px-5 text-xs font-bold text-white hover:bg-[#1E40AF] dark:bg-[#38BDF8] dark:text-[#041226] dark:hover:bg-[#7DD3FC]"
                  >
                    <span>Open official link</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
};
