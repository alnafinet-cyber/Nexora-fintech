export type NewsCategory = 'All' | 'Finance' | 'Crypto' | 'Forex' | 'Global Markets';

export type ArticleCategory = Exclude<NewsCategory, 'All'>;

export type MarketNewsScope = 'global' | 'country' | 'prices';

export type PriceNewsTag = 'Grocery' | 'Medicine' | 'Clothes';

export const NEWS_CATEGORIES: readonly NewsCategory[] = [
  'All',
  'Finance',
  'Crypto',
  'Forex',
  'Global Markets',
] as const;

export interface MarketNewsItem {
  id: string;
  scope?: MarketNewsScope;
  countryCode?: string;
  category: ArticleCategory;
  priceTag?: PriceNewsTag;
  title: string;
  source: string;
  sourceDomain?: string;
  publishedAt: string; // ISO 8601 timestamp
  summary: string;
  body: string[];
  keyTakeaways?: string[];
  readTimeMinutes?: number;
  imageUrl?: string | null;
  /** Verified external original article URL supplied by the live news backend. */
  url?: string;
  isOfficialPublisher?: boolean;
  isSample?: boolean;
}

export interface FetchMarketNewsParams {
  scope?: MarketNewsScope;
  countryCode?: string;
  query?: string;
  category?: NewsCategory;
  priceTag?: 'All' | PriceNewsTag;
  refresh?: boolean;
  signal?: AbortSignal;
}

export interface FetchMarketNewsResult {
  items: MarketNewsItem[];
  scope: MarketNewsScope;
  countryCode: string;
  countryName: string;
  sourceMode: 'live';
  updatedAt: string;
  fromCache?: boolean;
  error?: string;
}

const LIVE_NEWS_ENDPOINT = '/api/market/news';

export function sanitizeNewsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatRelativeTime(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return isoDate;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function normalizeScope(raw: unknown, fallback: MarketNewsScope): MarketNewsScope {
  if (raw === 'country' || raw === 'global' || raw === 'prices') return raw;
  return fallback;
}

function normalizePriceTag(raw: unknown): PriceNewsTag | undefined {
  if (raw === 'Grocery' || raw === 'Medicine' || raw === 'Clothes') return raw;
  return undefined;
}

function normalizeLiveArticle(raw: Record<string, unknown>, fallbackScope: MarketNewsScope): MarketNewsItem | null {
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const url = sanitizeNewsUrl(raw.url);
  if (!title || !url) return null;

  const rawCat = typeof raw.category === 'string' ? raw.category : 'Global Markets';
  const validCategories: ArticleCategory[] = ['Finance', 'Crypto', 'Forex', 'Global Markets'];
  const category: ArticleCategory = validCategories.includes(rawCat as ArticleCategory)
    ? (rawCat as ArticleCategory)
    : 'Global Markets';

  const summary =
    typeof raw.summary === 'string' && raw.summary.trim()
      ? raw.summary.trim()
      : 'Open the original article for full market coverage.';

  const imageUrl = sanitizeNewsUrl(raw.imageUrl);
  const scope = normalizeScope(raw.scope, fallbackScope);
  const priceTag = normalizePriceTag(raw.priceTag);
  const source = typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : 'Market News';
  let derivedDomain = '';
  try {
    derivedDomain = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    derivedDomain = '';
  }
  const sourceDomain =
    typeof raw.sourceDomain === 'string' && raw.sourceDomain.trim()
      ? raw.sourceDomain.trim().toLowerCase()
      : derivedDomain;
  const isOfficialPublisher =
    typeof raw.isOfficialPublisher === 'boolean'
      ? raw.isOfficialPublisher
      : Boolean(sourceDomain) && !sourceDomain.endsWith('news.google.com');
  const publishedAt =
    typeof raw.publishedAt === 'string' && !Number.isNaN(Date.parse(raw.publishedAt))
      ? raw.publishedAt
      : new Date().toISOString();

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : `${scope}_${url.slice(-20)}`,
    scope,
    countryCode: typeof raw.countryCode === 'string' ? raw.countryCode.toUpperCase() : undefined,
    category,
    priceTag,
    title,
    source,
    sourceDomain,
    publishedAt,
    summary,
    body: [summary],
    imageUrl,
    url,
    isOfficialPublisher,
    isSample: false,
  };
}

/**
 * Fetches live original market news for Global markets, the user's country, or consumer price news.
 */
export async function fetchMarketNews(
  params: FetchMarketNewsParams = {}
): Promise<FetchMarketNewsResult> {
  const scope: MarketNewsScope =
    params.scope === 'country' || params.scope === 'prices' ? params.scope : 'global';
  const countryCode = (params.countryCode || 'US').trim().toUpperCase();
  const query = (params.query || '').trim();
  const category: NewsCategory = params.category || 'All';
  const priceTag = params.priceTag || 'All';

  const search = new URLSearchParams();
  search.set('scope', scope);
  search.set('country', countryCode);
  if (category !== 'All') search.set('category', category);
  if (scope === 'prices' && priceTag !== 'All') search.set('priceTag', priceTag);
  if (query) search.set('q', query);
  if (params.refresh) search.set('refresh', '1');

  const response = await fetch(`${LIVE_NEWS_ENDPOINT}?${search.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: params.signal,
  });

  if (!response.ok) {
    throw new Error(`Live news service unavailable (${response.status})`);
  }

  const payload = (await response.json()) as {
    items?: Array<Record<string, unknown>>;
    scope?: MarketNewsScope;
    countryCode?: string;
    countryName?: string;
    fetchedAt?: string;
    fromCache?: boolean;
    error?: string;
  };

  const normalized = Array.isArray(payload?.items)
    ? payload.items
        .map((entry) => normalizeLiveArticle(entry, scope))
        .filter((entry): entry is MarketNewsItem => Boolean(entry))
    : [];

  return {
    items: normalized,
    scope: normalizeScope(payload?.scope, scope),
    countryCode: payload?.countryCode || (scope === 'global' ? 'GLOBAL' : countryCode),
    countryName: payload?.countryName || (scope === 'global' ? 'Global' : countryCode),
    sourceMode: 'live',
    updatedAt: payload?.fetchedAt || new Date().toISOString(),
    fromCache: Boolean(payload?.fromCache),
    error: payload?.error,
  };
}
