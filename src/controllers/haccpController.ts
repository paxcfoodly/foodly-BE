import { Request, Response, NextFunction } from 'express';
import * as ingestService from '../services/haccpIngestService';
import * as adminService from '../services/haccpAdminService';
import { successResponse } from '../types/apiResponse';
import { parsePagination, buildPaginatedResponse } from '../utils/pagination';

/** 에이전트 IP(표시용) — 프록시(Railway) 뒤라 X-Forwarded-For 첫 값을 우선 */
function clientIp(req: Request): string | undefined {
  const xff = req.headers['x-forwarded-for'];
  const first = typeof xff === 'string' ? xff.split(',')[0].trim() : undefined;
  return (first || req.ip)?.slice(0, 45);
}

function qs(v: unknown): string | undefined {
  return typeof v === 'string' && v ? v : undefined;
}

// ── 엣지 에이전트 (X-Agent-Key) ──

/** POST /api/v1/haccp/ingest */
export async function ingestHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await ingestService.ingest(req.haccpAgent!, req.body, { ip: clientIp(req) });
    res.json(successResponse(result));
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/haccp/heartbeat */
export async function heartbeatHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await ingestService.heartbeat(req.haccpAgent!, req.body, { ip: clientIp(req) });
    res.json(successResponse(result));
  } catch (err) {
    next(err);
  }
}

// ── 관리 (JWT) ──

/** POST /api/v1/haccp/agents — 평문 키는 이 응답에서 1회만 */
export async function createAgentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const created = await adminService.createAgent(req.body ?? {}, req.user!.loginId);
    res.status(201).json(successResponse(created));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/haccp/agents */
export async function listAgentsHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(successResponse(await adminService.listAgents()));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/haccp/agents/:id */
export async function updateAgentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await adminService.updateAgent(Number(req.params.id), req.body ?? {}, req.user!.loginId);
    res.json(successResponse({ message: '수정되었습니다.' }));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/haccp/sensors */
export async function listSensorsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { page, limit } = parsePagination(req);
    const { rows, total } = await adminService.listSensors({ map_status: qs(req.query.map_status), page, limit });
    const { data, pagination } = buildPaginatedResponse(rows, total, page, limit);
    res.json(successResponse(data, pagination));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/haccp/measurements */
export async function listMeasurementsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { page, limit } = parsePagination(req);
    const { rows, total } = await adminService.listMeasurements({
      sensor_id: qs(req.query.sensor_id),
      send_status: qs(req.query.send_status),
      from: qs(req.query.from),
      to: qs(req.query.to),
      page,
      limit,
    });
    const { data, pagination } = buildPaginatedResponse(rows, total, page, limit);
    res.json(successResponse(data, pagination));
  } catch (err) {
    next(err);
  }
}
