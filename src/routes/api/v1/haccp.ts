import { Router } from 'express';
import { authenticate } from '../../../middlewares/auth';
import { requireRole, requirePermission } from '../../../middlewares/permission';
import { haccpAgentAuth } from '../../../middlewares/haccpAgentAuth';
import {
  ingestHandler,
  heartbeatHandler,
  createAgentHandler,
  listAgentsHandler,
  updateAgentHandler,
  listSensorsHandler,
  listMeasurementsHandler,
} from '../../../controllers/haccpController';

const haccpRouter = Router();

// ── 엣지 에이전트 전용 (X-Agent-Key, JWT 아님) ──
haccpRouter.post('/ingest', haccpAgentAuth, ingestHandler);
haccpRouter.post('/heartbeat', haccpAgentAuth, heartbeatHandler);

// ── 관리 (JWT) ──
// 조회: 메뉴 권한(스마트HACCP > 수신 모니터링, tb_role_menu)
// 키 발급·수정: 설정 화면(foodly-FE#3) 전까지 관리 역할로 제한
const MONITORING = { menuUrl: '/haccp/monitoring' };
const canRead = requirePermission('read', MONITORING);
const canManage = requireRole('SYS_ADMIN', 'PLANT_MGR', 'QC_MGR');

const admin = Router();
admin.use(authenticate);
admin.get('/agents', canRead, listAgentsHandler);
admin.post('/agents', canManage, createAgentHandler);
admin.patch('/agents/:id', canManage, updateAgentHandler);
admin.get('/sensors', canRead, listSensorsHandler);
admin.get('/measurements', canRead, listMeasurementsHandler);
haccpRouter.use(admin);

export default haccpRouter;
