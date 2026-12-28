import type { GoogleGenAI } from '@google/genai';
import { getCountryShoppingConfig } from '../../src/data/countryRetailers.ts';
import {
  ESSENTIALS_CATALOG,
  type EssentialCategoryId,
  type EssentialProduct,
} from '../../src/data/essentialsCatalog.ts';
import { getEstimatedUnitPrice } from '../../src/lib/essentialsEngine.ts';
import { TTLCache } from '../cache.ts';
import { isValidSafeUrl } from '../store.ts';

export type AvailabilityStatus =
  | 'widely_available'
  | 'seasonal'
  | 'limited'
  | 'unavailable'
  | 'check_local';

export interface LiveMarketSignal {
  id: string;
  category: EssentialCategoryId | 'general';
  title: string;
  summary: string;
  observedPriceText?: string;
  trend: 'falling' | 'rising' | 'stable';
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

export interface CountryEssentialProduct extends EssentialProduct {
  estimatedUnitPrice: number;
  currencyCode: string;
  countryCode: string;
  availabilityStatus: AvailabilityStatus;
  availabilityLabel: string;
  localStores: string[];
  priceSource: 'live_market_signal' | 'estimated_reference';
  livePriceNote?: string;
  liveSignal?: LiveMarketSignal;
}

export interface CountryEssentialsCatalogResponse {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  flag: string;
  localStores: string[];
  marketTrend: 'falling' | 'rising' | 'stable';
  liveSignalsCount: number;
  liveSignals: LiveMarketSignal[];
  products: CountryEssentialProduct[];
  verificationSummary: string;
  fetchedAt: string;
  fromCache: boolean;
}

export interface ProductResearchResult {
  query: string;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  availableInCountry: boolean | null;
  availabilityStatus: AvailabilityStatus;
  availabilityLabel: string;
  estimatedPriceRange: string | null;
  observedUnitPrice: number | null;
  qualityRating: number | null;
  valueRating: number | null;
  qualitySummary: string;
  commonLocalStores: string[];
  typicalLocalBrands: string[];
  recommendationNote: string;
  verificationMethod: 'live_web_and_news' | 'live_news_signals' | 'catalog_reference';
  sources: Array<{ title: string; url: string; sourceName?: string; publishedAt?: string }>;
  researchedAt: string;
  fromCache: boolean;
}

interface CountryProfile {
  stores: string[];
  /** Override display names / availability notes for country-accurate product lists */
  regionGroup: 'south_asia' | 'north_america' | 'europe' | 'east_asia' | 'middle_east' | 'se_asia' | 'global';
  /** Direct extra currency price overrides if needed */
  priceScale?: number;
  /** Product IDs to hide when not typically available / replaced by a local staple */
  excludeProductIds?: string[];
  /** Product IDs marked limited or seasonal in this country */
  limitedProductIds?: string[];
  /** Local staples specifically added for this country */
  localNameOverrides?: Record<string, { name?: string; subtitle?: string; unitPrice?: number }>;
}

const COUNTRY_PROFILES: Record<string, CountryProfile> = {
  BD: {
    regionGroup: 'south_asia',
    stores: ['Chaldal', 'Shwapno', 'Meena Bazar', 'Unimart', 'Local Kitchen Markets', 'TCB Outlets'],
    limitedProductIds: ['veg-prepacked-greens'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Miniket / Parboiled Everyday Rice',
        subtitle: 'Cleaned slender Bangladeshi staple · Consistent cooking',
        unitPrice: 78,
      },
      'rice-budget-coarse': {
        name: 'Loose Coarse Rice (Mota Chal)',
        subtitle: 'Budget local bazaar staple · Lowest shelf price',
        unitPrice: 56,
      },
      'rice-premium-basmati': {
        name: 'Chinigura / Aged Basmati Rice',
        subtitle: 'Aromatic festive grain · Polao & biryani grade',
        unitPrice: 155,
      },
      'oil-fortified-soybean': {
        name: 'Fortified Bottled Soybean Oil (Vitamin A)',
        subtitle: 'BSTI-standard sealed bottle · Daily cooking oil',
        unitPrice: 185,
      },
      'oil-mustard-pure': {
        name: 'Cold-Pressed Pure Mustard Oil (Shorishar Tel)',
        subtitle: 'Traditional ghani-pressed aroma · Bharta & curries',
        unitPrice: 265,
      },
      'eggs-farm-brown': {
        name: 'Fresh Farm Brown Eggs (Red Dim)',
        subtitle: 'Local poultry farm eggs · Sold per piece or hali/dozen',
        unitPrice: 12,
      },
    },
  },
  IN: {
    regionGroup: 'south_asia',
    stores: ['BigBasket', 'DMart', 'Blinkit', 'Reliance Smart', 'Local Kirana Stores'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Sona Masoori / Everyday Boiled Rice',
        subtitle: 'Daily household grain · Light & fluffy texture',
        unitPrice: 62,
      },
      'oil-fortified-soybean': {
        name: 'Refined Fortified Sunflower / Soybean Oil',
        subtitle: 'Sealed 1L pouch/bottle · Everyday Indian cooking',
        unitPrice: 148,
      },
      'milk-pasteurized-liquid': {
        name: 'Pasteurized Toned Fresh Milk',
        subtitle: 'Daily dairy pouch · Tea, curd & breakfast',
        unitPrice: 66,
      },
    },
  },
  PK: {
    regionGroup: 'south_asia',
    stores: ['Imtiaz Super Market', 'Metro PK', 'Carrefour PK', 'Al-Fatah', 'Local Utility Stores'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Super Kernel / Everyday Parboiled Rice',
        subtitle: 'Reliable everyday grain · Good elongation',
        unitPrice: 270,
      },
      'oil-fortified-soybean': {
        name: 'Fortified Cooking Oil (Sealed 1L)',
        subtitle: 'Vitamin A & D fortified · Standard kitchen oil',
        unitPrice: 510,
      },
    },
  },
  US: {
    regionGroup: 'north_america',
    stores: ['Walmart', 'Costco', 'Kroger', 'Aldi', 'Target', 'Amazon Fresh'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Enriched Long-Grain White Rice',
        subtitle: 'Everyday pantry rice · Fluffy, consistent grain',
        unitPrice: 2.15,
      },
      'rice-budget-coarse': {
        name: 'Store-Brand Value White Rice',
        subtitle: 'Bulk economy bag · Lowest cost per lb/kg',
        unitPrice: 1.55,
      },
      'oil-fortified-soybean': {
        name: 'Refined Canola / Vegetable Cooking Oil',
        subtitle: 'Neutral high-smoke-point everyday oil',
        unitPrice: 3.45,
      },
      'oil-mustard-pure': {
        name: 'Extra Virgin Olive Oil (Everyday Bottle)',
        subtitle: 'Cold-pressed cooking & salad oil',
        unitPrice: 8.95,
      },
      'lentils-red-masoor': {
        name: 'Dried Split Red Lentils',
        subtitle: 'High-protein pantry staple · Quick-cooking',
        unitPrice: 2.85,
      },
      'eggs-farm-brown': {
        name: 'Grade A Large Brown Eggs',
        subtitle: 'Everyday whole protein · Per egg estimate',
        unitPrice: 0.34,
      },
      'milk-pasteurized-liquid': {
        name: 'Pasteurized Whole / 2% Milk',
        subtitle: 'Chilled dairy staple · Per litre equivalent',
        unitPrice: 1.25,
      },
      'protein-chicken-broiler': {
        name: 'Fresh Chicken Breast / Whole Chicken',
        subtitle: 'Lean everyday meat · High protein yield',
        unitPrice: 6.4,
      },
    },
  },
  CA: {
    regionGroup: 'north_america',
    stores: ['No Frills', 'Walmart Canada', 'Costco Canada', 'Loblaws', 'Metro'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Enriched Long-Grain White Rice',
        subtitle: 'Everyday Canadian pantry staple',
      },
      'oil-fortified-soybean': {
        name: 'Canadian Canola / Vegetable Oil',
        subtitle: 'Neutral everyday frying & baking oil',
      },
      'oil-mustard-pure': {
        name: 'Extra Virgin Olive Oil',
        subtitle: 'Cold-pressed salad & medium-heat cooking oil',
      },
    },
  },
  GB: {
    regionGroup: 'europe',
    stores: ['Aldi UK', 'Lidl UK', 'Tesco', "Sainsbury's", 'ASDA'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'rice-balanced-miniket': {
        name: 'Long-Grain Everyday White Rice',
        subtitle: 'Supermarket value-balanced staple grain',
        unitPrice: 1.65,
      },
      'oil-fortified-soybean': {
        name: 'Refined Sunflower / Rapeseed Oil',
        subtitle: 'Neutral everyday cooking oil (UK standard)',
        unitPrice: 2.35,
      },
      'oil-mustard-pure': {
        name: 'Cold-Pressed Extra Virgin Olive Oil',
        subtitle: 'Rich cooking & dressing oil',
        unitPrice: 6.5,
      },
      'eggs-farm-brown': {
        name: 'Free-Range Medium Brown Eggs',
        subtitle: 'UK Lion Quality eggs · Per egg estimate',
        unitPrice: 0.28,
      },
      'milk-pasteurized-liquid': {
        name: 'British Semi-Skimmed / Whole Milk',
        subtitle: 'Chilled supermarket milk · Per litre',
        unitPrice: 1.28,
      },
    },
  },
  DE: {
    regionGroup: 'europe',
    stores: ['Aldi', 'Lidl', 'REWE', 'Edeka', 'dm-drogerie'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'rice-balanced-miniket': { name: 'Langkornreis (Long-Grain Rice)' },
      'oil-fortified-soybean': { name: 'Sonnenblumenöl / Rapsöl (Sunflower/Rapeseed Oil)' },
      'oil-mustard-pure': { name: 'Extra Virgin Olive Oil' },
    },
  },
  FR: {
    regionGroup: 'europe',
    stores: ['Carrefour', 'Lidl France', 'E.Leclerc', 'Auchan', 'Intermarché'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'oil-fortified-soybean': { name: 'Sunflower / Rapeseed Cooking Oil' },
      'oil-mustard-pure': { name: 'Extra Virgin Olive Oil' },
    },
  },
  AE: {
    regionGroup: 'middle_east',
    stores: ['Carrefour UAE', 'Lulu Hypermarket', 'Union Coop', 'Spinneys', 'Amazon.ae'],
    excludeProductIds: ['oil-loose-blend'],
    localNameOverrides: {
      'rice-balanced-miniket': { name: 'Sella / Everyday Long-Grain Rice' },
      'oil-fortified-soybean': { name: 'Refined Sunflower / Corn Cooking Oil' },
    },
  },
  SA: {
    regionGroup: 'middle_east',
    stores: ['Panda', 'Carrefour KSA', 'Danube', 'Tamimi Markets', 'Lulu KSA'],
    excludeProductIds: ['oil-loose-blend'],
    localNameOverrides: {
      'rice-balanced-miniket': { name: 'Everyday Sella / Long-Grain Rice' },
      'oil-fortified-soybean': { name: 'Refined Corn / Sunflower Cooking Oil' },
    },
  },
  MY: {
    regionGroup: 'se_asia',
    stores: ['Lotus’s', 'Mydin', 'Jaya Grocer', 'AEON', '99 Speedmart'],
    localNameOverrides: {
      'oil-fortified-soybean': { name: 'Fortified Palm / Cooking Oil (Sealed)' },
    },
  },
  SG: {
    regionGroup: 'se_asia',
    stores: ['FairPrice', 'Sheng Siong', 'Giant SG', 'Cold Storage', 'RedMart'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    localNameOverrides: {
      'oil-fortified-soybean': { name: 'Canola / Vegetable Cooking Oil' },
    },
  },
  AU: {
    regionGroup: 'global',
    stores: ['Aldi Australia', 'Woolworths', 'Coles', 'Costco AU'],
    excludeProductIds: ['oil-loose-blend', 'home-dishwash-bar-budget'],
    limitedProductIds: ['oil-mustard-pure'],
    localNameOverrides: {
      'oil-fortified-soybean': { name: 'Canola / Vegetable Cooking Oil' },
      'oil-mustard-pure': { name: 'Australian Extra Virgin Olive Oil' },
    },
  },
};

const DEFAULT_PROFILE: CountryProfile = {
  regionGroup: 'global',
  stores: ['Local Supermarkets', 'Regional Grocery Chains', 'Neighborhood Markets'],
};

const RSS_TIMEOUT_MS = 6_500;
const GEMINI_TIMEOUT_MS = 6_000;
const CATALOG_CACHE_TTL_MS = 25 * 60 * 1000;
const RESEARCH_CACHE_TTL_MS = 20 * 60 * 1000;
let geminiBlockedUntil = 0;

const catalogCache = new TTLCache<CountryEssentialsCatalogResponse>(80);
const researchCache = new TTLCache<ProductResearchResult>(160);

function decodeXml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtml(raw: string): string {
  return decodeXml(raw).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXml(m[1]).trim() : '';
}

const PRICE_TEXT_RE =
  /(?:৳|Tk\.?|BDT|₹|Rs\.?|PKR|\$|US\$|£|€|AED|SAR|RM|S\$|A\$|C\$)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:per|\/)\s*(?:kg|g|lb|litre|liter|L|dozen|egg|pcs|pack|bottle|gallon))?/gi;

const PRICE_DELTA_PREFIX_RE =
  /\b(?:by|up|down|cut|hike|hiked|drop|dropped|rise|risen|rose|fall|fallen|fell|raise|raised|increase|increased|reduce|reduced|slash|slashed|save|saves|off)\s*$/i;

export function extractObservedPrice(text: string): { text?: string; numeric?: number } {
  const re = new RegExp(PRICE_TEXT_RE.source, PRICE_TEXT_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0].trim();
    const before = text.slice(Math.max(0, m.index - 22), m.index);
    const after = text.slice(m.index + raw.length, m.index + raw.length + 14);
    // Skip price-change deltas (e.g., "raised by Tk 5 per litre" or "Tk 10 off")
    if (PRICE_DELTA_PREFIX_RE.test(before) || /^\s*(?:off|less|more|higher|lower)\b/i.test(after)) {
      continue;
    }
    const numMatch = raw.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
    const numeric = numMatch ? Number(numMatch[0]) : undefined;
    if (numeric && Number.isFinite(numeric) && numeric > 0) {
      return { text: raw, numeric };
    }
  }
  return {};
}

export function classifyGroceryCategory(text: string): EssentialCategoryId | 'general' {
  const lower = text.toLowerCase();
  if (/\b(rice|chal|lentil|dal|flour|atta|grain|basmati|miniket|wheat)\b/.test(lower)) {
    return 'rice_staples';
  }
  if (/\b(cooking oil|soybean oil|edible oil|mustard oil|olive oil|sunflower oil|canola|palm oil)\b/.test(lower)) {
    return 'cooking_oil';
  }
  if (/\b(vegetable|potato|onion|tomato|garlic|ginger|produce|cabbage|carrot|greens|lettuce|fruit)\b/.test(lower)) {
    return 'vegetables';
  }
  if (/\b(egg|milk|dairy|chicken|poultry|meat|fish|protein|beef|butter|cheese)\b/.test(lower)) {
    return 'dairy_eggs';
  }
  if (/\b(soap|shampoo|toothpaste|hygiene|personal care|skincare|body wash)\b/.test(lower)) {
    return 'personal_care';
  }
  if (/\b(detergent|dishwash|cleaner|laundry|household|cleaning|tissue|paper towel)\b/.test(lower)) {
    return 'household';
  }
  return 'general';
}

function detectPriceTrend(text: string): 'falling' | 'rising' | 'stable' {
  const lower = text.toLowerCase();
  if (/\b(drop|drops|dropped|fall|falls|fell|down|lower|cheaper|cut|cuts|discount|ease|eases|decline|declines|rollback|sale)\b/.test(lower)) {
    return 'falling';
  }
  if (/\b(rise|rises|rose|up|hike|hikes|surge|surges|jump|jumps|higher|expensive|spike|increase|increases|soar)\b/.test(lower)) {
    return 'rising';
  }
  return 'stable';
}

function buildGoogleNewsRssUrl(query: string, countryCode: string): string {
  const gl = /^[A-Z]{2}$/.test(countryCode) ? countryCode : 'US';
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-${gl}&gl=${gl}&ceid=${gl}:en`;
}

async function fetchRssSignals(
  query: string,
  countryCode: string,
  maxItems = 8
): Promise<LiveMarketSignal[]> {
  const url = buildGoogleNewsRssUrl(query, countryCode);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RSS_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NexoraEssentials/1.0)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const signals: LiveMarketSignal[] = [];
    const seen = new Set<string>();

    for (const block of itemBlocks) {
      if (signals.length >= maxItems) break;
      const rawTitle = stripHtml(extractXmlTag(block, 'title'));
      const rawLink = extractXmlTag(block, 'link').trim();
      const rawSource = stripHtml(extractXmlTag(block, 'source'));
      const rawDesc = stripHtml(extractXmlTag(block, 'description'));
      const rawDate = extractXmlTag(block, 'pubDate').trim();

      const safeUrl = isValidSafeUrl(rawLink) ? rawLink : '';
      if (!rawTitle || !safeUrl) continue;

      const cleanTitle = rawSource
        ? rawTitle.replace(new RegExp(`\\s*-\\s*${rawSource.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '').trim()
        : rawTitle;
      const key = cleanTitle.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      // Filter out clearly irrelevant macro/politics/stock noise
      if (/\b(stock|shares|earnings|ipo|crypto|bitcoin|crude oil|wti|brent|natural gas|trump|iran|war|election|parliament|real estate|housing price|mortgage)\b/i.test(cleanTitle)) {
        continue;
      }

      const combined = `${cleanTitle} ${rawDesc}`;
      const priceInfo = extractObservedPrice(combined);
      const parsedDate = rawDate ? new Date(rawDate) : new Date();
      const publishedAt = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      signals.push({
        id: `sig_${Math.abs(hashString(`${countryCode}:${cleanTitle}`)).toString(36)}`,
        category: classifyGroceryCategory(combined),
        title: cleanTitle.slice(0, 140),
        summary: (rawDesc && rawDesc.length > 25 ? rawDesc : cleanTitle).slice(0, 220),
        observedPriceText: priceInfo.text,
        trend: detectPriceTrend(combined),
        sourceName: rawSource || safeHostname(safeUrl),
        sourceUrl: safeUrl,
        publishedAt,
      });
    }

    return signals;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return h;
}

function safeHostname(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return 'Market Report';
  }
}

function sanitizeCountryCode(raw: unknown): string {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : 'US';
  return /^[A-Z]{2}$/.test(code) ? code : 'US';
}

function sanitizeCurrencyCode(raw: unknown, fallback: string): string {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

function sanitizeProductQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function getAvailabilityLabel(status: AvailabilityStatus, countryName: string): string {
  switch (status) {
    case 'widely_available':
      return `Available in ${countryName}`;
    case 'seasonal':
      return `Seasonal in ${countryName}`;
    case 'limited':
      return `Limited in ${countryName}`;
    case 'unavailable':
      return `Rare / Unavailable in ${countryName}`;
    default:
      return `Verify locally in ${countryName}`;
  }
}

function buildCountrySignalsQuery(countryName: string): string {
  return `"${countryName}" (rice OR "cooking oil" OR "edible oil" OR eggs OR milk OR potato OR onion OR vegetable OR grocery) (price OR prices OR cheaper OR drop OR rise OR hike OR supermarket) -stock -crude -gas -iran -trump`;
}

function getCountryProfile(countryCode: string): CountryProfile {
  return COUNTRY_PROFILES[countryCode] ?? DEFAULT_PROFILE;
}

/**
 * Adapts the everyday essentials catalog specifically for the user's country
 * and enriches it with live country-specific price signals fetched from the backend.
 */
export async function getCountryEssentialsCatalog(params: {
  countryCode: unknown;
  currencyCode?: unknown;
  forceRefresh?: boolean;
}): Promise<CountryEssentialsCatalogResponse> {
  const countryCode = sanitizeCountryCode(params.countryCode);
  const cfg = getCountryShoppingConfig(countryCode);
  const currencyCode = sanitizeCurrencyCode(params.currencyCode, cfg.currencyCode || 'USD');
  const cacheKey = `${countryCode}|${currencyCode}`;

  if (!params.forceRefresh) {
    const cached = catalogCache.get(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true };
    }
  }

  const profile = getCountryProfile(countryCode);
  const countryName = cfg.countryName;
  const currencySymbol = cfg.currencySymbol;
  const localStores = profile.stores;

  // Run fast, quota-free live country market signals lookup (2 focused queries merged)
  const [grocerySignals, retailSignals] = await Promise.all([
    fetchRssSignals(buildCountrySignalsQuery(countryName), countryCode, 8),
    fetchRssSignals(
      `"${countryName}" (grocery OR supermarket OR "essential items") (price OR discount OR inflation OR retail) -stock -crypto`,
      countryCode,
      6
    ),
  ]);

  const signalMap = new Map<string, LiveMarketSignal>();
  for (const sig of [...grocerySignals, ...retailSignals]) {
    if (!signalMap.has(sig.title.toLowerCase())) {
      signalMap.set(sig.title.toLowerCase(), sig);
    }
  }
  const liveSignals = Array.from(signalMap.values())
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, 10);

  // Pick overall live trend from country signals
  let fallingCount = 0;
  let risingCount = 0;
  for (const sig of liveSignals) {
    if (sig.trend === 'falling') fallingCount += 1;
    if (sig.trend === 'rising') risingCount += 1;
  }
  const marketTrend: 'falling' | 'rising' | 'stable' =
    fallingCount > risingCount ? 'falling' : risingCount > fallingCount ? 'rising' : 'stable';

  // Match best signal per category
  const bestSignalByCategory = new Map<EssentialCategoryId, LiveMarketSignal>();
  for (const sig of liveSignals) {
    if (sig.category !== 'general') {
      const existing = bestSignalByCategory.get(sig.category);
      if (!existing || (!existing.observedPriceText && sig.observedPriceText)) {
        bestSignalByCategory.set(sig.category, sig);
      }
    }
  }

  const excludeSet = new Set(profile.excludeProductIds || []);
  const limitedSet = new Set(profile.limitedProductIds || []);

  const products: CountryEssentialProduct[] = ESSENTIALS_CATALOG.filter(
    (p) => !excludeSet.has(p.id)
  ).map((base) => {
    const override = profile.localNameOverrides?.[base.id];
    const unitPrice =
      typeof override?.unitPrice === 'number' &&
      override.unitPrice > 0 &&
      currencyCode === cfg.currencyCode
        ? override.unitPrice
        : getEstimatedUnitPrice(base, currencyCode);

    const availabilityStatus: AvailabilityStatus = limitedSet.has(base.id)
      ? 'limited'
      : base.id === 'veg-seasonal-mix'
      ? 'seasonal'
      : 'widely_available';

    const matchedSignal = bestSignalByCategory.get(base.category);
    const hasLivePriceSignal = Boolean(matchedSignal);

    return {
      ...base,
      name: override?.name || base.name,
      subtitle: override?.subtitle || base.subtitle,
      estimatedUnitPrice: unitPrice,
      currencyCode,
      countryCode,
      availabilityStatus,
      availabilityLabel: getAvailabilityLabel(availabilityStatus, countryName),
      localStores: localStores.slice(0, 3),
      priceSource: hasLivePriceSignal ? 'live_market_signal' : 'estimated_reference',
      livePriceNote: matchedSignal?.observedPriceText
        ? `Live market mention: ${matchedSignal.observedPriceText} (${matchedSignal.sourceName})`
        : matchedSignal
        ? `Market trend: ${matchedSignal.trend === 'falling' ? 'Prices easing' : matchedSignal.trend === 'rising' ? 'Prices firming' : 'Steady'} (${matchedSignal.sourceName})`
        : undefined,
      liveSignal: matchedSignal,
    };
  });

  const payload: CountryEssentialsCatalogResponse = {
    countryCode,
    countryName,
    currencyCode,
    currencySymbol,
    flag: cfg.flag,
    localStores,
    marketTrend,
    liveSignalsCount: liveSignals.length,
    liveSignals,
    products,
    verificationSummary:
      liveSignals.length > 0
        ? `Loaded ${products.length} essentials available in ${countryName} with ${liveSignals.length} live ${countryName} market price updates.`
        : `Loaded ${products.length} essentials tailored for ${countryName} (${currencyCode}). Edit any unit price to match your local store.`,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
  };

  catalogCache.set(cacheKey, payload, CATALOG_CACHE_TTL_MS);
  return payload;
}

function extractCitationsFromSteps(steps: unknown): Array<{ title: string; url: string }> {
  const out: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  if (!Array.isArray(steps)) return out;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }>;
      }>;
    };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && isValidSafeUrl(ann.url) && !seen.has(ann.url)) {
              seen.add(ann.url);
              out.push({
                url: ann.url,
                title: (ann.title || ann.name || safeHostname(ann.url)).slice(0, 120),
              });
            }
          }
        }
      }
    }
  }
  return out;
}

function parseWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

/**
 * Researches a specific everyday product's availability & current market price
 * in the user's chosen country using live Google News RSS signals + optional
 * Gemini Google Search grounding (gracefully falling back on rate limits).
 */
export async function researchProductForCountry(params: {
  ai?: GoogleGenAI | null;
  query: unknown;
  countryCode: unknown;
  currencyCode?: unknown;
}): Promise<ProductResearchResult> {
  const query = sanitizeProductQuery(params.query);
  if (!query || query.length < 2) {
    throw new Error('Please enter a product name (at least 2 characters).');
  }

  const countryCode = sanitizeCountryCode(params.countryCode);
  const cfg = getCountryShoppingConfig(countryCode);
  const currencyCode = sanitizeCurrencyCode(params.currencyCode, cfg.currencyCode || 'USD');
  const countryName = cfg.countryName;
  const profile = getCountryProfile(countryCode);
  const cacheKey = `${countryCode}|${currencyCode}|${query.toLowerCase()}`;

  const cached = researchCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  // 1. Always fetch fast live country-specific news/price signals (quota-free)
  const rssQuery = `"${countryName}" "${query}" (price OR cost OR market OR supermarket OR available OR buy OR discount) -stock -shares -crypto`;
  const [specificSignals, broadSignals] = await Promise.all([
    fetchRssSignals(rssQuery, countryCode, 6),
    fetchRssSignals(`"${countryName}" ${query} price`, countryCode, 4),
  ]);

  const seenUrls = new Set<string>();
  const mergedSignals: LiveMarketSignal[] = [];
  for (const s of [...specificSignals, ...broadSignals]) {
    if (!seenUrls.has(s.sourceUrl)) {
      seenUrls.add(s.sourceUrl);
      mergedSignals.push(s);
    }
  }

  // Check if query matches any curated product tailored for this country
  const lowerQ = query.toLowerCase();
  const matchedCatalog = ESSENTIALS_CATALOG.find(
    (p) =>
      p.name.toLowerCase().includes(lowerQ) ||
      p.subtitle.toLowerCase().includes(lowerQ) ||
      lowerQ.split(/\s+/).some((tok) => tok.length >= 4 && p.name.toLowerCase().includes(tok))
  );

  // 2. Try optional Gemini Google Search grounded research (gracefully bounded to 10s)
  let aiPayload: {
    availableInCountry?: boolean;
    availabilityStatus?: AvailabilityStatus;
    estimatedPriceRange?: string;
    observedUnitPrice?: number | null;
    qualityRating?: number | null;
    valueRating?: number | null;
    qualitySummary?: string;
    commonLocalStores?: string[];
    typicalLocalBrands?: string[];
    recommendationNote?: string;
  } | null = null;
  let aiSources: Array<{ title: string; url: string }> = [];

  if (params.ai && process.env.GEMINI_API_KEY?.trim() && Date.now() >= geminiBlockedUntil) {
    try {
      const interaction = await parseWithTimeout(
        params.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a careful everyday consumer price & product availability researcher for Nexora fin-calculator. Report ONLY realistic, currently verifiable availability and price information for the specified country and currency. If unsure whether a product is sold there, set availableInCountry to false or availabilityStatus to "check_local". Do NOT fabricate fake discounts or fake URLs. Prioritize value-for-money and quality over simply recommending the cheapest option.',
          input: `Research "${query}" in ${countryName} (currency: ${currencyCode}). Return JSON with: availableInCountry (boolean), availabilityStatus ("widely_available" | "seasonal" | "limited" | "unavailable" | "check_local"), estimatedPriceRange (string in ${currencyCode} with unit, e.g. "75–85 BDT / kg"), observedUnitPrice (number or null), qualityRating (1-5 number or null), valueRating (1-5 number or null), qualitySummary (concise 1-2 sentence assessment), commonLocalStores (array of real stores in ${countryName}), typicalLocalBrands (array of real trusted brands sold in ${countryName}), recommendationNote (1 concise smart-buying sentence prioritizing quality & value).`,
          tools: [{ type: 'google_search' }],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                availableInCountry: { type: 'boolean' },
                availabilityStatus: { type: 'string' },
                estimatedPriceRange: { type: 'string' },
                observedUnitPrice: { type: ['number', 'null'] },
                qualityRating: { type: ['number', 'null'] },
                valueRating: { type: ['number', 'null'] },
                qualitySummary: { type: 'string' },
                commonLocalStores: { type: 'array', items: { type: 'string' } },
                typicalLocalBrands: { type: 'array', items: { type: 'string' } },
                recommendationNote: { type: 'string' },
              },
              required: ['availableInCountry', 'availabilityStatus', 'qualitySummary'],
            },
          },
          store: false,
        }),
        GEMINI_TIMEOUT_MS
      );

      if (!interaction) {
        geminiBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else if (interaction.output_text) {
        const parsed = JSON.parse(interaction.output_text.trim()) as Record<string, unknown>;
        const rawStatus = String(parsed.availabilityStatus || 'check_local');
        const validStatus: AvailabilityStatus =
          rawStatus === 'widely_available' ||
          rawStatus === 'seasonal' ||
          rawStatus === 'limited' ||
          rawStatus === 'unavailable' ||
          rawStatus === 'check_local'
            ? rawStatus
            : 'check_local';

        aiPayload = {
          availableInCountry:
            typeof parsed.availableInCountry === 'boolean' ? parsed.availableInCountry : undefined,
          availabilityStatus: validStatus,
          estimatedPriceRange:
            typeof parsed.estimatedPriceRange === 'string' && parsed.estimatedPriceRange.trim()
              ? parsed.estimatedPriceRange.trim().slice(0, 80)
              : undefined,
          observedUnitPrice:
            typeof parsed.observedUnitPrice === 'number' &&
            Number.isFinite(parsed.observedUnitPrice) &&
            parsed.observedUnitPrice > 0
              ? Math.round(parsed.observedUnitPrice * 100) / 100
              : null,
          qualityRating:
            typeof parsed.qualityRating === 'number' &&
            parsed.qualityRating >= 1 &&
            parsed.qualityRating <= 5
              ? Math.round(parsed.qualityRating * 10) / 10
              : null,
          valueRating:
            typeof parsed.valueRating === 'number' &&
            parsed.valueRating >= 1 &&
            parsed.valueRating <= 5
              ? Math.round(parsed.valueRating * 10) / 10
              : null,
          qualitySummary:
            typeof parsed.qualitySummary === 'string' ? parsed.qualitySummary.trim().slice(0, 320) : '',
          commonLocalStores: Array.isArray(parsed.commonLocalStores)
            ? parsed.commonLocalStores.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).slice(0, 6)
            : [],
          typicalLocalBrands: Array.isArray(parsed.typicalLocalBrands)
            ? parsed.typicalLocalBrands.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).slice(0, 6)
            : [],
          recommendationNote:
            typeof parsed.recommendationNote === 'string'
              ? parsed.recommendationNote.trim().slice(0, 260)
              : '',
        };
        aiSources = extractCitationsFromSteps(interaction.steps);
      }
    } catch {
      aiPayload = null;
    }
  }

  // Merge live sources honestly
  const sources: ProductResearchResult['sources'] = [];
  const addedUrls = new Set<string>();
  for (const s of aiSources) {
    if (!addedUrls.has(s.url)) {
      addedUrls.add(s.url);
      sources.push({ title: s.title, url: s.url, sourceName: safeHostname(s.url) });
    }
  }
  for (const sig of mergedSignals.slice(0, 5)) {
    if (!addedUrls.has(sig.sourceUrl)) {
      addedUrls.add(sig.sourceUrl);
      sources.push({
        title: sig.title,
        url: sig.sourceUrl,
        sourceName: sig.sourceName,
        publishedAt: sig.publishedAt,
      });
    }
  }

  // Fallback price extraction from live news signals
  const signalWithPrice = mergedSignals.find((s) => Boolean(s.observedPriceText));
  const fallbackCatalogPrice = matchedCatalog
    ? getEstimatedUnitPrice(matchedCatalog, currencyCode)
    : null;
  const parsedFromSignal = signalWithPrice?.observedPriceText
    ? extractObservedPrice(signalWithPrice.observedPriceText).numeric ?? null
    : null;

  const isExcludedInCountry =
    matchedCatalog && (profile.excludeProductIds || []).includes(matchedCatalog.id);

  let availabilityStatus: AvailabilityStatus = 'check_local';
  let availableInCountry: boolean | null = null;
  if (aiPayload?.availabilityStatus) {
    availabilityStatus = aiPayload.availabilityStatus;
    availableInCountry = aiPayload.availableInCountry ?? availabilityStatus !== 'unavailable';
  } else if (isExcludedInCountry) {
    availabilityStatus = 'limited';
    availableInCountry = false;
  } else if (matchedCatalog || mergedSignals.length > 0) {
    availabilityStatus =
      matchedCatalog && (profile.limitedProductIds || []).includes(matchedCatalog.id)
        ? 'limited'
        : 'widely_available';
    availableInCountry = true;
  }

  const verificationMethod: ProductResearchResult['verificationMethod'] = aiPayload
    ? 'live_web_and_news'
    : mergedSignals.length > 0
    ? 'live_news_signals'
    : 'catalog_reference';

  const result: ProductResearchResult = {
    query,
    countryCode,
    countryName,
    currencyCode,
    availableInCountry,
    availabilityStatus,
    availabilityLabel: getAvailabilityLabel(availabilityStatus, countryName),
    estimatedPriceRange:
      aiPayload?.estimatedPriceRange ||
      signalWithPrice?.observedPriceText ||
      (fallbackCatalogPrice ? `~${fallbackCatalogPrice} ${currencyCode} / ${matchedCatalog?.unitShort}` : null),
    observedUnitPrice: aiPayload?.observedUnitPrice ?? parsedFromSignal ?? fallbackCatalogPrice,
    qualityRating: aiPayload?.qualityRating ?? matchedCatalog?.qualityRating ?? null,
    valueRating: aiPayload?.valueRating ?? matchedCatalog?.valueRating ?? null,
    qualitySummary:
      aiPayload?.qualitySummary ||
      matchedCatalog?.qualityAssessment ||
      (mergedSignals[0]?.summary ??
        `We checked live ${countryName} market reports for "${query}". Confirm exact brand availability and shelf price at your local store before purchasing.`),
    commonLocalStores:
      aiPayload?.commonLocalStores && aiPayload.commonLocalStores.length > 0
        ? aiPayload.commonLocalStores
        : profile.stores.slice(0, 4),
    typicalLocalBrands: aiPayload?.typicalLocalBrands || [],
    recommendationNote:
      aiPayload?.recommendationNote ||
      (matchedCatalog
        ? `Compare unit price per ${matchedCatalog.unitShort} and choose a balanced ${matchedCatalog.qualityRating.toFixed(1)}/5 quality option rather than the cheapest unverified product.`
        : `Compare unit weight/volume and check ingredient or packaging quality at ${profile.stores[0] || 'local markets'} to get the best value for money.`),
    verificationMethod,
    sources,
    researchedAt: new Date().toISOString(),
    fromCache: false,
  };

  researchCache.set(cacheKey, result, RESEARCH_CACHE_TTL_MS);
  return result;
}
