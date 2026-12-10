import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hashAgentKey } from '../lib/haccp/agentKey';

const m = {
  agentCreate: vi.fn(), agentFindMany: vi.fn(), agentUpdateMany: vi.fn(),
  sensorFindMany: vi.fn(), sensorCount: vi.fn(),
  measFindMany: vi.fn(), measCount: vi.fn(),
};
vi.mock('../config/database', () => ({
  default: {
    tbHaccpAgent: {
      create: (...a: any[]) => m.agentCreate(...a),
      findMany: (...a: any[]) => m.agentFindMany(...a),
      updateMany: (...a: any[]) => m.agentUpdateMany(...a),
    },
    tbHaccpSensor: { findMany: (...a: any[]) => m.sensorFindMany(...a), count: (...a: any[]) => m.sensorCount(...a) },
    tbHaccpMeasurement: { findMany: (...a: any[]) => m.measFindMany(...a), count: (...a: any[]) => m.measCount(...a) },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

import * as svc from '../services/haccpAdminService';

// protects: 에이전트 키 1회 노출·해시 저장, 목록에서 해시 비노출, 수정 검증, 측정값 BigInt 직렬화
// fails_when: 평문 키가 DB로 가거나 목록 응답에 key_hash가 실리거나, 잘못된 use_yn이 저장되거나, BigInt가 그대로 응답되면
// no_claim: 회사 격리 자체는 Prisma 테넌트 확장(기존 테스트)이 담당
describe('haccpAdminService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 실제 Prisma처럼 select한 필드만 돌려준다
    m.agentCreate.mockImplementation(async (a: any) => {
      const row: Record<string, unknown> = { agent_id: 3, ...a.data };
      return a.select ? Object.fromEntries(Object.keys(a.select).filter((k) => k in row).map((k) => [k, row[k]])) : row;
    });
    m.agentUpdateMany.mockResolvedValue({ count: 1 });
  });

  describe('createAgent', () => {
    it('평문 키는 응답에만, DB에는 해시·prefix만 저장', async () => {
      const r = await svc.createAgent({ agent_nm: '1공장 게이트웨이' }, 'admin');
      expect(r.agent_key).toMatch(/^fdk_[A-Za-z0-9]{40}$/);
      const data = m.agentCreate.mock.calls[0][0].data;
      expect(data.key_hash).toBe(hashAgentKey(r.agent_key));
      expect(data.key_prefix).toBe(r.agent_key.slice(0, 8));
      expect(JSON.stringify(data)).not.toContain(r.agent_key);
      expect(data.create_by).toBe('admin');
      expect(r).toMatchObject({ agent_id: 3, agent_nm: '1공장 게이트웨이', key_prefix: r.agent_key.slice(0, 8) });
      expect(r).not.toHaveProperty('key_hash');
    });

    it('이름이 비었거나 100자 초과면 400', async () => {
      await expect(svc.createAgent({ agent_nm: ' ' }, 'admin')).rejects.toMatchObject({ statusCode: 400 });
      await expect(svc.createAgent({ agent_nm: 'x'.repeat(101) }, 'admin')).rejects.toMatchObject({ statusCode: 400 });
      expect(m.agentCreate).not.toHaveBeenCalled();
    });
  });

  it('listAgents는 key_hash를 select하지 않는다', async () => {
    m.agentFindMany.mockResolvedValue([]);
    await svc.listAgents();
    const sel = m.agentFindMany.mock.calls[0][0].select;
    expect(sel.key_hash).toBeUndefined();
    expect(sel.key_prefix).toBe(true);
    expect(sel.company_cd).toBe(true); // 관리자 화면에서 회사 구분
  });

  describe('updateAgent', () => {
    it('이름·사용여부 수정', async () => {
      await svc.updateAgent(3, { agent_nm: '새이름', use_yn: 'N' }, 'admin');
      const a = m.agentUpdateMany.mock.calls[0][0];
      expect(a.where).toEqual({ agent_id: 3 });
      expect(a.data).toMatchObject({ agent_nm: '새이름', use_yn: 'N', update_by: 'admin' });
    });

    it('use_yn이 Y/N이 아니면 400', async () => {
      await expect(svc.updateAgent(3, { use_yn: 'X' }, 'admin')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('id가 정수가 아니면 DB 조회 없이 404', async () => {
      await expect(svc.updateAgent(Number('abc'), { use_yn: 'N' }, 'admin')).rejects.toMatchObject({ statusCode: 404 });
      await expect(svc.updateAgent(1.5, { use_yn: 'N' }, 'admin')).rejects.toMatchObject({ statusCode: 404 });
      expect(m.agentUpdateMany).not.toHaveBeenCalled();
    });

    it('대상이 없으면(타사 포함) 404', async () => {
      m.agentUpdateMany.mockResolvedValue({ count: 0 });
      await expect(svc.updateAgent(99, { use_yn: 'N' }, 'admin')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  it('listSensors: map_status 필터와 페이지네이션', async () => {
    m.sensorFindMany.mockResolvedValue([{ sensor_seq: 1 }]);
    m.sensorCount.mockResolvedValue(1);
    const r = await svc.listSensors({ map_status: 'UNMAPPED', page: 2, limit: 10 });
    const a = m.sensorFindMany.mock.calls[0][0];
    expect(a.where).toEqual({ map_status: 'UNMAPPED' });
    expect(a.skip).toBe(10);
    expect(a.take).toBe(10);
    expect(r.total).toBe(1);
  });

  it('listMeasurements: 필터 적용 + meas_id를 숫자로 변환', async () => {
    m.measFindMany.mockResolvedValue([{ meas_id: 12n, sensor_id: 'S1' }]);
    m.measCount.mockResolvedValue(1);
    const r = await svc.listMeasurements({
      sensor_id: 'S1', send_status: 'PENDING', from: '2026-12-14T00:00:00Z', to: '2026-12-15T00:00:00Z', page: 1, limit: 50,
    });
    const where = m.measFindMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ sensor_id: 'S1', send_status: 'PENDING' });
    expect(where.measured_dt.gte.toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(where.measured_dt.lt.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(r.rows[0].meas_id).toBe(12);
    expect(() => JSON.stringify(r)).not.toThrow();
  });

  it('listMeasurements: 잘못된 날짜는 400', async () => {
    await expect(svc.listMeasurements({ from: 'abc', page: 1, limit: 50 })).rejects.toMatchObject({ statusCode: 400 });
  });
});
