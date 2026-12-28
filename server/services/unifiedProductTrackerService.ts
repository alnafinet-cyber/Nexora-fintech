import { isProductFeedConfigured, searchStructuredProducts } from '../products.ts';
import { isValidSafeUrl } from '../store.ts';
import { discoverOnlineDeals, type DiscoveredOnlineDeal } from './dealDiscoveryService.ts';

export type UnifiedVerificationStatus = 'verified' | 'estimated' | 'unverified';

export interface UnifiedPriceOffer {
  name: string;
  priceText: string;
  numericPrice: number | null;
  originalPriceText: string | null;
  originalNumericPrice: number | null;
  storeName: string;
  productUrl: string | null;
  imageUrl: string | null;
  availability: string | null;
  verificationStatus: UnifiedVerificationStatus;
  budgetDifference: number | null; // current - target (negative = under budget)
  withinBudget: boolean | null;
  discountPercent: number | null;
  savingsAmount: number | null;
  checkedAt: string;
  notes: string;
}

export interface UnifiedLookupResult {
  status: 'ok' | 'empty' | 'unavailable';
  message: string;
  bestOffer: UnifiedPriceOffer | null;
  offers: UnifiedPriceOffer[];
  checkedAt: string;
}

function parseNumeric(text: string | null | undefined): number | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower.includes('unverified') || lower.includes('unavailable') || lower.includes('not verified')) {
    return null;
  }
  const match = text.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

function normalizeOfferKey(name: string, storeName: string, url: string | null): string {
  const cleanUrl = url ? url.replace(/[?#].*$/, '').toLowerCase().trim() : '';
  if (cleanUrl) return `u:${cleanUrl}`;
  return `n:${name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${storeName.toLowerCase().trim()}`;
}

function enrichOffer(deal: DiscoveredOnlineDeal, targetBudget: number): UnifiedPriceOffer {
  const numericPrice =
    deal.numericPrice !== null && Number.isFinite(deal.numericPrice) && deal.numericPrice > 0
      ? Math.round(deal.numericPrice * 100) / 100
      : null;
  const originalNumericPrice = parseNumeric(deal.originalPriceText);

  let discountPercent: number | null = null;
  let savingsAmount: number | null = null;
  if (
    numericPrice !== null &&
    originalNumericPrice !== null &&
    originalNumericPrice > numericPrice
  ) {
    discountPercent = Math.round(((originalNumericPrice - numericPrice) / originalNumericPrice) * 100);
    savingsAmount = Math.round((originalNumericPrice - numericPrice) * 100) / 100;
  }

  const budgetDifference =
    numericPrice !== null && Number.isFinite(targetBudget) && targetBudget > 0
      ? Math.round((numericPrice - targetBudget) * 100) / 100
      : null;
  const withinBudget = budgetDifference !== null ? budgetDifference <= 0 : null;

  const safeUrl = isValidSafeUrl(deal.productUrl) ? deal.productUrl : null;
  const safeImg = isValidSafeUrl(deal.imageUrl) ? deal.imageUrl : null;

  // Never mark a listing verified without both a confirmed numeric price and a valid link
  let verificationStatus: UnifiedVerificationStatus = deal.verificationStatus;
  if (verificationStatus === 'verified' && (numericPrice === null || !safeUrl)) {
    verificationStatus = numericPrice !== null ? 'estimated' : 'unverified';
  }

  return {
    name: deal.name,
    priceText: deal.priceText,
    numericPrice,
    originalPriceText: deal.originalPriceText,
    originalNumericPrice,
    storeName: deal.storeName,
    productUrl: safeUrl,
    imageUrl: safeImg,
    availability: deal.availability,
    verificationStatus,
    budgetDifference,
    withinBudget,
    discountPercent,
    savingsAmount,
    checkedAt: deal.lastCheckedAt,
    notes: deal.notes,
  };
}

/**
 * Official Facebook search/catalog connector hook.
 * Only executes when an official Meta/Facebook Commerce access token is configured.
 * Never scrapes or fabricates results.
 */
function hasOfficialFacebookConnector(): boolean {
  return Boolean(process.env.FACEBOOK_ACCESS_TOKEN?.trim() && process.env.FACEBOOK_CATALOG_ID?.trim());
}

/**
 * Unified backend product discovery, price comparison, quality verification,
 * budget matching, and discount calculation service.
 * Keeps all external source selection completely hidden from the frontend.
 */
export async function runUnifiedPriceLookup(params: {
  productName: string;
  targetBudget: number;
  minQuality: number;
  countryCode: string;
  countryName: string;
  currencyCode: string;
}): Promise<UnifiedLookupResult> {
  const checkedAt = new Date().toISOString();
  const collected: UnifiedPriceOffer[] = [];
  let hadAnyLiveAttempt = false;

  // 1. Retailer & marketplace structured feed (when enabled)
  if (isProductFeedConfigured()) {
    hadAnyLiveAttempt = true;
    try {
      const feed = await searchStructuredProducts({
        query: `${params.productName} ${params.minQuality >= 8 ? 'premium' : ''}`.trim(),
        countryCode: params.countryCode.toUpperCase().slice(0, 2),
        currencyCode: params.currencyCode.toUpperCase().slice(0, 3),
        budget: params.targetBudget,
      });
      for (const p of feed.products.slice(0, 8)) {
        collected.push(
          enrichOffer(
            {
              name: p.name,
              priceText: p.currentPrice,
              numericPrice: p.numericPrice,
              originalPriceText: p.originalPriceText,
              storeName: p.retailer,
              sourceWebsite: p.retailer,
              productUrl: p.retailerUrl,
              imageUrl: p.imageUrl,
              availability: null,
              verificationStatus: p.numericPrice !== null && p.retailerUrl ? 'verified' : 'estimated',
              lastCheckedAt: p.lastVerifiedAt || checkedAt,
              notes: p.qualityInfo,
            },
            params.targetBudget
          )
        );
      }
    } catch (err) {
      console.error('[unifiedTracker] feed check failed:', err instanceof Error ? err.message : 'unknown');
    }
  }

  // 2. Google Search discovery (only if structured feed yielded fewer than 3 matches)
  if (collected.length < 3) {
    try {
      const webRes = await discoverOnlineDeals({
        productName: params.productName,
        maxBudget: params.targetBudget,
        minQuality: params.minQuality,
        currencyCode: params.currencyCode,
        countryName: params.countryName,
        countryCode: params.countryCode,
      });
      if (webRes.configured) hadAnyLiveAttempt = true;
      if (webRes.status === 'ok' && webRes.deals.length > 0) {
        for (const d of webRes.deals) {
          collected.push(enrichOffer(d, params.targetBudget));
        }
      }
    } catch (err) {
      console.error('[unifiedTracker] search check failed:', err instanceof Error ? err.message : 'unknown');
    }
  }

  // 3. Official Facebook Catalog connector (skipped cleanly when not configured)
  if (hasOfficialFacebookConnector()) {
    // Official catalog queries belong here once Meta Graph credentials are provisioned
    console.info('[unifiedTracker] official catalog connector enabled but awaiting catalog mapping');
  }

  // Deduplicate offers across sources
  const seen = new Set<string>();
  const uniqueOffers: UnifiedPriceOffer[] = [];
  for (const offer of collected) {
    const key = normalizeOfferKey(offer.name, offer.storeName, offer.productUrl);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueOffers.push(offer);
  }

  // Rank: verified first, then within budget, then lowest verified numeric price
  uniqueOffers.sort((a, b) => {
    const vRank = { verified: 0, estimated: 1, unverified: 2 };
    if (vRank[a.verificationStatus] !== vRank[b.verificationStatus]) {
      return vRank[a.verificationStatus] - vRank[b.verificationStatus];
    }
    const aPrice = a.numericPrice ?? Number.MAX_SAFE_INTEGER;
    const bPrice = b.numericPrice ?? Number.MAX_SAFE_INTEGER;
    return aPrice - bPrice;
  });

  if (uniqueOffers.length === 0) {
    return {
      status: hadAnyLiveAttempt ? 'unavailable' : 'empty',
      message:
        'Live price checks are unavailable right now. Your product can still be saved and updated anytime.',
      bestOffer: null,
      offers: [],
      checkedAt,
    };
  }

  const bestOffer = uniqueOffers[0];
  const verifiedCount = uniqueOffers.filter((o) => o.verificationStatus === 'verified').length;

  return {
    status: 'ok',
    message:
      verifiedCount > 0
        ? `Found ${verifiedCount} verified price${verifiedCount === 1 ? '' : 's'} to compare.`
        : `Found ${uniqueOffers.length} matching listing${uniqueOffers.length === 1 ? '' : 's'}. Confirm final price on the store page.`,
    bestOffer,
    offers: uniqueOffers.slice(0, 6),
    checkedAt,
  };
}
