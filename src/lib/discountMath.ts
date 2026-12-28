export type PriceVerificationStatus = 'verified' | 'estimated' | 'unverified';

export interface TrackedDiscount {
  id: string;
  userId: string;
  name: string;
  category: string;
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
  qualityScore: number; // 1 to 10
  storeName: string;
  storeUrl: string;
  location: string;
  currencyCode?: string;
  imageUrl?: string;
  lastUpdated: string; // ISO string
}

export interface TrackedDiscountInput {
  name: string;
  category: string;
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
  qualityScore: number;
  storeName?: string;
  storeUrl?: string;
  location?: string;
  currencyCode?: string;
  imageUrl?: string;
}

export interface DiscountMetrics {
  discountPercent: number | null;
  savingsAmount: number | null;
  targetMet: boolean;
  targetStatus: 'TARGET MET' | 'PRICE ABOVE TARGET';
}

export interface OnlineDeal {
  name: string;
  priceText: string;
  numericPrice: number | null;
  originalPriceText: string | null;
  storeName: string;
  sourceWebsite: string;
  productUrl: string | null;
  imageUrl: string | null;
  availability: string | null;
  verificationStatus: PriceVerificationStatus;
  lastCheckedAt: string;
  notes: string;
}

export interface NearbyStore {
  name: string;
  address: string;
  distanceKm: number | null;
  rating: number | null;
  reviewCount: number | null;
  openNow: boolean | null;
  directionsUrl: string;
  websiteUrl: string | null;
  phoneNumber: string | null;
}

export interface DealVerdictResult {
  configured: boolean;
  verdict: 'BUY NOW' | 'WAIT FOR A BETTER DEAL' | 'INSUFFICIENT DATA' | null;
  explanation: string;
  checkedAt?: string;
}

export const DISCOUNT_CATEGORIES = [
  'Electronics',
  'Mobile Phones',
  'Laptops & Computers',
  'Audio & Headphones',
  'Home Appliances',
  'Clothing',
  'Footwear',
  'Groceries',
  'Beauty & Personal Care',
  'Sports & Fitness',
  'Books & Media',
  'Furniture & Home',
  'Accessories',
  'Other',
] as const;

export const QUALITY_SCORE_OPTIONS = [
  { value: 1, label: '1 — Basic' },
  { value: 3, label: '3 — Economy' },
  { value: 5, label: '5 — Standard' },
  { value: 6, label: '6 — Good' },
  { value: 7, label: '7 — Very Good' },
  { value: 8, label: '8 — High Quality' },
  { value: 9, label: '9 — Premium' },
  { value: 10, label: '10 — Flagship' },
] as const;

/**
 * Strictly parses a required numeric input using Number().
 * Returns null if blank, NaN, infinite, or negative.
 */
export function parseRequiredNumber(
  raw: string | number | null | undefined,
  options: { allowZero?: boolean; min?: number; max?: number } = {}
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const value = Number(typeof raw === 'string' ? raw.trim() : raw);
  if (!Number.isFinite(value)) return null;
  if (options.allowZero ? value < 0 : value <= 0) return null;
  if (options.min !== undefined && value < options.min) return null;
  if (options.max !== undefined && value > options.max) return null;
  return Math.round(value * 100) / 100;
}

/**
 * Parses an optional numeric input. Returns undefined when blank (never converts blank to 0).
 * Returns null when non-blank but invalid.
 */
export function parseOptionalNumber(
  raw: string | number | null | undefined,
  options: { min?: number; max?: number } = {}
): number | undefined | null {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'string' && raw.trim() === '') return undefined;
  const value = Number(typeof raw === 'string' ? raw.trim() : raw);
  if (!Number.isFinite(value)) return null;
  if (options.min !== undefined && value < options.min) return null;
  if (options.max !== undefined && value > options.max) return null;
  return Math.round(value * 100) / 100;
}

/**
 * Smart Discount Calculator:
 * Discount % = Math.round(((originalPrice - currentPrice) / originalPrice) * 100) when originalPrice > 0.
 * Savings = originalPrice - currentPrice.
 * Status = TARGET MET when currentPrice <= targetBudget, else PRICE ABOVE TARGET.
 */
export function calculateDiscountMetrics(params: {
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
}): DiscountMetrics {
  const original = Number(params.originalPrice);
  const current = Number(params.currentPrice);
  const target = Number(params.targetBudget);

  const validOrig = Number.isFinite(original) && original > 0;
  const validCurr = Number.isFinite(current) && current >= 0;
  const validTarget = Number.isFinite(target) && target >= 0;

  let discountPercent: number | null = null;
  let savingsAmount: number | null = null;

  if (validOrig && validCurr) {
    discountPercent = Math.round(((original - current) / original) * 100);
    savingsAmount = Math.round((original - current) * 100) / 100;
  }

  const targetMet = validCurr && validTarget ? current <= target : false;
  return {
    discountPercent,
    savingsAmount,
    targetMet,
    targetStatus: targetMet ? 'TARGET MET' : 'PRICE ABOVE TARGET',
  };
}

/**
 * Restricts dynamic links/images strictly to http:// and https:// URLs.
 */
export function sanitizeHttpUrl(raw: string | null | undefined): string {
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

export function formatFriendlyDate(iso: string | null | undefined): string {
  if (!iso) return 'Recently updated';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently updated';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function mapValidationMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'Something went wrong. Please try again.';
  }
  const msg = error.message;
  const lower = msg.toLowerCase();
  if (lower.includes('quota exceeded') || lower.includes('resource_exhausted')) {
    return 'Daily service limit reached. Please try again later.';
  }
  if (lower.includes('permission-denied') || lower.includes('permission_denied') || lower.includes('unauthenticated')) {
    return 'Please sign in again to save or view your tracked items.';
  }
  if (lower.includes('failed-precondition') || lower.includes('requires an index')) {
    return 'Loading your items took a fallback path. Please refresh in a moment.';
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Connection issue detected. Please check your internet and try again.';
  }
  // Never expose raw Firestore/API/stack traces to users
  if (
    msg.includes('Firestore') ||
    msg.includes('authInfo') ||
    msg.includes('operationType') ||
    msg.includes('{"error"') ||
    msg.trim().startsWith('{')
  ) {
    return 'Unable to complete that request right now. Please make sure you are signed in and try again.';
  }
  return msg;
}
