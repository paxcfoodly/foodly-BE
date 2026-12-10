import { z } from 'zod';

/** 수집 API 한 요청당 최대 레코드 수 */
export const MAX_RECORDS = 500;
const MAX_FUTURE_MS = 5 * 60 * 1000; // 5분
const MAX_PAST_MS = 7 * 24 * 60 * 60 * 1000; // 7일
// ISO8601 + 타임존(Z 또는 ±hh:mm) 필수
const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

const bodySchema = z.object({
  agent_ver: z.string().max(30).optional(),
  records: z.array(z.unknown()).min(1).max(MAX_RECORDS),
});

const recordSchema = z.object({
  msg_id: z.string().min(1).max(100).optional(),
  sensor_id: z.string().min(1).max(100).regex(/^[A-Za-z0-9._:-]+$/, '영문·숫자·._:- 만 허용'),
  value: z.union([z.number().finite(), z.string().trim().min(1).max(50)]), // 공백뿐인 문자열 차단
  measured_at: z.string().regex(ISO_WITH_TZ, '타임존이 포함된 ISO8601 형식이어야 합니다'),
});

export interface ValidRecord {
  index: number;
  msg_id?: string;
  sensor_id: string;
  value: string; // 저장은 문자열
  measured_at: Date;
}

export interface RejectedRecord {
  index: number;
  reason: string;
}

export type ParseResult =
  | { ok: true; agentVer?: string; valid: ValidRecord[]; rejected: RejectedRecord[] }
  | { ok: false; error: string };

/** zod 이슈를 "필드: 메시지" 한 줄로 */
function firstIssue(err: z.ZodError): string {
  const issue = err.issues[0];
  const path = issue.path.length ? issue.path.join('.') : '본문';
  return `${path}: ${issue.message}`;
}

/**
 * 수집 요청 본문 검증. 본문 형식·건수 오류는 전체 거부,
 * 레코드 오류는 해당 레코드만 rejected 로 분리(부분 수용).
 */
export function parseIngestBody(body: unknown, now: Date = new Date()): ParseResult {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const valid: ValidRecord[] = [];
  const rejected: RejectedRecord[] = [];
  const nowMs = now.getTime();

  parsed.data.records.forEach((raw, index) => {
    const r = recordSchema.safeParse(raw);
    if (!r.success) {
      rejected.push({ index, reason: firstIssue(r.error) });
      return;
    }
    const measured = new Date(r.data.measured_at);
    const t = measured.getTime();
    if (Number.isNaN(t)) {
      rejected.push({ index, reason: 'measured_at: 날짜를 해석할 수 없습니다' });
      return;
    }
    if (t - nowMs > MAX_FUTURE_MS) {
      rejected.push({ index, reason: 'measured_at: 현재보다 5분 넘게 미래입니다' });
      return;
    }
    if (nowMs - t > MAX_PAST_MS) {
      rejected.push({ index, reason: 'measured_at: 7일보다 오래된 데이터입니다' });
      return;
    }
    valid.push({
      index,
      msg_id: r.data.msg_id,
      sensor_id: r.data.sensor_id,
      value: String(r.data.value),
      measured_at: measured,
    });
  });

  return { ok: true, agentVer: parsed.data.agent_ver, valid, rejected };
}
