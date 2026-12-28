import type { GoogleGenAI } from '@google/genai';
import { getCountryShoppingConfig } from '../../src/data/countryRetailers.ts';
import {
  DISCOUNT_NEWS_LIMITS,
  inferNewsHasDiscount,
  isPriceOrDiscountNewsItem,
  isValidNewsCategory,
  normalizeCountryCode,
  sanitizeNewsSourceUrl,
} from '../../src/lib/discountNewsValidation.ts';
import type { DiscountNewsCategory, DiscountNewsItem } from '../../src/types.ts';

interface GroundedCitation {
  url: string;
  title: string;
}

interface RawAiNewsItem {
  title?: string;
  summary?: string;
  category?: string;
  country?: string;
  impactTag?: string;
  hasDiscount?: boolean;
  sourceUrl?: string;
  sourceName?: string;
  publishedAt?: string;
}

export interface LiveDiscountNewsResult {
  items: DiscountNewsItem[];
  countryCode: string;
  countryName: string;
  fetchedAt: string;
  fromCache?: boolean;
  liveConfigured: boolean;
  error?: string;
}

interface RssFeedQuery {
  category: DiscountNewsCategory;
  query: string;
  expectDiscount?: boolean;
}

const RSS_FETCH_TIMEOUT_MS = 6_500;
const GEMINI_FALLBACK_TIMEOUT_MS = 10_000;
const RSS_USER_AGENT =
  'Mozilla/5.0 (compatible; NexoraFinTechNews/1.0; +https://nexorafintech.app)';

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtmlTags(raw: string): string {
  return decodeXmlEntities(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlEntities(match[1]).trim() : '';
}

function getHostnameLabel(url: string, fallbackName?: string): string {
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim().slice(0, 48);
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'News Source';
  }
}

export function inferHasDiscount(
  rawFlag: unknown,
  title: string,
  summary: string,
  impactTag: string
): boolean {
  return inferNewsHasDiscount(
    typeof rawFlag === 'boolean' ? rawFlag : undefined,
    title,
    summary,
    impactTag
  );
}

function deriveTruthfulImpactTag(
  title: string,
  summary: string,
  category: DiscountNewsCategory,
  hasDiscount: boolean
): string {
  const text = `${title} ${summary}`;

  const upToMatch = text.match(/up\s+to\s+(\d{1,2})\s*%\s*off/i);
  if (upToMatch) return `Up to ${upToMatch[1]}% Off`;

  const pctOffMatch = text.match(/(\d{1,2})\s*%\s*(?:off|discount|markdown)/i);
  if (pctOffMatch) return `${pctOffMatch[1]}% Off`;

  const dropPctMatch = text.match(
    /(?:drop|drops|dropped|down|fall|falls|fell|lower|cut|cuts)\s+(?:by\s+)?(?:around\s+)?(\d{1,2})\s*%/i
  );
  if (dropPctMatch) return `Price Drop: -${dropPctMatch[1]}%`;

  const risePctMatch = text.match(
    /(?:rise|rises|rose|up|surge|surges|surged|increase|increases|jump|jumps|hike|hikes)\s+(?:by\s+)?(\d{1,2})\s*%/i
  );
  if (risePctMatch) return `Price Rise: +${risePctMatch[1]}%`;

  // Surface real explicit unit prices when present in the headline/summary (e.g. "Tk 80/kg", "$3.99")
  const explicitPriceMatch = text.match(
    /(?:৳|Tk\.?|BDT|₹|Rs\.?|\$|£|€)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:per|\/)\s*(?:kg|lb|litre|liter|dozen|pack))?/i
  );
  if (explicitPriceMatch) {
    return explicitPriceMatch[0].trim().slice(0, DISCOUNT_NEWS_LIMITS.impactTagMax);
  }

  const lower = text.toLowerCase();
  if (hasDiscount) {
    if (/\b(flash sale|clearance)\b/.test(lower)) return 'Sale Price';
    if (/\b(price drop|price cut|cheaper|rollback|fall)\b/.test(lower)) return 'Price Drop';
    if (/\b(coupon|voucher|cashback)\b/.test(lower)) return 'Promo Offer';
    return 'Discount Price';
  }

  if (/\b(surge|hike|soar|spike|higher|expensive|jump)\b/.test(lower)) return 'Price Hike';
  if (/\b(wholesale)\b/.test(lower)) return 'Wholesale Rate';
  if (category === 'grocery') return 'Market Price';
  return 'Price Update';
}

function buildCleanSummary(
  rawDesc: string,
  cleanTitle: string,
  sourceName: string,
  category: DiscountNewsCategory,
  hasDiscount: boolean
): string {
  const stripped = stripHtmlTags(rawDesc)
    .replace(new RegExp(`\\s*-?\\s*${sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'), '')
    .trim();

  const normTitle = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normDesc = stripped.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (
    stripped.length >= 36 &&
    !normDesc.startsWith(normTitle.slice(0, 32)) &&
    normDesc !== normTitle
  ) {
    return stripped.slice(0, DISCOUNT_NEWS_LIMITS.summaryMax);
  }

  const label =
    category === 'ecommerce'
      ? 'online shopping platform prices and offers'
      : category === 'grocery'
      ? 'daily grocery and kitchen-market prices'
      : 'retail chain and local market prices';

  return hasDiscount
    ? `Discount price alert from ${sourceName} covering ${label}. Open source for exact discounted rates and validity.`
    : `Real market price update from ${sourceName} tracking ${label}. Open source for full price breakdown.`;
}

function normalizePublishedIso(raw: string | undefined, fallbackIso: string): string {
  if (!raw || typeof raw !== 'string') return fallbackIso;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return fallbackIso;
  if (parsed > Date.now() + 1000 * 60 * 60 * 24) return fallbackIso;
  return new Date(parsed).toISOString();
}

function getGoogleNewsLocale(code: string): { gl: string; hl: string; ceid: string } {
  const supported = new Set([
    'US',
    'GB',
    'CA',
    'AU',
    'IN',
    'BD',
    'PK',
    'SG',
    'MY',
    'PH',
    'NZ',
    'IE',
    'ZA',
    'NG',
    'KE',
    'AE',
  ]);
  const gl = supported.has(code) ? code : 'US';
  return { gl, hl: 'en', ceid: `${gl}:en` };
}

/**
 * Strictly discount-price and real market-price queries ONLY.
 * No general corporate news, summits, politics, or unrelated industry stories.
 */
function buildCategoryRssQueries(
  isGlobal: boolean,
  countryName: string,
  countryCode: string
): RssFeedQuery[] {
  const scope = isGlobal ? '' : `${countryName} `;
  const ecomBrands =
    countryCode === 'BD'
      ? '(Daraz OR Chaldal OR Pickaboo OR ecommerce OR "online shopping")'
      : countryCode === 'IN'
      ? '(Amazon OR Flipkart OR Myntra OR ecommerce OR "online shopping")'
      : countryCode === 'GB'
      ? '(Amazon OR Argos OR Currys OR "online retail")'
      : '(Amazon OR Walmart OR Target OR BestBuy OR ecommerce)';

  const retailBrands =
    countryCode === 'BD'
      ? '(Shwapno OR Unimart OR Meena OR Agora OR supermarket OR "local market")'
      : countryCode === 'IN'
      ? '(DMart OR Reliance OR BigBasket OR supermarket OR retail)'
      : '(Walmart OR Aldi OR Costco OR supermarket OR "grocery chain" OR retail)';

  return [
    // E-Commerce: strictly consumer discount sales, % off, coupons, and online shopping prices
    {
      category: 'ecommerce',
      query: `${scope}${ecomBrands} ("discount" OR "flash sale" OR "% off" OR "price drop" OR "price cut" OR "coupon") -stock -shares -earnings when:30d`,
      expectDiscount: true,
    },
    {
      category: 'ecommerce',
      query: `${scope}${ecomBrands} ("on sale" OR "deals" OR "clearance" OR "laptop price" OR "phone price") -stock -shares -earnings when:30d`,
      expectDiscount: true,
    },
    // Market Offers: strictly retail/supermarket discounts and local market prices
    {
      category: 'market',
      query: `${scope}${retailBrands} ("discount" OR "sale" OR "% off" OR "rollback" OR "clearance" OR "bundle offer") -stock -shares -banned -closes when:30d`,
      expectDiscount: true,
    },
    {
      category: 'market',
      query: `${scope}${retailBrands} ("retail price" OR "kitchen market" OR "market price" OR "prices drop" OR "prices rise") -stock -shares -crude -property when:21d`,
      expectDiscount: false,
    },
    // Grocery & Daily Essentials: strictly food/cooking-oil/produce price drops & real prices
    {
      category: 'grocery',
      query: `${scope}(grocery OR vegetable OR rice OR onion OR "cooking oil" OR "edible oil" OR egg OR chicken) ("price drop" OR "discount" OR "cheaper" OR "prices fall" OR "price cut") -crude -wti -gas when:30d`,
      expectDiscount: true,
    },
    {
      category: 'grocery',
      query: `${scope}(grocery OR vegetable OR rice OR onion OR "cooking oil" OR "edible oil" OR egg OR chicken) ("market price" OR "per kg" OR "retail price" OR "price hike" OR "price surge") -crude -wti -gas -iran -trump when:14d`,
      expectDiscount: false,
    },
  ];
}

async function fetchRssQuery(
  feed: RssFeedQuery,
  countryCode: string,
  fetchedAt: string
): Promise<DiscountNewsItem[]> {
  const { gl, hl, ceid } = getGoogleNewsLocale(countryCode);
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(feed.query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RSS_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': RSS_USER_AGENT,
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const matches = xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];

    const out: DiscountNewsItem[] = [];
    for (let i = 0; i < matches.length && out.length < 6; i++) {
      const block = matches[i];
      const rawTitle = extractTagContent(block, 'title');
      const rawLink = extractTagContent(block, 'link');
      const rawSource = extractTagContent(block, 'source');
      const rawDesc = extractTagContent(block, 'description');
      const rawPubDate = extractTagContent(block, 'pubDate');

      const safeUrl = sanitizeNewsSourceUrl(rawLink);
      if (!rawTitle || !safeUrl) continue;

      const sourceName = (rawSource || getHostnameLabel(safeUrl)).trim().slice(0, 48);
      const cleanTitle = rawTitle
        .replace(new RegExp(`\\s+-\\s+${sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'), '')
        .replace(/\s+-\s+[^-]{2,42}$/, (suffix) => (rawSource ? suffix : ''))
        .trim()
        .slice(0, DISCOUNT_NEWS_LIMITS.titleMax);

      if (cleanTitle.length < 14) continue;

      const plainDesc = stripHtmlTags(rawDesc);

      // Strictly reject non-price, non-discount, politics, tech PR, hacks, events, etc.
      if (!isPriceOrDiscountNewsItem({ title: cleanTitle, summary: plainDesc, impactTag: '' })) {
        continue;
      }

      const hasDiscount = inferHasDiscount(undefined, cleanTitle, plainDesc, '');
      const summary = buildCleanSummary(rawDesc, cleanTitle, sourceName, feed.category, hasDiscount);
      const impactTag = deriveTruthfulImpactTag(cleanTitle, summary, feed.category, hasDiscount);
      const titleSlug = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);

      out.push({
        id: `rss_${countryCode.toLowerCase()}_${feed.category}_${hasDiscount ? 'd' : 'p'}_${i}_${titleSlug}`,
        title: cleanTitle,
        summary,
        category: feed.category,
        country: countryCode,
        impactTag,
        hasDiscount,
        sourceUrl: safeUrl,
        sourceName,
        source: 'live_web',
        publishedAt: normalizePublishedIso(rawPubDate, fetchedAt),
      });
    }

    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function deduplicateNews(items: DiscountNewsItem[]): DiscountNewsItem[] {
  const seenTitles = new Set<string>();
  const seenUrls = new Set<string>();
  const result: DiscountNewsItem[] = [];

  for (const item of items) {
    const titleKey = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 56);
    if (!titleKey || seenTitles.has(titleKey) || seenUrls.has(item.sourceUrl)) continue;
    seenTitles.add(titleKey);
    seenUrls.add(item.sourceUrl);
    result.push(item);
  }

  return result;
}

function pickBalancedNews(items: DiscountNewsItem[], maxTotal = 18): DiscountNewsItem[] {
  const categories: DiscountNewsCategory[] = ['ecommerce', 'market', 'grocery'];
  const selected: DiscountNewsItem[] = [];
  const usedIds = new Set<string>();

  for (const cat of categories) {
    const catItems = items
      .filter((i) => i.category === cat)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const discounts = catItems.filter((i) => i.hasDiscount).slice(0, 3);
    const prices = catItems.filter((i) => !i.hasDiscount).slice(0, 3);
    for (const entry of [...discounts, ...prices]) {
      if (!usedIds.has(entry.id) && selected.length < maxTotal) {
        usedIds.add(entry.id);
        selected.push(entry);
      }
    }
  }

  const remaining = items
    .filter((i) => !usedIds.has(i.id))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  for (const entry of remaining) {
    if (selected.length >= maxTotal) break;
    usedIds.add(entry.id);
    selected.push(entry);
  }

  return selected.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

function extractTextAndCitations(interaction: unknown): {
  text: string;
  citations: GroundedCitation[];
} {
  const obj = interaction as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        text?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
        }>;
      }>;
    }>;
  };

  let text = typeof obj?.output_text === 'string' ? obj.output_text : '';
  const citations: GroundedCitation[] = [];
  const seenUrls = new Set<string>();

  for (const step of obj?.steps ?? []) {
    if (step?.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block?.type !== 'text') continue;
      if (!text && typeof block.text === 'string') {
        text = block.text;
      }
      for (const ann of block.annotations ?? []) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
          const safe = sanitizeNewsSourceUrl(ann.url);
          if (safe && !seenUrls.has(safe)) {
            seenUrls.add(safe);
            citations.push({
              url: safe,
              title: typeof ann.title === 'string' ? ann.title.trim() : '',
            });
          }
        }
      }
    }
  }

  return { text, citations };
}

function extractJsonObject<T>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

async function fetchGeminiFallbackNews(params: {
  ai: GoogleGenAI;
  resolvedCode: string;
  resolvedName: string;
  fetchedAt: string;
}): Promise<DiscountNewsItem[]> {
  if (!process.env.GEMINI_API_KEY) return [];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const interaction = await Promise.race([
      params.ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        input: `Today is ${today}. Return 6 REAL recent DISCOUNT PRICE and REAL MARKET PRICE updates ONLY (no general corporate/political news) for ${params.resolvedName} across ecommerce, market, and grocery. Return JSON: {"news":[{"title":string,"summary":string,"category":"ecommerce"|"market"|"grocery","country":"${params.resolvedCode}","impactTag":string,"hasDiscount":boolean,"sourceUrl":string,"sourceName":string,"publishedAt":string}]}`,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Fallback timed out')), GEMINI_FALLBACK_TIMEOUT_MS)
      ),
    ]);

    const { text, citations } = extractTextAndCitations(interaction);
    const parsed = extractJsonObject<{ news?: RawAiNewsItem[] }>(text);
    const rawList = Array.isArray(parsed?.news) ? parsed.news : [];
    const items: DiscountNewsItem[] = [];

    rawList.forEach((entry, idx) => {
      const title =
        typeof entry?.title === 'string' ? entry.title.trim().slice(0, DISCOUNT_NEWS_LIMITS.titleMax) : '';
      const summary =
        typeof entry?.summary === 'string'
          ? entry.summary.trim().slice(0, DISCOUNT_NEWS_LIMITS.summaryMax)
          : '';
      if (!title || !summary) return;
      if (!isPriceOrDiscountNewsItem({ title, summary, impactTag: String(entry.impactTag || '') })) {
        return;
      }
      const category: DiscountNewsCategory = isValidNewsCategory(entry.category)
        ? entry.category
        : (['ecommerce', 'market', 'grocery'] as const)[idx % 3];
      const safeUrl =
        sanitizeNewsSourceUrl(entry.sourceUrl) ||
        (citations[idx % Math.max(1, citations.length)]?.url ?? null);
      if (!safeUrl) return;
      const hasDiscount = inferHasDiscount(
        entry.hasDiscount,
        title,
        summary,
        String(entry.impactTag || '')
      );
      items.push({
        id: `live_${params.resolvedCode.toLowerCase()}_${category}_${idx}`,
        title,
        summary,
        category,
        country: normalizeCountryCode(entry.country || params.resolvedCode),
        impactTag: (
          entry.impactTag || deriveTruthfulImpactTag(title, summary, category, hasDiscount)
        ).slice(0, DISCOUNT_NEWS_LIMITS.impactTagMax),
        hasDiscount,
        sourceUrl: safeUrl,
        sourceName: getHostnameLabel(safeUrl, entry.sourceName),
        source: 'live_web',
        publishedAt: normalizePublishedIso(entry.publishedAt, params.fetchedAt),
      });
    });

    return items;
  } catch {
    return [];
  }
}

export async function fetchLiveDiscountAndPriceNews(params: {
  ai: GoogleGenAI;
  countryCode: string;
}): Promise<LiveDiscountNewsResult> {
  const rawCode = (params.countryCode || 'GLOBAL').trim().toUpperCase();
  const isGlobal = rawCode === 'ALL' || rawCode === 'GLOBAL';
  const cfg = isGlobal ? null : getCountryShoppingConfig(rawCode);
  const resolvedCode = isGlobal ? 'GLOBAL' : cfg!.countryCode;
  const resolvedName = isGlobal ? 'Global' : cfg!.countryName;
  const fetchedAt = new Date().toISOString();

  // Strictly real discount price news and real market price updates ONLY
  const queries = buildCategoryRssQueries(isGlobal, resolvedName, resolvedCode);
  const batches = await Promise.allSettled(
    queries.map((q) => fetchRssQuery(q, resolvedCode, fetchedAt))
  );

  let collected: DiscountNewsItem[] = [];
  for (const res of batches) {
    if (res.status === 'fulfilled') {
      collected.push(...res.value);
    }
  }

  // If a smaller market returned too few strict price/discount items, supplement with global price/discount RSS
  if (collected.length < 4 && !isGlobal) {
    const globalQueries = buildCategoryRssQueries(true, 'Global', 'US');
    const globalBatches = await Promise.allSettled(
      globalQueries.map((q) => fetchRssQuery(q, 'GLOBAL', fetchedAt))
    );
    for (const res of globalBatches) {
      if (res.status === 'fulfilled') {
        collected.push(...res.value);
      }
    }
  }

  collected = pickBalancedNews(deduplicateNews(collected), 18);

  if (collected.length === 0) {
    collected = deduplicateNews(
      await fetchGeminiFallbackNews({
        ai: params.ai,
        resolvedCode,
        resolvedName,
        fetchedAt,
      })
    );
  }

  if (collected.length === 0) {
    return {
      items: [],
      countryCode: resolvedCode,
      countryName: resolvedName,
      fetchedAt,
      liveConfigured: true,
      error: 'No live discount or market price updates could be reached right now.',
    };
  }

  return {
    items: collected,
    countryCode: resolvedCode,
    countryName: resolvedName,
    fetchedAt,
    liveConfigured: true,
  };
}
