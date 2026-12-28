import { apiRequest } from '../lib/api';
import type { PriceVerificationStatus } from '../lib/discountMath';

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
  verificationStatus: PriceVerificationStatus;
  budgetDifference: number | null;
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

export async function findBestPrice(params: {
  productName: string;
  targetBudget: number;
  minQuality: number;
  countryCode: string;
  countryName: string;
  currencyCode: string;
}): Promise<UnifiedLookupResult> {
  try {
    return await apiRequest<UnifiedLookupResult>('/api/discounts/find-best-price', {
      method: 'POST',
      body: JSON.stringify({
        productName: params.productName.trim(),
        targetBudget: Number(params.targetBudget),
        minQuality: Number(params.minQuality),
        countryCode: params.countryCode,
        countryName: params.countryName,
        currencyCode: params.currencyCode,
      }),
    });
  } catch {
    return {
      status: 'unavailable',
      message: 'Live price checks are unavailable right now. Your product can still be saved and updated anytime.',
      bestOffer: null,
      offers: [],
      checkedAt: new Date().toISOString(),
    };
  }
}
