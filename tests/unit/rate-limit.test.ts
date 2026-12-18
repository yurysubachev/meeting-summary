import { describe, expect, it } from "vitest";
import type { Limits } from "@/lib/config";
import { RateLimiter } from "@/lib/rate-limit";

const base: Limits = {
  maxChars: 50_000,
  perMinute: 100,
  perHour: 100,
  perDay: 100,
  globalPerDay: 100,
};

function clock(start = Date.UTC(2026, 11, 18, 12, 0, 0)) {
  let now = start;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("RateLimiter", () => {
  it("не больше N запросов в минуту с одного IP", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, perMinute: 2 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    expect(limiter.check("1.1.1.1").allowed).toBe(true);

    const third = limiter.check("1.1.1.1");
    expect(third).toMatchObject({ allowed: false, reason: "minute" });
    if (!third.allowed) expect(third.retryAfterSec).toBe(60);

    c.advance(61_000);
    expect(limiter.check("1.1.1.1").allowed).toBe(true);
  });

  it("счетчики по разным IP независимы", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, perMinute: 1 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    expect(limiter.check("1.1.1.1").allowed).toBe(false);
    expect(limiter.check("2.2.2.2").allowed).toBe(true);
  });

  it("лимит за час", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, perHour: 2 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    c.advance(61_000);
    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    c.advance(61_000);

    const third = limiter.check("1.1.1.1");
    expect(third).toMatchObject({ allowed: false, reason: "hour" });
    if (!third.allowed) expect(third.retryAfterSec).toBeGreaterThan(0);
  });

  it("лимит за сутки", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, perDay: 2 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    c.advance(2 * 60_000);
    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    c.advance(2 * 60_000);

    const third = limiter.check("1.1.1.1");
    expect(third).toMatchObject({ allowed: false, reason: "day" });
  });

  it("общий суточный лимит на все IP", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, globalPerDay: 2 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    expect(limiter.check("2.2.2.2").allowed).toBe(true);

    const third = limiter.check("3.3.3.3");
    expect(third).toMatchObject({ allowed: false, reason: "global" });
  });

  it("общий счетчик сбрасывается на следующий день", () => {
    const c = clock();
    const limiter = new RateLimiter({ ...base, globalPerDay: 1 }, c.now);

    expect(limiter.check("1.1.1.1").allowed).toBe(true);
    expect(limiter.check("2.2.2.2").allowed).toBe(false);

    c.advance(24 * 60 * 60 * 1000);
    expect(limiter.check("2.2.2.2").allowed).toBe(true);
  });
});
