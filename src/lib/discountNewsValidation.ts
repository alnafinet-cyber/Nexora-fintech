import type { DiscountNewsCategory, DiscountNewsItem } from '../types';

export const DISCOUNT_NEWS_COLLECTION = 'discount_news';

export const DISCOUNT_NEWS_LIMITS = {
  titleMax: 200,
  summaryMax: 400,
  impactTagMax: 48,
  sourceNameMax: 80,
  sourceUrlMax: 1000,
  pageSize: 18,
  maxFetch: 40,
  maxImportBatch: 10,
} as const;

export const VALID_NEWS_CATEGORIES: readonly DiscountNewsCategory[] = [
  'ecommerce',
  'market',
  'grocery',
] as const;

export const CATEGORY_META: Record<
  DiscountNewsCategory,
  { label: string; shortLabel: string; description: string }
> = {
  ecommerce: {
    label: 'E-Commerce Discounts',
    shortLabel: 'E-Commerce',
    description: 'Verified platform-wide sales and category price drops online.',
  },
  market: {
    label: 'Market Offers',
    shortLabel: 'Market Offers',
    description: 'Discounts from local markets, department stores, and retail chains.',
  },
  grocery: {
    label: 'Grocery & Daily Essentials',
    shortLabel: 'Grocery & Essentials',
    description: 'Country-specific price changes and promotions on everyday items.',
  },
};

export interface DiscountNewsDraft {
  id?: string;
  title: string;
  summary: string;
  category: DiscountNewsCategory;
  country: string;
  impactTag: string;
  sourceName?: string;
  sourceUrl: string;
}

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  BANGLADESH: 'BD',
  UNITEDSTATES: 'US',
  UNITEDSTATESOFAMERICA: 'US',
  USA: 'US',
  UNITEDKINGDOM: 'GB',
  UK: 'GB',
  GREATBRITAIN: 'GB',
  INDIA: 'IN',
  CANADA: 'CA',
  AUSTRALIA: 'AU',
  GERMANY: 'DE',
  UNITEDARABEMIRATES: 'AE',
  UAE: 'AE',
  PAKISTAN: 'PK',
  SINGAPORE: 'SG',
  MALAYSIA: 'MY',
  JAPAN: 'JP',
  FRANCE: 'FR',
  ITALY: 'IT',
  SPAIN: 'ES',
  WORLDWIDE: 'GLOBAL',
  GLOBAL: 'GLOBAL',
  ALL: 'GLOBAL',
};

export function isValidNewsCategory(value: unknown): value is DiscountNewsCategory {
  return value === 'ecommerce' || value === 'market' || value === 'grocery';
}

export function isValidFirestoreDocId(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const id = raw.trim();
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function sanitizeNewsSourceUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > DISCOUNT_NEWS_LIMITS.sourceUrlMax) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString().slice(0, DISCOUNT_NEWS_LIMITS.sourceUrlMax);
  } catch {
    return null;
  }
}

export function normalizeCountryCode(raw: string | undefined | null): string {
  const cleaned = (raw || 'GLOBAL')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (!cleaned) return 'GLOBAL';
  if (COUNTRY_NAME_TO_CODE[cleaned]) {
    return COUNTRY_NAME_TO_CODE[cleaned];
  }
  if (cleaned.length >= 2 && cleaned.length <= 6) return cleaned;
  return 'GLOBAL';
}

export function validateDiscountNewsDraft(
  draft: DiscountNewsDraft
): { valid: true; normalized: DiscountNewsDraft } | { valid: false; error: string } {
  const title = draft.title.trim().slice(0, DISCOUNT_NEWS_LIMITS.titleMax);
  if (!title) {
    return { valid: false, error: 'Enter a clear, factual news headline.' };
  }

  const summary = draft.summary.trim().slice(0, DISCOUNT_NEWS_LIMITS.summaryMax);
  if (!summary) {
    return { valid: false, error: 'Enter a short summary of the discount or price change.' };
  }

  if (!isValidNewsCategory(draft.category)) {
    return { valid: false, error: 'Select one of the three update categories.' };
  }

  const country = normalizeCountryCode(draft.country);
  if (!/^[A-Z]{2,6}$/.test(country)) {
    return { valid: false, error: 'Use a valid region code (for example US, GB, BD, IN, or GLOBAL).' };
  }

  const impactTag = draft.impactTag.trim().slice(0, DISCOUNT_NEWS_LIMITS.impactTagMax);
  if (!impactTag) {
    return { valid: false, error: 'Add a short impact tag such as "-20% Electronics" or "Price Drop".' };
  }

  const sourceUrl = sanitizeNewsSourceUrl(draft.sourceUrl);
  if (!sourceUrl) {
    return { valid: false, error: 'Provide a valid http:// or https:// source URL.' };
  }

  const sourceName =
    typeof draft.sourceName === 'string'
      ? draft.sourceName.trim().slice(0, DISCOUNT_NEWS_LIMITS.sourceNameMax)
      : '';

  const safeId =
    typeof draft.id === 'string' && isValidFirestoreDocId(draft.id)
      ? draft.id.trim()
      : undefined;

  return {
    valid: true,
    normalized: {
      ...(safeId ? { id: safeId } : {}),
      title,
      summary,
      category: draft.category,
      country,
      impactTag,
      ...(sourceName ? { sourceName } : {}),
      sourceUrl,
    },
  };
}

export function parseDiscountNewsJsonImport(
  rawJson: string
): { valid: true; items: DiscountNewsDraft[] } | { valid: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { valid: false, error: 'Paste a JSON array of discount news updates.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { valid: false, error: 'Invalid JSON syntax. Check commas, quotes, and brackets.' };
  }

  const rawArray = Array.isArray(parsed) ? parsed : [parsed];
  if (rawArray.length === 0) {
    return { valid: false, error: 'The JSON array is empty.' };
  }
  if (rawArray.length > DISCOUNT_NEWS_LIMITS.maxImportBatch) {
    return {
      valid: false,
      error: `Import up to ${DISCOUNT_NEWS_LIMITS.maxImportBatch} items at a time.`,
    };
  }

  const normalized: DiscountNewsDraft[] = [];
  for (let i = 0; i < rawArray.length; i += 1) {
    const entry = rawArray[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') {
      return { valid: false, error: `Item #${i + 1} must be a JSON object.` };
    }
    const checked = validateDiscountNewsDraft({
      id: typeof entry.id === 'string' ? entry.id : undefined,
      title: typeof entry.title === 'string' ? entry.title : '',
      summary: typeof entry.summary === 'string' ? entry.summary : '',
      category: (typeof entry.category === 'string' ? entry.category.trim().toLowerCase() : '') as DiscountNewsCategory,
      country: typeof entry.country === 'string' ? entry.country : 'GLOBAL',
      impactTag: typeof entry.impactTag === 'string' ? entry.impactTag : '',
      sourceName: typeof entry.sourceName === 'string' ? entry.sourceName : undefined,
      sourceUrl: typeof entry.sourceUrl === 'string' ? entry.sourceUrl : '',
    });
    if (!checked.valid) {
      return { valid: false, error: `Item #${i + 1}: ${checked.error}` };
    }
    normalized.push(checked.normalized);
  }

  return { valid: true, items: normalized };
}

export function isAuthorizedNewsAdmin(
  user: { id?: string; email?: string | null; emailVerified?: boolean } | null | undefined,
  isFirebaseUser: boolean
): boolean {
  if (!isFirebaseUser || !user?.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === 'abha6535@gmail.com';
}

export function formatNewsPublishedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recent';
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins >= 0 && diffMins < 1) return 'Just now';
  if (diffMins >= 1 && diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}h ago`;
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function matchesCountryFilter(itemCountry: string, filterCountry: string): boolean {
  const target = (filterCountry || 'ALL').trim().toUpperCase();
  if (target === 'ALL') return true;
  const code = normalizeCountryCode(itemCountry);
  return code === normalizeCountryCode(target) || code === 'GLOBAL';
}

export function getSourceDomainLabel(url: string): string {
  const safe = sanitizeNewsSourceUrl(url);
  if (!safe) return 'Source';
  try {
    return new URL(safe).hostname.replace(/^www\./, '');
  } catch {
    return 'Source';
  }
}

const OFF_TOPIC_NEWS_PATTERN =
  /\b(hack|hacking|cyber|cyberattack|server flaw|data breach|malware|ransomware|phishing|election|parliament|senate|congress|white house|president|minister|trump|biden|iran|ukraine|gaza|israel|middle east|war|conflict|summit|conference|forum|keynote|symposium|expo|award|awards|ceo|cfo|cto|executive|appointed|resigns|lawsuit|sued|court|verdict|judge|arrest|arrested|murder|killed|kidnap|kidnapping|robbery|crime|police|shooting|bomb|missile|troops|football|cricket|soccer|nba|nfl|match|tournament|olympics|movie|film|actor|actress|celebrity|album|concert|fashion week|wedding|horoscope|recipe|weather forecast|earthquake|cyclone|flood|farm bill|ethanol|draws a crowd|grand opening|ribbon cutting|funding round|series [a-d]|venture capital|ipo filing|merger|acquisition|stock split|share buyback|crude oil|wti|brent|natural gas|lng prices|fertilizer|shares advance|stock has more|stock to buy|upside potential|investors should watch|earnings call|property prices|commercial property|home prices|housing market|banned the sale|dogs and cats|closes after \d+ years|fed's favored|central bank)\b/i;

const DISCOUNT_OR_PRICE_SIGNAL_PATTERN =
  /\b(discount|discounts|discounted|sale|sales|flash sale|clearance|promo|promotion|promotions|promotional|coupon|coupons|voucher|vouchers|cashback|rebate|rollback|markdown|price drop|price cut|price cuts|price hike|price rise|price surge|price fall|price watch|price update|price index|price list|prices|pricing|cost of living|cheaper|affordable|retail price|wholesale price|market price|market rate|daily price|weekly price|grocery price|food price|vegetable price|rice price|egg price|oil price|onion price|meat price|fish price|sugar price|flour price|fuel price|per kg|per lb|per litre|per liter|\/kg|\/lb|bundle|flat off|%\s*off|-\d+%|up to \d+%)\b|[$£€₹৳]\s*\d|\btk\s*\d|\btaka\b|\bbdt\s*\d|\busd\s*\d|\binr\s*\d|\bgbp\s*\d/i;

/**
 * Returns true strictly for real discount/offer news and real market/commodity price updates.
 * Rejects unrelated corporate PR, summits, cybersecurity, politics, crime, and event stories.
 */
export function isPriceOrDiscountNewsItem(
  item: Pick<DiscountNewsItem, 'title' | 'summary' | 'impactTag'>
): boolean {
  const title = (item.title || '').trim();
  const hay = `${title} ${item.summary || ''} ${item.impactTag || ''}`;
  if (!title) return false;
  if (OFF_TOPIC_NEWS_PATTERN.test(title)) return false;
  return DISCOUNT_OR_PRICE_SIGNAL_PATTERN.test(hay);
}

export function inferNewsHasDiscount(
  rawFlag: boolean | undefined,
  title: string,
  summary: string,
  impactTag: string
): boolean {
  if (typeof rawFlag === 'boolean') return rawFlag;
  const hay = `${title} ${summary} ${impactTag}`.toLowerCase();
  return /\b(discount|discounts|discounted|sale|sales|flash sale|clearance|promo|promotion|promotions|promotional|price drop|price cut|price cuts|cuts price|cut prices|slashed|off\b|\-\d+%|\d+%\s*off|markdown|coupon|voucher|cashback|rebate|deal|deals|rollback|cheaper|offer|offers|bundle)\b/.test(
    hay
  );
}

export function mergeDiscountNewsStreams(
  firestoreItems: DiscountNewsItem[],
  liveItems: DiscountNewsItem[]
): DiscountNewsItem[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const merged: DiscountNewsItem[] = [];

  const pushUnique = (item: DiscountNewsItem, defaultSource: 'firestore' | 'live_web') => {
    const urlKey = (item.sourceUrl || '').trim().toLowerCase();
    const titleKey = (item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
    if (!titleKey) return;
    if (seenTitles.has(titleKey) || (urlKey && seenUrls.has(urlKey))) return;
    seenTitles.add(titleKey);
    if (urlKey) seenUrls.add(urlKey);
    merged.push({
      ...item,
      country: normalizeCountryCode(item.country),
      source: item.source || defaultSource,
      hasDiscount: inferNewsHasDiscount(item.hasDiscount, item.title, item.summary, item.impactTag),
    });
  };

  // Admin-curated Firestore items take priority
  for (const item of firestoreItems) pushUnique(item, 'firestore');
  for (const item of liveItems) pushUnique(item, 'live_web');

  return merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}
