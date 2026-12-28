import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { getCountryByCode, getCurrencyByCode } from '../../data/countries';
import {
  DISCOUNT_CATEGORIES,
  QUALITY_SCORE_OPTIONS,
  calculateDiscountMetrics,
  mapValidationMessage,
  parseOptionalNumber,
  parseRequiredNumber,
  sanitizeHttpUrl,
  type TrackedDiscount,
  type TrackedDiscountInput,
} from '../../lib/discountMath';
import { formatMoney } from '../../lib/money';
import {
  filterAndSortDiscounts,
  searchTrackedDiscounts,
  type DiscountSortBy,
} from '../../services/searchService';
import {
  TRACKED_PAGE_SIZE,
  createTrackedDiscount,
  deleteTrackedDiscount,
  listTrackedDiscounts,
  updateTrackedDiscount,
} from '../../services/trackedDiscountsService';
import { findBestPrice, type UnifiedPriceOffer } from '../../services/unifiedTrackerService';
import type { SavedProduct } from '../../types';
import { ProductSearch } from './ProductSearch';
import { TrackProductModal } from './TrackProductModal';
import { TrackedProductCard } from './TrackedProductCard';

interface SmartDiscountTrackerProps {
  userId?: string;
  isFirebaseUser?: boolean;
  countryCode: string;
  currencyCode: string;
  savedProducts?: SavedProduct[];
  onSavedProductsChange?: (items: SavedProduct[]) => void;
  onOpenProfile: () => void;
}

function normalizeProductKey(name: string, storeName = ''): string {
  return `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ')}|${storeName.trim().toLowerCase()}`;
}

export const SmartDiscountTracker: React.FC<SmartDiscountTrackerProps> = ({
  userId,
  isFirebaseUser = false,
  countryCode,
  currencyCode,
  savedProducts = [],
  onOpenProfile,
}) => {
  const country = getCountryByCode(countryCode);
  const currency = getCurrencyByCode(currencyCode);

  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ type, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Unified primary input state (Find Best Price / Track Product)
  const [productName, setProductName] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const q = new URLSearchParams(window.location.search).get('q') || '';
      return q.trim().slice(0, 180);
    } catch {
      return '';
    }
  });
  const [targetBudget, setTargetBudget] = useState('');
  const [minQuality, setMinQuality] = useState('7');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [manualPrice, setManualPrice] = useState('');
  const [manualStore, setManualStore] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualCategory, setManualCategory] = useState<string>(DISCOUNT_CATEGORIES[0]);

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupMessage, setLookupMessage] = useState('');
  const [lookupOffers, setLookupOffers] = useState<UnifiedPriceOffer[]>([]);

  // Tracked products state
  const [trackedItems, setTrackedItems] = useState<TrackedDiscount[]>([]);
  const [displayedItems, setDisplayedItems] = useState<TrackedDiscount[]>([]);
  const [loadingTracked, setLoadingTracked] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [pageNumber, setPageNumber] = useState(1);

  // Filter & Search state for tracked list
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMaxBudget, setFilterMaxBudget] = useState('');
  const [filterMinQuality, setFilterMinQuality] = useState('');
  const [sortBy, setSortBy] = useState<DiscountSortBy>('newest');
  const [searching, setSearching] = useState(false);

  // Secondary edit/add modal (used for moving earlier saved products)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialValues, setModalInitialValues] = useState<Partial<TrackedDiscountInput> | undefined>(
    undefined
  );

  // Load authenticated user's tracked products
  const loadInitialTracked = useCallback(async () => {
    if (!userId) {
      setTrackedItems([]);
      setDisplayedItems([]);
      setLoadingTracked(false);
      return;
    }
    setLoadingTracked(true);
    try {
      const res = await listTrackedDiscounts({
        userId,
        isFirebaseUser,
        pageSize: TRACKED_PAGE_SIZE,
        pageNumber: 1,
      });
      setTrackedItems(res.items);
      setCursor(res.cursor);
      setHasMore(res.hasMore);
      setPageNumber(1);
    } catch (err) {
      showToast(mapValidationMessage(err), 'error');
    } finally {
      setLoadingTracked(false);
    }
  }, [userId, isFirebaseUser, showToast]);

  useEffect(() => {
    void loadInitialTracked();
  }, [loadInitialTracked]);

  // Keep filtered list synced
  useEffect(() => {
    const parsedMax = parseOptionalNumber(filterMaxBudget, { min: 0 });
    const parsedMinQ = parseOptionalNumber(filterMinQuality, { min: 1, max: 10 });
    const next = filterAndSortDiscounts(trackedItems, {
      query: searchQuery,
      maxBudget: typeof parsedMax === 'number' ? parsedMax : null,
      minQuality: typeof parsedMinQ === 'number' ? parsedMinQ : null,
      sortBy,
    });
    setDisplayedItems(next);
  }, [trackedItems, searchQuery, filterMaxBudget, filterMinQuality, sortBy]);

  // Deduplicated save / update helper
  const saveOrUpdateTracked = useCallback(
    async (input: TrackedDiscountInput): Promise<{ item: TrackedDiscount; deduplicated: boolean }> => {
      if (!userId) throw new Error('Please sign in to track products.');

      const key = normalizeProductKey(input.name, input.storeName || '');
      const existing = trackedItems.find(
        (t) => normalizeProductKey(t.name, t.storeName) === key
      );

      if (existing) {
        const updated = await updateTrackedDiscount({
          userId,
          isFirebaseUser,
          id: existing.id,
          patch: {
            originalPrice: input.originalPrice,
            currentPrice: input.currentPrice,
            targetBudget: input.targetBudget,
            qualityScore: input.qualityScore,
            storeName: input.storeName,
            storeUrl: input.storeUrl,
            location: input.location,
          },
        });
        const merged: TrackedDiscount = {
          ...existing,
          originalPrice: updated.originalPrice ?? input.originalPrice,
          currentPrice: updated.currentPrice ?? input.currentPrice,
          targetBudget: updated.targetBudget ?? input.targetBudget,
          qualityScore: input.qualityScore,
          storeName: input.storeName ?? existing.storeName,
          storeUrl: input.storeUrl ?? existing.storeUrl,
          lastUpdated: updated.lastUpdated,
        };
        setTrackedItems((prev) => [merged, ...prev.filter((p) => p.id !== existing.id)]);
        return { item: merged, deduplicated: true };
      }

      const created = await createTrackedDiscount({
        userId,
        isFirebaseUser,
        input,
      });
      setTrackedItems((prev) => [created, ...prev]);
      return { item: created, deduplicated: false };
    },
    [userId, isFirebaseUser, trackedItems]
  );

  // Unified primary submit: Find Best Price / Track Product
  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupLoading) return;
    setLookupError('');
    setLookupMessage('');
    setLookupOffers([]);

    const cleanName = productName.trim();
    if (cleanName.length < 2) {
      setLookupError('Please enter a product name.');
      return;
    }
    const targetNum = parseRequiredNumber(targetBudget, { allowZero: false, min: 0.01 });
    if (targetNum === null) {
      setLookupError(`Please enter a valid target budget in ${currency.code}.`);
      return;
    }

    const parsedManualPrice = parseOptionalNumber(manualPrice, { min: 0 });
    if (parsedManualPrice === null) {
      setLookupError('Please enter a valid current price or leave it blank.');
      return;
    }

    const trimmedUrl = manualUrl.trim();
    const safeManualUrl = trimmedUrl ? sanitizeHttpUrl(trimmedUrl) : '';
    if (trimmedUrl && !safeManualUrl) {
      setLookupError('Store link must start with https:// or http://.');
      return;
    }

    const qualityNum = Number(minQuality) || 7;
    setLookupLoading(true);
    try {
      // 1. Quietly run unified backend lookup across available sources
      const res = await findBestPrice({
        productName: cleanName,
        targetBudget: targetNum,
        minQuality: qualityNum,
        countryCode: country.code,
        countryName: country.name,
        currencyCode: currency.code,
      });

      if (res.offers.length > 0) {
        setLookupOffers(res.offers);
        setLookupMessage(res.message);

        // Save best verified offer automatically when available; avoid duplicate entries
        const best = res.bestOffer;
        if (best && best.numericPrice !== null && best.numericPrice > 0) {
          const orig =
            best.originalNumericPrice && best.originalNumericPrice > 0
              ? best.originalNumericPrice
              : best.numericPrice;
          const saved = await saveOrUpdateTracked({
            name: best.name,
            category: manualCategory,
            originalPrice: orig,
            currentPrice: best.numericPrice,
            targetBudget: targetNum,
            qualityScore: qualityNum,
            storeName: best.storeName,
            storeUrl: best.productUrl || safeManualUrl || undefined,
            imageUrl: best.imageUrl || undefined,
            currencyCode: currency.code,
          });
          showToast(
            saved.deduplicated
              ? `Updated your tracked price for "${saved.item.name}".`
              : `Now tracking "${saved.item.name}".`
          );
          setProductName('');
          setTargetBudget('');
          setManualPrice('');
          setManualStore('');
          setManualUrl('');
          return;
        }
      }

      // 2. If user supplied a current price manually, save immediately without inventing a price
      if (typeof parsedManualPrice === 'number' && parsedManualPrice >= 0) {
        const saved = await saveOrUpdateTracked({
          name: cleanName,
          category: manualCategory,
          originalPrice: parsedManualPrice > 0 ? parsedManualPrice : targetNum,
          currentPrice: parsedManualPrice,
          targetBudget: targetNum,
          qualityScore: qualityNum,
          storeName: manualStore.trim() || undefined,
          storeUrl: safeManualUrl || undefined,
          currencyCode: currency.code,
        });
        showToast(
          saved.deduplicated
            ? `Updated "${saved.item.name}" in your tracker.`
            : `Added "${saved.item.name}" to your tracker.`
        );
        setProductName('');
        setTargetBudget('');
        setManualPrice('');
        setManualStore('');
        setManualUrl('');
        setShowOptionalDetails(false);
        setLookupMessage(
          res.status === 'ok'
            ? res.message
            : 'Saved your target budget. Live prices could not be verified right now.'
        );
        return;
      }

      // 3. No live price found and no manual price entered: gently reveal optional price field (never fake prices!)
      setShowOptionalDetails(true);
      setLookupMessage(
        'No verified live price is available right now. Enter a current price below to start tracking, or try again later.'
      );
    } catch (err) {
      setLookupError(mapValidationMessage(err));
    } finally {
      setLookupLoading(false);
    }
  };

  const handleTrackOffer = async (offer: UnifiedPriceOffer) => {
    const parsedTarget = parseRequiredNumber(targetBudget, { allowZero: false, min: 0.01 });
    const curr = offer.numericPrice ?? 0;
    const orig =
      offer.originalNumericPrice && offer.originalNumericPrice > 0
        ? offer.originalNumericPrice
        : curr > 0
        ? curr
        : 0;
    if (curr <= 0) {
      setModalInitialValues({
        name: offer.name,
        category: manualCategory,
        targetBudget: parsedTarget ?? undefined,
        qualityScore: Number(minQuality) || 7,
        storeName: offer.storeName,
        storeUrl: offer.productUrl || undefined,
        imageUrl: offer.imageUrl || undefined,
        currencyCode: currency.code,
      });
      setModalOpen(true);
      return;
    }

    try {
      const saved = await saveOrUpdateTracked({
        name: offer.name,
        category: manualCategory,
        originalPrice: orig,
        currentPrice: curr,
        targetBudget: parsedTarget ?? curr,
        qualityScore: Number(minQuality) || 7,
        storeName: offer.storeName,
        storeUrl: offer.productUrl || undefined,
        imageUrl: offer.imageUrl || undefined,
        currencyCode: currency.code,
      });
      showToast(
        saved.deduplicated
          ? `Updated "${saved.item.name}" with this price.`
          : `Added "${saved.item.name}" to your tracker.`
      );
    } catch (err) {
      showToast(mapValidationMessage(err), 'error');
    }
  };

  const handleUpdatePrice = async (id: string, newPrice: number) => {
    if (!userId) return;
    const previous = trackedItems;
    const nowIso = new Date().toISOString();
    setTrackedItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, currentPrice: newPrice, lastUpdated: nowIso } : item
      )
    );
    try {
      const updated = await updateTrackedDiscount({
        userId,
        isFirebaseUser,
        id,
        patch: { currentPrice: newPrice },
      });
      setTrackedItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                currentPrice: updated.currentPrice ?? newPrice,
                lastUpdated: updated.lastUpdated,
              }
            : item
        )
      );
      showToast('Price updated.');
    } catch (err) {
      setTrackedItems(previous);
      showToast(mapValidationMessage(err), 'error');
      throw err;
    }
  };

  // Hidden backend refresh check on a tracked item
  const handleRefreshPrice = async (
    item: TrackedDiscount
  ): Promise<{ updated: boolean; message: string }> => {
    const res = await findBestPrice({
      productName: item.name,
      targetBudget: item.targetBudget,
      minQuality: item.qualityScore,
      countryCode: country.code,
      countryName: country.name,
      currencyCode: item.currencyCode || currency.code,
    });
    const best = res.bestOffer;
    if (best && best.verificationStatus === 'verified' && best.numericPrice !== null && best.numericPrice > 0) {
      if (best.numericPrice !== item.currentPrice) {
        await handleUpdatePrice(item.id, best.numericPrice);
        return {
          updated: true,
          message: `Updated to verified price ${formatMoney(best.numericPrice, item.currencyCode || currency.code)}.`,
        };
      }
      return { updated: false, message: 'Already showing the latest verified price.' };
    }
    return {
      updated: false,
      message: 'Could not verify a newer price right now. You can update it manually anytime.',
    };
  };

  const handleDeleteTracked = async (id: string) => {
    const previous = trackedItems;
    setTrackedItems((prev) => prev.filter((item) => item.id !== id));
    try {
      await deleteTrackedDiscount({ isFirebaseUser, id });
      showToast('Product removed.');
    } catch (err) {
      setTrackedItems(previous);
      showToast(mapValidationMessage(err), 'error');
    }
  };

  const handleLoadMore = async () => {
    if (!userId || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await listTrackedDiscounts({
        userId,
        isFirebaseUser,
        pageSize: TRACKED_PAGE_SIZE,
        cursor,
        pageNumber: pageNumber + 1,
      });
      setTrackedItems((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((i) => !ids.has(i.id))];
      });
      setCursor(res.cursor);
      setHasMore(res.hasMore);
      setPageNumber(res.pageNumber);
    } catch {
      showToast('Could not load more products right now.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMax = parseOptionalNumber(filterMaxBudget, { min: 0 });
    if (parsedMax === null) {
      showToast('Please enter a valid maximum budget.', 'error');
      return;
    }
    const parsedMinQ = parseOptionalNumber(filterMinQuality, { min: 1, max: 10 });
    setSearching(true);
    try {
      const res = await searchTrackedDiscounts(
        trackedItems,
        {
          query: searchQuery,
          maxBudget: parsedMax ?? null,
          minQuality: typeof parsedMinQ === 'number' ? parsedMinQ : null,
          sortBy,
          pageSize: 24,
        },
        Boolean(searchQuery.trim() || typeof parsedMax === 'number' || typeof parsedMinQ === 'number')
      );
      setDisplayedItems(res.items);
    } finally {
      setSearching(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterMaxBudget('');
    setFilterMinQuality('');
    setSortBy('newest');
  };

  const handleModalSave = async (input: TrackedDiscountInput) => {
    const saved = await saveOrUpdateTracked(input);
    showToast(
      saved.deduplicated
        ? `Updated "${saved.item.name}" in your tracker.`
        : `Added "${saved.item.name}" to your tracker.`
    );
  };

  const targetMetCount = trackedItems.filter((item) =>
    calculateDiscountMetrics({
      originalPrice: item.originalPrice,
      currentPrice: item.currentPrice,
      targetBudget: item.targetBudget,
    }).targetMet
  ).length;

  const totalSavings = trackedItems.reduce((sum, item) => {
    const m = calculateDiscountMetrics({
      originalPrice: item.originalPrice,
      currentPrice: item.currentPrice,
      targetBudget: item.targetBudget,
    });
    return sum + (m.savingsAmount && m.savingsAmount > 0 ? m.savingsAmount : 0);
  }, 0);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filterMaxBudget.trim() || filterMinQuality.trim() || sortBy !== 'newest'
  );

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'error'
              ? 'border-[var(--nx-error)] bg-[var(--nx-error-soft)] text-[var(--nx-error)]'
              : 'border-[var(--nx-emerald)]/45 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* ==================== UNIFIED TRACK PRODUCT FORM ==================== */}
      <form
        onSubmit={handlePrimarySubmit}
        className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-[var(--nx-emerald)]" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--nx-text)]">
              Smart Discount Tracker
            </h2>
          </div>
          <p className="text-xs text-[var(--nx-text-muted)]">
            {country.flag} {country.name} · {currency.code}{' '}
            <button
              type="button"
              onClick={onOpenProfile}
              className="ml-1 font-medium text-[var(--nx-emerald)] hover:underline"
            >
              Change
            </button>
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <label
              htmlFor="ut-name"
              className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
            >
              Product name
            </label>
            <input
              id="ut-name"
              type="text"
              required
              maxLength={200}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="e.g. Sony WH-1000XM5 Headphones"
              className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="ut-budget"
              className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
            >
              Target budget ({currency.code})
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 text-xs font-semibold text-[var(--nx-text-muted)]">
                {currency.symbol}
              </span>
              <input
                id="ut-budget"
                type="number"
                min="0.01"
                step="any"
                required
                value={targetBudget}
                onChange={(e) => setTargetBudget(e.target.value)}
                placeholder={`Max in ${currency.code}`}
                className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-9 pr-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="ut-quality"
              className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
            >
              Minimum quality
            </label>
            <select
              id="ut-quality"
              value={minQuality}
              onChange={(e) => setMinQuality(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            >
              {QUALITY_SCORE_OPTIONS.map((opt) => (
                <option key={opt.value} value={String(opt.value)}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional manual price / link details */}
        {showOptionalDetails && (
          <div className="grid gap-3 border-t border-[var(--nx-border-subtle)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="ut-price"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Current price ({currency.code})
              </label>
              <input
                id="ut-price"
                type="number"
                min="0"
                step="any"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                placeholder="Optional"
                className="font-mono-num min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              />
            </div>

            <div>
              <label
                htmlFor="ut-cat"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Category
              </label>
              <select
                id="ut-cat"
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              >
                {DISCOUNT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ut-store"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Store name (optional)
              </label>
              <input
                id="ut-store"
                type="text"
                maxLength={120}
                value={manualStore}
                onChange={(e) => setManualStore(e.target.value)}
                placeholder="e.g. Retailer name"
                className="min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              />
            </div>

            <div>
              <label
                htmlFor="ut-url"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Store link (optional)
              </label>
              <input
                id="ut-url"
                type="url"
                maxLength={1000}
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://..."
                className="min-h-[40px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setShowOptionalDetails((prev) => !prev)}
            className="self-start text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-emerald)]"
          >
            {showOptionalDetails ? 'Hide extra details' : 'Add current price or store link'}
          </button>

          <button
            type="submit"
            disabled={lookupLoading}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            {lookupLoading ? 'Checking prices…' : 'Find Best Price / Track Product'}
          </button>
        </div>

        {lookupError && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs text-[var(--nx-error)]"
          >
            {lookupError}
          </div>
        )}

        {!lookupLoading && lookupMessage && (
          <p className="rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 py-2.5 text-xs text-[var(--nx-text-secondary)]">
            {lookupMessage}
          </p>
        )}
      </form>

      {/* Matched price comparison strip (only shown when real matches exist) */}
      {lookupOffers.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
            Latest price matches
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lookupOffers.map((offer, idx) => (
              <div
                key={`${offer.name}-${offer.storeName}-${idx}`}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        offer.verificationStatus === 'verified'
                          ? 'border-[var(--nx-emerald)]/45 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                          : 'border-[var(--nx-warning)]/40 bg-[var(--nx-warning-soft)] text-[var(--nx-warning)]'
                      }`}
                    >
                      {offer.verificationStatus === 'verified' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {offer.verificationStatus === 'verified'
                        ? 'Verified'
                        : offer.verificationStatus === 'estimated'
                        ? 'Estimated'
                        : 'Unverified'}
                    </span>
                    <span className="text-[11px] text-[var(--nx-text-muted)] truncate max-w-[130px]">
                      {offer.storeName}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-[var(--nx-text)] line-clamp-2">
                    {offer.name}
                  </p>
                  <p className="font-mono-num text-base font-bold text-[var(--nx-emerald)]">
                    {offer.priceText}
                  </p>
                  {offer.budgetDifference !== null && (
                    <p
                      className={`text-xs font-medium ${
                        offer.budgetDifference <= 0
                          ? 'text-[var(--nx-emerald)]'
                          : 'text-[var(--nx-warning)]'
                      }`}
                    >
                      {offer.budgetDifference < 0
                        ? `${formatMoney(Math.abs(offer.budgetDifference), currency.code)} under target`
                        : offer.budgetDifference === 0
                        ? 'Matches target budget'
                        : `${formatMoney(offer.budgetDifference, currency.code)} above target`}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTrackOffer(offer)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--nx-emerald)] px-3 text-xs font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Track this price
                  </button>
                  {offer.productUrl && (
                    <a
                      href={offer.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open store page"
                      className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[var(--nx-border)] px-2.5 text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary KPI Row */}
      {trackedItems.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-3 sm:p-4">
            <p className="text-[11px] text-[var(--nx-text-muted)]">Tracked items</p>
            <p className="font-mono-num mt-0.5 text-lg sm:text-xl font-bold text-[var(--nx-text)]">
              {trackedItems.length}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-3 sm:p-4">
            <p className="text-[11px] text-[var(--nx-text-muted)]">Target met</p>
            <p className="font-mono-num mt-0.5 text-lg sm:text-xl font-bold text-[var(--nx-emerald)]">
              {targetMetCount}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-3 sm:p-4">
            <p className="text-[11px] text-[var(--nx-text-muted)]">Est. savings</p>
            <p className="font-mono-num mt-0.5 text-base sm:text-xl font-bold text-[var(--nx-emerald)] truncate">
              {formatMoney(totalSavings, currency.code)}
            </p>
          </div>
        </div>
      )}

      {/* Search & Filter Bar for Tracked Products */}
      {trackedItems.length > 0 && (
        <ProductSearch
          query={searchQuery}
          maxBudget={filterMaxBudget}
          minQuality={filterMinQuality}
          sortBy={sortBy}
          currencyCode={currency.code}
          currencySymbol={currency.symbol}
          searching={searching}
          onQueryChange={setSearchQuery}
          onMaxBudgetChange={setFilterMaxBudget}
          onMinQualityChange={setFilterMinQuality}
          onSortByChange={setSortBy}
          onSubmit={handleSearchSubmit}
          onClear={handleResetFilters}
        />
      )}

      {/* Loading Skeletons */}
      {loadingTracked && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="animate-pulse overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)]"
            >
              <div className="h-36 bg-[var(--nx-bg-secondary)]" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-24 rounded bg-[var(--nx-bg-secondary)]" />
                <div className="h-4 w-3/4 rounded bg-[var(--nx-bg-secondary)]" />
                <div className="h-6 w-1/2 rounded bg-[var(--nx-bg-secondary)]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loadingTracked && trackedItems.length === 0 && (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--nx-text)]">
            No tracked products yet.
          </p>
          <p className="text-xs text-[var(--nx-text-muted)]">
            Enter a product name and your target budget above to start tracking discounts.
          </p>
        </div>
      )}

      {/* Empty Filter State */}
      {!loadingTracked && trackedItems.length > 0 && displayedItems.length === 0 && (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-8 text-center space-y-3">
          <p className="text-sm font-medium text-[var(--nx-text)]">
            No products match your current filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] px-4 text-xs font-semibold text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Tracked Product Cards Grid */}
      {!loadingTracked && displayedItems.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {displayedItems.map((item) => (
              <TrackedProductCard
                key={item.id}
                item={item}
                defaultCurrencyCode={currency.code}
                onUpdatePrice={handleUpdatePrice}
                onRefreshPrice={handleRefreshPrice}
                onDelete={handleDeleteTracked}
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="min-h-[40px] rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-5 text-xs font-semibold text-[var(--nx-text)] hover:border-[var(--nx-emerald)] disabled:opacity-60"
              >
                {loadingMore ? 'Loading more…' : 'Load more items'}
              </button>
            </div>
          )}
        </>
      )}

      {/* Earlier Saved Products (preserves user records created prior to upgrade) */}
      {!loadingTracked && savedProducts.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
            Saved from earlier searches ({savedProducts.length})
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedProducts.map((sp) => (
              <div
                key={sp.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--nx-text)] line-clamp-2">
                    {sp.name}
                  </p>
                  <p className="font-mono-num text-sm font-bold text-[var(--nx-emerald)]">
                    {sp.priceText}
                  </p>
                  <p className="text-xs text-[var(--nx-text-muted)]">{sp.retailer}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsedCurr =
                      sp.numericPrice ??
                      Number(
                        String(sp.priceText || '')
                          .replace(/,/g, '')
                          .match(/\d+(?:\.\d{1,2})?/)?.[0] || 0
                      );
                    setModalInitialValues({
                      name: sp.name,
                      category: sp.category || DISCOUNT_CATEGORIES[0],
                      originalPrice: parsedCurr > 0 ? parsedCurr : undefined,
                      currentPrice: parsedCurr > 0 ? parsedCurr : undefined,
                      targetBudget: sp.targetPrice ?? (parsedCurr > 0 ? parsedCurr : undefined),
                      qualityScore: 7,
                      storeName: sp.retailer,
                      storeUrl: sp.url || undefined,
                      imageUrl: sp.imageUrl || undefined,
                      currencyCode: sp.currencyCode || currency.code,
                    });
                    setModalOpen(true);
                  }}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[var(--nx-border)] px-3 text-xs font-semibold text-[var(--nx-emerald)] hover:border-[var(--nx-emerald)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Track product
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal used when moving an earlier saved item or unpriced offer into tracking */}
      <TrackProductModal
        open={modalOpen}
        currencyCode={currency.code}
        currencySymbol={currency.symbol}
        initialValues={modalInitialValues}
        onClose={() => {
          setModalOpen(false);
          setModalInitialValues(undefined);
        }}
        onSave={handleModalSave}
      />
    </div>
  );
};
