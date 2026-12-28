import { GoogleGenAI } from '@google/genai';
import { TTLCache } from '../cache.ts';
import { isProductFeedConfigured, searchStructuredProducts } from '../products.ts';
import { isValidSafeUrl } from '../store.ts';

export type ServerPriceStatus = 'verified' | 'estimated' | 'unverified';

export interface DiscoveredOnlineDeal {
  name: string;
  priceText: string;
  numericPrice: number | null;
  originalPriceText: string | null;
  storeName: string;
  sourceWebsite: string;
  productUrl: string | null;
  imageUrl: string | null;
  availability: string | null;
  verificationStatus: ServerPriceStatus;
  lastCheckedAt: string;
  notes: string;
}

export interface DealDiscoveryResponse {
  configured: boolean;
  status: 'ok' | 'unavailable' | 'empty';
  message: string;
  deals: DiscoveredOnlineDeal[];
  sources: Array<{ url: string; title: string }>;
  checkedAt: string;
  cached?: boolean;
}

const discoveryCache = new TTLCache<DealDiscoveryResponse>(150);
const DISCOVERY_CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes
const DISCOVERY_TIMEOUT_MS = 12_000;
const QUOTA_COOLDOWN_MS = 1000 * 60 * 2; // 2 minutes
let upstreamCooldownUntil = 0;

function extractHostname(rawUrl: string | null): string {
  if (!rawUrl) return 'Web search';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return 'Web search';
  }
}

function parsePriceNumber(text: string): number | null {
  const lower = text.toLowerCase();
  if (
    lower.includes('not verified') ||
    lower.includes('unverified') ||
    lower.includes('unavailable')
  ) {
    return null;
  }
  const match = text.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extractUrlCitations(steps: unknown): Array<{ url: string; title: string }> {
  const seen = new Map<string, { url: string; title: string }>();
  if (!Array.isArray(steps)) return [];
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
            if (
              (ann?.type === 'url_citation' || ann?.type === 'place_citation') &&
              isValidSafeUrl(ann.url)
            ) {
              if (!seen.has(ann.url)) {
                seen.set(ann.url, {
                  url: ann.url,
                  title: (ann.title || ann.name || new URL(ann.url).hostname).slice(0, 120),
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(seen.values()).slice(0, 8);
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  onLateError?: (err: unknown) => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('TIMEOUT'));
      }
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(val);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        } else if (onLateError) {
          onLateError(err);
        }
      }
    );
  });
}

export function isDealDiscoveryConfigured(): boolean {
  return Boolean(process.env.SERPAPI_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
}

export async function discoverOnlineDeals(params: {
  productName: string;
  maxBudget: number;
  minQuality: number;
  currencyCode: string;
  countryName: string;
  countryCode?: string;
}): Promise<DealDiscoveryResponse> {
  const checkedAt = new Date().toISOString();

  const cacheKey = [
    (params.countryCode || params.countryName).toLowerCase(),
    params.currencyCode.toUpperCase(),
    Math.round(params.maxBudget),
    Math.round(params.minQuality),
    params.productName.toLowerCase().trim(),
  ].join('|');

  const cached = discoveryCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // 1. Prefer structured shopping feed (SerpAPI) when configured
  if (isProductFeedConfigured()) {
    const feed = await searchStructuredProducts({
      query: `${params.productName} ${params.minQuality >= 8 ? 'premium' : ''}`.trim(),
      countryCode: (params.countryCode || 'US').toUpperCase().slice(0, 2),
      currencyCode: params.currencyCode.toUpperCase().slice(0, 3),
      budget: params.maxBudget,
    });
    if (feed.products.length > 0) {
      const deals: DiscoveredOnlineDeal[] = feed.products.slice(0, 6).map((p) => ({
        name: p.name,
        priceText: p.currentPrice,
        numericPrice: p.numericPrice,
        originalPriceText: p.originalPriceText,
        storeName: p.retailer,
        sourceWebsite: extractHostname(p.retailerUrl),
        productUrl: p.retailerUrl,
        imageUrl: p.imageUrl,
        availability: null,
        verificationStatus: p.numericPrice !== null && p.retailerUrl ? 'verified' : 'estimated',
        lastCheckedAt: checkedAt,
        notes: p.qualityInfo,
      }));
      const sources = deals
        .filter((d) => d.productUrl)
        .slice(0, 6)
        .map((d) => ({ url: d.productUrl!, title: d.storeName }));
      const response: DealDiscoveryResponse = {
        configured: true,
        status: 'ok',
        message: `Found ${deals.length} verified online listing${deals.length === 1 ? '' : 's'}. Confirm final pricing at checkout.`,
        deals,
        sources,
        checkedAt,
      };
      discoveryCache.set(cacheKey, response, DISCOVERY_CACHE_TTL_MS);
      return response;
    }
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return {
      configured: false,
      status: 'unavailable',
      message: 'Online deal discovery is not enabled yet. You can still track deals manually in the Tracked tab.',
      deals: [],
      sources: [],
      checkedAt,
    };
  }

  if (Date.now() < upstreamCooldownUntil) {
    return {
      configured: true,
      status: 'unavailable',
      message: 'Live price checks are temporarily paused. You can still track and update products manually.',
      deals: [],
      sources: [],
      checkedAt,
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: DISCOVERY_TIMEOUT_MS,
        retryOptions: { attempts: 1 },
      },
    });

    const qualityLabel =
      params.minQuality >= 8
        ? 'high/premium build quality'
        : params.minQuality >= 5
        ? 'balanced, reliable quality'
        : 'budget-friendly basic quality';

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: [
          'You are the deal discovery engine for Nexora fin-calculator.',
          'Search ONLY real, legitimate online product listings using Google Search.',
          'NEVER invent prices, product URLs, image URLs, availability, or ratings.',
          'Clearly label verificationStatus for each deal:',
          '- "verified": exact listed price directly confirmed in search result text.',
          '- "estimated": approximate price range or older cached mention.',
          '- "unverified": listing found but price cannot be confirmed.',
          'Return strictly valid JSON matching the schema.',
        ].join(' '),
        input: [
          `Find up to 6 real online product listings for: "${params.productName}".`,
          `Country: ${params.countryName}. Currency: ${params.currencyCode}.`,
          `Maximum target budget: ${params.maxBudget} ${params.currencyCode}.`,
          `Preferred minimum quality: ${params.minQuality}/10 (${qualityLabel}).`,
          `For each listing provide: name, priceText (exact price in ${params.currencyCode} or "Price unverified"), originalPriceText (only if explicitly verified, else ""), storeName, productUrl (real https link from search or ""), imageUrl (real https image URL from search or ""), availability (only if confirmed, else ""), verificationStatus ("verified" | "estimated" | "unverified"), notes (short 1-line quality/condition note).`,
        ].join('\n'),
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              deals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    priceText: { type: 'string' },
                    originalPriceText: { type: 'string' },
                    storeName: { type: 'string' },
                    productUrl: { type: 'string' },
                    imageUrl: { type: 'string' },
                    availability: { type: 'string' },
                    verificationStatus: { type: 'string' },
                    notes: { type: 'string' },
                  },
                  required: ['name', 'priceText', 'storeName', 'verificationStatus'],
                },
              },
            },
            required: ['deals'],
          },
        },
        store: false,
      }),
      DISCOVERY_TIMEOUT_MS,
      (lateErr) => {
        const lateMsg = lateErr instanceof Error ? lateErr.message : String(lateErr);
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(lateMsg)) {
          upstreamCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        }
      }
    );

    const sources = extractUrlCitations(interaction.steps);
    let parsed: { deals?: Array<Record<string, unknown>> } = { deals: [] };
    try {
      parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    } catch {
      console.error('[dealDiscoveryService] malformed JSON output');
      return {
        configured: true,
        status: 'unavailable',
        message: "Couldn't refresh deals right now. Showing your saved items.",
        deals: [],
        sources,
        checkedAt,
      };
    }

    const rawDeals = Array.isArray(parsed.deals) ? parsed.deals.slice(0, 6) : [];
    const deals: DiscoveredOnlineDeal[] = rawDeals
      .filter((d) => d && typeof d.name === 'string' && d.name.trim().length > 1)
      .map((d) => {
        const priceText =
          typeof d.priceText === 'string' && d.priceText.trim()
            ? d.priceText.trim().slice(0, 64)
            : 'Price unverified';
        const numericPrice = parsePriceNumber(priceText);
        const safeUrl = isValidSafeUrl(d.productUrl) ? d.productUrl : null;
        const safeImg = isValidSafeUrl(d.imageUrl) ? d.imageUrl : null;
        const rawStatus = typeof d.verificationStatus === 'string' ? d.verificationStatus.toLowerCase() : 'unverified';
        const verificationStatus: ServerPriceStatus =
          rawStatus === 'verified' && numericPrice !== null && safeUrl
            ? 'verified'
            : rawStatus === 'estimated' || (rawStatus === 'verified' && numericPrice !== null)
            ? 'estimated'
            : 'unverified';

        const rawOrig = typeof d.originalPriceText === 'string' ? d.originalPriceText.trim() : '';
        return {
          name: String(d.name).trim().slice(0, 180),
          priceText,
          numericPrice,
          originalPriceText: rawOrig && rawOrig.length <= 64 ? rawOrig : null,
          storeName:
            typeof d.storeName === 'string' && d.storeName.trim()
              ? d.storeName.trim().slice(0, 100)
              : 'Online retailer',
          sourceWebsite: extractHostname(safeUrl),
          productUrl: safeUrl,
          imageUrl: safeImg,
          availability:
            typeof d.availability === 'string' && d.availability.trim()
              ? d.availability.trim().slice(0, 80)
              : null,
          verificationStatus,
          lastCheckedAt: checkedAt,
          notes:
            typeof d.notes === 'string' && d.notes.trim()
              ? d.notes.trim().slice(0, 180)
              : 'Confirm final price and warranty on the seller page.',
        };
      });

    if (deals.length === 0) {
      return {
        configured: true,
        status: 'empty',
        message: 'No matching online deals were verified right now. Try adjusting your search or budget.',
        deals: [],
        sources,
        checkedAt,
      };
    }

    const result: DealDiscoveryResponse = {
      configured: true,
      status: 'ok',
      message: `Found ${deals.length} online listing${deals.length === 1 ? '' : 's'}. Always confirm final pricing on the retailer site.`,
      deals,
      sources,
      checkedAt,
    };
    discoveryCache.set(cacheKey, result, DISCOVERY_CACHE_TTL_MS);
    return result;
  } catch (err) {
    // Log strictly on the server; return friendly message to client
    const msg = err instanceof Error ? err.message : 'unknown error';
    const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    const isTimeout = msg === 'TIMEOUT' || /abort|timed?\s*out/i.test(msg);
    if (isQuota) {
      upstreamCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      console.warn('[dealDiscoveryService] upstream quota reached; pausing live lookups briefly.');
    } else if (isTimeout) {
      upstreamCooldownUntil = Date.now() + 30_000;
      console.warn('[dealDiscoveryService] upstream request timed out; falling back gracefully.');
    } else {
      console.warn('[dealDiscoveryService] unavailable:', msg.slice(0, 180));
    }
    return {
      configured: true,
      status: 'unavailable',
      message: isQuota
        ? 'Live price checks are temporarily paused. You can still track and update products manually.'
        : isTimeout
        ? 'Live price checks took too long right now. You can still track and update products manually.'
        : "Couldn't refresh deals right now. Showing your saved items.",
      deals: [],
      sources: [],
      checkedAt,
    };
  }
}
