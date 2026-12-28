import { apiRequest } from '../lib/api';

export type QualityLevel = 'Standard' | 'High Quality' | 'Premium';
export type VerificationStatus = 'verified' | 'estimated' | 'unverified';
export type DealSortMode = 'best_deal' | 'relevance' | 'lowest_price';

export interface ProductSpecs {
  display?: string | null;
  processor?: string | null;
  ram?: string | null;
  storage?: string | null;
  camera?: string | null;
  battery?: string | null;
  network?: string | null;
  extras?: string | null;
}

export interface DealListing {
  id: string;
  title: string;
  brand?: string | null;
  category?: string | null;
  originalPrice: number; // current price fallback for compatibility with saved_deals
  currentPrice?: number | null;
  originalListPrice?: number | null;
  discountPercent?: number;
  savingsAmount?: number;
  priceDisplay: string;
  currencyCode: string;
  shopName: string;
  productUrl: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  qualityLevel: QualityLevel;
  rating: number | null;
  reviewCount: number | null;
  availability?: string | null;
  deliveryNote?: string | null;
  verificationStatus?: VerificationStatus;
  lastVerifiedAt?: string;
  relevanceScore?: number;
  dealScore?: number;
  countryCode?: string;
  trustedRetailer?: boolean;
  flags?: string[];
  reason?: string;
  specs?: ProductSpecs;
  highlights?: string[];
  whyThisPrice?: string | null;
  withinBudget?: boolean | null;
  budgetDelta?: number | null;
  descriptionBullets?: string[];
  sellerLocation?: string | null;
}

export interface ProductSpecRow {
  label: string;
  value: string;
}

export interface LiveProductPageDetails {
  url: string;
  brand: string | null;
  currentPrice: number | null;
  originalListPrice: number | null;
  currencyCode: string | null;
  availability: string | null;
  description: string | null;
  rating: number | null;
  reviewCount: number | null;
  specRows: ProductSpecRow[];
  imageUrl: string | null;
  checkedAt: string;
}

export interface SmartSearchIntentMeta {
  rawQuery: string;
  correctedQuery: string;
  wasCorrected: boolean;
  detectedBrands: string[];
  detectedCategory: string | null;
  maxBudget: number | null;
  summary: string;
}

export interface SmartSearchResponse {
  intent: SmartSearchIntentMeta;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  sortBy: DealSortMode;
  items: DealListing[];
  counts: {
    total: number;
    verified: number;
    estimated: number;
    unverified: number;
    excludedForeign: number;
    excludedIrrelevant: number;
    rejectedOverBudget?: number;
    removedDuplicates: number;
    flaggedSuspiciousDiscounts: number;
  };
  checkedAt: string;
  fromCache: boolean;
  liveStatus: 'verified_results' | 'web_results' | 'no_matches';
}

export interface LiveDealIntelligenceResponse {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  featuredDeal: DealListing | null;
  deals: DealListing[];
  checkedAt: string;
  fromCache: boolean;
  totalFound: number;
}

export interface NearbyStoreItem {
  name: string;
  address: string;
  distanceKm: number | null;
  rating: number | null;
  reviewCount: number | null;
  openNow: boolean | null;
  directionsUrl: string;
  websiteUrl: string | null;
  phoneNumber: string | null;
  offerNote?: string | null;
  offerVerified?: boolean;
  categoryLabel?: string | null;
  sourceLabel?: string;
  lastCheckedAt?: string;
}

export interface NearbyStoresResponse {
  configured: boolean;
  status: 'ok' | 'unconfigured' | 'empty' | 'unavailable';
  message: string;
  stores: NearbyStoreItem[];
  checkedAt: string;
  mode: 'places' | 'web_local' | 'none';
}

export interface CachedDealSearch {
  cacheKey: string;
  product: string;
  budget: number;
  qualityLevel: QualityLevel;
  currencyCode: string;
  results: DealListing[];
  createdAtMs: number;
}

export const DEAL_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export const QUALITY_LEVELS: readonly QualityLevel[] = [
  'Standard',
  'High Quality',
  'Premium',
] as const;

export function sanitizeSafeExternalUrl(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeSafeMediaUrl(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const normalized = parsed.toString();
        return normalized.length <= 1000 ? normalized : '';
      }
      return '';
    } catch {
      return '';
    }
  }
  if (/^\/(src\/)?assets\/[a-zA-Z0-9_\-/.]+\.(jpg|jpeg|png|webp|gif|svg)$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function buildCacheKey(params: {
  product: string;
  budget: number;
  qualityLevel: QualityLevel;
  currencyCode: string;
}): string {
  const prodSlug =
    params.product
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'item';
  const qualSlug = params.qualityLevel.toLowerCase().replace(/\s+/g, '_');
  const budgetKey = Math.round(params.budget);
  const curr = params.currencyCode.toUpperCase().slice(0, 3);
  return `dealv2_${prodSlug}_${budgetKey}_${qualSlug}_${curr}`.slice(0, 120);
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  BDT: '৳',
  INR: '₹',
  JPY: '¥',
  CAD: 'CA$',
  AUD: 'A$',
  AED: 'AED ',
  SAR: 'SAR ',
  PKR: 'Rs ',
};

export function formatDealCurrency(amount: number, currencyCode: string): string {
  const code = (currencyCode || 'USD').toUpperCase();
  const sym = CURRENCY_SYMBOLS[code] || `${code} `;
  const decimals = code === 'JPY' || amount % 1 === 0 ? 0 : 2;
  return `${sym}${amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatRelativeCheckTime(iso?: string | null): string {
  if (!iso) return 'Not checked yet';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Not checked yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Checked just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Checked ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Checked ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Checked ${diffDays}d ago`;
}

function normalizeServerListing(raw: Record<string, unknown>, fallbackCurrency: string): DealListing | null {
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const productUrl = sanitizeSafeExternalUrl(raw.productUrl as string);
  if (!title || !productUrl) return null;

  const currPriceRaw =
    typeof raw.currentPrice === 'number' && Number.isFinite(raw.currentPrice) && raw.currentPrice > 0
      ? raw.currentPrice
      : typeof raw.originalPrice === 'number' && Number.isFinite(raw.originalPrice) && raw.originalPrice > 0
      ? raw.originalPrice
      : null;

  const origListRaw =
    typeof raw.originalListPrice === 'number' &&
    Number.isFinite(raw.originalListPrice) &&
    raw.originalListPrice > 0
      ? raw.originalListPrice
      : null;

  const qualityRaw = String(raw.qualityLevel || 'High Quality') as QualityLevel;
  const qualityLevel: QualityLevel = QUALITY_LEVELS.includes(qualityRaw)
    ? qualityRaw
    : 'High Quality';

  const vRaw = String(raw.verificationStatus || 'unverified');
  const verificationStatus: VerificationStatus =
    vRaw === 'verified' || vRaw === 'estimated' ? vRaw : 'unverified';

  const currencyCode =
    typeof raw.currencyCode === 'string' && raw.currencyCode.trim()
      ? raw.currencyCode.trim().toUpperCase().slice(0, 3)
      : fallbackCurrency;

  return {
    id: String(raw.id || `deal_${Math.random().toString(36).slice(2, 10)}`),
    title,
    brand: typeof raw.brand === 'string' ? raw.brand : null,
    category: typeof raw.category === 'string' ? raw.category : null,
    originalPrice: currPriceRaw ?? 0,
    currentPrice: currPriceRaw,
    originalListPrice: origListRaw,
    discountPercent: typeof raw.discountPercent === 'number' ? raw.discountPercent : 0,
    savingsAmount: typeof raw.savingsAmount === 'number' ? raw.savingsAmount : 0,
    priceDisplay:
      typeof raw.priceDisplay === 'string' && raw.priceDisplay.trim()
        ? raw.priceDisplay.trim()
        : currPriceRaw !== null
        ? formatDealCurrency(currPriceRaw, currencyCode)
        : 'See price on site',
    currencyCode,
    shopName:
      typeof raw.shopName === 'string' && raw.shopName.trim()
        ? raw.shopName.trim()
        : 'Online Retailer',
    productUrl,
    imageUrl: sanitizeSafeMediaUrl(raw.imageUrl as string),
    fallbackImageUrl: raw.fallbackImageUrl
      ? sanitizeSafeMediaUrl(raw.fallbackImageUrl as string)
      : undefined,
    qualityLevel,
    rating:
      typeof raw.rating === 'number' && Number.isFinite(raw.rating)
        ? Math.min(5, Math.max(0, raw.rating))
        : null,
    reviewCount:
      typeof raw.reviewCount === 'number' && Number.isFinite(raw.reviewCount)
        ? Math.max(0, Math.round(raw.reviewCount))
        : null,
    availability: typeof raw.availability === 'string' ? raw.availability : null,
    deliveryNote: typeof raw.deliveryNote === 'string' ? raw.deliveryNote : null,
    verificationStatus,
    lastVerifiedAt:
      typeof raw.lastVerifiedAt === 'string' ? raw.lastVerifiedAt : new Date().toISOString(),
    relevanceScore: typeof raw.relevanceScore === 'number' ? raw.relevanceScore : undefined,
    dealScore: typeof raw.dealScore === 'number' ? raw.dealScore : undefined,
    countryCode: typeof raw.countryCode === 'string' ? raw.countryCode : undefined,
    trustedRetailer: Boolean(raw.trustedRetailer),
    flags: Array.isArray(raw.flags) ? raw.flags.filter((f): f is string => typeof f === 'string') : [],
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
    specs:
      raw.specs && typeof raw.specs === 'object'
        ? {
            display: typeof (raw.specs as Record<string, unknown>).display === 'string' ? (raw.specs as Record<string, unknown>).display as string : null,
            processor: typeof (raw.specs as Record<string, unknown>).processor === 'string' ? (raw.specs as Record<string, unknown>).processor as string : null,
            ram: typeof (raw.specs as Record<string, unknown>).ram === 'string' ? (raw.specs as Record<string, unknown>).ram as string : null,
            storage: typeof (raw.specs as Record<string, unknown>).storage === 'string' ? (raw.specs as Record<string, unknown>).storage as string : null,
            camera: typeof (raw.specs as Record<string, unknown>).camera === 'string' ? (raw.specs as Record<string, unknown>).camera as string : null,
            battery: typeof (raw.specs as Record<string, unknown>).battery === 'string' ? (raw.specs as Record<string, unknown>).battery as string : null,
            network: typeof (raw.specs as Record<string, unknown>).network === 'string' ? (raw.specs as Record<string, unknown>).network as string : null,
            extras: typeof (raw.specs as Record<string, unknown>).extras === 'string' ? (raw.specs as Record<string, unknown>).extras as string : null,
          }
        : undefined,
    highlights: Array.isArray(raw.highlights)
      ? raw.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 6)
      : undefined,
    whyThisPrice: typeof raw.whyThisPrice === 'string' && raw.whyThisPrice.trim() ? raw.whyThisPrice.trim() : null,
    withinBudget: typeof raw.withinBudget === 'boolean' ? raw.withinBudget : null,
    budgetDelta:
      typeof raw.budgetDelta === 'number' && Number.isFinite(raw.budgetDelta) ? raw.budgetDelta : null,
    descriptionBullets: Array.isArray(raw.descriptionBullets)
      ? raw.descriptionBullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 12)
      : undefined,
    sellerLocation:
      typeof raw.sellerLocation === 'string' && raw.sellerLocation.trim() ? raw.sellerLocation.trim() : null,
  };
}

export async function smartSearchDeals(params: {
  query: string;
  budget?: number | null;
  countryCode: string;
  currencyCode: string;
  sortBy?: DealSortMode;
  qualityLevel?: QualityLevel;
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<SmartSearchResponse> {
  const payload = await apiRequest<Record<string, unknown>>('/api/deals/smart-search', {
    method: 'POST',
    signal: params.signal,
    body: JSON.stringify({
      query: params.query.trim(),
      budget: params.budget && params.budget > 0 ? params.budget : null,
      countryCode: params.countryCode,
      currencyCode: params.currencyCode,
      sortBy: params.sortBy || 'best_deal',
      qualityLevel: params.qualityLevel,
      refresh: Boolean(params.refresh),
    }),
  });

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  const items = rawItems
    .map((item) => normalizeServerListing(item as Record<string, unknown>, params.currencyCode))
    .filter((x): x is DealListing => x !== null);

  return {
    intent: payload.intent as SmartSearchIntentMeta,
    countryCode: String(payload.countryCode || params.countryCode),
    countryName: String(payload.countryName || params.countryCode),
    currencyCode: String(payload.currencyCode || params.currencyCode),
    sortBy: (payload.sortBy as DealSortMode) || params.sortBy || 'best_deal',
    items,
    counts: (payload.counts as SmartSearchResponse['counts']) || {
      total: items.length,
      verified: items.filter((i) => i.verificationStatus === 'verified').length,
      estimated: items.filter((i) => i.verificationStatus === 'estimated').length,
      unverified: items.filter((i) => i.verificationStatus === 'unverified').length,
      excludedForeign: 0,
      excludedIrrelevant: 0,
      rejectedOverBudget: 0,
      removedDuplicates: 0,
      flaggedSuspiciousDiscounts: 0,
    },
    checkedAt: String(payload.checkedAt || new Date().toISOString()),
    fromCache: Boolean(payload.fromCache),
    liveStatus: (payload.liveStatus as SmartSearchResponse['liveStatus']) || 'no_matches',
  };
}

export async function fetchLiveDealIntelligence(params: {
  countryCode: string;
  currencyCode: string;
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<LiveDealIntelligenceResponse> {
  const payload = await apiRequest<Record<string, unknown>>('/api/deals/live-intelligence', {
    method: 'POST',
    signal: params.signal,
    body: JSON.stringify({
      countryCode: params.countryCode,
      currencyCode: params.currencyCode,
      refresh: Boolean(params.refresh),
    }),
  });

  const deals = (Array.isArray(payload.deals) ? payload.deals : [])
    .map((d) => normalizeServerListing(d as Record<string, unknown>, params.currencyCode))
    .filter((x): x is DealListing => x !== null);

  const featuredDeal =
    payload.featuredDeal && typeof payload.featuredDeal === 'object'
      ? normalizeServerListing(payload.featuredDeal as Record<string, unknown>, params.currencyCode)
      : deals[0] || null;

  return {
    countryCode: String(payload.countryCode || params.countryCode),
    countryName: String(payload.countryName || params.countryCode),
    currencyCode: String(payload.currencyCode || params.currencyCode),
    featuredDeal,
    deals,
    checkedAt: String(payload.checkedAt || new Date().toISOString()),
    fromCache: Boolean(payload.fromCache),
    totalFound: typeof payload.totalFound === 'number' ? payload.totalFound : deals.length,
  };
}

export async function searchNearbyDiscounts(params: {
  category: string;
  cityArea: string;
  countryCode: string;
  countryName?: string;
  query?: string;
  latitude?: number | null;
  longitude?: number | null;
  signal?: AbortSignal;
}): Promise<NearbyStoresResponse> {
  return apiRequest<NearbyStoresResponse>('/api/deals/nearby', {
    method: 'POST',
    signal: params.signal,
    body: JSON.stringify({
      category: params.category,
      cityArea: params.cityArea,
      countryCode: params.countryCode,
      countryName: params.countryName,
      query: params.query || '',
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
    }),
  });
}

export async function fetchProductDetails(
  productUrl: string,
  signal?: AbortSignal
): Promise<LiveProductPageDetails | null> {
  const safeUrl = sanitizeSafeExternalUrl(productUrl);
  if (!safeUrl) return null;
  const payload = await apiRequest<{ details: LiveProductPageDetails | null }>(
    '/api/deals/product-details',
    {
      method: 'POST',
      signal,
      body: JSON.stringify({ productUrl: safeUrl }),
    }
  );
  return payload?.details || null;
}

export interface ResolvedLocationResponse {
  found: boolean;
  source: 'gps_reverse' | 'ip_approx' | 'none';
  city: string | null;
  areaLabel: string | null;
  countryName: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

export async function locateUserArea(params?: {
  latitude?: number | null;
  longitude?: number | null;
  signal?: AbortSignal;
}): Promise<ResolvedLocationResponse> {
  return apiRequest<ResolvedLocationResponse>('/api/deals/locate', {
    method: 'POST',
    signal: params?.signal,
    body: JSON.stringify({
      latitude: params?.latitude ?? null,
      longitude: params?.longitude ?? null,
    }),
  });
}
