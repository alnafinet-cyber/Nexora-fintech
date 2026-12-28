import { apiRequest } from '../lib/api';
import { calculateDiscountMetrics, type TrackedDiscount } from '../lib/discountMath';

export type DiscountSortBy =
  | 'newest'
  | 'price-asc'
  | 'price-desc'
  | 'discount-desc'
  | 'quality-desc';

export interface SearchFilterParams {
  query: string;
  maxBudget: number | null;
  minQuality: number | null;
  sortBy: DiscountSortBy;
  pageSize?: number;
}

export interface SearchServiceResult {
  items: TrackedDiscount[];
  source: 'elasticsearch' | 'saved';
  notice: string | null;
  total: number;
}

function normalizeText(value: string | undefined | null): string {
  return (value || '').trim().toLowerCase();
}

function matchesWithBasicTolerance(haystack: string, needle: string): boolean {
  if (!needle) return true;
  if (haystack.includes(needle)) return true;
  // Token-based partial match for multi-word queries
  const words = needle.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every((w) => haystack.includes(w))) return true;
  return false;
}

export function filterAndSortDiscounts(
  items: TrackedDiscount[],
  filters: SearchFilterParams
): TrackedDiscount[] {
  const cleanQuery = normalizeText(filters.query);

  const filtered = items.filter((item) => {
    if (cleanQuery) {
      const nameMatch = matchesWithBasicTolerance(normalizeText(item.name), cleanQuery);
      const catMatch = matchesWithBasicTolerance(normalizeText(item.category), cleanQuery);
      const storeMatch = matchesWithBasicTolerance(normalizeText(item.storeName), cleanQuery);
      if (!nameMatch && !catMatch && !storeMatch) return false;
    }
    if (filters.maxBudget !== null && Number.isFinite(filters.maxBudget)) {
      if (Number(item.currentPrice) > filters.maxBudget) return false;
    }
    if (filters.minQuality !== null && Number.isFinite(filters.minQuality)) {
      if (Number(item.qualityScore) < filters.minQuality) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case 'price-asc':
        return a.currentPrice - b.currentPrice;
      case 'price-desc':
        return b.currentPrice - a.currentPrice;
      case 'discount-desc': {
        const da =
          calculateDiscountMetrics({
            originalPrice: a.originalPrice,
            currentPrice: a.currentPrice,
            targetBudget: a.targetBudget,
          }).discountPercent ?? -999;
        const db =
          calculateDiscountMetrics({
            originalPrice: b.originalPrice,
            currentPrice: b.currentPrice,
            targetBudget: b.targetBudget,
          }).discountPercent ?? -999;
        return db - da;
      }
      case 'quality-desc':
        return b.qualityScore - a.qualityScore;
      default:
        return new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
    }
  });

  return sorted;
}

/**
 * Intelligent searchService:
 * 1. Trims and normalizes query.
 * 2. Attempts server-side Elasticsearch proxy when configured.
 * 3. Automatically falls back to Firestore / loaded saved items with client-side filtering.
 */
export async function searchTrackedDiscounts(
  savedItems: TrackedDiscount[],
  filters: SearchFilterParams,
  hasActiveSearchIntent: boolean
): Promise<SearchServiceResult> {
  const normalizedQuery = filters.query.trim().toLowerCase();

  // Only invoke proxy when the user runs an active search/filter query
  if (hasActiveSearchIntent) {
    try {
      const proxyRes = await apiRequest<{
        used: boolean;
        fallbackReason?: 'not_configured' | 'unavailable';
        hits?: TrackedDiscount[];
        total?: number;
      }>('/api/discounts/search', {
        method: 'POST',
        body: JSON.stringify({
          query: normalizedQuery,
          maxBudget: filters.maxBudget,
          minQuality: filters.minQuality,
          sortBy: filters.sortBy,
          pageSize: filters.pageSize ?? 24,
        }),
      });

      if (proxyRes.used && Array.isArray(proxyRes.hits)) {
        const refined = filterAndSortDiscounts(proxyRes.hits, {
          ...filters,
          query: normalizedQuery,
        });
        return {
          items: refined,
          source: 'elasticsearch',
          notice: null,
          total: proxyRes.total ?? refined.length,
        };
      }

      const fallbackItems = filterAndSortDiscounts(savedItems, {
        ...filters,
        query: normalizedQuery,
      });
      return {
        items: fallbackItems,
        source: 'saved',
        notice:
          proxyRes.fallbackReason === 'unavailable'
            ? "Couldn't reach fast search right now. Showing your saved items."
            : null,
        total: fallbackItems.length,
      };
    } catch {
      const fallbackItems = filterAndSortDiscounts(savedItems, {
        ...filters,
        query: normalizedQuery,
      });
      return {
        items: fallbackItems,
        source: 'saved',
        notice: "Couldn't refresh search right now. Showing your saved items.",
        total: fallbackItems.length,
      };
    }
  }

  const localItems = filterAndSortDiscounts(savedItems, {
    ...filters,
    query: normalizedQuery,
  });
  return {
    items: localItems,
    source: 'saved',
    notice: null,
    total: localItems.length,
  };
}
