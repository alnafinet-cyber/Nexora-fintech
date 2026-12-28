export type NewsCategory = 'All' | 'Finance' | 'Crypto' | 'Forex' | 'Global Markets';

export type ArticleCategory = Exclude<NewsCategory, 'All'>;

export const NEWS_CATEGORIES: readonly NewsCategory[] = [
  'All',
  'Finance',
  'Crypto',
  'Forex',
  'Global Markets',
] as const;

export interface MarketNewsItem {
  id: string;
  category: ArticleCategory;
  title: string;
  source: string;
  publishedAt: string; // ISO 8601 timestamp
  summary: string;
  body: string[];
  keyTakeaways?: string[];
  readTimeMinutes?: number;
  /** Optional verified external article URL supplied by a live news provider or Firestore. */
  url?: string;
  /** Marks bundled placeholder/sample articles shown before a live feed is connected. */
  isSample?: boolean;
}

export interface FetchMarketNewsParams {
  query?: string;
  category?: NewsCategory;
  signal?: AbortSignal;
}

export interface FetchMarketNewsResult {
  items: MarketNewsItem[];
  sourceMode: 'live' | 'sample';
  updatedAt: string;
}

/**
 * Configure this endpoint (e.g. '/api/market/news') or swap `loadFromCustomProvider`
 * to connect a live news API or Firestore collection (`market_news`) without changing UI code.
 */
const LIVE_NEWS_ENDPOINT = '';

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

export function getSampleMarketNews(): MarketNewsItem[] {
  return [
    {
      id: 'sample-fin-1',
      category: 'Finance',
      title: 'Central Banks Signal Steady Rate Path as Core Inflation Cools Gradually',
      source: 'Global Finance Desk',
      publishedAt: hoursAgoIso(2),
      readTimeMinutes: 3,
      summary:
        'Policymakers highlighted easing services inflation and resilient employment, keeping short-term rate expectations anchored heading into next quarter.',
      body: [
        'Recent economic briefings point to a more measured pace of inflation across major economies. While shelter and service costs remain watched closely, softer goods pricing has reduced pressure for abrupt policy shifts.',
        'For everyday savers and long-term planners, steady interest rates generally mean predictable deposit yields and fewer sharp swings in fixed-rate borrowing costs compared with the past two years.',
        'Market participants are now focusing on upcoming wage reports and quarterly consumer spending updates to gauge whether gradual rate normalization stays on track.',
      ],
      keyTakeaways: [
        'Core inflation trends are easing more evenly than headline prices.',
        'High-yield savings and bond yields remain competitive relative to historical averages.',
        'Households comparing loans should still verify total APR and fee schedules.',
      ],
      isSample: true,
    },
    {
      id: 'sample-crypto-1',
      category: 'Crypto',
      title: 'Spot Digital Asset Funds Record Consecutive Weeks of Steady Institutional Inflows',
      source: 'Digital Asset Brief',
      publishedAt: hoursAgoIso(4),
      readTimeMinutes: 2,
      summary:
        'Regulated investment vehicles tied to major cryptocurrencies saw renewed allocation interest alongside calmer weekend trading volatility.',
      body: [
        'Weekly fund flow summaries show consistent net additions across large-cap digital asset products as portfolio managers rebalance small alternative allocations.',
        'Analysts note that trading depth has improved during regular market hours, narrowing bid-ask spreads for mainstream investors using regulated accounts.',
        'Even with improving liquidity, digital assets remain substantially more volatile than broad index funds or cash equivalents, making position sizing essential.',
      ],
      keyTakeaways: [
        'Liquidity has concentrated in the largest, most widely regulated funds.',
        'Volatility remains elevated compared with traditional equities and bonds.',
      ],
      isSample: true,
    },
    {
      id: 'sample-global-1',
      category: 'Global Markets',
      title: 'Broad Equity Benchmarks Hold Firm on Stronger Earnings Guidance From Industrial Leaders',
      source: 'World Market Wire',
      publishedAt: hoursAgoIso(6),
      readTimeMinutes: 4,
      summary:
        'Diversified global indexes traded near recent highs after manufacturing and logistics companies raised full-year operating margin outlooks.',
      body: [
        'Equities across North America, Europe, and Asia found support as corporate updates pointed to normalizing supply chains and disciplined inventory management.',
        'Instead of relying solely on mega-cap technology names, market breadth has started widening into industrials, utilities, and healthcare suppliers.',
        'Long-term index investors generally benefit from broad diversification when sector leadership rotates across regions and industries.',
      ],
      keyTakeaways: [
        'Earnings breadth is improving beyond the largest technology stocks.',
        'Supply-chain stability is helping stabilize operating margins globally.',
      ],
      isSample: true,
    },
    {
      id: 'sample-forex-1',
      category: 'Forex',
      title: 'US Dollar Trades in Narrow Range Ahead of Key Currency Pair Data Releases',
      source: 'FX Daily Review',
      publishedAt: hoursAgoIso(8),
      readTimeMinutes: 2,
      summary:
        'EUR/USD, GBP/USD, and USD/JPY consolidated within tight weekly bands as traders weighed interest rate differentials across major central banks.',
      body: [
        'Foreign exchange volatility cooled ahead of a busy calendar of trade balance, inflation, and central bank commentary from Europe and Asia.',
        'Cross-border shoppers and freelancers converting income between currencies are seeing relatively stable mid-market rates compared with earlier peaks.',
        'When sending international transfers or purchasing abroad, comparing provider FX spreads often saves more than trying to time short-term currency ticks.',
      ],
      keyTakeaways: [
        'Rate differentials remain the primary driver behind major currency pairs.',
        'Transfer fees and hidden markups matter more for everyday FX users than intraday swings.',
      ],
      isSample: true,
    },
    {
      id: 'sample-fin-2',
      category: 'Finance',
      title: 'Household Budgeting Survey Shows Renewed Focus on Automated Emergency Reserves',
      source: 'Personal Wealth Journal',
      publishedAt: hoursAgoIso(12),
      readTimeMinutes: 3,
      summary:
        'More younger households are setting up recurring monthly transfers into liquid savings buckets before allocating money to discretionary spending.',
      body: [
        'A new consumer budgeting snapshot indicates that automated "pay yourself first" habits are outperforming manual end-of-month saving attempts across income brackets.',
        'Financial educators typically suggest starting with a manageable milestone—such as one month of essential expenses—before scaling toward three to six months of coverage.',
        'Separating emergency cash from everyday spending accounts also reduces impulse withdrawals while earning interest on idle balances.',
      ],
      keyTakeaways: [
        'Automating small, consistent transfers builds savings momentum faster.',
        'Keep emergency funds liquid and separate from daily checking accounts.',
      ],
      isSample: true,
    },
    {
      id: 'sample-crypto-2',
      category: 'Crypto',
      title: 'Layer-2 Payment Networks Push Average Settlement Fees Below a Single Cent',
      source: 'Blockchain Monitor',
      publishedAt: hoursAgoIso(18),
      readTimeMinutes: 3,
      summary:
        'Recent protocol upgrades lowered transaction congestion and expanded stablecoin transfer capacity across low-cost scaling networks.',
      body: [
        'Scaling upgrades deployed over the past year have dramatically reduced base transaction costs, making micro-transfers and cross-border tests more practical.',
        'Industry observers caution that network fees are only one part of real-world cost; users should still review on-ramp, off-ramp, and custody safeguards carefully.',
      ],
      keyTakeaways: [
        'Lower network fees improve usability for smaller on-chain transfers.',
        'Always verify wallet security and supported network chains before transferring funds.',
      ],
      isSample: true,
    },
    {
      id: 'sample-global-2',
      category: 'Global Markets',
      title: 'Gold Holds Safe-Haven Demand as Investors Balance Equity Exposure and Real Yields',
      source: 'Commodities Pulse',
      publishedAt: hoursAgoIso(24),
      readTimeMinutes: 2,
      summary:
        'Precious metals remained supported by steady central bank buying and cautious portfolio hedging amid shifting geopolitical headlines.',
      body: [
        'Gold prices stayed well-supported despite firm stock performance, reflecting ongoing demand from reserve managers diversifying currency holdings.',
        'Educators typically emphasize that commodities produce no dividends or coupons, so investors often treat them as a modest diversifier rather than a core growth engine.',
      ],
      keyTakeaways: [
        'Central bank diversification continues to anchor baseline gold demand.',
        'Precious metals are commonly used as portfolio hedges rather than income assets.',
      ],
      isSample: true,
    },
    {
      id: 'sample-forex-2',
      category: 'Forex',
      title: 'Asian Export Economies Watch Regional Currency Shifts Amid Trade Volume Recovery',
      source: 'Asia Pacific Desk',
      publishedAt: hoursAgoIso(36),
      readTimeMinutes: 3,
      summary:
        'Stronger electronics and consumer goods shipments helped stabilize emerging-market currencies across South and Southeast Asia this month.',
      body: [
        'Improved export orders have eased currency depreciation pressure across several regional economies, helping temper imported energy and food costs.',
        'Businesses sourcing goods internationally continue pairing local currency budgeting with conservative exchange-rate buffers to protect product margins.',
      ],
      keyTakeaways: [
        'Export rebounds help cushion regional currencies during dollar strength.',
        'Small importers benefit from adding modest FX buffers to unit-cost budgets.',
      ],
      isSample: true,
    },
  ];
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

function filterNewsItems(
  items: MarketNewsItem[],
  query: string,
  category: NewsCategory
): MarketNewsItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCategory = category === 'All' || item.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      item.title,
      item.summary,
      item.source,
      item.category,
      ...item.body,
      ...(item.keyTakeaways ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

/**
 * Optional hook for plugging in a live backend API or Firestore query later.
 * Returns null while no live provider endpoint is configured.
 */
async function loadFromCustomProvider(
  params: FetchMarketNewsParams
): Promise<MarketNewsItem[] | null> {
  if (!LIVE_NEWS_ENDPOINT) return null;

  const search = new URLSearchParams();
  if (params.query?.trim()) search.set('q', params.query.trim());
  if (params.category && params.category !== 'All') search.set('category', params.category);

  const response = await fetch(`${LIVE_NEWS_ENDPOINT}?${search.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: params.signal,
  });
  if (!response.ok) {
    throw new Error(`News feed request failed (${response.status})`);
  }

  const payload = (await response.json()) as { items?: MarketNewsItem[] };
  return Array.isArray(payload?.items) ? payload.items : [];
}

/**
 * Primary news loader used by the News tab UI.
 * Swap `loadFromCustomProvider` (or set `LIVE_NEWS_ENDPOINT`) to connect a live API or Firebase Firestore.
 */
export async function fetchMarketNews(
  params: FetchMarketNewsParams = {}
): Promise<FetchMarketNewsResult> {
  const query = params.query ?? '';
  const category = params.category ?? 'All';

  const liveItems = await loadFromCustomProvider(params);
  if (liveItems) {
    return {
      items: filterNewsItems(liveItems, query, category),
      sourceMode: 'live',
      updatedAt: new Date().toISOString(),
    };
  }

  const sampleItems = getSampleMarketNews();
  return {
    items: filterNewsItems(sampleItems, query, category),
    sourceMode: 'sample',
    updatedAt: new Date().toISOString(),
  };
}
