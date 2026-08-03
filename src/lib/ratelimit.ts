/**
 * Per-user sliding-window rate limiter for the AI routes.
 * In-memory: on serverless each warm instance counts separately, which still
 * caps abuse effectively at small scale; swap the store for Upstash Redis
 * when traffic justifies it (the interface won't change).
 */

interface Window {
  stamps: number[];
}

const buckets = new Map<string, Window>();

export interface RateResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): RateResult {
  const w = buckets.get(key) ?? { stamps: [] };
  w.stamps = w.stamps.filter((t) => now - t < windowMs);
  if (w.stamps.length >= limit) {
    const oldest = w.stamps[0];
    buckets.set(key, w);
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }
  w.stamps.push(now);
  buckets.set(key, w);
  return { ok: true, remaining: limit - w.stamps.length, retryAfterSec: 0 };
}

/** Standard budget for AI endpoints: 30 calls per user per hour. */
export function checkAiLimit(userId: string, route: string): RateResult {
  return checkRateLimit(`${route}:${userId}`, 30, 60 * 60 * 1000);
}

export const RATE_LIMIT_MSG =
  "You've hit the hourly AI limit — take a breather and try again soon.";

/** test hook */
export function _resetRateLimits() {
  buckets.clear();
}
