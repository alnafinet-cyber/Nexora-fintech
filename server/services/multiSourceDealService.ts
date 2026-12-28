import { TTLCache } from '../cache.ts';
import { isValidSafeUrl } from '../store.ts';

export type QualityLevel = 'Standard' | 'High Quality' | 'Premium';

export interface OriginalDealListing {
  id: string;
  title: string;
  originalPrice: number;
  originalListPrice?: number | null;
  priceDisplay: string;
  currencyCode: string;
  shopName: string;
  productUrl: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  qualityLevel: QualityLevel;
  rating: number | null;
  reviewCount: number | null;
  source: 'serper_shopping' | 'serper_places' | 'serpapi_shopping' | 'web_product_search';
}

export interface DirectDealSearchInput {
  product: string;
  budget?: number | null;
  qualityLevel: QualityLevel;
  countryCode: string;
  currencyCode: string;
}

export interface DirectDealSearchOutput {
  items: OriginalDealListing[];
  liveConfigured: boolean;
  providersUsed: string[];
  searchedAt: string;
}

const serverDirectCache = new TTLCache<DirectDealSearchOutput>(200);
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 9000;

const BLOCKED_IMAGE_HOSTS = [
  'pinterest.',
  'pinimg.com',
  'instagram.',
  'facebook.',
  'fbcdn.net',
  'tiktok.',
  'youtube.',
  'ytimg.com',
  'shutterstock.',
  'istockphoto.',
  'gettyimages.',
  'alamy.',
  'dreamstime.',
  'vecteezy.',
  'freepik.',
  'pngtree.',
  '123rf.',
  'depositphotos.',
  'stock.adobe.',
  'clipart',
  'wallpaper',
  'wikimedia.org',
  'wikipedia.org',
];

const KNOWN_SHOP_NAMES: Record<string, string> = {
  'amazon.com': 'Amazon',
  'amazon.co.uk': 'Amazon UK',
  'amazon.in': 'Amazon India',
  'amazon.ca': 'Amazon Canada',
  'walmart.com': 'Walmart',
  'target.com': 'Target',
  'bestbuy.com': 'Best Buy',
  'ebay.com': 'eBay',
  'aliexpress.com': 'AliExpress',
  'daraz.com.bd': 'Daraz',
  'daraz.pk': 'Daraz',
  'daraz.com.np': 'Daraz',
  'flipkart.com': 'Flipkart',
  'nike.com': 'Nike',
  'adidas.com': 'Adidas',
  'apple.com': 'Apple',
  'samsung.com': 'Samsung',
  'sony.com': 'Sony',
  'croma.com': 'Croma',
  'newegg.com': 'Newegg',
  'costco.com': 'Costco',
  'kohls.com': "Kohl's",
  'macys.com': "Macy's",
  'nordstrom.com': 'Nordstrom',
  'sephora.com': 'Sephora',
  'ikea.com': 'IKEA',
  'wayfair.com': 'Wayfair',
  'etsy.com': 'Etsy',
  'homedepot.com': 'Home Depot',
  'lowes.com': "Lowe's",
  'bhphotovideo.com': 'B&H Photo',
  'adorama.com': 'Adorama',
  'zappos.com': 'Zappos',
  'rei.com': 'REI',
  'uniqlo.com': 'Uniqlo',
  'zara.com': 'Zara',
  'hm.com': 'H&M',
  'puma.com': 'Puma',
  'underarmour.com': 'Under Armour',
  'asics.com': 'ASICS',
  'newbalance.com': 'New Balance',
  'hp.com': 'HP',
  'dell.com': 'Dell',
  'lenovo.com': 'Lenovo',
  'logitech.com': 'Logitech',
  'anker.com': 'Anker',
  'soundcore.com': 'Soundcore',
  'jbl.com': 'JBL',
  'bose.com': 'Bose',
  'sennheiser.com': 'Sennheiser',
  'startech.com.bd': 'Star Tech',
  'ryans.com': 'Ryans',
  'pickaboo.com': 'Pickaboo',
  'chaldal.com': 'Chaldal',
  'myntra.com': 'Myntra',
  'ajio.com': 'AJIO',
  'nykaa.com': 'Nykaa',
  'reliance': 'Reliance Digital',
};

const PREFERRED_SHOP_PATTERNS = [
  'amazon.',
  'walmart.',
  'target.',
  'bestbuy.',
  'ebay.',
  'daraz.',
  'flipkart.',
  'nike.',
  'adidas.',
  'apple.',
  'samsung.',
  'sony.',
  'croma.',
  'newegg.',
  'costco.',
  'kohls.',
  'macys.',
  'nordstrom.',
  'sephora.',
  'ikea.',
  'wayfair.',
  'etsy.',
  'homedepot.',
  'lowes.',
  'bhphotovideo.',
  'adorama.',
  'zappos.',
  'rei.',
  'uniqlo.',
  'puma.',
  'asics.',
  'newbalance.',
  'dell.',
  'lenovo.',
  'hp.',
  'logitech.',
  'anker.',
  'jbl.',
  'bose.',
  'startech.',
  'ryans.',
  'pickaboo.',
  'myntra.',
  '/ip/',
  '/dp/',
  '/product',
  '/p/',
  '/shop/',
  '/store/',
  '/buy/',
];

function normalizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const out = parsed.toString();
    return out.length <= 1000 && isValidSafeUrl(out) ? out : '';
  } catch {
    return '';
  }
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseNumericPrice(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw !== 'string') return null;
  const match = raw.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null;
}

function makeStableId(prefix: string, title: string, shop: string, url: string): string {
  const seed = `${prefix}:${title.toLowerCase().slice(0, 60)}:${shop.toLowerCase()}:${url.slice(0, 60)}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `${prefix}_${Math.abs(hash).toString(36)}`;
}

function deriveShopName(urlStr: string): string {
  try {
    const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    if (KNOWN_SHOP_NAMES[host]) return KNOWN_SHOP_NAMES[host];
    for (const [key, label] of Object.entries(KNOWN_SHOP_NAMES)) {
      if (host.endsWith(`.${key}`) || host.includes(key)) return label;
    }
    const base = host.split('.')[0] || 'Online Store';
    return base
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .slice(0, 48);
  } catch {
    return 'Online Store';
  }
}

function inferQualityFromRating(
  rating: number | null,
  requested: QualityLevel
): QualityLevel {
  if (rating === null) return requested;
  if (rating >= 4.7) return 'Premium';
  if (rating >= 4.3) return 'High Quality';
  return 'Standard';
}

function matchesQualityTier(itemRating: number | null, qualityLevel: QualityLevel): boolean {
  if (itemRating === null) return true;
  if (qualityLevel === 'Premium') return itemRating >= 4.4;
  if (qualityLevel === 'High Quality') return itemRating >= 4.0;
  return true;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function getMultiSourceProviderStatus() {
  const serperConfigured = Boolean(process.env.SERPER_API_KEY?.trim());
  const serpApiConfigured = Boolean(process.env.SERPAPI_KEY?.trim());
  return {
    serperConfigured,
    serpApiConfigured,
    anyConfigured: serperConfigured || serpApiConfigured,
  };
}

async function querySerperShopping(input: DirectDealSearchInput): Promise<OriginalDealListing[]> {
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) return [];

  const qualityHint =
    input.qualityLevel === 'Premium'
      ? 'premium top rated'
      : input.qualityLevel === 'High Quality'
      ? 'high quality'
      : '';
  const budgetSuffix =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget > 0
      ? ` under ${input.budget} ${input.currencyCode}`
      : '';
  const q = `${input.product} ${qualityHint}${budgetSuffix}`
    .replace(/\s+/g, ' ')
    .trim();

  const res = await fetchWithTimeout('https://google.serper.dev/shopping', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q,
      gl: input.countryCode.toLowerCase().slice(0, 2) || 'us',
      num: 16,
    }),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    shopping?: Array<{
      title?: string;
      source?: string;
      link?: string;
      price?: string;
      imageUrl?: string;
      rating?: number;
      ratingCount?: number;
    }>;
  };
  if (!Array.isArray(data.shopping)) return [];

  return data.shopping
    .map((item): OriginalDealListing | null => {
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : '';
      const productUrl = normalizeHttpUrl(item.link);
      const imageUrl = normalizeHttpUrl(item.imageUrl);
      const originalPrice = parseNumericPrice(item.price);
      if (!title || !productUrl || originalPrice === null) return null;
      if (
        typeof input.budget === 'number' &&
        Number.isFinite(input.budget) &&
        input.budget > 0 &&
        originalPrice > input.budget
      ) {
        return null;
      }

      const rating =
        typeof item.rating === 'number' && Number.isFinite(item.rating)
          ? Math.min(5, Math.max(0, Math.round(item.rating * 10) / 10))
          : null;
      if (!matchesQualityTier(rating, input.qualityLevel)) return null;

      const reviewCount =
        typeof item.ratingCount === 'number' && Number.isFinite(item.ratingCount)
          ? Math.max(0, Math.round(item.ratingCount))
          : null;
      const shopName =
        typeof item.source === 'string' && item.source.trim()
          ? item.source.trim().slice(0, 120)
          : deriveShopName(productUrl);
      const priceDisplay =
        typeof item.price === 'string' && item.price.trim()
          ? item.price.trim().slice(0, 48)
          : `${input.currencyCode} ${originalPrice.toFixed(2)}`;

      return {
        id: makeStableId('sp', title, shopName, productUrl),
        title,
        originalPrice,
        priceDisplay,
        currencyCode: input.currencyCode,
        shopName,
        productUrl,
        imageUrl,
        qualityLevel: inferQualityFromRating(rating, input.qualityLevel),
        rating,
        reviewCount,
        source: 'serper_shopping',
      };
    })
    .filter((item): item is OriginalDealListing => item !== null)
    .slice(0, 12);
}

async function querySerpApiShopping(input: DirectDealSearchInput): Promise<OriginalDealListing[]> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) return [];

  const qualityHint =
    input.qualityLevel === 'Premium'
      ? 'premium'
      : input.qualityLevel === 'High Quality'
      ? 'high quality'
      : '';

  const budgetSuffix =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget > 0
      ? ` under ${input.budget}`
      : '';
  const params = new URLSearchParams({
    engine: 'google_shopping',
    q: `${input.product} ${qualityHint}${budgetSuffix}`.replace(/\s+/g, ' ').trim(),
    gl: input.countryCode.toLowerCase().slice(0, 2) || 'us',
    hl: 'en',
    api_key: apiKey,
    num: '16',
  });

  const res = await fetchWithTimeout(`https://serpapi.com/search.json?${params.toString()}`, {
    method: 'GET',
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    shopping_results?: Array<{
      title?: string;
      source?: string;
      product_link?: string;
      link?: string;
      price?: string;
      extracted_price?: number;
      thumbnail?: string;
      rating?: number;
      reviews?: number;
    }>;
  };
  if (!Array.isArray(data.shopping_results)) return [];

  return data.shopping_results
    .map((item): OriginalDealListing | null => {
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : '';
      const productUrl = normalizeHttpUrl(item.product_link) || normalizeHttpUrl(item.link);
      const imageUrl = normalizeHttpUrl(item.thumbnail);
      const originalPrice = parseNumericPrice(item.extracted_price ?? item.price);
      if (!title || !productUrl || originalPrice === null) return null;
      if (
        typeof input.budget === 'number' &&
        Number.isFinite(input.budget) &&
        input.budget > 0 &&
        originalPrice > input.budget
      ) {
        return null;
      }

      const rating =
        typeof item.rating === 'number' && Number.isFinite(item.rating)
          ? Math.min(5, Math.max(0, Math.round(item.rating * 10) / 10))
          : null;
      if (!matchesQualityTier(rating, input.qualityLevel)) return null;

      const reviewCount =
        typeof item.reviews === 'number' && Number.isFinite(item.reviews)
          ? Math.max(0, Math.round(item.reviews))
          : null;
      const shopName =
        typeof item.source === 'string' && item.source.trim()
          ? item.source.trim().slice(0, 120)
          : deriveShopName(productUrl);
      const priceDisplay =
        typeof item.price === 'string' && item.price.trim()
          ? item.price.trim().slice(0, 48)
          : `${input.currencyCode} ${originalPrice.toFixed(2)}`;

      return {
        id: makeStableId('sa', title, shopName, productUrl),
        title,
        originalPrice,
        priceDisplay,
        currencyCode: input.currencyCode,
        shopName,
        productUrl,
        imageUrl,
        qualityLevel: inferQualityFromRating(rating, input.qualityLevel),
        rating,
        reviewCount,
        source: 'serpapi_shopping',
      };
    })
    .filter((item): item is OriginalDealListing => item !== null)
    .slice(0, 12);
}

/**
 * Live web product photo & store-page discovery used when Shopping API keys are unset.
 * Returns real, unique product images matching the user's search query alongside
 * the original store page URL and shop name — without fabricating prices or discounts.
 */
async function queryLiveWebProductListings(
  input: DirectDealSearchInput
): Promise<OriginalDealListing[]> {
  const qualityHint =
    input.qualityLevel === 'Premium'
      ? 'premium'
      : input.qualityLevel === 'Standard'
      ? 'buy'
      : '';
  const cc = /^[A-Z]{2}$/i.test(input.countryCode) ? input.countryCode.toUpperCase() : 'US';
  const queryText = `${input.product} ${qualityHint} product`.replace(/\s+/g, ' ').trim();
  const searchUrl =
    `https://www.bing.com/images/search?q=${encodeURIComponent(queryText)}` +
    `&form=HDRSC2&first=1&setlang=en-US&cc=${encodeURIComponent(cc)}&safeSearch=Strict`;

  let html = '';
  try {
    const res = await fetchWithTimeout(
      searchUrl,
      {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      },
      6500
    );
    if (!res.ok) return [];
    html = await res.text();
  } catch {
    return [];
  }

  const rawEntries = [...html.matchAll(/m="(\{&quot;[^"]+\})"/g)];
  const scored: Array<{ score: number; item: OriginalDealListing }> = [];
  const seenImages = new Set<string>();
  const seenTitles = new Set<string>();

  for (const match of rawEntries) {
    let parsed: { t?: string; purl?: string; murl?: string; turl?: string };
    try {
      parsed = JSON.parse(decodeHtmlEntities(match[1]));
    } catch {
      continue;
    }

    const title = typeof parsed.t === 'string' ? parsed.t.replace(/\s+/g, ' ').trim().slice(0, 180) : '';
    const productUrl = normalizeHttpUrl(parsed.purl);
    const imageUrl = normalizeHttpUrl(parsed.murl);
    const fallbackImageUrl = normalizeHttpUrl(parsed.turl);

    if (!title || !productUrl || (!imageUrl && !fallbackImageUrl)) continue;

    const lowerImg = (imageUrl || fallbackImageUrl).toLowerCase();
    const lowerPage = productUrl.toLowerCase();
    if (BLOCKED_IMAGE_HOSTS.some((b) => lowerImg.includes(b) || lowerPage.includes(b))) {
      continue;
    }

    // Deduplicate identical images or nearly-identical titles
    const imgKey = (imageUrl || fallbackImageUrl).split('?')[0].toLowerCase();
    const titleKey = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 42);
    if (seenImages.has(imgKey) || seenTitles.has(titleKey)) continue;
    seenImages.add(imgKey);
    seenTitles.add(titleKey);

    const isPreferredShop = PREFERRED_SHOP_PATTERNS.some((p) => lowerPage.includes(p));
    const hasCleanExt = /\.(jpe?g|png|webp)(\?|$)/i.test(imageUrl);
    const score = (isPreferredShop ? 10 : 0) + (hasCleanExt ? 3 : 0) + (imageUrl ? 2 : 0);

    const shopName = deriveShopName(productUrl);
    scored.push({
      score,
      item: {
        id: makeStableId('wp', title, shopName, productUrl),
        title,
        originalPrice: 0,
        priceDisplay: 'See price',
        currencyCode: input.currencyCode,
        shopName,
        productUrl,
        imageUrl: imageUrl || fallbackImageUrl,
        fallbackImageUrl: fallbackImageUrl && fallbackImageUrl !== imageUrl ? fallbackImageUrl : undefined,
        qualityLevel: input.qualityLevel,
        rating: null,
        reviewCount: null,
        source: 'web_product_search',
      },
    });
  }

  // Spread diversity across shops while keeping preferred retailers first
  scored.sort((a, b) => b.score - a.score);
  const perShopCount = new Map<string, number>();
  const diverse: OriginalDealListing[] = [];
  const overflow: OriginalDealListing[] = [];

  for (const entry of scored) {
    const count = perShopCount.get(entry.item.shopName) || 0;
    if (count < 3) {
      perShopCount.set(entry.item.shopName, count + 1);
      diverse.push(entry.item);
    } else {
      overflow.push(entry.item);
    }
    if (diverse.length >= 12) break;
  }

  return [...diverse, ...overflow].slice(0, 12);
}

export async function searchMultiSourceDeals(input: DirectDealSearchInput): Promise<DirectDealSearchOutput> {
  const status = getMultiSourceProviderStatus();
  const searchedAt = new Date().toISOString();

  const budgetKey =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget > 0
      ? String(Math.round(input.budget))
      : 'any';
  const cacheKey = `direct:${input.countryCode}:${input.currencyCode}:${input.qualityLevel}:${budgetKey}:${input.product.toLowerCase()}`;
  const cached = serverDirectCache.get(cacheKey);
  if (cached) return cached;

  const providersUsed: string[] = [];
  let items: OriginalDealListing[] = [];

  if (status.anyConfigured) {
    const tasks: Array<{ name: string; promise: Promise<OriginalDealListing[]> }> = [];
    if (status.serperConfigured) {
      tasks.push({ name: 'serper_shopping', promise: querySerperShopping(input) });
    } else if (status.serpApiConfigured) {
      tasks.push({ name: 'serpapi_shopping', promise: querySerpApiShopping(input) });
    }

    const settled = await Promise.allSettled(tasks.map((t) => t.promise));
    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled' && result.value.length > 0) {
        providersUsed.push(tasks[idx].name);
        items.push(...result.value);
      }
    });
  }

  // Fallback to real live product photo discovery whenever Shopping APIs are unset or returned no items
  if (items.length === 0) {
    const webItems = await queryLiveWebProductListings(input);
    if (webItems.length > 0) {
      providersUsed.push('web_product_search');
      items = webItems;
    }
  }

  const output: DirectDealSearchOutput = {
    items,
    liveConfigured: status.anyConfigured || providersUsed.length > 0,
    providersUsed,
    searchedAt,
  };

  if (items.length > 0) {
    serverDirectCache.set(cacheKey, output, SIX_HOURS_MS);
  }
  return output;
}
