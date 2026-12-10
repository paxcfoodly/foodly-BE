import { createHash, randomBytes } from 'node:crypto';

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const KEY_BODY_LEN = 40;

/** 평문 에이전트 키의 sha256 hex — DB에는 이 값만 저장한다 */
export function hashAgentKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/**
 * 엣지 에이전트 키 생성. 평문 키는 발급 응답에서 1회만 노출하고 저장하지 않는다.
 * 형식: fdk_ + base62 40자 (모듈로 편향을 피하려 248 이상 바이트는 버림)
 */
export function generateAgentKey(): { key: string; hash: string; prefix: string } {
  let body = '';
  while (body.length < KEY_BODY_LEN) {
    for (const b of randomBytes(64)) {
      if (b < 248 && body.length < KEY_BODY_LEN) body += BASE62[b % 62];
    }
  }
  const key = `fdk_${body}`;
  return { key, hash: hashAgentKey(key), prefix: key.slice(0, 8) };
}
