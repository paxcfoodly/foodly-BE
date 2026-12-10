import { describe, it, expect, vi, beforeEach } from 'vitest';

const ingest = vi.fn();
const heartbeat = vi.fn();
const createAgent = vi.fn();
const listMeasurements = vi.fn();
vi.mock('../services/haccpIngestService', () => ({ ingest: (...a: any[]) => ingest(...a), heartbeat: (...a: any[]) => heartbeat(...a) }));
vi.mock('../services/haccpAdminService', () => ({
  createAgent: (...a: any[]) => createAgent(...a),
  listAgents: vi.fn(), updateAgent: vi.fn(), listSensors: vi.fn(),
  listMeasurements: (...a: any[]) => listMeasurements(...a),
}));

import * as ctl from '../controllers/haccpController';

function mk(req: any) {
  const res: any = {
    statusCode: 200, body: null,
    status(c: number) { this.statusCode = c; return this; },
    json(p: unknown) { this.body = p; return this; },
  };
  return { req: { headers: {}, query: {}, params: {}, ...req }, res, next: vi.fn() };
}

// protects: 컨트롤러가 인증된 에이전트·사용자 정보만 서비스로 넘기고 표준 응답으로 감싸는지
// fails_when: 본문의 회사코드 등 클라이언트 값을 에이전트로 쓰거나, 응답 포맷이 바뀌거나, 오류를 삼키면
// no_claim: 서비스 로직은 각 서비스 테스트에서 검증
describe('haccpController', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ingest: req.haccpAgent와 클라이언트 IP로 서비스 호출, successResponse로 응답', async () => {
    ingest.mockResolvedValue({ accepted: 1, duplicates: 0, rejected: [] });
    const agent = { agent_id: 7, company_cd: 'HACCPTEST' };
    const { req, res, next } = mk({ haccpAgent: agent, body: { company_cd: 'OTHER', records: [] }, headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }, ip: '10.0.0.1' });
    await ctl.ingestHandler(req, res, next);
    expect(ingest).toHaveBeenCalledWith(agent, req.body, { ip: '1.2.3.4' });
    expect(res.body).toEqual({ success: true, data: { accepted: 1, duplicates: 0, rejected: [] }, error: null });
  });

  it('ingest: 서비스 오류는 next로 넘긴다', async () => {
    const err = new Error('x');
    ingest.mockRejectedValue(err);
    const { req, res, next } = mk({ haccpAgent: { agent_id: 1, company_cd: 'A' }, body: {} });
    await ctl.ingestHandler(req, res, next);
    expect(next).toHaveBeenCalledWith(err);
  });

  it('heartbeat: X-Forwarded-For가 없으면 req.ip 사용', async () => {
    heartbeat.mockResolvedValue({ server_time: 't' });
    const { req, res, next } = mk({ haccpAgent: { agent_id: 1, company_cd: 'A' }, body: {}, ip: '5.6.7.8' });
    await ctl.heartbeatHandler(req, res, next);
    expect(heartbeat.mock.calls[0][2]).toEqual({ ip: '5.6.7.8' });
    expect(res.body.data).toEqual({ server_time: 't' });
  });

  it('createAgent: 201 + 로그인 ID를 생성자로 전달', async () => {
    createAgent.mockResolvedValue({ agent_id: 3, agent_key: 'fdk_x' });
    const { req, res, next } = mk({ user: { userId: 1, loginId: 'admin' }, body: { agent_nm: 'gw' } });
    await ctl.createAgentHandler(req, res, next);
    expect(createAgent).toHaveBeenCalledWith({ agent_nm: 'gw' }, 'admin');
    expect(res.statusCode).toBe(201);
    expect(res.body.data.agent_key).toBe('fdk_x');
  });

  it('listMeasurements: 페이지네이션 메타 포함', async () => {
    listMeasurements.mockResolvedValue({ rows: [{ meas_id: 1 }], total: 41 });
    const { req, res, next } = mk({ query: { page: '2', limit: '20', send_status: 'PENDING' } });
    await ctl.listMeasurementsHandler(req, res, next);
    expect(listMeasurements.mock.calls[0][0]).toMatchObject({ page: 2, limit: 20, send_status: 'PENDING' });
    expect(res.body.pagination).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
  });
});
