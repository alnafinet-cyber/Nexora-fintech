import {
  ESSENTIALS_CATALOG,
  SAMPLE_HOUSEHOLD_LIST_SPEC,
  type EssentialCategoryId,
  type EssentialProduct,
} from '../data/essentialsCatalog.ts';
import { roundMoney } from './money.ts';

export type HouseholdProfile = 'solo' | 'couple' | 'family';
export type RecommendationPriority = 'value' | 'quality' | 'balanced' | 'budget';

export interface ShoppingListItem {
  id: string;
  productId?: string;
  name: string;
  category: EssentialCategoryId | 'custom';
  unitShort: string;
  quantity: number;
  unitPrice: number;
  checked: boolean;
  isCustomPrice?: boolean;
  qualityRating?: number;
  valueRating?: number;
}

export interface ShoppingListTotals {
  itemCount: number;
  checkedCount: number;
  estimatedTotal: number;
  checkedTotal: number;
  remainingTotal: number;
  budget: number | null;
  budgetDelta: number | null; // positive = remaining under budget, negative = over budget
  budgetUsagePct: number;
  budgetStatus: 'none' | 'under' | 'near' | 'over';
  byCategory: Array<{
    category: EssentialCategoryId | 'custom';
    total: number;
    sharePct: number;
  }>;
}

export interface ProductRecommendation {
  product: EssentialProduct;
  unitPrice: number;
  suggestedQty: number;
  estimatedCost: number;
  score: number;
  badge: string;
  reason: string;
  qualityWarning?: string;
  withinBudget: boolean;
}

/**
 * Broad realistic FX fallback multipliers relative to USD for everyday essentials
 * when a product has no direct local market price override.
 */
const USD_TO_CURRENCY_RATE: Record<string, number> = {
  USD: 1,
  BDT: 58, // PPP-adjusted everyday staple estimate (override table handles exact local staples)
  INR: 42,
  PKR: 135,
  GBP: 0.82,
  EUR: 0.92,
  CAD: 1.32,
  AUD: 1.48,
  SGD: 1.3,
  MYR: 3.1,
  AED: 3.67,
  SAR: 3.75,
  JPY: 138,
  KRW: 1180,
  TRY: 28,
  IDR: 9500,
  PHP: 38,
  THB: 26,
};

const ZERO_DECIMAL_CURRENCIES = new Set(['BDT', 'INR', 'PKR', 'JPY', 'KRW', 'IDR', 'VND']);

export function getCurrencyDecimals(currencyCode: string): number {
  return ZERO_DECIMAL_CURRENCIES.has((currencyCode || 'USD').toUpperCase()) ? 0 : 2;
}

export function getEstimatedUnitPrice(
  product: Pick<EssentialProduct, 'usdUnitPrice' | 'localPrices'>,
  currencyCode: string
): number {
  const code = (currencyCode || 'USD').toUpperCase();
  const decimals = getCurrencyDecimals(code);

  const override = product.localPrices?.[code];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return roundMoney(override, decimals);
  }

  const rate = USD_TO_CURRENCY_RATE[code] ?? 1;
  return roundMoney(product.usdUnitPrice * rate, decimals);
}

export function getValueLabel(valueRating: number, qualityRating: number): string {
  if (valueRating >= 4.8 && qualityRating >= 4.4) return 'Best Value';
  if (valueRating >= 4.5) return 'Strong Value';
  if (qualityRating >= 4.7 && valueRating < 4.3) return 'Premium Quality';
  if (qualityRating < 3.6) return 'Budget Basic';
  return 'Balanced Pick';
}

export function computeShoppingListTotals(
  items: ShoppingListItem[],
  budgetInput: number | null
): ShoppingListTotals {
  let estimatedTotal = 0;
  let checkedTotal = 0;
  let checkedCount = 0;
  const catMap = new Map<EssentialCategoryId | 'custom', number>();

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    const lineTotal = roundMoney(qty * price, 2);
    estimatedTotal = roundMoney(estimatedTotal + lineTotal, 2);
    if (item.checked) {
      checkedTotal = roundMoney(checkedTotal + lineTotal, 2);
      checkedCount += 1;
    }
    catMap.set(item.category, roundMoney((catMap.get(item.category) || 0) + lineTotal, 2));
  }

  const remainingTotal = roundMoney(Math.max(0, estimatedTotal - checkedTotal), 2);
  const budget =
    typeof budgetInput === 'number' && Number.isFinite(budgetInput) && budgetInput > 0
      ? roundMoney(budgetInput, 2)
      : null;

  let budgetDelta: number | null = null;
  let budgetUsagePct = 0;
  let budgetStatus: ShoppingListTotals['budgetStatus'] = 'none';

  if (budget !== null) {
    budgetDelta = roundMoney(budget - estimatedTotal, 2);
    budgetUsagePct = Math.min(100, Math.round((estimatedTotal / budget) * 100));
    if (estimatedTotal > budget) {
      budgetStatus = 'over';
    } else if (estimatedTotal >= budget * 0.85) {
      budgetStatus = 'near';
    } else {
      budgetStatus = 'under';
    }
  }

  const byCategory = Array.from(catMap.entries())
    .map(([category, total]) => ({
      category,
      total,
      sharePct: estimatedTotal > 0 ? Math.round((total / estimatedTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    itemCount: items.length,
    checkedCount,
    estimatedTotal,
    checkedTotal,
    remainingTotal,
    budget,
    budgetDelta,
    budgetUsagePct,
    budgetStatus,
    byCategory,
  };
}

export function createSampleHouseholdList(currencyCode: string): ShoppingListItem[] {
  const byId = new Map(ESSENTIALS_CATALOG.map((p) => [p.id, p]));
  const items: ShoppingListItem[] = [];

  for (const spec of SAMPLE_HOUSEHOLD_LIST_SPEC) {
    const prod = byId.get(spec.productId);
    if (!prod) continue;
    items.push({
      id: `item_${prod.id}`,
      productId: prod.id,
      name: prod.name,
      category: prod.category,
      unitShort: prod.unitShort,
      quantity: spec.quantity,
      unitPrice: getEstimatedUnitPrice(prod, currencyCode),
      checked: false,
      qualityRating: prod.qualityRating,
      valueRating: prod.valueRating,
    });
  }

  return items;
}

function getSuggestedQtyForHousehold(
  product: EssentialProduct,
  household: HouseholdProfile
): number {
  const multiplier = household === 'solo' ? 0.5 : household === 'family' ? 1.4 : 1;
  if (product.unitShort === 'pcs') {
    const raw = Math.round((product.defaultQty * multiplier) / 6) * 6;
    return Math.max(6, raw);
  }
  if (product.unitShort === 'pack' || product.unitShort === 'bottle' || product.unitShort === 'tube') {
    return household === 'family' ? Math.max(1, Math.min(2, product.defaultQty)) : 1;
  }
  const scaled = product.defaultQty * multiplier;
  const snapped = Math.round(scaled / product.qtyStep) * product.qtyStep;
  return Math.max(product.qtyStep, roundMoney(snapped, 1));
}

/**
 * Recommends everyday products prioritizing quality & value-for-money over blindly
 * picking the cheapest low-quality alternative.
 */
export function recommendEssentials(params: {
  catalog?: EssentialProduct[];
  currencyCode: string;
  budget: number | null;
  household: HouseholdProfile;
  priority: RecommendationPriority;
  category?: EssentialCategoryId | 'all';
}): {
  recommendations: ProductRecommendation[];
  starterBundleTotal: number;
} {
  const source = params.catalog ?? ESSENTIALS_CATALOG;
  const filtered =
    params.category && params.category !== 'all'
      ? source.filter((p) => p.category === params.category)
      : source;

  const weights =
    params.priority === 'quality'
      ? { quality: 0.6, value: 0.3, fit: 0.1 }
      : params.priority === 'budget'
      ? { quality: 0.32, value: 0.58, fit: 0.1 }
      : params.priority === 'balanced'
      ? { quality: 0.45, value: 0.45, fit: 0.1 }
      : { quality: 0.38, value: 0.52, fit: 0.1 }; // 'value' default

  const scored: ProductRecommendation[] = filtered.map((product) => {
    const unitPrice = getEstimatedUnitPrice(product, params.currencyCode);
    const suggestedQty = getSuggestedQtyForHousehold(product, params.household);
    const estimatedCost = roundMoney(unitPrice * suggestedQty, 2);

    const qualityNorm = product.qualityRating / 5;
    const valueNorm = product.valueRating / 5;
    const fitNorm = product.householdFit.includes(params.household) ? 1 : 0.7;

    // Deliberately penalize very low-quality items so we don't blindly recommend the cheapest pick
    const lowQualityPenalty = product.qualityRating < 3.6 ? 0.18 : 0;

    let score =
      qualityNorm * weights.quality +
      valueNorm * weights.value +
      fitNorm * weights.fit -
      lowQualityPenalty;

    const withinBudget = params.budget === null || estimatedCost <= params.budget;
    if (params.budget !== null && !withinBudget) {
      score -= 0.15;
    }

    const finalScore = Math.max(0, Math.min(99, Math.round(score * 100)));
    const badge = getValueLabel(product.valueRating, product.qualityRating);

    const reason =
      product.valueRating >= 4.7 && product.qualityRating >= 4.4
        ? `Strong ${product.qualityRating.toFixed(1)}/5 quality paired with ${product.valueRating.toFixed(1)}/5 value — beats cheaper alternatives on real long-term use.`
        : product.qualityRating >= 4.7
        ? `Higher-grade ${product.qualityRating.toFixed(1)}/5 quality option ideal when consistency and durability matter most.`
        : product.qualityRating < 3.6
        ? `Lowest upfront cost, though quality (${product.qualityRating.toFixed(1)}/5) trails balanced options.`
        : `Well-rounded fit for ${params.household === 'solo' ? 'individual' : params.household} needs with ${product.valueRating.toFixed(1)}/5 value.`;

    const qualityWarning =
      product.qualityRating < 3.6
        ? 'Spending slightly more on the balanced option usually saves waste and lasts longer.'
        : undefined;

    return {
      product,
      unitPrice,
      suggestedQty,
      estimatedCost,
      score: finalScore,
      badge,
      reason,
      qualityWarning,
      withinBudget,
    };
  });

  scored.sort((a, b) => b.score - a.score || b.product.valueRating - a.product.valueRating);

  // Pick a practical starter bundle: top item per category that fits inside the budget
  const seenCats = new Set<EssentialCategoryId>();
  let running = 0;
  for (const rec of scored) {
    if (seenCats.has(rec.product.category)) continue;
    if (rec.product.qualityRating < 3.6 && scored.some((alt) => alt.product.category === rec.product.category && alt.product.qualityRating >= 4.0)) {
      continue;
    }
    if (params.budget === null || running + rec.estimatedCost <= params.budget) {
      seenCats.add(rec.product.category);
      running = roundMoney(running + rec.estimatedCost, 2);
    }
  }

  return {
    recommendations: scored,
    starterBundleTotal: running,
  };
}

export interface PersistedEssentialsState {
  items: ShoppingListItem[];
  budget: number | null;
}

export function getEssentialsStorageKey(userId: string | undefined, currencyCode: string): string {
  return `nexora_essentials_list_v1_${userId || 'guest'}_${(currencyCode || 'USD').toUpperCase()}`;
}

export function loadShoppingListState(
  userId: string | undefined,
  currencyCode: string
): PersistedEssentialsState {
  if (typeof window === 'undefined') return { items: [], budget: null };
  try {
    const raw = window.localStorage.getItem(getEssentialsStorageKey(userId, currencyCode));
    if (!raw) return { items: [], budget: null };
    const parsed = JSON.parse(raw) as Partial<PersistedEssentialsState>;
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (i): i is ShoppingListItem =>
            Boolean(i && typeof i.id === 'string' && typeof i.name === 'string' && Number.isFinite(i.quantity))
        )
      : [];
    const budget =
      typeof parsed.budget === 'number' && Number.isFinite(parsed.budget) && parsed.budget > 0
        ? parsed.budget
        : null;
    return { items, budget };
  } catch {
    return { items: [], budget: null };
  }
}

export function saveShoppingListState(
  userId: string | undefined,
  currencyCode: string,
  state: PersistedEssentialsState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getEssentialsStorageKey(userId, currencyCode),
      JSON.stringify(state)
    );
  } catch {
    // ignore storage errors
  }
}
