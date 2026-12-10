/**
 * 수집 API 시뮬레이터용 순수 함수 (scripts/haccp-simulator.ts 에서 사용).
 * 수집업체 미팅·로컬 검증에서 엣지 에이전트 대신 측정값을 만들어 보낸다.
 */
export type SimSensor =
  | { id: string; kind: 'temp'; min: number; max: number }
  | { id: string; kind: 'metal' };

/** "ID:temp:최소-최대,ID:metal" 형식 파싱 */
export function parseSensorSpec(spec: string): SimSensor[] {
  const parts = spec.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error('센서 지정이 비었습니다.');
  return parts.map((p) => {
    const [id, kind, range] = p.split(':');
    if (!id || !/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`센서 ID 오류: ${p}`);
    if (kind === 'metal') return { id, kind };
    if (kind === 'temp') {
      const m = /^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/.exec(range ?? '');
      if (!m) throw new Error(`temp 범위 오류(예: 90-100): ${p}`);
      const min = Number(m[1]);
      const max = Number(m[2]);
      if (min >= max) throw new Error(`temp 범위는 최소<최대: ${p}`);
      return { id, kind, min, max };
    }
    throw new Error(`종류는 temp 또는 metal: ${p}`);
  });
}

/** 정상이면 범위 안 값, 이탈이면 범위 밖 값. 금속검출은 0(정상)/1(검출) */
export function makeValue(s: SimSensor, deviate: boolean): number {
  if (s.kind === 'metal') return deviate ? 1 : 0;
  const span = s.max - s.min;
  if (!deviate) return Math.round((s.min + Math.random() * span) * 10) / 10;
  const off = Math.round((1 + Math.random() * span * 0.3) * 10) / 10;
  return Math.random() < 0.5 ? s.min - off : s.max + off;
}
