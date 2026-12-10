import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getTenantContext } from '../middlewares/tenantContext';

const mockSensorFindMany = vi.fn();
const mockSensorCreateMany = vi.fn();
const mockSensorUpdateMany = vi.fn();
const mockMeasCreateMany = vi.fn();
const mockAgentUpdateMany = vi.fn();
const ctxSeen: Array<string | null | undefined> = [];

vi.mock('../config/database', () => ({
  default: {
    tbHaccpSensor: {
      findMany: (...a: any[]) => mockSensorFindMany(...a),
      createMany: (...a: any[]) => mockSensorCreateMany(...a),
      updateMany: (...a: any[]) => mockSensorUpdateMany(...a),
    },
    tbHaccpMeasurement: {
      createMany: (...a: any[]) => {
        ctxSeen.push(getTenantContext()?.companyCd);
        return mockMeasCreateMany(...a);
      },
    },
    tbHaccpAgent: { updateMany: (...a: any[]) => mockAgentUpdateMany(...a) },
  },
}));

import { ingest, heartbeat } from '../services/haccpIngestService';

const NOW = new Date('2026-12-14T10:00:00+09:00');
const AGENT = { agent_id: 7, company_cd: 'HACCPTEST' };
const rec = (over: Record<string, unknown> = {}) => ({
  sensor_id: 'GW01-TEMP-1',
  value: 95.3,
  measured_at: '2026-12-14T09:59:00+09:00',
  ...over,
});

// protects: 수집 저장 규칙 — 센서 자동등록(UNMAPPED), 매핑 스냅샷(PENDING), 중복 집계, 회사 컨텍스트
// fails_when: 처음 보는 센서가 등록 안 되거나, 미매핑 데이터가 PENDING이 되거나, 다른 회사 컨텍스트로 저장되면
// no_claim: 실제 DB 유니크 제약 동작(createMany skipDuplicates)은 마이그레이션 로컬 검증으로 확인
describe('haccpIngestService.ingest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ctxSeen.length = 0;
    mockSensorFindMany.mockResolvedValue([]);
    mockSensorCreateMany.mockResolvedValue({ count: 0 });
    mockSensorUpdateMany.mockResolvedValue({ count: 1 });
    mockAgentUpdateMany.mockResolvedValue({ count: 1 });
    mockMeasCreateMany.mockImplementation(async (a: any) => ({ count: a.data.length }));
  });

  it('본문 오류면 400을 던지고 DB를 건드리지 않는다', async () => {
    await expect(ingest(AGENT, { records: [] }, { now: NOW })).rejects.toMatchObject({ statusCode: 400 });
    expect(mockMeasCreateMany).not.toHaveBeenCalled();
  });

  it('처음 보는 센서는 UNMAPPED로 자동 등록되고 측정값도 UNMAPPED로 저장된다', async () => {
    const r = await ingest(AGENT, { records: [rec()] }, { now: NOW });
    expect(mockSensorCreateMany).toHaveBeenCalledTimes(1);
    const sArg = mockSensorCreateMany.mock.calls[0][0];
    expect(sArg.skipDuplicates).toBe(true);
    expect(sArg.data).toEqual([{ sensor_id: 'GW01-TEMP-1', agent_id: 7, map_status: 'UNMAPPED' }]);
    const m = mockMeasCreateMany.mock.calls[0][0].data[0];
    expect(m).toMatchObject({ agent_id: 7, sensor_id: 'GW01-TEMP-1', msrmt_vl: '95.3', send_status: 'UNMAPPED' });
    expect(m.infra_id).toBeNull();
    expect(r).toEqual({ accepted: 1, duplicates: 0, rejected: [] });
  });

  it('매핑된 센서는 설비·한계기준 항목을 스냅샷해 PENDING으로 저장한다', async () => {
    mockSensorFindMany.mockResolvedValue([
      { sensor_id: 'GW01-TEMP-1', map_status: 'MAPPED', infra_id: 'CH05', limit_crtr_artcl_cd: 'CH007' },
    ]);
    await ingest(AGENT, { records: [rec()] }, { now: NOW });
    expect(mockSensorCreateMany).not.toHaveBeenCalled();
    const m = mockMeasCreateMany.mock.calls[0][0].data[0];
    expect(m).toMatchObject({ send_status: 'PENDING', infra_id: 'CH05', limit_crtr_artcl_cd: 'CH007' });
  });

  it('사용 중지(DISABLED) 센서 데이터는 저장하되 전송 대상이 아니다(UNMAPPED)', async () => {
    mockSensorFindMany.mockResolvedValue([
      { sensor_id: 'GW01-TEMP-1', map_status: 'DISABLED', infra_id: 'CH05', limit_crtr_artcl_cd: 'CH007' },
    ]);
    await ingest(AGENT, { records: [rec()] }, { now: NOW });
    expect(mockMeasCreateMany.mock.calls[0][0].data[0]).toMatchObject({ send_status: 'UNMAPPED', infra_id: null });
  });

  it('msg_id 중복으로 건너뛴 건수는 duplicates로 집계한다', async () => {
    mockMeasCreateMany.mockResolvedValue({ count: 1 });
    const r = await ingest(AGENT, { records: [rec({ msg_id: 'a' }), rec({ msg_id: 'a' })] }, { now: NOW });
    expect(mockMeasCreateMany.mock.calls[0][0].skipDuplicates).toBe(true);
    expect(mockMeasCreateMany.mock.calls[0][0].data[0].client_msg_id).toBe('a');
    expect(r).toEqual({ accepted: 1, duplicates: 1, rejected: [] });
  });

  it('잘못된 레코드는 rejected로 돌려주고 나머지는 저장한다', async () => {
    const r = await ingest(AGENT, { records: [rec(), rec({ sensor_id: 'bad id' })] }, { now: NOW });
    expect(mockMeasCreateMany.mock.calls[0][0].data).toHaveLength(1);
    expect(r.accepted).toBe(1);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0].index).toBe(1);
  });

  it('유효 레코드가 0건이면 저장 없이 rejected만 돌려준다', async () => {
    const r = await ingest(AGENT, { records: [rec({ sensor_id: 'bad id' })] }, { now: NOW });
    expect(mockMeasCreateMany).not.toHaveBeenCalled();
    expect(r).toMatchObject({ accepted: 0, duplicates: 0 });
  });

  it('에이전트 소속 회사 컨텍스트에서 저장한다', async () => {
    await ingest(AGENT, { records: [rec()] }, { now: NOW });
    expect(ctxSeen).toEqual(['HACCPTEST']);
  });

  it('센서마다 가장 최근 측정값으로 last_value를 갱신한다', async () => {
    await ingest(AGENT, {
      records: [
        rec({ value: 91, measured_at: '2026-12-14T09:58:00+09:00' }),
        rec({ value: 93, measured_at: '2026-12-14T09:59:30+09:00' }),
        rec({ value: 92, measured_at: '2026-12-14T09:59:00+09:00' }),
      ],
    }, { now: NOW });
    expect(mockSensorUpdateMany).toHaveBeenCalledTimes(1);
    const u = mockSensorUpdateMany.mock.calls[0][0];
    expect(u.where).toEqual({ sensor_id: 'GW01-TEMP-1' });
    expect(u.data.last_value).toBe('93');
    expect(u.data.last_measured_dt.toISOString()).toBe('2026-12-14T00:59:30.000Z');
  });

  it('에이전트 last_seen·버전·IP를 갱신한다', async () => {
    await ingest(AGENT, { agent_ver: '1.2.0', records: [rec()] }, { now: NOW, ip: '1.2.3.4' });
    const a = mockAgentUpdateMany.mock.calls[0][0];
    expect(a.where).toEqual({ agent_id: 7 });
    expect(a.data).toMatchObject({ last_seen_dt: NOW, agent_ver: '1.2.0', last_ip: '1.2.3.4' });
  });

  it('heartbeat: 에이전트 last_seen·버전을 갱신하고 서버 시각을 돌려준다', async () => {
    const r = await heartbeat(AGENT, { agent_ver: '1.2.0' }, { now: NOW, ip: '1.2.3.4' });
    const a = mockAgentUpdateMany.mock.calls[0][0];
    expect(a.where).toEqual({ agent_id: 7 });
    expect(a.data).toMatchObject({ last_seen_dt: NOW, agent_ver: '1.2.0', last_ip: '1.2.3.4' });
    expect(r).toEqual({ server_time: NOW.toISOString() });
  });

  it('heartbeat: 버전이 문자열이 아니거나 30자 초과면 무시한다', async () => {
    await heartbeat(AGENT, { agent_ver: 'v'.repeat(31) }, { now: NOW });
    await heartbeat(AGENT, null, { now: NOW });
    expect(mockAgentUpdateMany.mock.calls[0][0].data.agent_ver).toBeUndefined();
    expect(mockAgentUpdateMany.mock.calls[1][0].data.agent_ver).toBeUndefined();
  });
});
