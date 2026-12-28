const SEARCH_TIMEOUT_MS = 4_000;

function isSafeProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata & loopback addresses to prevent SSRF
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host === '127.0.0.1' ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isElasticsearchProxyConfigured(): boolean {
  const url = process.env.ELASTICSEARCH_PROXY_URL?.trim() || '';
  return Boolean(url && isSafeProxyUrl(url));
}

export interface SearchProxyResult {
  used: boolean;
  fallbackReason?: 'not_configured' | 'unavailable';
  hits?: Array<Record<string, unknown>>;
  total?: number;
}

export async function queryElasticsearchProxy(params: {
  userId: string;
  query: string;
  maxBudget?: number | null;
  minQuality?: number | null;
  sortBy?: string;
  pageSize?: number;
}): Promise<SearchProxyResult> {
  const proxyUrl = process.env.ELASTICSEARCH_PROXY_URL?.trim() || '';
  if (!proxyUrl || !isSafeProxyUrl(proxyUrl)) {
    return { used: false, fallbackReason: 'not_configured' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

  try {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        query: params.query.trim().toLowerCase(),
        maxBudget: params.maxBudget ?? undefined,
        minQuality: params.minQuality ?? undefined,
        sortBy: params.sortBy || 'newest',
        limit: Math.min(50, Math.max(1, params.pageSize ?? 20)),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error('[searchProxyService] proxy HTTP', res.status);
      return { used: false, fallbackReason: 'unavailable' };
    }
    const data = (await res.json()) as {
      hits?: Array<Record<string, unknown>>;
      total?: number;
    };
    if (!Array.isArray(data.hits)) {
      return { used: false, fallbackReason: 'unavailable' };
    }
    return {
      used: true,
      hits: data.hits,
      total: typeof data.total === 'number' ? data.total : data.hits.length,
    };
  } catch (err) {
    console.error('[searchProxyService] fallback triggered:', err instanceof Error ? err.message : 'timeout');
    return { used: false, fallbackReason: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}
