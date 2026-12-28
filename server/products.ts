import { TTLCache } from './cache.ts';
import { isValidSafeUrl } from './store.ts';

export interface StructuredProductOffer {
  name: string;
  retailer: string;
  currentPrice: string;
  numericPrice: number | null;
  originalPriceText: string | null;
  savingsText: string | null;
  rating: number | null;
  reviewsCount: number | null;
  qualityInfo: string;
  imageUrl: string | null;
  retailerUrl: string | null;
  withinBudget: boolean;
  lastVerifiedAt: string;
  source: 'serpapi';
}

const productCache = new TTLCache<StructuredProductOffer[]>(200);
const PRODUCT_CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes

export function isProductFeedConfigured(): boolean {
  return Boolean(process.env.SERPAPI_KEY?.trim());
}

export async function searchStructuredProducts(params: {
  query: string;
  countryCode: string;
  currencyCode: string;
  budget: number;
}): Promise<{ configured: boolean; products: StructuredProductOffer[] }> {
  const apiKey = process.env.SERPAPI_KEY?.trim() || '';
  if (!apiKey) {
    return { configured: false, products: [] };
  }

  const gl = params.countryCode.slice(0, 2).toLowerCase();
  const cacheKey = `${gl}:${params.currencyCode}:${params.query.toLowerCase()}:${Math.round(params.budget)}`;
  const cached = productCache.get(cacheKey);
  if (cached) {
    return { configured: true, products: cached };
  }

  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google_shopping');
  url.searchParams.set('q', params.query);
  url.searchParams.set('gl', gl);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('num', '16');

  try {
    const res = await fetch(url.toString());
    if (!res.ok) {
      return { configured: true, products: [] };
    }
    const data = (await res.json()) as {
      shopping_results?: Array<{
        title?: string;
        source?: string;
        price?: string;
        extracted_price?: number;
        old_price?: string;
        extracted_old_price?: number;
        rating?: number;
        reviews?: number;
        thumbnail?: string;
        product_link?: string;
        link?: string;
      }>;
    };

    const nowIso = new Date().toISOString();
    const list = Array.isArray(data.shopping_results) ? data.shopping_results : [];
    const products: StructuredProductOffer[] = list
      .filter((item) => item.title && item.price)
      .map((item) => {
        const numPrice = typeof item.extracted_price === 'number' ? item.extracted_price : null;
        const numOld = typeof item.extracted_old_price === 'number' ? item.extracted_old_price : null;
        const hasRealDiscount = numPrice !== null && numOld !== null && numOld > numPrice;
        const pct = hasRealDiscount ? Math.round(((numOld - numPrice) / numOld) * 100) : null;
        const rawUrl = item.link || item.product_link || '';
        const rawThumb = item.thumbnail || '';
        return {
          name: String(item.title).slice(0, 180),
          retailer: String(item.source || 'Verified Retailer').slice(0, 100),
          currentPrice: String(item.price).slice(0, 48),
          numericPrice: numPrice,
          originalPriceText: hasRealDiscount && item.old_price ? String(item.old_price).slice(0, 48) : null,
          savingsText: hasRealDiscount && pct !== null && pct > 0 ? `Save ${pct}%` : null,
          rating: typeof item.rating === 'number' ? item.rating : null,
          reviewsCount: typeof item.reviews === 'number' ? item.reviews : null,
          qualityInfo:
            typeof item.rating === 'number'
              ? `Rated ${item.rating.toFixed(1)}/5${item.reviews ? ` (${item.reviews} reviews)` : ''}`
              : 'Listing verified via shopping feed',
          imageUrl: isValidSafeUrl(rawThumb) ? rawThumb : null,
          retailerUrl: isValidSafeUrl(rawUrl) ? rawUrl : null,
          withinBudget: numPrice !== null ? numPrice <= params.budget : true,
          lastVerifiedAt: nowIso,
          source: 'serpapi' as const,
        };
      })
      .filter((p) => p.numericPrice === null || p.numericPrice <= params.budget)
      .slice(0, 12);

    productCache.set(cacheKey, products, PRODUCT_CACHE_TTL_MS);
    return { configured: true, products };
  } catch {
    return { configured: true, products: [] };
  }
}
