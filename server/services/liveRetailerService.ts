import { TTLCache } from '../cache.ts';
import { isValidSafeUrl } from '../store.ts';
import {
  extractProductSpecs,
  inferBrandFromText,
  type ParsedSearchIntent,
  type SmartDealCandidate,
} from './smartDiscountEngine.ts';

const retailerCache = new TTLCache<SmartDealCandidate[]>(160);
const pageDetailCache = new TTLCache<LiveProductPageDetails>(200);
const CACHE_TTL_MS = 20 * 60 * 1000;
const DETAIL_CACHE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 7500;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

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

function decodeHtml(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePriceNumber(raw?: string | number | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (!raw) return null;
  const cleaned = String(raw).replace(/,/g, '').replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function makeStableId(prefix: string, seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `${prefix}_${Math.abs(hash).toString(36)}`;
}

function isSafePublicHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchHtml(url: string, acceptLang = 'en-US,en;q=0.9', timeoutMs = FETCH_TIMEOUT_MS): Promise<string> {
  if (!isSafePublicHost(url)) return '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': acceptLang,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live Daraz catalog JSON feed (BD, PK, NP, LK) — returns real prices, original prices,
 * discounts, brands, ratings, reviews, seller names, locations, photos, and full descriptions
 * for literally ANY product category (phones, laptops, shoes, watches, clothes, beauty, home, etc.).
 */
const DARAZ_CONFIG: Record<
  string,
  { domain: string; currencyCode: string; symbol: string; shopLabel: string }
> = {
  BD: { domain: 'www.daraz.com.bd', currencyCode: 'BDT', symbol: '৳', shopLabel: 'Daraz BD' },
  PK: { domain: 'www.daraz.pk', currencyCode: 'PKR', symbol: 'Rs ', shopLabel: 'Daraz PK' },
  NP: { domain: 'www.daraz.com.np', currencyCode: 'NPR', symbol: 'Rs ', shopLabel: 'Daraz NP' },
  LK: { domain: 'www.daraz.lk', currencyCode: 'LKR', symbol: 'Rs ', shopLabel: 'Daraz LK' },
};

async function fetchDarazCatalog(
  countryCode: string,
  intent: ParsedSearchIntent,
  limit = 20
): Promise<SmartDealCandidate[]> {
  const cfg = DARAZ_CONFIG[countryCode];
  if (!cfg) return [];
  const checkedAt = new Date().toISOString();

  const priceParam =
    intent.maxBudget && intent.maxBudget > 0 ? `&price=0-${Math.ceil(intent.maxBudget)}` : '';
  const queryText = (intent.correctedQuery || intent.rawQuery).trim();
  const url = `https://${cfg.domain}/catalog/?ajax=true&q=${encodeURIComponent(queryText)}${priceParam}`;
  const raw = await fetchHtml(url, 'en-US,en;q=0.9', 6500);
  if (!raw) return [];

  let items: Array<Record<string, unknown>> = [];
  try {
    const parsed = JSON.parse(raw) as { mods?: { listItems?: Array<Record<string, unknown>> } };
    if (Array.isArray(parsed?.mods?.listItems)) {
      items = parsed.mods.listItems;
    }
  } catch {
    return [];
  }

  const results: SmartDealCandidate[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const title = typeof item.name === 'string' ? decodeHtml(item.name).slice(0, 190) : '';
    const rawItemUrl = typeof item.itemUrl === 'string' ? item.itemUrl.trim() : '';
    const productUrl = rawItemUrl.startsWith('//') ? `https:${rawItemUrl}` : rawItemUrl;
    if (!title || !productUrl || !isValidSafeUrl(productUrl) || seen.has(productUrl)) continue;
    seen.add(productUrl);

    const currentPrice = parsePriceNumber(item.price as string | number);
    if (currentPrice === null) continue;
    const oldPrice = parsePriceNumber(item.originalPrice as string | number);

    const rawBrand = typeof item.brandName === 'string' ? item.brandName.trim() : '';
    const cleanBrand =
      rawBrand && !/^no\s*brand$|^unbranded$|^generic$/i.test(rawBrand)
        ? rawBrand
        : inferBrandFromText(title);

    const rawImage = typeof item.image === 'string' ? item.image.trim() : '';
    const imageUrl = rawImage.startsWith('//') ? `https:${rawImage}` : rawImage;

    const ratingRaw = Number(item.ratingScore);
    const rating =
      Number.isFinite(ratingRaw) && ratingRaw > 0 && ratingRaw <= 5
        ? Math.round(ratingRaw * 10) / 10
        : null;

    const reviewRaw = Number(item.review);
    const reviewCount =
      Number.isFinite(reviewRaw) && reviewRaw > 0 ? Math.round(reviewRaw) : null;

    const sellerName = typeof item.sellerName === 'string' ? item.sellerName.trim() : '';
    const location = typeof item.location === 'string' ? item.location.trim() : '';
    const inStock = item.inStock !== false;

    const descriptionBullets = Array.isArray(item.description)
      ? item.description
          .map((d) => (typeof d === 'string' ? decodeHtml(d).trim() : ''))
          .filter((d) => d.length >= 4 && d.length <= 220)
          .slice(0, 12)
      : [];

    results.push({
      id: makeStableId(`dz${countryCode.toLowerCase()}`, productUrl),
      title,
      brand: cleanBrand,
      category: intent.detectedCategory,
      currentPrice,
      originalListPrice: oldPrice && oldPrice > currentPrice ? oldPrice : null,
      priceDisplay: `${cfg.symbol}${currentPrice.toLocaleString('en-US', {
        minimumFractionDigits: currentPrice % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })}`,
      currencyCode: cfg.currencyCode,
      shopName: sellerName ? `${sellerName} (${cfg.shopLabel})` : cfg.shopLabel,
      productUrl,
      imageUrl: isValidSafeUrl(imageUrl) ? imageUrl : '',
      qualityLevel: intent.qualityHint,
      rating,
      reviewCount,
      availability: inStock ? 'In Stock' : 'Out of Stock',
      deliveryNote: location ? `Ships from ${location}` : null,
      sellerLocation: location || null,
      verificationStatus: 'verified',
      lastVerifiedAt: checkedAt,
      sourceKind: 'structured',
      specBullets: descriptionBullets.slice(0, 5),
      descriptionBullets,
      specs: extractProductSpecs(title, descriptionBullets),
    });

    if (results.length >= limit) break;
  }

  return results;
}

/**
 * Live Star Tech Bangladesh retail feed (exact BDT price, list price, full hardware specs bullets, photo & URL).
 */
async function fetchStarTechBD(intent: ParsedSearchIntent, limit = 16): Promise<SmartDealCandidate[]> {
  const checkedAt = new Date().toISOString();
  const hasBrand = intent.detectedBrands.length > 0;
  const urls: string[] = [];

  if (intent.detectedCategory === 'smartphone') {
    if (hasBrand) {
      urls.push(`https://www.startech.com.bd/product/search?search=${encodeURIComponent(intent.correctedQuery)}`);
    } else {
      urls.push('https://www.startech.com.bd/mobile-phone?limit=48');
      urls.push('https://www.startech.com.bd/product/search?search=samsung+galaxy+a');
      urls.push('https://www.startech.com.bd/product/search?search=redmi+phone');
    }
  } else if (intent.detectedCategory === 'laptop') {
    urls.push(
      hasBrand
        ? `https://www.startech.com.bd/product/search?search=${encodeURIComponent(intent.correctedQuery)}`
        : 'https://www.startech.com.bd/laptop-notebook/laptop?limit=36'
    );
  } else if (intent.detectedCategory === 'tablet') {
    urls.push('https://www.startech.com.bd/tablet-pc?limit=36');
  } else {
    urls.push(`https://www.startech.com.bd/product/search?search=${encodeURIComponent(intent.correctedQuery)}`);
  }

  const pages = await Promise.all(urls.map((u) => fetchHtml(u, 'en-GB,en;q=0.9')));
  const results: SmartDealCandidate[] = [];
  const seen = new Set<string>();

  for (const html of pages) {
    if (!html) continue;
    const chunks = html.split(/<div class="p-item[\s">]/).slice(1);
    for (const chunk of chunks) {
      const linkMatch = chunk.match(/class="p-item-name">[\s\S]*?<a href="([^"]+)">([\s\S]*?)<\/a>/i);
      if (!linkMatch) continue;
      const productUrl = linkMatch[1].trim();
      const title = decodeHtml(linkMatch[2]).slice(0, 180);
      if (!title || !isValidSafeUrl(productUrl) || seen.has(productUrl)) continue;
      seen.add(productUrl);

      const priceNewRaw =
        chunk.match(/class="price-new">([^<]+)</i)?.[1] ||
        chunk.match(/class="p-item-price">[\s\S]{0,140}?<span>([^<]+)</i)?.[1] ||
        '';
      const priceOldRaw = chunk.match(/class="price-old">([^<]+)</i)?.[1] || '';

      const currentPrice = parsePriceNumber(priceNewRaw);
      const oldPrice = parsePriceNumber(priceOldRaw);
      if (currentPrice === null) continue;

      const img =
        chunk.match(/class="p-item-img"[\s\S]{0,240}?<img[^>]*src="([^"]+)"/i)?.[1] ||
        chunk.match(/<img[^>]*src="(https:\/\/www\.startech\.com\.bd\/image\/[^"]+)"/i)?.[1] ||
        '';

      const specBullets = [...chunk.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
        .map((m) => decodeHtml(m[1]))
        .filter((s) => s.length >= 4 && s.length <= 160)
        .slice(0, 8);

      results.push({
        id: makeStableId('stbd', productUrl),
        title,
        brand: inferBrandFromText(title),
        category: intent.detectedCategory,
        currentPrice,
        originalListPrice: oldPrice && oldPrice > currentPrice ? oldPrice : null,
        priceDisplay: `৳${currentPrice.toLocaleString('en-US', {
          minimumFractionDigits: currentPrice % 1 === 0 ? 0 : 2,
          maximumFractionDigits: 2,
        })}`,
        currencyCode: 'BDT',
        shopName: 'Star Tech',
        productUrl,
        imageUrl: isValidSafeUrl(img) ? img : '',
        qualityLevel: intent.qualityHint,
        rating: null,
        reviewCount: null,
        availability: 'In Stock',
        deliveryNote: 'Bangladesh nationwide delivery',
        verificationStatus: 'verified',
        lastVerifiedAt: checkedAt,
        sourceKind: 'structured',
        specBullets,
        descriptionBullets: specBullets,
        specs: extractProductSpecs(title, specBullets),
      });
    }
  }

  return results.slice(0, limit * 2);
}

/**
 * Live PriceOye Pakistan retail feed (exact PKR sale price, list price, image & direct URL).
 */
async function fetchPriceOyePK(intent: ParsedSearchIntent, limit = 16): Promise<SmartDealCandidate[]> {
  const checkedAt = new Date().toISOString();
  const q =
    intent.detectedCategory === 'smartphone' && intent.detectedBrands.length === 0
      ? 'samsung'
      : intent.correctedQuery;
  const html = await fetchHtml(`https://priceoye.pk/search?q=${encodeURIComponent(q)}`, 'en-PK,en;q=0.9');
  if (!html) return [];

  const blocks = html.split('class="productBox').slice(1);
  const results: SmartDealCandidate[] = [];
  const seen = new Set<string>();

  for (const b of blocks) {
    const productUrl = b.match(/href="(https:\/\/priceoye\.pk\/[^"]+)"/i)?.[1] || '';
    const titleRaw = b.match(/class="p-title[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || '';
    const title = decodeHtml(titleRaw).slice(0, 180);
    if (!title || !productUrl || !isValidSafeUrl(productUrl) || seen.has(productUrl)) continue;
    seen.add(productUrl);

    const priceRaw = b.match(/class="price-box[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || '';
    const oldRaw = b.match(/price-diff-retail[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '';
    const currentPrice = parsePriceNumber(decodeHtml(priceRaw));
    const oldPrice = parsePriceNumber(decodeHtml(oldRaw));
    if (currentPrice === null) continue;

    const img = b.match(/src="(https:\/\/images\.priceoye\.pk\/[^"]+)"/i)?.[1] || '';
    const ratingRaw = b.match(/class="h6"[^>]*>(\d\.\d)</i)?.[1];
    const rating = ratingRaw ? Number(ratingRaw) : null;

    results.push({
      id: makeStableId('popk', productUrl),
      title,
      brand: inferBrandFromText(title),
      category: intent.detectedCategory,
      currentPrice,
      originalListPrice: oldPrice && oldPrice > currentPrice ? oldPrice : null,
      priceDisplay: `Rs ${currentPrice.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
      currencyCode: 'PKR',
      shopName: 'PriceOye',
      productUrl,
      imageUrl: isValidSafeUrl(img) ? img : '',
      qualityLevel: intent.qualityHint,
      rating: rating && Number.isFinite(rating) ? rating : null,
      reviewCount: null,
      availability: 'In Stock',
      deliveryNote: 'Pakistan express delivery',
      verificationStatus: 'verified',
      lastVerifiedAt: checkedAt,
      sourceKind: 'structured',
      specs: extractProductSpecs(title),
    });
  }

  return results.slice(0, limit * 2);
}

/**
 * Live Amazon US product listing parser.
 */
async function fetchAmazonUS(intent: ParsedSearchIntent, limit = 14): Promise<SmartDealCandidate[]> {
  const checkedAt = new Date().toISOString();
  const queryText =
    intent.detectedCategory === 'smartphone' && !/unlocked|cell|5g/i.test(intent.correctedQuery)
      ? `${intent.correctedQuery} unlocked smartphone`
      : intent.correctedQuery;
  const html = await fetchHtml(
    `https://www.amazon.com/s?k=${encodeURIComponent(queryText)}`,
    'en-US,en;q=0.9'
  );
  if (!html) return [];

  const blocks = html.split('data-component-type="s-search-result"').slice(1);
  const results: SmartDealCandidate[] = [];
  const seen = new Set<string>();

  for (const b of blocks) {
    const asin = b.match(/data-asin="([A-Z0-9]{10})"/i)?.[1];
    if (!asin || seen.has(asin)) continue;
    const rawTitle =
      b.match(/<h2[^>]*aria-label="([^"]+)"/i)?.[1] ||
      b.match(/<h2[^>]*>[\s\S]{0,400}?<span[^>]*>([^<]+)<\/span>/i)?.[1] ||
      '';
    const title = decodeHtml(rawTitle).slice(0, 200);
    if (!title) continue;
    seen.add(asin);

    const img = b.match(/class="s-image"[^>]*src="([^"]+)"/i)?.[1] || '';
    const ratingRaw = b.match(/([0-5]\.\d) out of 5 stars/i)?.[1];
    const reviewsRaw =
      b.match(/aria-label="([0-9,]+) ratings?"/i)?.[1] ||
      b.match(/class="a-size-base s-underline-text">([0-9,]+)<\/span>/i)?.[1];

    const wholeRaw = b.match(/class="a-price-whole">([^<]+)/i)?.[1];
    const fracRaw = b.match(/class="a-price-fraction">([^<]+)/i)?.[1] || '00';
    const currentPrice = wholeRaw
      ? parsePriceNumber(`${wholeRaw.replace(/[^\d]/g, '')}.${fracRaw.replace(/[^\d]/g, '')}`)
      : null;
    const strikeRaw = b.match(/class="a-price a-text-price"[\s\S]{0,160}?class="a-offscreen">([^<]+)/i)?.[1];
    const oldPrice = parsePriceNumber(strikeRaw);

    const productUrl = `https://www.amazon.com/dp/${asin}`;
    const rating = ratingRaw ? Number(ratingRaw) : null;
    const reviewCount = reviewsRaw ? Number(reviewsRaw.replace(/,/g, '')) : null;

    results.push({
      id: makeStableId('amzus', asin),
      title,
      brand: inferBrandFromText(title),
      category: intent.detectedCategory,
      currentPrice,
      originalListPrice: oldPrice && currentPrice && oldPrice > currentPrice ? oldPrice : null,
      priceDisplay:
        currentPrice !== null
          ? `$${currentPrice.toLocaleString('en-US', {
              minimumFractionDigits: currentPrice % 1 === 0 ? 0 : 2,
              maximumFractionDigits: 2,
            })}`
          : 'See price on Amazon',
      currencyCode: 'USD',
      shopName: 'Amazon USA',
      productUrl,
      imageUrl: isValidSafeUrl(img) ? img : '',
      qualityLevel: intent.qualityHint,
      rating: rating && Number.isFinite(rating) ? rating : null,
      reviewCount: reviewCount && Number.isFinite(reviewCount) ? reviewCount : null,
      availability: null,
      deliveryNote: null,
      verificationStatus: currentPrice !== null ? 'verified' : 'unverified',
      lastVerifiedAt: checkedAt,
      sourceKind: currentPrice !== null ? 'structured' : 'web_catalog',
      specs: extractProductSpecs(title),
    });
  }

  return results.slice(0, limit * 2);
}

/**
 * Fetches real live product listings directly from country-appropriate open retail feeds.
 * Combines Star Tech (full electronics specs) + Daraz (ALL product categories with live prices & descriptions).
 */
export async function searchLiveCountryRetailers(params: {
  intent: ParsedSearchIntent;
  countryCode: string;
  refresh?: boolean;
}): Promise<SmartDealCandidate[]> {
  const cc = (params.countryCode || 'US').toUpperCase();
  const budgetKey = params.intent.maxBudget ? Math.ceil(params.intent.maxBudget) : 'any';
  const key = `live-ret:${cc}:${params.intent.detectedCategory || 'any'}:${budgetKey}:${params.intent.correctedQuery.toLowerCase()}`;
  if (!params.refresh) {
    const cached = retailerCache.get(key);
    if (cached) return cached;
  }

  let items: SmartDealCandidate[] = [];
  if (cc === 'BD') {
    const [starTech, daraz] = await Promise.all([
      fetchStarTechBD(params.intent).catch(() => [] as SmartDealCandidate[]),
      fetchDarazCatalog('BD', params.intent, 20).catch(() => [] as SmartDealCandidate[]),
    ]);
    items = [...starTech, ...daraz];
  } else if (cc === 'PK') {
    const [priceOye, daraz] = await Promise.all([
      fetchPriceOyePK(params.intent).catch(() => [] as SmartDealCandidate[]),
      fetchDarazCatalog('PK', params.intent, 20).catch(() => [] as SmartDealCandidate[]),
    ]);
    items = [...priceOye, ...daraz];
  } else if (cc === 'NP' || cc === 'LK') {
    items = await fetchDarazCatalog(cc, params.intent, 20).catch(() => [] as SmartDealCandidate[]);
  } else if (cc === 'US') {
    items = await fetchAmazonUS(params.intent);
  }

  if (items.length > 0) {
    retailerCache.set(key, items, CACHE_TTL_MS);
  }
  return items;
}

/**
 * On-demand live product page detail extractor (JSON-LD @type:Product, Star Tech data-table,
 * microdata itemprop, and OpenGraph price/description meta tags).
 * Never fabricates missing specs or prices; strictly SSRF-guarded and cached 30m.
 */
export async function fetchLiveProductPageDetails(
  productUrl: string
): Promise<LiveProductPageDetails | null> {
  if (!isValidSafeUrl(productUrl) || !isSafePublicHost(productUrl)) return null;
  const cached = pageDetailCache.get(productUrl);
  if (cached) return cached;

  const html = await fetchHtml(productUrl, 'en-US,en;q=0.9', 6000);
  if (!html || html.length < 300) return null;

  const checkedAt = new Date().toISOString();
  let brand: string | null = null;
  let currentPrice: number | null = null;
  let originalListPrice: number | null = null;
  let currencyCode: string | null = null;
  let availability: string | null = null;
  let description: string | null = null;
  let rating: number | null = null;
  let reviewCount: number | null = null;
  let imageUrl: string | null = null;
  const specRows: ProductSpecRow[] = [];
  const seenLabels = new Set<string>();

  const pushSpec = (labelRaw: string, valueRaw: string) => {
    const label = decodeHtml(labelRaw).replace(/[:\s]+$/, '').trim().slice(0, 60);
    const value = decodeHtml(valueRaw).trim().slice(0, 220);
    if (!label || !value || value.length < 1 || label.toLowerCase() === value.toLowerCase()) return;
    const key = label.toLowerCase();
    if (seenLabels.has(key)) return;
    seenLabels.add(key);
    specRows.push({ label, value });
  };

  // 1. Parse JSON-LD @type: Product blocks
  const ldBlocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of ldBlocks) {
    try {
      const parsed = JSON.parse(m[1].trim()) as unknown;
      const nodes = Array.isArray(parsed)
        ? parsed
        : (parsed as { '@graph'?: unknown[] })?.['@graph']
        ? (parsed as { '@graph': unknown[] })['@graph']
        : [parsed];
      for (const node of nodes) {
        const obj = node as Record<string, unknown>;
        const nodeType = String(obj?.['@type'] || '');
        if (!/Product/i.test(nodeType)) continue;
        if (!brand && obj.brand) {
          const bVal = typeof obj.brand === 'string' ? obj.brand : (obj.brand as { name?: string })?.name;
          if (typeof bVal === 'string' && bVal.trim()) brand = bVal.trim().slice(0, 60);
        }
        if (!description && typeof obj.description === 'string') {
          description = decodeHtml(obj.description).slice(0, 480);
        }
        if (!imageUrl && obj.image) {
          const imgVal = Array.isArray(obj.image) ? obj.image[0] : obj.image;
          if (typeof imgVal === 'string' && isValidSafeUrl(imgVal)) imageUrl = imgVal;
        }
        if (obj.offers) {
          const offers = (Array.isArray(obj.offers) ? obj.offers[0] : obj.offers) as Record<string, unknown>;
          if (currentPrice === null) {
            currentPrice = parsePriceNumber((offers?.price ?? offers?.lowPrice) as string | number);
          }
          if (!currencyCode && typeof offers?.priceCurrency === 'string') {
            currencyCode = offers.priceCurrency.toUpperCase().slice(0, 3);
          }
          if (!availability && typeof offers?.availability === 'string') {
            if (/InStock/i.test(offers.availability)) availability = 'In Stock';
            else if (/OutOfStock/i.test(offers.availability)) availability = 'Out of Stock';
            else if (/PreOrder/i.test(offers.availability)) availability = 'Pre-Order';
          }
        }
        if (obj.aggregateRating && rating === null) {
          const ar = obj.aggregateRating as Record<string, unknown>;
          const rv = Number(ar.ratingValue);
          const rc = Number(ar.reviewCount ?? ar.ratingCount);
          if (Number.isFinite(rv) && rv > 0 && rv <= 5) rating = Math.round(rv * 10) / 10;
          if (Number.isFinite(rc) && rc > 0) reviewCount = Math.round(rc);
        }
        if (Array.isArray(obj.additionalProperty)) {
          for (const prop of obj.additionalProperty) {
            const p = prop as { name?: string; value?: string };
            if (p?.name && p?.value) pushSpec(String(p.name), String(p.value));
          }
        }
      }
    } catch {
      // skip invalid JSON-LD
    }
  }

  // 2. Microdata itemprop fallbacks (works cleanly on Star Tech BD!)
  if (currentPrice === null) {
    const pMatch = html.match(/itemprop="price"[^>]*content="([^"]+)"/i);
    if (pMatch) currentPrice = parsePriceNumber(pMatch[1]);
  }
  if (!currencyCode) {
    const cMatch = html.match(/itemprop="priceCurrency"[^>]*content="([^"]+)"/i);
    if (cMatch) currencyCode = cMatch[1].toUpperCase().slice(0, 3);
  }
  if (!brand) {
    const bMatch =
      html.match(/product-brand[^>]*>([^<]+)</i) ||
      html.match(/itemprop="brand"[\s\S]{0,120}?itemprop="name"[^>]*content="([^"]+)"/i);
    if (bMatch) brand = decodeHtml(bMatch[1]).slice(0, 60);
  }
  if (originalListPrice === null) {
    const oldMatch = html.match(/class="price-old"[^>]*>([^<]+)</i);
    const parsedOld = parsePriceNumber(oldMatch?.[1]);
    if (parsedOld && currentPrice && parsedOld > currentPrice) originalListPrice = parsedOld;
  }

  // 3. OpenGraph / Meta tags fallback
  if (currentPrice === null) {
    const ogPrice =
      html.match(/property="(?:product|og):price:amount"[^>]*content="([^"]+)"/i) ||
      html.match(/content="([^"]+)"[^>]*property="(?:product|og):price:amount"/i);
    if (ogPrice) currentPrice = parsePriceNumber(ogPrice[1]);
  }
  if (!currencyCode) {
    const ogCurr =
      html.match(/property="(?:product|og):price:currency"[^>]*content="([^"]+)"/i) ||
      html.match(/content="([^"]+)"[^>]*property="(?:product|og):price:currency"/i);
    if (ogCurr) currencyCode = ogCurr[1].toUpperCase().slice(0, 3);
  }
  if (!description) {
    const metaDesc =
      html.match(/property="og:description"[^>]*content="([^"]+)"/i) ||
      html.match(/name="description"[^>]*content="([^"]+)"/i);
    if (metaDesc) description = decodeHtml(metaDesc[1]).slice(0, 480);
  }
  if (!imageUrl) {
    const ogImg =
      html.match(/property="og:image"[^>]*content="([^"]+)"/i) ||
      html.match(/content="([^"]+)"[^>]*property="og:image"/i);
    if (ogImg && isValidSafeUrl(ogImg[1])) imageUrl = ogImg[1];
  }

  // 4. Star Tech & standard HTML specification table rows (`<td class="name">...</td><td class="value">...</td>`)
  for (const rowMatch of html.matchAll(
    /<td[^>]*class="name"[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*class="value"[^>]*>([\s\S]*?)<\/td>/gi
  )) {
    pushSpec(rowMatch[1], rowMatch[2]);
    if (specRows.length >= 28) break;
  }

  // Generic `<tr><th>Label</th><td>Value</td></tr>` fallback if no Star Tech rows found
  if (specRows.length === 0) {
    for (const rowMatch of html.matchAll(
      /<tr[^>]*>\s*<th[^>]*>([\s\S]{2,80}?)<\/th>\s*<td[^>]*>([\s\S]{1,220}?)<\/td>\s*<\/tr>/gi
    )) {
      pushSpec(rowMatch[1], rowMatch[2]);
      if (specRows.length >= 20) break;
    }
  }

  // Daraz JSON spec bullets if present
  if (specRows.length === 0 && /daraz\./i.test(productUrl)) {
    const keyInfo = html.match(/"specifications"\s*:\s*(\{[^}]{10,2000}\})/i);
    if (keyInfo) {
      try {
        const obj = JSON.parse(keyInfo[1]) as Record<string, string>;
        for (const [k, v] of Object.entries(obj)) {
          if (typeof v === 'string') pushSpec(k, v);
          if (specRows.length >= 16) break;
        }
      } catch {
        // ignore
      }
    }
  }

  const result: LiveProductPageDetails = {
    url: productUrl,
    brand,
    currentPrice,
    originalListPrice,
    currencyCode,
    availability,
    description,
    rating,
    reviewCount,
    specRows,
    imageUrl,
    checkedAt,
  };

  if (result.currentPrice !== null || result.specRows.length > 0 || result.description) {
    pageDetailCache.set(productUrl, result, DETAIL_CACHE_TTL_MS);
  }
  return result;
}
