import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

vi.mock('../config/database', () => ({ default: {}, basePrisma: {} }));
// 인증: 테스트 헤더의 역할로 사용자 주입
vi.mock('../middlewares/auth', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const role = req.headers['x-test-role'];
    if (!role) return res.status(401).json({ success: false });
    req.user = { userId: 1, loginId: 't', roleCd: role, companyCd: 'C1' };
    next();
  },
}));
// 메뉴 권한: MES_USER·VIEWER는 /haccp/monitoring 조회만 허용된 것으로 가정
vi.mock('../services/permissionService', () => ({
  checkPermission: async (role: string, action: string, menu: { menuUrl?: string }) =>
    menu.menuUrl === '/haccp/monitoring' && action === 'read' && ['MES_USER', 'VIEWER', 'SYS_ADMIN'].includes(role),
}));
vi.mock('../controllers/haccpController', () => {
  const ok = (name: string) => (_req: any, res: any) => res.json({ handler: name });
  return {
    ingestHandler: ok('ingest'), heartbeatHandler: ok('heartbeat'),
    createAgentHandler: ok('createAgent'), listAgentsHandler: ok('listAgents'),
    updateAgentHandler: ok('updateAgent'), listSensorsHandler: ok('listSensors'),
    listMeasurementsHandler: ok('listMeasurements'),
  };
});

import haccpRouter from '../routes/api/v1/haccp';

let server: Server;
let base = '';
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/haccp', haccpRouter);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/haccp`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const call = (method: string, path: string, role?: string) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(role ? { 'X-Test-Role': role } : {}) }, body: method === 'GET' ? undefined : '{}' })
    .then((r) => r.status);

// protects: 모니터링 조회는 메뉴 권한(/haccp/monitoring)으로, 키 발급·수정은 관리 역할로만 열리는 라우트 배선
// fails_when: 조회가 역할 고정이라 회사 사용자(MES_USER)가 못 보거나, 메뉴 권한만으로 키를 발급할 수 있게 되면
// no_claim: 실제 tb_role_menu 데이터는 마이그레이션 SQL 로컬 적용으로 확인
describe('haccp routes 권한 배선', () => {
  it.each(['/sensors', '/measurements', '/agents'])('메뉴 조회 권한이 있으면 GET %s 허용', async (p) => {
    expect(await call('GET', p, 'MES_USER')).toBe(200);
  });

  it('메뉴 권한이 없는 역할은 조회 403', async () => {
    expect(await call('GET', '/sensors', 'PROD_WORKER')).toBe(403);
  });

  it('토큰 없으면 401', async () => {
    expect(await call('GET', '/sensors')).toBe(401);
  });

  it('키 발급·수정은 메뉴 권한만으로는 불가(MES_USER 403)', async () => {
    expect(await call('POST', '/agents', 'MES_USER')).toBe(403);
    expect(await call('PATCH', '/agents/1', 'MES_USER')).toBe(403);
  });

  it('키 발급은 관리 역할 허용', async () => {
    expect(await call('POST', '/agents', 'PLANT_MGR')).toBe(200);
    expect(await call('POST', '/agents', 'SYS_ADMIN')).toBe(200);
  });
});
