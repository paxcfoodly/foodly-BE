import { describe, it, expect } from 'vitest';
import { TokenBucketLimiter } from '../lib/haccp/rateLimiter';

// protects: 에이전트당 분당 60회 제한과 Retry-After 계산
// fails_when: 61번째 요청이 통과하거나, 시간이 지나도 회복되지 않거나, 다른 에이전트 한도를 공유하면
// no_claim: 다중 인스턴스 환경의 전역 제한은 보장하지 않음(단일 인스턴스 전제)
describe('TokenBucketLimiter', () => {
  const t0 = 1_000_000;

  it('분당 60회까지 허용하고 61번째는 거부한다', () => {
    const lim = new TokenBucketLimiter(60, 60_000);
    for (let i = 0; i < 60; i++) expect(lim.take('a', t0).ok).toBe(true);
    const r = lim.take('a', t0);
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBe(1);
  });

  it('시간이 지나면 토큰이 회복된다', () => {
    const lim = new TokenBucketLimiter(60, 60_000);
    for (let i = 0; i < 60; i++) lim.take('a', t0);
    expect(lim.take('a', t0).ok).toBe(false);
    expect(lim.take('a', t0 + 1_000).ok).toBe(true); // 1초에 1개 회복
  });

  it('키(에이전트)별로 한도가 분리된다', () => {
    const lim = new TokenBucketLimiter(60, 60_000);
    for (let i = 0; i < 60; i++) lim.take('a', t0);
    expect(lim.take('a', t0).ok).toBe(false);
    expect(lim.take('b', t0).ok).toBe(true);
  });
});
