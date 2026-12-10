import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hashAgentKey } from '../lib/haccp/agentKey';
import { TokenBucketLimiter } from '../lib/haccp/rateLimiter';

const mockAgentFindUnique = vi.fn();
vi.mock('../config/database', () => ({
  default: {},
  basePrisma: { tbHaccpAgent: { findUnique: (...a: any[]) => mockAgentFindUnique(...a) } },
}));

import { createAgentAuth } from '../middlewares/haccpAgentAuth';

const KEY = 'fdk_' + 'A'.repeat(40);

function call(mw: any, key?: string) {
  const req: any = { headers: key ? { 'x-agent-key': key } : {} };
  const res: any = {
    statusCode: 0, body: null, headers: {} as Record<string, string>,
    status(c: number) { this.statusCode = c; return this; },
    json(p: unknown) { this.body = p; return this; },
    setHeader(k: string, v: string) { this.headers[k] = v; },
  };
  const next = vi.fn();
  return mw(req, res, next).then(() => ({ req, res, next }));
}

// protects: 수집 API 인증 — 키 해시 조회, 사용중지 차단, 에이전트별 429
// fails_when: 키 없이/틀린 키/중지 키로 통과하거나, 평문 키로 조회하거나, 한도 초과가 통과하면
// no_claim: 라우터 장착 순서는 라우트 통합 테스트에서 확인
describe('haccpAgentAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAgentFindUnique.mockResolvedValue({ agent_id: 7, company_cd: 'HACCPTEST', use_yn: 'Y' });
  });

  it('키 헤더가 없으면 401, DB 조회 없음', async () => {
    const { res, next } = await call(createAgentAuth(new TokenBucketLimiter(60, 60_000)));
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
    expect(mockAgentFindUnique).not.toHaveBeenCalled();
  });

  it('키는 sha256 해시로 조회한다', async () => {
    await call(createAgentAuth(new TokenBucketLimiter(60, 60_000)), KEY);
    expect(mockAgentFindUnique.mock.calls[0][0].where).toEqual({ key_hash: hashAgentKey(KEY) });
  });

  it('없는 키는 401', async () => {
    mockAgentFindUnique.mockResolvedValue(null);
    const { res, next } = await call(createAgentAuth(new TokenBucketLimiter(60, 60_000)), KEY);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('사용 중지된 키는 401', async () => {
    mockAgentFindUnique.mockResolvedValue({ agent_id: 7, company_cd: 'HACCPTEST', use_yn: 'N' });
    const { res, next } = await call(createAgentAuth(new TokenBucketLimiter(60, 60_000)), KEY);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('정상 키면 req.haccpAgent를 채우고 통과', async () => {
    const { req, next } = await call(createAgentAuth(new TokenBucketLimiter(60, 60_000)), KEY);
    expect(next).toHaveBeenCalledWith();
    expect(req.haccpAgent).toEqual({ agent_id: 7, company_cd: 'HACCPTEST' });
  });

  it('한도를 넘으면 429 + Retry-After', async () => {
    const mw = createAgentAuth(new TokenBucketLimiter(2, 60_000));
    await call(mw, KEY);
    await call(mw, KEY);
    const { res, next } = await call(mw, KEY);
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers['Retry-After'])).toBeGreaterThanOrEqual(1);
    expect(next).not.toHaveBeenCalled();
  });
});
