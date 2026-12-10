import prisma from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { runWithTenant } from '../middlewares/tenantContext';
import { parseIngestBody, RejectedRecord, ValidRecord } from '../lib/haccp/ingestSchema';

export interface IngestAgent {
  agent_id: number;
  company_cd: string;
}

export interface IngestResult {
  accepted: number;
  duplicates: number;
  rejected: RejectedRecord[];
}

/** 센서별 가장 최근 측정 레코드 */
function latestBySensor(records: ValidRecord[]): Map<string, ValidRecord> {
  const latest = new Map<string, ValidRecord>();
  for (const r of records) {
    const prev = latest.get(r.sensor_id);
    if (!prev || r.measured_at > prev.measured_at) latest.set(r.sensor_id, r);
  }
  return latest;
}

/**
 * 엣지 에이전트 측정값 수집 (foodly-BE#5).
 * - 에이전트 소속 회사 컨텍스트에서 실행 → 테넌트 확장이 company_cd를 강제한다.
 * - 처음 보는 sensor_id는 UNMAPPED로 자동 등록한다.
 * - 매핑된(MAPPED) 센서 데이터만 PENDING(전송 대상)이 되고, 설비·항목을 수신 시점으로 스냅샷한다.
 * - msg_id 중복은 DB 유니크로 건너뛰고 duplicates로 집계한다.
 */
export async function ingest(
  agent: IngestAgent,
  body: unknown,
  opts: { now?: Date; ip?: string } = {},
): Promise<IngestResult> {
  const now = opts.now ?? new Date();
  const parsed = parseIngestBody(body, now);
  if (!parsed.ok) throw new AppError(parsed.error, 400);

  const { valid, rejected } = parsed;
  if (valid.length === 0) return { accepted: 0, duplicates: 0, rejected };

  return runWithTenant({ companyCd: agent.company_cd, bypass: false, adminWriteCompanyCd: null }, async () => {
    const sensorIds = [...new Set(valid.map((r) => r.sensor_id))];
    const known = await prisma.tbHaccpSensor.findMany({
      where: { sensor_id: { in: sensorIds } },
      select: { sensor_id: true, map_status: true, infra_id: true, limit_crtr_artcl_cd: true },
    });
    const sensorMap = new Map(known.map((s) => [s.sensor_id, s]));

    // 처음 보는 센서 자동 등록 (동시 요청 대비 skipDuplicates)
    const unknown = sensorIds.filter((id) => !sensorMap.has(id));
    if (unknown.length > 0) {
      await prisma.tbHaccpSensor.createMany({
        data: unknown.map((sensor_id) => ({ sensor_id, agent_id: agent.agent_id, map_status: 'UNMAPPED' })),
        skipDuplicates: true,
      });
    }

    const { count } = await prisma.tbHaccpMeasurement.createMany({
      data: valid.map((r) => {
        const s = sensorMap.get(r.sensor_id);
        const mapped = s?.map_status === 'MAPPED' && !!s.infra_id && !!s.limit_crtr_artcl_cd;
        return {
          agent_id: agent.agent_id,
          sensor_id: r.sensor_id,
          client_msg_id: r.msg_id ?? null,
          msrmt_vl: r.value,
          measured_dt: r.measured_at,
          received_dt: now,
          infra_id: mapped ? s!.infra_id : null,
          limit_crtr_artcl_cd: mapped ? s!.limit_crtr_artcl_cd : null,
          send_status: mapped ? 'PENDING' : 'UNMAPPED',
        };
      }),
      skipDuplicates: true,
    });

    // 센서 최근값 (모니터링 화면용)
    for (const [sensor_id, r] of latestBySensor(valid)) {
      await prisma.tbHaccpSensor.updateMany({
        where: { sensor_id },
        data: { last_value: r.value, last_measured_dt: r.measured_at, last_received_dt: now },
      });
    }

    await prisma.tbHaccpAgent.updateMany({
      where: { agent_id: agent.agent_id },
      data: { last_seen_dt: now, agent_ver: parsed.agentVer, last_ip: opts.ip },
    });

    return { accepted: count, duplicates: valid.length - count, rejected };
  });
}

/** 에이전트 생존 신호 — 데이터가 없는 시간에도 연결 상태를 화면에 보여주기 위함 */
export async function heartbeat(
  agent: IngestAgent,
  body: unknown,
  opts: { now?: Date; ip?: string } = {},
): Promise<{ server_time: string }> {
  const now = opts.now ?? new Date();
  const ver = (body as { agent_ver?: unknown } | null)?.agent_ver;
  const agentVer = typeof ver === 'string' && ver.length <= 30 ? ver : undefined;
  await runWithTenant({ companyCd: agent.company_cd, bypass: false, adminWriteCompanyCd: null }, () =>
    prisma.tbHaccpAgent.updateMany({
      where: { agent_id: agent.agent_id },
      data: { last_seen_dt: now, agent_ver: agentVer, last_ip: opts.ip },
    }),
  );
  return { server_time: now.toISOString() };
}
