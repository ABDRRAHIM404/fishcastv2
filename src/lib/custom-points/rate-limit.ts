/**
 * Simple in-memory fixed-window rate limiter.
 *
 * Serverless limitation: state lives in one function instance, so the
 * effective limit is per-instance, not global. It still stops a single
 * client from hammering the coordinate endpoint (and Open-Meteo) from
 * one connection; a shared store (Redis/Upstash) is the upgrade path.
 */
export interface RateLimiter {
  /** Returns true when the request is allowed. */
  check(key: string, now?: number): boolean;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
}): RateLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key: string, now: number = Date.now()): boolean {
      const bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + options.windowMs });
        // Opportunistic cleanup so the map cannot grow unbounded.
        if (buckets.size > 10000) {
          for (const [k, v] of buckets) {
            if (now >= v.resetAt) buckets.delete(k);
          }
        }
        return true;
      }
      if (bucket.count >= options.limit) return false;
      bucket.count += 1;
      return true;
    },
  };
}

/** Best-effort client IP from proxy headers; falls back to a shared bucket. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}
