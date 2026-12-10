/**
 * 인메모리 토큰버킷 — 에이전트별 요청 횟수 제한.
 * 단일 인스턴스 전제(서버를 여러 대 띄우면 인스턴스마다 따로 계산된다).
 */
export class TokenBucketLimiter {
  private readonly buckets = new Map<string, { tokens: number; updatedAt: number }>();
  private readonly refillPerMs: number;

  constructor(private readonly capacity: number, windowMs: number) {
    this.refillPerMs = capacity / windowMs;
  }

  /** 토큰 1개 소비 시도. 실패하면 다음 토큰까지 남은 초(올림)를 돌려준다. */
  take(key: string, now: number = Date.now()): { ok: boolean; retryAfterSec: number } {
    const b = this.buckets.get(key) ?? { tokens: this.capacity, updatedAt: now };
    const elapsed = Math.max(0, now - b.updatedAt);
    b.tokens = Math.min(this.capacity, b.tokens + elapsed * this.refillPerMs);
    b.updatedAt = now;
    this.buckets.set(key, b);

    if (b.tokens >= 1) {
      b.tokens -= 1;
      return { ok: true, retryAfterSec: 0 };
    }
    const waitMs = (1 - b.tokens) / this.refillPerMs;
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) };
  }
}
