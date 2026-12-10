import { describe, it, expect } from 'vitest';
import { parseSensorSpec, makeValue } from '../lib/haccp/simulatorLib';

// protects: 시뮬레이터 센서 지정 문법과 정상/이탈 값 생성 (수집업체 미팅 데모용)
// fails_when: 지정 문법 파싱이 틀리거나, 정상값이 범위를 벗어나거나, 이탈값이 범위 안이거나, 금속검출이 0/1 외 값이면
// no_claim: 네트워크 전송·재시도는 수동 실행으로 확인
describe('haccp simulator lib', () => {
  it('센서 지정 문자열 파싱', () => {
    expect(parseSensorSpec('GW01-TEMP-1:temp:90-100,GW01-MD-1:metal')).toEqual([
      { id: 'GW01-TEMP-1', kind: 'temp', min: 90, max: 100 },
      { id: 'GW01-MD-1', kind: 'metal' },
    ]);
  });

  it('음수·소수 범위 허용', () => {
    expect(parseSensorSpec('R1:temp:-5.5-4')).toEqual([{ id: 'R1', kind: 'temp', min: -5.5, max: 4 }]);
  });

  it('잘못된 지정은 오류', () => {
    expect(() => parseSensorSpec('X:temp')).toThrow();
    expect(() => parseSensorSpec('X:foo')).toThrow();
    expect(() => parseSensorSpec('')).toThrow();
  });

  it('temp: 정상은 범위 안, 이탈은 범위 밖', () => {
    const s = { id: 'T', kind: 'temp' as const, min: 90, max: 100 };
    for (let i = 0; i < 200; i++) {
      const ok = makeValue(s, false);
      expect(ok).toBeGreaterThanOrEqual(90);
      expect(ok).toBeLessThanOrEqual(100);
      const bad = makeValue(s, true) as number;
      expect(bad < 90 || bad > 100).toBe(true);
    }
  });

  it('metal: 정상 0, 이탈 1 (인증원 테스트서버는 0/1만 허용)', () => {
    const s = { id: 'M', kind: 'metal' as const };
    expect(makeValue(s, false)).toBe(0);
    expect(makeValue(s, true)).toBe(1);
  });
});
