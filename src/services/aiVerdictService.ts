import { apiRequest } from '../lib/api';
import type { DealVerdictResult } from '../lib/discountMath';

export async function requestDealVerdict(params: {
  name: string;
  category: string;
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
  qualityScore: number;
  currencyCode: string;
  storeName?: string;
  notes?: string;
}): Promise<DealVerdictResult> {
  try {
    return await apiRequest<DealVerdictResult>('/api/discounts/verdict', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    return {
      configured: true,
      verdict: 'INSUFFICIENT DATA',
      explanation: 'Recommendation unavailable right now. Review the discount and target budget above.',
    };
  }
}
