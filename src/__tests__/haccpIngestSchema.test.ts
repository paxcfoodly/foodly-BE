import { describe, it, expect } from 'vitest';
import { parseIngestBody } from '../lib/haccp/ingestSchema';

const NOW = new Date('2026-12-14T10:00:00+09:00');
const rec = (over: Record<string, unknown> = {}) => ({
  sensor_id: 'GW01-TEMP-1',
  value: 95.3,
  measured_at: '2026-12-14T09:59:00+09:00',
  ...over,
});

// protects: 수집 API 본문 규칙(건수 1~500, 레코드별 부분 수용, 시간 범위·타임존 필수)
// fails_when: 잘못된 레코드가 통과하거나, 하나의 오류로 정상 레코드까지 거부되거나, 건수 제한이 풀리면
// no_claim: DB 저장·중복 제거는 서비스 테스트(haccpIngestService)에서 검증
describe('parseIngestBody', () => {
  it('정상 레코드 2건은 모두 valid', () => {
    const r = parseIngestBody({ agent_ver: '1.0.0', records: [rec(), rec({ sensor_id: 'GW01-MD-1', value: 0 })] }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valid).toHaveLength(2);
    expect(r.rejected).toEqual([]);
    expect(r.valid[0]).toMatchObject({ index: 0, sensor_id: 'GW01-TEMP-1', value: '95.3' });
    expect(r.valid[0].measured_at.toISOString()).toBe('2026-12-14T00:59:00.000Z');
  });

  it('records가 없거나 비었으면 본문 오류', () => {
    expect(parseIngestBody({}, NOW).ok).toBe(false);
    expect(parseIngestBody({ records: [] }, NOW).ok).toBe(false);
    expect(parseIngestBody(null, NOW).ok).toBe(false);
  });

  it('501건이면 본문 오류(전체 거부)', () => {
    const r = parseIngestBody({ records: Array.from({ length: 501 }, () => rec()) }, NOW);
    expect(r.ok).toBe(false);
  });

  it('500건은 허용', () => {
    const r = parseIngestBody({ records: Array.from({ length: 500 }, () => rec()) }, NOW);
    expect(r.ok && r.valid.length).toBe(500);
  });

  it('타임존 없는 measured_at은 해당 레코드만 rejected', () => {
    const r = parseIngestBody({ records: [rec(), rec({ measured_at: '2026-12-14T09:59:00' })] }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valid.map((v) => v.index)).toEqual([0]);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0].index).toBe(1);
    expect(r.rejected[0].reason).toContain('measured_at');
  });

  it('7일 초과 과거, 5분 초과 미래는 rejected / 경계값은 허용', () => {
    const r = parseIngestBody({
      records: [
        rec({ measured_at: '2026-12-06T10:00:00+09:00' }), // 8일 전
        rec({ measured_at: '2026-12-14T10:10:00+09:00' }), // 10분 후
        rec({ measured_at: '2026-12-07T10:00:00+09:00' }), // 정확히 7일 전
        rec({ measured_at: '2026-12-14T10:05:00+09:00' }), // 정확히 5분 후
      ],
    }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rejected.map((x) => x.index)).toEqual([0, 1]);
    expect(r.valid.map((x) => x.index)).toEqual([2, 3]);
  });

  it('sensor_id 형식 위반(공백·한글·101자)은 rejected', () => {
    const r = parseIngestBody({
      records: [rec({ sensor_id: 'GW 01' }), rec({ sensor_id: '센서1' }), rec({ sensor_id: 'a'.repeat(101) }), rec({ sensor_id: 'GW01.T:1-a_b' })],
    }, NOW);
    expect(r.ok && r.rejected.map((x) => x.index)).toEqual([0, 1, 2]);
  });

  it('value: 숫자/문자열 허용, 51자 문자열·NaN·누락·객체는 rejected', () => {
    const r = parseIngestBody({
      records: [rec({ value: 'Y' }), rec({ value: 'x'.repeat(51) }), rec({ value: undefined }), rec({ value: { v: 1 } }), rec({ value: -1 })],
    }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valid.map((x) => [x.index, x.value])).toEqual([[0, 'Y'], [4, '-1']]);
    expect(r.rejected.map((x) => x.index)).toEqual([1, 2, 3]);
  });

  it('공백뿐인 문자열 value는 rejected, 앞뒤 공백은 제거해 저장', () => {
    const r = parseIngestBody({ records: [rec({ value: '   ' }), rec({ value: ' Y ' })] }, NOW);
    expect(r.ok && r.rejected.map((x) => x.index)).toEqual([0]);
    expect(r.ok && r.valid.map((x) => x.value)).toEqual(['Y']);
  });

  it('msg_id는 선택, 101자면 rejected', () => {
    const r = parseIngestBody({ records: [rec({ msg_id: 'm-1' }), rec({ msg_id: 'm'.repeat(101) })] }, NOW);
    expect(r.ok && r.valid[0].msg_id).toBe('m-1');
    expect(r.ok && r.rejected.map((x) => x.index)).toEqual([1]);
  });
});
