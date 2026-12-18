import { readLimits, type Limits } from "./config";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Максимум IP-адресов, для которых храним историю запросов. */
const MAX_TRACKED_IPS = 5_000;

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSec: number; reason: "minute" | "hour" | "day" | "global" };

/**
 * Ограничитель частоты в памяти процесса:
 * скользящие окна на IP (минута, час, сутки) и общий суточный счетчик приложения.
 * Подходит для одного контейнера; при горизонтальном масштабировании
 * нужно вынести в Redis (см. README, «Ограничения»).
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private globalDay: string;
  private globalCount = 0;

  constructor(
    private readonly limits: Limits,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.globalDay = this.dayKey(this.now());
  }

  check(ip: string): RateLimitDecision {
    const now = this.now();
    this.rotateGlobalDay(now);

    const history = this.prune(ip, now);

    const inMinute = history.filter((t) => now - t < MINUTE);
    if (inMinute.length >= this.limits.perMinute) {
      return {
        allowed: false,
        reason: "minute",
        retryAfterSec: this.secondsUntil(inMinute[0] + MINUTE, now),
      };
    }

    const inHour = history.filter((t) => now - t < HOUR);
    if (inHour.length >= this.limits.perHour) {
      return {
        allowed: false,
        reason: "hour",
        retryAfterSec: this.secondsUntil(inHour[0] + HOUR, now),
      };
    }

    if (history.length >= this.limits.perDay) {
      return {
        allowed: false,
        reason: "day",
        retryAfterSec: this.secondsUntil(history[0] + DAY, now),
      };
    }

    if (this.globalCount >= this.limits.globalPerDay) {
      return { allowed: false, reason: "global", retryAfterSec: 3600 };
    }

    history.push(now);
    this.hits.set(ip, history);
    this.globalCount += 1;

    if (this.hits.size > MAX_TRACKED_IPS) {
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }

    return { allowed: true };
  }

  /** Текущее состояние для отладки и тестов. */
  snapshot(): { trackedIps: number; globalCount: number } {
    return { trackedIps: this.hits.size, globalCount: this.globalCount };
  }

  private prune(ip: string, now: number): number[] {
    const history = this.hits.get(ip) ?? [];
    const fresh = history.filter((t) => now - t < DAY);
    if (fresh.length === 0) this.hits.delete(ip);
    return fresh;
  }

  private rotateGlobalDay(now: number): void {
    const today = this.dayKey(now);
    if (today !== this.globalDay) {
      this.globalDay = today;
      this.globalCount = 0;
    }
  }

  private dayKey(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
  }

  private secondsUntil(timestamp: number, now: number): number {
    return Math.max(1, Math.ceil((timestamp - now) / 1000));
  }
}

let instance: RateLimiter | undefined;

export function getLimiter(): RateLimiter {
  if (!instance) instance = new RateLimiter(readLimits());
  return instance;
}

/** Сброс синглтона – нужен только тестам. */
export function resetLimiter(): void {
  instance = undefined;
}
