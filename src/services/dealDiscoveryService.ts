import { apiRequest } from '../lib/api';
import type { OnlineDeal } from '../lib/discountMath';

export interface OnlineDealsResponse {
  configured: boolean;
  status: 'ok' | 'unavailable' | 'empty';
  message: string;
  deals: OnlineDeal[];
  sources: Array<{ url: string; title: string }>;
  checkedAt: string;
  cached?: boolean;
}

export async function findOnlineDeals(params: {
  productName: string;
  maxBudget: number;
  minQuality: number;
  countryName: string;
  countryCode?: string;
  currencyCode?: string;
}): Promise<OnlineDealsResponse> {
  try {
    return await apiRequest<OnlineDealsResponse>('/api/discounts/discover-deals', {
      method: 'POST',
      body: JSON.stringify({
        productName: params.productName.trim(),
        maxBudget: Number(params.maxBudget),
        minQuality: Number(params.minQuality),
        countryName: params.countryName,
        countryCode: params.countryCode,
        currencyCode: params.currencyCode,
      }),
    });
  } catch {
    return {
      configured: true,
      status: 'unavailable',
      message: "Couldn't refresh deals right now. Showing your saved items.",
      deals: [],
      sources: [],
      checkedAt: new Date().toISOString(),
    };
  }
}
