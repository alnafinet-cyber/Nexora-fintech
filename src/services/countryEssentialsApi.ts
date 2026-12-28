import type { EssentialCategoryId, EssentialProduct } from '../data/essentialsCatalog';

export type AvailabilityStatus =
  | 'widely_available'
  | 'seasonal'
  | 'limited'
  | 'unavailable'
  | 'check_local';

export interface LiveMarketSignal {
  id: string;
  category: EssentialCategoryId | 'general';
  title: string;
  summary: string;
  observedPriceText?: string;
  trend: 'falling' | 'rising' | 'stable';
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

export interface CountryEssentialProduct extends EssentialProduct {
  estimatedUnitPrice: number;
  currencyCode: string;
  countryCode: string;
  availabilityStatus: AvailabilityStatus;
  availabilityLabel: string;
  localStores: string[];
  priceSource: 'live_market_signal' | 'estimated_reference';
  livePriceNote?: string;
  liveSignal?: LiveMarketSignal;
}

export interface CountryEssentialsCatalogResponse {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  flag: string;
  localStores: string[];
  marketTrend: 'falling' | 'rising' | 'stable';
  liveSignalsCount: number;
  liveSignals: LiveMarketSignal[];
  products: CountryEssentialProduct[];
  verificationSummary: string;
  fetchedAt: string;
  fromCache: boolean;
}

export interface ProductResearchResult {
  query: string;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  availableInCountry: boolean | null;
  availabilityStatus: AvailabilityStatus;
  availabilityLabel: string;
  estimatedPriceRange: string | null;
  observedUnitPrice: number | null;
  qualityRating: number | null;
  valueRating: number | null;
  qualitySummary: string;
  commonLocalStores: string[];
  typicalLocalBrands: string[];
  recommendationNote: string;
  verificationMethod: 'live_web_and_news' | 'live_news_signals' | 'catalog_reference';
  sources: Array<{ title: string; url: string; sourceName?: string; publishedAt?: string }>;
  researchedAt: string;
  fromCache: boolean;
}

export async function fetchCountryEssentialsCatalog(params: {
  countryCode: string;
  currencyCode?: string;
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<CountryEssentialsCatalogResponse> {
  const qs = new URLSearchParams({
    country: (params.countryCode || 'US').toUpperCase(),
  });
  if (params.currencyCode) {
    qs.set('currency', params.currencyCode.toUpperCase());
  }
  if (params.refresh) {
    qs.set('refresh', '1');
  }
  const res = await fetch(`/api/essentials/country-catalog?${qs.toString()}`, {
    signal: params.signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      typeof errBody?.error === 'string'
        ? errBody.error
        : 'Unable to load country market prices right now.'
    );
  }
  return (await res.json()) as CountryEssentialsCatalogResponse;
}

export async function researchProductAvailabilityAndPrice(params: {
  query: string;
  countryCode: string;
  currencyCode: string;
  signal?: AbortSignal;
}): Promise<ProductResearchResult> {
  const res = await fetch('/api/essentials/research-product', {
    method: 'POST',
    signal: params.signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      query: params.query.trim(),
      countryCode: params.countryCode.toUpperCase(),
      currencyCode: params.currencyCode.toUpperCase(),
    }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      typeof errBody?.error === 'string'
        ? errBody.error
        : 'Unable to research this product right now.'
    );
  }
  return (await res.json()) as ProductResearchResult;
}
