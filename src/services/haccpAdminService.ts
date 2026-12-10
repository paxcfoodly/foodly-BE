import prisma from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { generateAgentKey } from '../lib/haccp/agentKey';

/**
 * 스마트HACCP 관리 API (foodly-BE#5) — 에이전트 발급/관리, 센서·측정값 조회.
 * JWT 사용자 컨텍스트에서 호출되며 회사 격리는 Prisma 테넌트 확장이 담당한다.
 */

const AGENT_SELECT = {
  company_cd: true, agent_id: true, agent_nm: true, key_prefix: true, use_yn: true,
  last_seen_dt: true, last_ip: true, agent_ver: true, create_by: true, create_dt: true,
} as const;

function validateAgentNm(nm: unknown): string {
  const v = typeof nm === 'string' ? nm.trim() : '';
  if (!v || v.length > 100) throw new AppError('에이전트 이름은 1~100자여야 합니다.', 400);
  return v;
}

/** 에이전트 발급 — 평문 키는 이 응답에서 1회만 돌려주고 저장하지 않는다 */
export async function createAgent(input: { agent_nm?: unknown }, userId: string) {
  const agent_nm = validateAgentNm(input.agent_nm);
  const { key, hash, prefix } = generateAgentKey();
  const created = await prisma.tbHaccpAgent.create({
    data: { agent_nm, key_hash: hash, key_prefix: prefix, create_by: userId, update_by: userId },
    select: AGENT_SELECT,
  });
  return { ...created, agent_key: key };
}

export async function listAgents() {
  return prisma.tbHaccpAgent.findMany({ select: AGENT_SELECT, orderBy: { agent_id: 'asc' } });
}

export async function updateAgent(agentId: number, input: { agent_nm?: unknown; use_yn?: unknown }, userId: string) {
  // 경로 파라미터가 정수가 아니면 Prisma 검증 오류(500) 대신 404
  if (!Number.isInteger(agentId)) throw new AppError('에이전트를 찾을 수 없습니다.', 404);
  const data: { agent_nm?: string; use_yn?: string; update_by: string } = { update_by: userId };
  if (input.agent_nm !== undefined) data.agent_nm = validateAgentNm(input.agent_nm);
  if (input.use_yn !== undefined) {
    if (input.use_yn !== 'Y' && input.use_yn !== 'N') throw new AppError('use_yn은 Y 또는 N이어야 합니다.', 400);
    data.use_yn = input.use_yn;
  }
  // updateMany는 테넌트 확장이 회사 조건을 주입 → 타사 행은 count 0(404)
  const { count } = await prisma.tbHaccpAgent.updateMany({ where: { agent_id: agentId }, data });
  if (count === 0) throw new AppError('에이전트를 찾을 수 없습니다.', 404);
}

const MAP_STATUSES = ['UNMAPPED', 'MAPPED', 'DISABLED'];
const SEND_STATUSES = ['UNMAPPED', 'PENDING', 'SENT', 'FAILED'];

export async function listSensors(q: { map_status?: string; page: number; limit: number }) {
  const where: { map_status?: string } = {};
  if (q.map_status) {
    if (!MAP_STATUSES.includes(q.map_status)) throw new AppError('map_status 값이 올바르지 않습니다.', 400);
    where.map_status = q.map_status;
  }
  const [rows, total] = await prisma.$transaction([
    prisma.tbHaccpSensor.findMany({
      where, orderBy: [{ map_status: 'desc' }, { sensor_id: 'asc' }],
      skip: (q.page - 1) * q.limit, take: q.limit,
    }),
    prisma.tbHaccpSensor.count({ where }),
  ]);
  return { rows, total };
}

function parseDate(v: string | undefined, field: string): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new AppError(`${field} 날짜 형식이 올바르지 않습니다.`, 400);
  return d;
}

export async function listMeasurements(q: {
  sensor_id?: string; send_status?: string; from?: string; to?: string; page: number; limit: number;
}) {
  const where: Record<string, unknown> = {};
  if (q.sensor_id) where.sensor_id = q.sensor_id;
  if (q.send_status) {
    if (!SEND_STATUSES.includes(q.send_status)) throw new AppError('send_status 값이 올바르지 않습니다.', 400);
    where.send_status = q.send_status;
  }
  const from = parseDate(q.from, 'from');
  const to = parseDate(q.to, 'to');
  if (from || to) where.measured_dt = { ...(from && { gte: from }), ...(to && { lt: to }) };

  const [rows, total] = await prisma.$transaction([
    prisma.tbHaccpMeasurement.findMany({
      where, orderBy: { measured_dt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit,
    }),
    prisma.tbHaccpMeasurement.count({ where }),
  ]);
  // BigInt는 JSON 직렬화 불가 → 숫자로 변환 (2^53 미만 전제)
  return { rows: rows.map((r) => ({ ...r, meas_id: Number(r.meas_id) })), total };
}
