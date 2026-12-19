import React, { useState } from 'react';
import { Bookmark, ExternalLink, Package, Search, Trash2 } from 'lucide-react';
import { getCountryByCode, getCurrencyByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import { CitationSource, DiscoveredProduct, QualityLevel, SavedProduct } from '../types';
import { DiscountScene } from './MotionScenes';
import { OrbitalLoader } from './OrbitalLoader';

interface DiscountPillarProps {
  countryCode: string;
  currencyCode: string;
  savedProducts: SavedProduct[];
  onSavedProductsChange: (items: SavedProduct[]) => void;
  onOpenProfile: () => void;
}

const QUALITY_LEVELS: Array<{ id: QualityLevel; desc: string }> = [
  { id: 'High', desc: 'Durable & top build' },
  { id: 'Medium', desc: 'Balanced value' },
  { id: 'Low', desc: 'Basic & budget' },
];

export const DiscountPillar: React.FC<DiscountPillarProps> = ({
  countryCode,
  currencyCode,
  savedProducts,
  onSavedProductsChange,
  onOpenProfile,
}) => {
  const [view, setView] = useState<'search' | 'saved'>('search');

  // Exactly THREE main user inputs:
  const [budget, setBudget] = useState('');
  const [qualityLevel, setQualityLevel] = useState<QualityLevel>('Medium');
  const [productQuery, setProductQuery] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState('');
  const [limitations, setLimitations] = useState('');
  const [results, setResults] = useState<DiscoveredProduct[]>([]);
  const [sources, setSources] = useState<CitationSource[]>([]);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const country = getCountryByCode(countryCode);
  const currency = getCurrencyByCode(currencyCode);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numBudget = Number(budget);
    if (!Number.isFinite(numBudget) || numBudget <= 0) {
      setError('Please enter a valid maximum budget greater than 0.');
      return;
    }
    if (productQuery.trim().length < 2) {
      setError('Please enter any product, brand, or item you want to search for.');
      return;
    }

    setLoading(true);
    setSummary('');
    setLimitations('');
    setResults([]);
    setSources([]);
    setBrokenImages({});
    try {
      const data = await apiRequest<{
        summary: string;
        limitations: string;
        products: DiscoveredProduct[];
        sources: CitationSource[];
        verifiedAt: string;
      }>('/api/discount/discover', {
        method: 'POST',
        body: JSON.stringify({
          budget: numBudget,
          qualityLevel,
          productQuery: productQuery.trim(),
          countryName: country.name,
        }),
      });
      setSummary(data.summary);
      setLimitations(data.limitations);
      setResults(data.products || []);
      setSources(data.sources || []);
      setVerifiedAt(data.verifiedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verified product data is unavailable right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProduct = async (product: DiscoveredProduct, idx: number) => {
    setSavingIdx(idx);
    try {
      const res = await apiRequest<{ item: SavedProduct }>('/api/discounts/saved', {
        method: 'POST',
        body: JSON.stringify({
          name: product.name,
          retailer: product.retailer,
          priceText: product.currentPrice,
          url: product.retailerUrl || undefined,
          notes: product.qualityInfo,
          countryCode,
          currencyCode,
          verifiedAt: product.lastVerifiedAt,
        }),
      });
      onSavedProductsChange([res.item, ...savedProducts]);
    } catch {
      // handled gently
    } finally {
      setSavingIdx(null);
    }
  };

  const handleRemoveSaved = async (id: string) => {
    try {
      await apiRequest(`/api/discounts/saved/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onSavedProductsChange(savedProducts.filter((p) => p.id !== id));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <DiscountScene />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-1">
          <button
            type="button"
            onClick={() => setView('search')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              view === 'search'
                ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setView('saved')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              view === 'saved'
                ? 'bg-[var(--nx-emerald)] text-[#080C0A]'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
            }`}
          >
            Saved ({savedProducts.length})
          </button>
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

      {view === 'search' && (
        <>
          {/* Simplified EXACTLY THREE main user inputs */}
          <form
            onSubmit={handleSearch}
            className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 sm:p-6 space-y-5"
          >
            {/* Input 1: Budget */}
            <div>
              <label
                htmlFor="disc-budget"
                className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
              >
                1. Budget (maximum amount in {currency.code})
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3.5 text-xs font-semibold text-[var(--nx-text-muted)]">
                  {currency.symbol}
                </span>
                <input
                  id="disc-budget"
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder={`Enter maximum budget in ${currency.code}`}
                  className="font-mono-num min-h-[46px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-11 pr-14 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                />
                <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-[var(--nx-text-muted)]">
                  {currency.code}
                </span>
              </div>
            </div>

            {/* Input 2: Quality Level (High / Medium / Low) */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-[var(--nx-text)]">
                2. Quality Level
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {QUALITY_LEVELS.map((q) => {
                  const active = qualityLevel === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setQualityLevel(q.id)}
                      className={`flex min-h-[54px] flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors ${
                        active
                          ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text)] hover:border-[var(--nx-emerald)]/70'
                      }`}
                    >
                      <span className="text-sm font-semibold">{q.id}</span>
                      <span className="hidden sm:block text-[11px] text-[var(--nx-text-secondary)]">
                        {q.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Input 3: Unrestricted Category / Product Search */}
            <div>
              <label
                htmlFor="disc-query"
                className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
              >
                3. Category / Product Search
              </label>
              <input
                id="disc-query"
                type="text"
                required
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Search for any product, brand, or item (e.g. Sony headphones, running shoes, coffee maker)"
                className="min-h-[46px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1">
              <p className="text-xs text-[var(--nx-text-muted)]">
                Only live verified prices and stores are shown. Unavailable data is labeled clearly—no coupon codes or invented prices.
              </p>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-6 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Searching…' : 'Find products'}
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-4 py-3 text-sm text-[var(--nx-error)]"
            >
              {error}
            </div>
          )}

          {loading && <OrbitalLoader compact label="Searching verified retailers within your budget…" />}

          {!loading && (summary || results.length > 0) && (
            <div className="space-y-5">
              {summary && (
                <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
                  <p className="text-sm leading-relaxed text-[var(--nx-text)]">{summary}</p>
                  {limitations && (
                    <p className="mt-2 text-xs text-[var(--nx-warning)]">{limitations}</p>
                  )}
                  {verifiedAt && (
                    <p className="mt-2 text-xs text-[var(--nx-text-muted)]">
                      Checked: {new Date(verifiedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {results.length === 0 ? (
                <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 text-center text-sm text-[var(--nx-text-secondary)]">
                  No verified matching products were returned within your budget. Try adjusting your budget or search terms.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((prod, idx) => {
                    const imgKey = `${prod.name}-${idx}`;
                    const showImg = prod.imageUrl && !brokenImages[imgKey];
                    return (
                      <article
                        key={imgKey}
                        className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)]"
                      >
                        <div>
                          {/* Product image with graceful fallback */}
                          <div className="relative flex h-40 w-full items-center justify-center overflow-hidden border-b border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]">
                            {showImg ? (
                              <img
                                src={prod.imageUrl!}
                                alt={prod.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                                }
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex flex-col items-center gap-2 px-4 text-center text-[var(--nx-text-muted)]">
                                <Package className="h-7 w-7 opacity-60" />
                                <span className="text-[11px]">No verified image available</span>
                              </div>
                            )}
                          </div>

                          <div className="p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-[var(--nx-text)] line-clamp-2">
                                {prod.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => handleSaveProduct(prod, idx)}
                                disabled={savingIdx === idx}
                                aria-label={`Save ${prod.name}`}
                                className="rounded-lg border border-[var(--nx-border)] p-1.5 text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)] shrink-0"
                              >
                                <Bookmark className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-mono-num text-lg font-bold text-[var(--nx-emerald)]">
                                {prod.currentPrice}
                              </span>
                              <span className="text-xs text-[var(--nx-text-secondary)]">
                                {prod.retailer}
                              </span>
                            </div>

                            <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                              {prod.qualityInfo}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-[var(--nx-border-subtle)] px-4 py-3 text-xs">
                          <span className="text-[var(--nx-text-muted)]">
                            {prod.withinBudget === true
                              ? 'Within budget'
                              : prod.withinBudget === false
                              ? 'Above budget'
                              : 'Price verification needed'}
                          </span>
                          {prod.retailerUrl ? (
                            <a
                              href={prod.retailerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[var(--nx-emerald)] hover:underline"
                            >
                              View product
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : (
                            <span className="text-[var(--nx-text-muted)]">Link unavailable</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {sources.length > 0 && (
                <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  <p className="text-xs font-semibold text-[var(--nx-text)]">Verified search sources</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                    {sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--nx-emerald)] hover:underline"
                      >
                        {src.title}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {view === 'saved' && (
        <section className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Saved products</h3>
          {savedProducts.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--nx-text-secondary)]">
              No saved products yet. Save items from Search to revisit them here.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--nx-border-subtle)]">
              {savedProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--nx-text)]">{p.name}</p>
                    <p className="text-xs text-[var(--nx-text-secondary)]">
                      {p.retailer} ·{' '}
                      <span className="font-mono-num text-[var(--nx-emerald)]">{p.priceText}</span> ·{' '}
                      Verified {new Date(p.verifiedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.url && (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--nx-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--nx-emerald)] hover:border-[var(--nx-emerald)]"
                      >
                        Link <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveSaved(p.id)}
                      aria-label={`Remove ${p.name}`}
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
