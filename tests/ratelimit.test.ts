/** AI rate limiter: sliding window behavior. */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { _resetRateLimits, checkRateLimit } from "../src/lib/ratelimit";

beforeEach(() => _resetRateLimits());

test("allows up to the limit, then blocks with a retry hint", () => {
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(checkRateLimit("u1", 5, 60_000, t0 + i).ok, true);
  }
  const blocked = checkRateLimit("u1", 5, 60_000, t0 + 10);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec >= 59 && blocked.retryAfterSec <= 60);
});

test("window slides: old calls expire and free capacity", () => {
  const t0 = 2_000_000;
  for (let i = 0; i < 5; i++) checkRateLimit("u2", 5, 60_000, t0 + i * 100);
  assert.equal(checkRateLimit("u2", 5, 60_000, t0 + 500).ok, false);
  // 61s after the first call, one slot has expired
  assert.equal(checkRateLimit("u2", 5, 60_000, t0 + 61_000).ok, true);
});

test("keys are independent (per user, per route)", () => {
  const t0 = 3_000_000;
  for (let i = 0; i < 5; i++) checkRateLimit("route-a:user1", 5, 60_000, t0 + i);
  assert.equal(checkRateLimit("route-a:user1", 5, 60_000, t0 + 10).ok, false);
  assert.equal(checkRateLimit("route-b:user1", 5, 60_000, t0 + 10).ok, true);
  assert.equal(checkRateLimit("route-a:user2", 5, 60_000, t0 + 10).ok, true);
});

test("remaining counts down accurately", () => {
  const t0 = 4_000_000;
  assert.equal(checkRateLimit("u3", 3, 60_000, t0).remaining, 2);
  assert.equal(checkRateLimit("u3", 3, 60_000, t0 + 1).remaining, 1);
  assert.equal(checkRateLimit("u3", 3, 60_000, t0 + 2).remaining, 0);
});
