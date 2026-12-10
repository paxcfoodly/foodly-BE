import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { generateAgentKey, hashAgentKey } from '../lib/haccp/agentKey';

// protects: 에이전트 키 형식(fdk_ + base62 40자)과 sha256 해시 저장 규칙
// fails_when: 키 형식이 바뀌거나, 해시가 평문/다른 알고리즘이거나, 매번 같은 키가 나오면
// no_claim: 난수 품질(crypto.randomBytes 신뢰) 자체는 검증하지 않음
describe('haccp agentKey', () => {
  it('fdk_ 접두사 + base62 40자 형식의 키를 만든다', () => {
    const { key } = generateAgentKey();
    expect(key).toMatch(/^fdk_[A-Za-z0-9]{40}$/);
  });

  it('해시는 평문 키의 sha256 hex(64자)이다', () => {
    const { key, hash } = generateAgentKey();
    expect(hash).toBe(createHash('sha256').update(key).digest('hex'));
    expect(hash).toHaveLength(64);
    expect(hashAgentKey(key)).toBe(hash);
  });

  it('prefix는 키 앞 8자(화면 식별용)이다', () => {
    const { key, prefix } = generateAgentKey();
    expect(prefix).toBe(key.slice(0, 8));
  });

  it('호출할 때마다 다른 키가 나온다', () => {
    const keys = new Set(Array.from({ length: 50 }, () => generateAgentKey().key));
    expect(keys.size).toBe(50);
  });
});
