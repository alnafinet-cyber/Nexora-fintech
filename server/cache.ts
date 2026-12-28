import type { Request, Response, NextFunction } from 'express';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Bounded in-memory TTL cache to reduce external API quota usage and latency.
 */
export class TTLCache<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 400) {
    this.maxEntries = maxEntries;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  size(): number {
    return this.store.size;
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Sliding-window per-key rate limiter middleware for API endpoints.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as { user?: { id?: string } }).user?.id;
    const clientKey = `${options.keyPrefix}:${userId || req.ip || 'unknown'}`;
    const now = Date.now();
    const bucket = buckets.get(clientKey);

    if (!bucket || bucket.resetAt <= now) {
      // Periodically prune expired buckets to bound memory
      if (buckets.size > 2000) {
        for (const [k, v] of buckets) {
          if (v.resetAt <= now) buckets.delete(k);
        }
      }
      buckets.set(clientKey, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - 1));
      return next();
    }

    if (bucket.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
    }

    bucket.count += 1;
    res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - bucket.count));
    return next();
  };
}
