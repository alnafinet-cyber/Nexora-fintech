import { TTLCache } from './cache.ts';
import { isValidSafeUrl } from './store.ts';

export interface MarketQuote {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  change: number | null;
  changePercent: number | null;
  high: number | null;
  low: number | null;
  open: number | null;
  previousClose: number | null;
  updatedAt: string;
  provider: 'finnhub' | 'alphavantage';
  dataDelayNote: string;
}

export interface MarketHistoryPoint {
  date: string;
  close: number;
  volume?: number;
}

export interface CompanyFundamentals {
  symbol: string;
  name: string;
  sector?: string;
  marketCap?: string;
  revenueTTM?: string;
  profitMargin?: string;
  debtToEquity?: string;
  peRatio?: string;
  week52High?: string;
  week52Low?: string;
  provider: 'finnhub' | 'alphavantage';
}

export interface MarketNewsItem {
  headline: string;
  source: string;
  url: string;
  publishedAt: string;
  summary: string;
}

const marketCache = new TTLCache<unknown>(300);
const QUOTE_TTL_MS = 1000 * 60 * 3; // 3 minutes
const HISTORY_TTL_MS = 1000 * 60 * 30; // 30 minutes
const FUNDAMENTALS_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const NEWS_TTL_MS = 1000 * 60 * 15; // 15 minutes

const SYMBOL_RE = /^[A-Z0-9.\-^]{1,12}$/;

export function normalizeSymbol(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  return SYMBOL_RE.test(cleaned) ? cleaned : null;
}

export function getMarketProviderStatus(): {
  configured: boolean;
  providers: Array<'finnhub' | 'alphavantage'>;
} {
  const providers: Array<'finnhub' | 'alphavantage'> = [];
  if (process.env.FINNHUB_API_KEY?.trim()) providers.push('finnhub');
  if (process.env.ALPHA_VANTAGE_API_KEY?.trim()) providers.push('alphavantage');
  return { configured: providers.length > 0, providers };
}

function fmtCompact(val: unknown, suffix = ''): string | undefined {
  const n = Number(val);
  if (!Number.isFinite(n) || n === 0) return undefined;
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T${suffix}`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B${suffix}`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M${suffix}`;
  return `${n.toFixed(2)}${suffix}`;
}

export async function fetchMarketSnapshot(rawSymbol: string): Promise<{
  configured: boolean;
  quote: MarketQuote | null;
  history: MarketHistoryPoint[];
  fundamentals: CompanyFundamentals | null;
  news: MarketNewsItem[];
  dataDelayNote: string;
}> {
  const symbol = normalizeSymbol(rawSymbol);
  const dataDelayNote =
    'Market data may be delayed up to 15 minutes depending on exchange and free-tier provider limits. Informational only — never guaranteed returns.';
  if (!symbol) {
    return { configured: getMarketProviderStatus().configured, quote: null, history: [], fundamentals: null, news: [], dataDelayNote };
  }

  const finnhubKey = process.env.FINNHUB_API_KEY?.trim() || '';
  const avKey = process.env.ALPHA_VANTAGE_API_KEY?.trim() || '';
  if (!finnhubKey && !avKey) {
    return { configured: false, quote: null, history: [], fundamentals: null, news: [], dataDelayNote };
  }

  let quote: MarketQuote | null = marketCache.get(`quote:${symbol}`) as MarketQuote | null;
  let history: MarketHistoryPoint[] = (marketCache.get(`hist:${symbol}`) as MarketHistoryPoint[] | null) || [];
  let fundamentals: CompanyFundamentals | null = marketCache.get(`fund:${symbol}`) as CompanyFundamentals | null;
  let news: MarketNewsItem[] = (marketCache.get(`news:${symbol}`) as MarketNewsItem[] | null) || [];

  // Finnhub: quote, profile/metrics, news
  if (finnhubKey) {
    try {
      if (!quote) {
        const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(finnhubKey)}`);
        if (res.ok) {
          const data = (await res.json()) as { c?: number; d?: number; dp?: number; h?: number; l?: number; o?: number; pc?: number; t?: number };
          if (typeof data.c === 'number' && data.c > 0) {
            quote = {
              symbol,
              name: symbol,
              currency: 'USD',
              price: data.c,
              change: typeof data.d === 'number' ? data.d : null,
              changePercent: typeof data.dp === 'number' ? data.dp : null,
              high: typeof data.h === 'number' ? data.h : null,
              low: typeof data.l === 'number' ? data.l : null,
              open: typeof data.o === 'number' ? data.o : null,
              previousClose: typeof data.pc === 'number' ? data.pc : null,
              updatedAt: data.t ? new Date(data.t * 1000).toISOString() : new Date().toISOString(),
              provider: 'finnhub',
              dataDelayNote,
            };
            marketCache.set(`quote:${symbol}`, quote, QUOTE_TTL_MS);
          }
        }
      }

      if (!fundamentals) {
        const [profRes, metricRes] = await Promise.all([
          fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(finnhubKey)}`),
          fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all&token=${encodeURIComponent(finnhubKey)}`),
        ]);
        const prof = profRes.ok ? ((await profRes.json()) as { name?: string; finnhubIndustry?: string; marketCapitalization?: number }) : {};
        const met = metricRes.ok ? ((await metricRes.json()) as { metric?: Record<string, number> }) : {};
        const m = met.metric || {};
        if (prof.name || Object.keys(m).length > 0) {
          fundamentals = {
            symbol,
            name: prof.name || symbol,
            sector: prof.finnhubIndustry || undefined,
            marketCap: prof.marketCapitalization ? fmtCompact(prof.marketCapitalization * 1e6) : undefined,
            revenueTTM: m.revenuePerShareTTM ? `${m.revenuePerShareTTM.toFixed(2)} / share (TTM)` : undefined,
            profitMargin: typeof m.netProfitMarginTTM === 'number' ? `${m.netProfitMarginTTM.toFixed(2)}%` : undefined,
            debtToEquity: typeof m.totalDebtToEquityQuarterly === 'number' ? `${m.totalDebtToEquityQuarterly.toFixed(2)}` : undefined,
            peRatio: typeof m.peNormalizedAnnual === 'number' ? m.peNormalizedAnnual.toFixed(2) : undefined,
            week52High: typeof m['52WeekHigh'] === 'number' ? m['52WeekHigh'].toFixed(2) : undefined,
            week52Low: typeof m['52WeekLow'] === 'number' ? m['52WeekLow'].toFixed(2) : undefined,
            provider: 'finnhub',
          };
          if (quote && prof.name) quote.name = prof.name;
          marketCache.set(`fund:${symbol}`, fundamentals, FUNDAMENTALS_TTL_MS);
        }
      }

      if (news.length === 0) {
        const to = new Date().toISOString().slice(0, 10);
        const from = new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString().slice(0, 10);
        const newsRes = await fetch(
          `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}&token=${encodeURIComponent(finnhubKey)}`
        );
        if (newsRes.ok) {
          const items = (await newsRes.json()) as Array<{ headline?: string; source?: string; url?: string; datetime?: number; summary?: string }>;
          news = (Array.isArray(items) ? items : [])
            .filter((n) => n.headline && isValidSafeUrl(n.url))
            .slice(0, 6)
            .map((n) => ({
              headline: String(n.headline).slice(0, 180),
              source: String(n.source || 'News source').slice(0, 60),
              url: String(n.url),
              publishedAt: n.datetime ? new Date(n.datetime * 1000).toISOString().slice(0, 10) : to,
              summary: String(n.summary || '').slice(0, 260),
            }));
          marketCache.set(`news:${symbol}`, news, NEWS_TTL_MS);
        }
      }
    } catch {
      // Fall through cleanly to Alpha Vantage if configured
    }
  }

  // Alpha Vantage: historical daily series + fallback quote/fundamentals
  if (avKey) {
    try {
      if (history.length === 0) {
        const histRes = await fetch(
          `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=compact&apikey=${encodeURIComponent(avKey)}`
        );
        if (histRes.ok) {
          const json = (await histRes.json()) as { 'Time Series (Daily)'?: Record<string, Record<string, string>> };
          const series = json['Time Series (Daily)'];
          if (series && typeof series === 'object') {
            history = Object.entries(series)
              .slice(0, 60)
              .reverse()
              .map(([date, bar]) => ({
                date,
                close: Number(bar['4. close']),
                volume: Number(bar['5. volume']) || undefined,
              }))
              .filter((p) => Number.isFinite(p.close) && p.close > 0);
            marketCache.set(`hist:${symbol}`, history, HISTORY_TTL_MS);
          }
        }
      }

      if (!quote && history.length > 0) {
        const latest = history[history.length - 1];
        const prev = history.length > 1 ? history[history.length - 2] : null;
        const change = prev ? latest.close - prev.close : null;
        const changePercent = prev && prev.close > 0 ? ((latest.close - prev.close) / prev.close) * 100 : null;
        quote = {
          symbol,
          name: symbol,
          currency: 'USD',
          price: latest.close,
          change,
          changePercent,
          high: null,
          low: null,
          open: null,
          previousClose: prev ? prev.close : null,
          updatedAt: latest.date,
          provider: 'alphavantage',
          dataDelayNote,
        };
        marketCache.set(`quote:${symbol}`, quote, QUOTE_TTL_MS);
      }

      if (!fundamentals) {
        const ovRes = await fetch(
          `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(avKey)}`
        );
        if (ovRes.ok) {
          const ov = (await ovRes.json()) as Record<string, string>;
          if (ov.Symbol) {
            fundamentals = {
              symbol: ov.Symbol,
              name: ov.Name || symbol,
              sector: ov.Sector || undefined,
              marketCap: fmtCompact(ov.MarketCapitalization),
              revenueTTM: fmtCompact(ov.RevenueTTM),
              profitMargin: ov.ProfitMargin ? `${(Number(ov.ProfitMargin) * 100).toFixed(2)}%` : undefined,
              peRatio: ov.PERatio && ov.PERatio !== 'None' ? ov.PERatio : undefined,
              week52High: ov['52WeekHigh'] || undefined,
              week52Low: ov['52WeekLow'] || undefined,
              provider: 'alphavantage',
            };
            if (quote && ov.Name) quote.name = ov.Name;
            marketCache.set(`fund:${symbol}`, fundamentals, FUNDAMENTALS_TTL_MS);
          }
        }
      }
    } catch {
      // Return whatever partial real data was fetched
    }
  }

  return {
    configured: true,
    quote,
    history,
    fundamentals,
    news,
    dataDelayNote,
  };
}
