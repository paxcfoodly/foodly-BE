import { Router } from 'express';
import { auditLog } from '../../../middlewares/auditLog';
import authRouter from './auth';
import filesRouter from './files';
import excelRouter from './excel';
import commonCodesRouter from './commonCodes';
import commonCodesAdminRouter from './commonCodesAdmin';
import dataHistoryRouter from './dataHistory';
import usersRouter from './users';
import rolesRouter from './roles';
import auditLogsRouter from './auditLogs';
import noticesRouter from './notices';
import itemsRouter from './items';
import bomsRouter from './boms';
import processesRouter from './processes';
import routingsRouter from './routings';
import equipmentsRouter from './equipments';
import moldsRouter from './molds';
import workshopsRouter from './workshops';
import workersRouter from './workers';
import customersRouter from './customers';
import inspectStdsRouter from './inspectStds';
import inspectResultsRouter from './inspectResults';
import defectsRouter from './defects';
import prodPlansRouter from './prodPlans';
import workOrdersRouter from './workOrders';
import prodResultsRouter from './prodResults';
import lotsRouter from './lots';
import materialInputsRouter from './materialInputs';
import materialIssuesRouter from './materialIssues';
import inventoryRouter from './inventory';
import incomingsRouter from './incomings';
import spcRouter from './spc';
import shipmentsRouter from './shipments';
import equipStatusesRouter from './equipStatuses';
import oeeRouter from './oee';
import maintPlansRouter from './maintPlans';
import maintResultsRouter from './maintResults';
import reportsRouter from './reports';
import demandsRouter from './demands';
import settingsRouter from './settings';
import notiRulesRouter from './notiRules';
import notificationsRouter from './notifications';
import haccpRouter from './haccp';

const v1Router = Router();

/**
 * @openapi
 * /api/v1:
 *   get:
 *     tags: [System]
 *     summary: API v1 루트
 *     description: API v1 버전 정보를 반환합니다.
 *     responses:
 *       200:
 *         description: API 버전 정보
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 */
v1Router.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      version: 'v1',
      status: 'active',
    },
    error: null,
  });
});

// 요청 레벨 감사 로그 — 변경 요청 성공 시 tb_audit_log 기록 (res.finish 시점)
v1Router.use(auditLog);

// Domain routers
v1Router.use('/auth', authRouter);
v1Router.use('/files', filesRouter);
v1Router.use('/excel', excelRouter);
v1Router.use('/common-codes', commonCodesRouter);
v1Router.use('/data-history', dataHistoryRouter);
v1Router.use('/users', usersRouter);
v1Router.use('/roles', rolesRouter);
v1Router.use('/common-codes-admin', commonCodesAdminRouter);
v1Router.use('/audit-logs', auditLogsRouter);
v1Router.use('/notices', noticesRouter);
v1Router.use('/items', itemsRouter);
v1Router.use('/boms', bomsRouter);
v1Router.use('/processes', processesRouter);
v1Router.use('/routings', routingsRouter);
v1Router.use('/equipments', equipmentsRouter);
v1Router.use('/molds', moldsRouter);
v1Router.use('/workshops', workshopsRouter);
v1Router.use('/workers', workersRouter);
v1Router.use('/customers', customersRouter);
v1Router.use('/inspect-stds', inspectStdsRouter);
v1Router.use('/inspect-results', inspectResultsRouter);
v1Router.use('/defects', defectsRouter);
v1Router.use('/prod-plans', prodPlansRouter);
v1Router.use('/work-orders', workOrdersRouter);
v1Router.use('/prod-results', prodResultsRouter);
v1Router.use('/lots', lotsRouter);
v1Router.use('/material-inputs', materialInputsRouter);
v1Router.use('/material-issues', materialIssuesRouter);
v1Router.use('/inventory', inventoryRouter);
v1Router.use('/incomings', incomingsRouter);
v1Router.use('/spc', spcRouter);
v1Router.use('/shipments', shipmentsRouter);
v1Router.use('/equip-statuses', equipStatusesRouter);
v1Router.use('/oee', oeeRouter);
v1Router.use('/maint-plans', maintPlansRouter);
v1Router.use('/maint-results', maintResultsRouter);
v1Router.use('/reports', reportsRouter);
v1Router.use('/demands', demandsRouter);
v1Router.use('/settings', settingsRouter);
v1Router.use('/noti-rules', notiRulesRouter);
v1Router.use('/notifications', notificationsRouter);
v1Router.use('/haccp', haccpRouter);

export default v1Router;
