/**
 * 스마트HACCP 수집 API 시뮬레이터 (foodly-BE#5) — 엣지 에이전트 대신 측정값을 보낸다.
 *
 * 사용법:
 *   npx tsx scripts/haccp-simulator.ts \
 *     --url http://localhost:4000/api/v1 --key fdk_xxx \
 *     --sensors GW01-TEMP-1:temp:90-100,GW01-MD-1:metal \
 *     --interval 5 --duration 600 --deviate-every 20
 *
 * --interval       전송 주기(초), 기본 5
 * --duration       총 실행 시간(초), 기본 60 (0이면 Ctrl+C 까지)
 * --deviate-every  N번째 전송마다 한계기준 이탈값을 섞음, 기본 0(안 섞음)
 * --once           1회만 보내고 종료
 */
import { randomUUID } from 'node:crypto';
import { parseSensorSpec, makeValue } from '../src/lib/haccp/simulatorLib';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return def;
  return process.argv[i + 1];
}

const url = arg('url', 'http://localhost:4000/api/v1')!.replace(/\/$/, '');
const key = arg('key') ?? process.env.HACCP_AGENT_KEY;
const sensors = parseSensorSpec(arg('sensors', 'GW01-TEMP-1:temp:90-100,GW01-MD-1:metal')!);
const intervalSec = Number(arg('interval', '5'));
const durationSec = Number(arg('duration', '60'));
const deviateEvery = Number(arg('deviate-every', '0'));
const once = process.argv.includes('--once');

if (!key) {
  console.error('--key 또는 HACCP_AGENT_KEY 가 필요합니다.');
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${url}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Agent-Key': key! },
    body: JSON.stringify(body),
  });
}

async function main() {
  const hb = await post('/haccp/heartbeat', { agent_ver: 'simulator-1.0' });
  console.log(`heartbeat → ${hb.status} ${await hb.text()}`);
  if (!hb.ok) process.exit(1);

  const started = Date.now();
  for (let tick = 1; ; tick++) {
    const deviate = deviateEvery > 0 && tick % deviateEvery === 0;
    const now = new Date().toISOString();
    const records = sensors.map((s) => ({
      msg_id: randomUUID(),
      sensor_id: s.id,
      value: makeValue(s, deviate),
      measured_at: now,
    }));

    const res = await post('/haccp/ingest', { agent_ver: 'simulator-1.0', records });
    const text = await res.text();
    const vals = records.map((r) => `${r.sensor_id}=${r.value}`).join(' ');
    console.log(`#${tick} ${deviate ? '[이탈] ' : ''}${vals} → ${res.status} ${text}`);
    if (res.status === 429) {
      const wait = Number(res.headers.get('Retry-After') ?? '5');
      console.log(`  429 — ${wait}초 대기`);
      await sleep(wait * 1000);
    }

    if (once) break;
    if (durationSec > 0 && Date.now() - started >= durationSec * 1000) break;
    await sleep(intervalSec * 1000);
  }
}

main().catch((e) => {
  console.error('시뮬레이터 오류:', e.message);
  process.exitCode = 1;
});
