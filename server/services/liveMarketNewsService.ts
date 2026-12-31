import { getCountryShoppingConfig } from '../../src/data/countryRetailers.ts';

export type LiveMarketNewsScope = 'global' | 'country' | 'prices';
export type LiveMarketNewsCategory = 'Finance' | 'Crypto' | 'Forex' | 'Global Markets';
export type LivePriceTag = 'Grocery' | 'Medicine' | 'Clothes';

export interface LiveMarketNewsArticle {
  id: string;
  scope: LiveMarketNewsScope;
  countryCode: string;
  category: LiveMarketNewsCategory;
  priceTag?: LivePriceTag;
  title: string;
  summary: string;
  source: string;
  sourceDomain: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  isOfficialPublisher: boolean;
}

export interface LiveMarketNewsResponse {
  items: LiveMarketNewsArticle[];
  scope: LiveMarketNewsScope;
  countryCode: string;
  countryName: string;
  fetchedAt: string;
  sourceMode: 'live';
  fromCache?: boolean;
  error?: string;
}

interface FeedSource {
  url: string;
  sourceName: string;
  scope: LiveMarketNewsScope;
  countryCode: string;
  defaultCategory: LiveMarketNewsCategory;
  defaultPriceTag?: LivePriceTag;
  filterFinanceOnly?: boolean;
  upgradeBbcImage?: boolean;
  maxItems?: number;
}

const RSS_TIMEOUT_MS = 6_500;
const FEED_USER_AGENT =
  'Mozilla/5.0 (compatible; NexoraFinCalculatorNews/1.0; +https://nexora.app)';

const FINANCE_TOPIC_RE =
  /\b(market|markets|stock|stocks|share|shares|bank|banks|banking|central bank|fed|inflation|interest rate|policy rate|rate cut|rate hike|economy|economic|gdp|export|import|remittance|currency|forex|dollar|taka|rupee|euro|pound|yen|bond|yield|treasury|crypto|bitcoin|ethereum|etf|gold|oil|crude|commodity|trade|tariff|tax|budget|revenue|debt|credit|loan|lending|investor|investment|earning|earnings|profit|loss|ipo|index|dow|nasdaq|s&p|dse|sensex|nifty|forex|price|prices|retail|business|company|corporate|revenue|startup|funding|finances|financial|fintech|monetary|fiscal|dividend)\b/i;

const PRICE_GROCERY_RE =
  /\b(grocery|groceries|supermarket|food price|food inflation|food cost|rice|onion|potato|vegetable|vegetables|cooking oil|soybean oil|palm oil|edible oil|egg|eggs|milk|dairy|chicken|beef|meat|fish|sugar|flour|wheat|lentil|dal|spice|essentials|kitchen market|bazaar|tcb|oms|coffee|tea|fruit|fruits|bread|cereal|produce|consumer goods|household goods)\b/i;

const PRICE_MEDICINE_RE =
  /\b(medicine|medicines|drug price|drug prices|drug cost|drug|drugs|pharma|pharmacy|pharmacies|pharmaceutical|pharmaceuticals|tablet|capsule|insulin|vaccine|antibiotic|syrup|prescription|medication|healthcare cost|medical cost|paracetamol|generic drug|health care|hospital bill|medical supply|dgda|fda|nhs)\b/i;

const PRICE_CLOTHES_RE =
  /\b(clothes|clothing|apparel|garment|garments|rmg|fashion|textile|textiles|shirt|shirts|dress|dresses|cotton|fabric|shoes|footwear|sneakers|denim|jeans|jacket|sweater|saree|panjabi|boutique|menswear|womenswear|knitwear|ready-made|zara|h&m|uniqlo|shein|primark|nike|adidas)\b/i;

const PRICE_NEWS_TOPIC_RE = new RegExp(
  `${PRICE_GROCERY_RE.source}|${PRICE_MEDICINE_RE.source}|${PRICE_CLOTHES_RE.source}|\\b(cost of living|cpi|retail price|consumer price)\\b`,
  'i'
);

function classifyPriceTag(title: string, summary: string, fallback: LivePriceTag = 'Grocery'): LivePriceTag {
  const text = `${title} ${summary}`.toLowerCase();
  if (PRICE_MEDICINE_RE.test(text)) return 'Medicine';
  if (PRICE_CLOTHES_RE.test(text)) return 'Clothes';
  if (PRICE_GROCERY_RE.test(text)) return 'Grocery';
  return fallback;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripHtmlTags(raw: string): string {
  return decodeXmlEntities(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlEntities(match[1]).trim() : '';
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a === 0
    ) {
      return true;
    }
  }
  return false;
}

export function sanitizeExternalHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = decodeXmlEntities(raw).trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isBlockedHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeImageUrl(raw: unknown, upgradeBbc = false): string | null {
  const safe = sanitizeExternalHttpUrl(raw);
  if (!safe) return null;
  // Filter obvious tiny tracking pixels / brand placeholder icons
  const lower = safe.toLowerCase();
  if (
    lower.includes('sad-panda') ||
    lower.includes('1x1') ||
    lower.includes('pixel.') ||
    lower.includes('/logo_') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.ico') ||
    lower.includes('doubleclick') ||
    lower.includes('feedburner')
  ) {
    return null;
  }
  if (upgradeBbc && lower.includes('ichef.bbci.co.uk')) {
    return safe.replace(/\/(?:240|320|480)\//, '/800/');
  }
  if (lower.startsWith('http://')) {
    // Prefer HTTPS so mixed-content blockers don't drop thumbnails in HTTPS iframes
    return `https://${safe.slice(7)}`;
  }
  return safe;
}

function extractImageFromItem(block: string, upgradeBbc = false): string | null {
  const patterns: RegExp[] = [
    /<media:content[^>]+url=["']([^"']+)["'][^>]*>/i,
    /<media:thumbnail[^>]+url=["']([^"']+)["'][^>]*>/i,
    /<enclosure[^>]+type=["']image\/[^"']*["'][^>]+url=["']([^"']+)["'][^>]*>/i,
    /<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\/[^"']*["'][^>]*>/i,
    /<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp|avif)(?:\?[^"']*)?)["'][^>]*>/i,
  ];
  for (const re of patterns) {
    const m = block.match(re);
    if (m?.[1]) {
      const cleaned = sanitizeImageUrl(m[1], upgradeBbc);
      if (cleaned) return cleaned;
    }
  }
  // Check raw/CDATA HTML description or content:encoded for <img src="...">
  const descRaw = decodeXmlEntities(
    `${extractTagContent(block, 'content:encoded')} ${extractTagContent(block, 'description')}`
  );
  const imgMatch = descRaw.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch?.[1]) {
    const cleaned = sanitizeImageUrl(imgMatch[1], upgradeBbc);
    if (cleaned) return cleaned;
  }
  return null;
}

function classifyMarketCategory(
  title: string,
  summary: string,
  fallback: LiveMarketNewsCategory
): LiveMarketNewsCategory {
  const text = `${title} ${summary}`.toLowerCase();
  if (
    /\b(bitcoin|btc|ethereum|eth|crypto|cryptocurrency|blockchain|stablecoin|solana|xrp|binance|coinbase|defi|web3|altcoin)\b/.test(
      text
    )
  ) {
    return 'Crypto';
  }
  if (
    /\b(forex|currency|exchange rate|usd\/|eur\/|gbp\/|us dollar|euro |yen |pound |taka |rupee |yuan |fx |devaluation|depreciation|appreciation)\b/.test(
      text
    )
  ) {
    return 'Forex';
  }
  if (
    /\b(wall street|dow jones|nasdaq|s&p 500|ftse|nikkei|hang seng|sensex|nifty|dse|stocks?|equit(?:y|ies)|oil|crude|brent|gold|silver|copper|commodit(?:y|ies)|global market|world market|futures|tariff|trade war|earnings)\b/.test(
      text
    )
  ) {
    return 'Global Markets';
  }
  if (
    /\b(central bank|fed |federal reserve|inflation|interest rate|policy rate|gdp|recession|bond|treasury|yield|mortgage|credit|lending|loan|savings|tax|budget|fiscal|monetary|remittance|bank|imf|world bank|ipo|dividend)\b/.test(
      text
    )
  ) {
    return 'Finance';
  }
  return fallback;
}

function buildSummary(rawDesc: string, title: string, sourceName: string): string {
  const clean = stripHtmlTags(rawDesc)
    .replace(
      new RegExp(`\\s*-?\\s*${sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'),
      ''
    )
    .replace(/\s*Read more\s*\.{0,3}$/i, '')
    .trim();

  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 36);
  const normClean = clean.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (clean.length >= 28 && normClean !== normTitle && !normClean.startsWith(normTitle)) {
    return clean.length > 260 ? `${clean.slice(0, 257).trimEnd()}…` : clean;
  }
  return `Latest market update reported by ${sourceName}. Open the original source for full coverage and data.`;
}

function normalizePublishedAt(raw: string, fallbackIso: string): string {
  if (!raw) return fallbackIso;
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return fallbackIso;
  if (ts > Date.now() + 1000 * 60 * 60 * 24) return fallbackIso;
  return new Date(ts).toISOString();
}

function getHostnameLabel(url: string, fallback: string): string {
  if (fallback.trim()) return fallback.trim().slice(0, 48);
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Market News';
  }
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
    'ID',
    'DE',
    'FR',
    'JP',
  ]);
  const gl = supported.has(code) ? code : 'US';
  return { gl, hl: 'en', ceid: `${gl}:en` };
}

function buildGlobalFeeds(): FeedSource[] {
  return [
    {
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
      sourceName: 'BBC Business',
      scope: 'global',
      countryCode: 'GLOBAL',
      defaultCategory: 'Global Markets',
      upgradeBbcImage: true,
      maxItems: 10,
    },
    {
      url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
      sourceName: 'MarketWatch',
      scope: 'global',
      countryCode: 'GLOBAL',
      defaultCategory: 'Global Markets',
      filterFinanceOnly: true,
      maxItems: 8,
    },
    {
      url: 'https://cointelegraph.com/rss',
      sourceName: 'Cointelegraph',
      scope: 'global',
      countryCode: 'GLOBAL',
      defaultCategory: 'Crypto',
      maxItems: 6,
    },
    {
      url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html',
      sourceName: 'CNBC Finance',
      scope: 'global',
      countryCode: 'GLOBAL',
      defaultCategory: 'Finance',
      maxItems: 6,
    },
    {
      url: 'https://www.investing.com/rss/news.rss',
      sourceName: 'Investing.com',
      scope: 'global',
      countryCode: 'GLOBAL',
      defaultCategory: 'Forex',
      maxItems: 6,
    },
  ];
}

function buildCountryFeeds(countryCode: string, countryName: string): FeedSource[] {
  const feeds: FeedSource[] = [];

  if (countryCode === 'BD') {
    feeds.push(
      {
        url: 'https://www.tbsnews.net/economy/rss.xml',
        sourceName: 'The Business Standard',
        scope: 'country',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        maxItems: 10,
      },
      {
        url: 'https://en.prothomalo.com/feed/',
        sourceName: 'Prothom Alo',
        scope: 'country',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        filterFinanceOnly: true,
        maxItems: 8,
      },
      {
        url: 'https://www.thedailystar.net/business/rss.xml',
        sourceName: 'The Daily Star',
        scope: 'country',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        maxItems: 6,
      }
    );
  } else if (countryCode === 'IN') {
    feeds.push({
      url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
      sourceName: 'Economic Times',
      scope: 'country',
      countryCode: 'IN',
      defaultCategory: 'Global Markets',
      maxItems: 12,
    });
  } else if (countryCode === 'GB') {
    feeds.push({
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
      sourceName: 'BBC Business',
      scope: 'country',
      countryCode: 'GB',
      defaultCategory: 'Finance',
      upgradeBbcImage: true,
      maxItems: 12,
    });
  } else if (countryCode === 'US') {
    feeds.push(
      {
        url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
        sourceName: 'MarketWatch',
        scope: 'country',
        countryCode: 'US',
        defaultCategory: 'Global Markets',
        filterFinanceOnly: true,
        maxItems: 10,
      },
      {
        url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html',
        sourceName: 'CNBC Finance',
        scope: 'country',
        countryCode: 'US',
        defaultCategory: 'Finance',
        maxItems: 8,
      }
    );
  }

  // Add targeted Google News RSS query for every country so non-primary countries still get real country-specific market coverage
  const { gl, hl, ceid } = getGoogleNewsLocale(countryCode);
  const query = `"${countryName}" ("economy" OR "stock market" OR "central bank" OR "inflation" OR "banking" OR "business" OR "currency") when:14d`;
  feeds.push({
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`,
    sourceName: `${countryName} Market Wire`,
    scope: 'country',
    countryCode,
    defaultCategory: 'Finance',
    maxItems: 8,
  });

  return feeds;
}

function buildPricesFeeds(countryCode: string, countryName: string): FeedSource[] {
  const feeds: FeedSource[] = [];
  const { gl, hl, ceid } = getGoogleNewsLocale(countryCode);

  if (countryCode === 'BD') {
    feeds.push(
      {
        url: 'https://www.tbsnews.net/economy/rss.xml',
        sourceName: 'The Business Standard',
        scope: 'prices',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        filterFinanceOnly: true,
        maxItems: 10,
      },
      {
        url: 'https://www.thedailystar.net/business/rss.xml',
        sourceName: 'The Daily Star',
        scope: 'prices',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        maxItems: 8,
      },
      {
        url: 'https://en.prothomalo.com/feed/',
        sourceName: 'Prothom Alo',
        scope: 'prices',
        countryCode: 'BD',
        defaultCategory: 'Finance',
        filterFinanceOnly: true,
        maxItems: 8,
      }
    );
  } else if (countryCode === 'IN') {
    feeds.push({
      url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
      sourceName: 'Economic Times',
      scope: 'prices',
      countryCode: 'IN',
      defaultCategory: 'Global Markets',
      maxItems: 10,
    });
  }

  // Always include BBC Business (high-res images) for global retail/food/pharma/clothing price coverage
  feeds.push({
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    sourceName: 'BBC Business',
    scope: 'prices',
    countryCode: 'GLOBAL',
    defaultCategory: 'Global Markets',
    upgradeBbcImage: true,
    maxItems: 10,
  });

  // Targeted Google News feeds for Grocery, Medicine & Clothes prices in user's country
  const priceFeeds: Array<{ query: string; tag: LivePriceTag }> = [
    {
      query: `(${countryName} OR global) (grocery OR food OR vegetable OR rice OR "cooking oil" OR egg OR supermarket) ("price" OR "prices" OR "inflation" OR "cost" OR "discount") when:21d`,
      tag: 'Grocery',
    },
    {
      query: `(${countryName} OR global) (medicine OR drug OR pharma OR pharmacy OR medication) ("price" OR "prices" OR "cost" OR "hike" OR "cut") when:30d`,
      tag: 'Medicine',
    },
    {
      query: `(${countryName} OR global) (clothing OR apparel OR garment OR fashion OR footwear) ("price" OR "prices" OR "discount" OR "sale" OR "cost") when:30d`,
      tag: 'Clothes',
    },
  ];
  for (const pf of priceFeeds) {
    feeds.push({
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(pf.query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`,
      sourceName: `${countryName} Price Wire`,
      scope: 'prices',
      countryCode,
      defaultCategory: 'Finance',
      defaultPriceTag: pf.tag,
      maxItems: 8,
    });
  }

  return feeds;
}

async function fetchFeed(feed: FeedSource, fetchedAt: string): Promise<LiveMarketNewsArticle[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RSS_TIMEOUT_MS);

  try {
    const res = await fetch(feed.url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': FEED_USER_AGENT,
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const rawItems = xml.match(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi) || [];
    const limit = feed.maxItems ?? 10;
    const out: LiveMarketNewsArticle[] = [];

    for (let i = 0; i < rawItems.length && out.length < limit; i++) {
      const block = rawItems[i];
      const rawTitle = stripHtmlTags(extractTagContent(block, 'title'));
      const rawLink = extractTagContent(block, 'link');
      const rawSource = stripHtmlTags(extractTagContent(block, 'source'));
      const rawDesc = extractTagContent(block, 'description');
      const rawPubDate = extractTagContent(block, 'pubDate');

      const safeUrl = sanitizeExternalHttpUrl(rawLink);
      if (!rawTitle || !safeUrl) continue;

      const sourceName = getHostnameLabel(safeUrl, rawSource || feed.sourceName);
      const cleanTitle = rawTitle
        .replace(
          new RegExp(`\\s+-\\s+${sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'),
          ''
        )
        .replace(/\s+-\s+[^-]{2,42}$/, (suffix) => (rawSource ? suffix : ''))
        .trim()
        .slice(0, 180);

      if (cleanTitle.length < 12) continue;

      const plainDesc = stripHtmlTags(rawDesc);
      if (feed.scope === 'prices') {
        if (!feed.defaultPriceTag && !PRICE_NEWS_TOPIC_RE.test(`${cleanTitle} ${plainDesc}`)) {
          continue;
        }
      } else if (feed.filterFinanceOnly && !FINANCE_TOPIC_RE.test(`${cleanTitle} ${plainDesc}`)) {
        continue;
      }

      const imageUrl = extractImageFromItem(block, Boolean(feed.upgradeBbcImage));
      const summary = buildSummary(rawDesc, cleanTitle, sourceName);
      const category = classifyMarketCategory(cleanTitle, summary, feed.defaultCategory);
      const priceTag =
        feed.scope === 'prices'
          ? classifyPriceTag(cleanTitle, summary, feed.defaultPriceTag || 'Grocery')
          : undefined;
      const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
      let sourceDomain = '';
      try {
        sourceDomain = new URL(safeUrl).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        sourceDomain = '';
      }
      const isOfficialPublisher = Boolean(sourceDomain) && !sourceDomain.endsWith('news.google.com');

      out.push({
        id: `mn_${feed.scope}_${feed.countryCode.toLowerCase()}_${i}_${slug}`,
        scope: feed.scope,
        countryCode: feed.countryCode,
        category,
        ...(priceTag ? { priceTag } : {}),
        title: cleanTitle,
        summary,
        source: sourceName,
        sourceDomain,
        url: safeUrl,
        imageUrl,
        publishedAt: normalizePublishedAt(rawPubDate, fetchedAt),
        isOfficialPublisher,
      });
    }

    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const TRUSTED_PUBLISHER_HOSTS = new Set([
  'www.tbsnews.net',
  'tbsnews.net',
  'www.thedailystar.net',
  'thedailystar.net',
  'en.prothomalo.com',
  'www.cnbc.com',
  'cnbc.com',
  'www.investing.com',
  'investing.com',
  'www.marketwatch.com',
  'marketwatch.com',
  'economictimes.indiatimes.com',
  'cointelegraph.com',
  'www.bbc.com',
  'www.bbc.co.uk',
]);

async function fetchPublisherMeta(url: string): Promise<{ imageUrl: string | null; description: string | null }> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { imageUrl: null, description: null };
    }
    if (!TRUSTED_PUBLISHER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { imageUrl: null, description: null };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3_500);
    try {
      const res = await fetch(parsed.toString(), {
        signal: ctrl.signal,
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!res.ok) return { imageUrl: null, description: null };

      // Read only the first ~48KB so metadata enrichment stays fast and lightweight
      const reader = res.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        while (html.length < 48_000) {
          const chunk = await reader.read();
          if (chunk.done) break;
          html += decoder.decode(chunk.value, { stream: true });
          if (html.includes('</head>')) break;
        }
        try {
          await reader.cancel();
        } catch {
          // ignore cancel error
        }
      } else {
        html = (await res.text()).slice(0, 48_000);
      }

      const ogImgMatch =
        html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
        html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
      const ogDescMatch =
        html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
        html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);

      const imageUrl = ogImgMatch?.[1] ? sanitizeImageUrl(ogImgMatch[1], true) : null;
      const rawDesc = ogDescMatch?.[1] ? stripHtmlTags(ogDescMatch[1]) : '';
      const description =
        rawDesc.length >= 40
          ? rawDesc.length > 340
            ? `${rawDesc.slice(0, 337).trimEnd()}…`
            : rawDesc
          : null;

      return { imageUrl, description };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { imageUrl: null, description: null };
  }
}

async function enrichTopArticles(items: LiveMarketNewsArticle[]): Promise<LiveMarketNewsArticle[]> {
  const candidates = items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) =>
        item.isOfficialPublisher &&
        (!item.imageUrl ||
          item.summary.startsWith('Latest market update reported by ') ||
          item.summary.length < 95)
    )
    .slice(0, 8);

  if (candidates.length === 0) return items;

  const updated = [...items];
  const results = await Promise.allSettled(
    candidates.map(async ({ item, index }) => ({
      index,
      meta: await fetchPublisherMeta(item.url),
    }))
  );

  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const { index, meta } = res.value;
    const current = updated[index];
    if (!current) continue;
    updated[index] = {
      ...current,
      imageUrl: current.imageUrl || meta.imageUrl,
      summary:
        meta.description &&
        (current.summary.startsWith('Latest market update reported by ') ||
          meta.description.length > current.summary.length + 20)
          ? meta.description
          : current.summary,
    };
  }

  return updated;
}

function deduplicateAndRank(items: LiveMarketNewsArticle[]): LiveMarketNewsArticle[] {
  const seenTitles = new Set<string>();
  const seenUrls = new Set<string>();
  const unique: LiveMarketNewsArticle[] = [];

  for (const item of items) {
    const titleKey = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 56);
    if (!titleKey || seenTitles.has(titleKey) || seenUrls.has(item.url)) continue;
    seenTitles.add(titleKey);
    seenUrls.add(item.url);
    unique.push(item);
  }

  // Prioritize: (1) official publisher WITH live image & real summary, (2) official publisher without image, (3) aggregator fallback
  return unique.sort((a, b) => {
    const score = (x: LiveMarketNewsArticle) =>
      (x.isOfficialPublisher ? 2 : 0) +
      (x.imageUrl ? 4 : 0) +
      (x.summary && !x.summary.startsWith('Latest market update reported by ') ? 1 : 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  });
}

export async function fetchLiveMarketNews(params: {
  scope?: string;
  countryCode?: string;
}): Promise<LiveMarketNewsResponse> {
  const rawScope = (params.scope || 'global').trim().toLowerCase();
  const scope: LiveMarketNewsScope =
    rawScope === 'country' ? 'country' : rawScope === 'prices' ? 'prices' : 'global';

  const rawCode = (params.countryCode || 'US').trim().toUpperCase();
  const safeCode = /^[A-Z]{2}$/.test(rawCode) ? rawCode : 'US';
  const countryCfg = getCountryShoppingConfig(safeCode);
  const resolvedCode = countryCfg.countryCode || safeCode;
  const resolvedName = countryCfg.countryName || safeCode;
  const fetchedAt = new Date().toISOString();

  const feeds =
    scope === 'prices'
      ? buildPricesFeeds(resolvedCode, resolvedName)
      : scope === 'country'
      ? buildCountryFeeds(resolvedCode, resolvedName)
      : buildGlobalFeeds();

  const settled = await Promise.allSettled(feeds.map((f) => fetchFeed(f, fetchedAt)));
  const collected: LiveMarketNewsArticle[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      collected.push(...res.value);
    }
  }

  const dedupedAll = deduplicateAndRank(collected);
  let deduped: LiveMarketNewsArticle[];
  if (scope === 'prices') {
    const byTag: Record<LivePriceTag, LiveMarketNewsArticle[]> = {
      Grocery: [],
      Medicine: [],
      Clothes: [],
    };
    for (const art of dedupedAll) {
      const t = art.priceTag || 'Grocery';
      if (byTag[t].length < 8) byTag[t].push(art);
    }
    // Interleave across Grocery, Medicine & Clothes so every filter tab is richly populated
    const balanced: LiveMarketNewsArticle[] = [];
    for (let i = 0; i < 8; i++) {
      if (byTag.Grocery[i]) balanced.push(byTag.Grocery[i]);
      if (byTag.Medicine[i]) balanced.push(byTag.Medicine[i]);
      if (byTag.Clothes[i]) balanced.push(byTag.Clothes[i]);
    }
    deduped = balanced;
  } else {
    deduped = dedupedAll.slice(0, 28);
  }
  const enriched = await enrichTopArticles(deduped);
  const ranked =
    scope === 'prices'
      ? enriched.slice(0, 24)
      : deduplicateAndRank(enriched).slice(0, 24);

  return {
    items: ranked,
    scope,
    countryCode: scope === 'global' ? 'GLOBAL' : resolvedCode,
    countryName: scope === 'global' ? 'Global' : resolvedName,
    fetchedAt,
    sourceMode: 'live',
    ...(ranked.length === 0
      ? { error: 'No live news stories could be loaded right now.' }
      : {}),
  };
}
