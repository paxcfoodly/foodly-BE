import { Router } from 'express';
import { authenticate } from '../../../middlewares/auth';
import { requireRole } from '../../../middlewares/permission';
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

// ── 관리 (JWT) — FE 메뉴/권한(foodly-FE#3) 생기기 전까지 임시 역할 검사 ──
const admin = Router();
admin.use(authenticate, requireRole('SYS_ADMIN', 'PLANT_MGR', 'QC_MGR'));
admin.get('/agents', listAgentsHandler);
admin.post('/agents', createAgentHandler);
admin.patch('/agents/:id', updateAgentHandler);
admin.get('/sensors', listSensorsHandler);
admin.get('/measurements', listMeasurementsHandler);
haccpRouter.use(admin);

export default haccpRouter;
