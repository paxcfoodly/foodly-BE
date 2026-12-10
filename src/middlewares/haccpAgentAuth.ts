import { Request, Response, NextFunction } from 'express';
import { basePrisma } from '../config/database';
import { errorResponse } from '../types/apiResponse';
import { hashAgentKey } from '../lib/haccp/agentKey';
import { TokenBucketLimiter } from '../lib/haccp/rateLimiter';
import type { IngestAgent } from '../services/haccpIngestService';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      haccpAgent?: IngestAgent;
    }
  }
}

/**
 * 엣지 에이전트 인증 (X-Agent-Key). JWT 사용자 인증과 별개.
 * 키는 sha256 해시로만 조회하고, 회사 정보는 키에 묶인 에이전트 행에서만 얻는다(클라이언트 입력 불신).
 * 통과하면 에이전트별 토큰버킷으로 요청 횟수를 제한한다.
 */
export function createAgentAuth(limiter: TokenBucketLimiter) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.headers['x-agent-key'];
      const key = typeof header === 'string' ? header.trim() : '';
      if (!key) {
        res.status(401).json(errorResponse('X-Agent-Key 헤더가 필요합니다.'));
        return;
      }
      // 회사 컨텍스트가 없는 시스템 조회 (키 해시는 전역 유니크)
      const agent = await basePrisma.tbHaccpAgent.findUnique({
        where: { key_hash: hashAgentKey(key) },
        select: { agent_id: true, company_cd: true, use_yn: true },
      });
      if (!agent || agent.use_yn !== 'Y') {
        res.status(401).json(errorResponse('유효하지 않은 에이전트 키입니다.'));
        return;
      }
      const rl = limiter.take(String(agent.agent_id));
      if (!rl.ok) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        res.status(429).json(errorResponse('요청이 너무 많습니다. 잠시 후 다시 시도하세요.'));
        return;
      }
      req.haccpAgent = { agent_id: agent.agent_id, company_cd: agent.company_cd };
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** 운영용 인스턴스 — 에이전트당 분당 60회 */
export const haccpAgentAuth = createAgentAuth(new TokenBucketLimiter(60, 60_000));
