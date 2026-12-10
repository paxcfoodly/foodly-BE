/**
 * 스마트HACCP 엣지 에이전트 키 발급 스크립트 (foodly-BE#5)
 * FE 화면(foodly-FE#3)이 생기기 전 운영 발급용. 관리 API POST /api/v1/haccp/agents 와 같은 결과.
 *
 * 사용법:
 *   TENANT_CD='HACCPTEST' AGENT_NM='수집업체 테스트 게이트웨이' \
 *     npx tsx --env-file=.env prisma/create-haccp-agent.ts
 *
 * ⚠️ 평문 키는 이 실행에서 한 번만 출력된다. 분실하면 사용중지(use_yn=N) 후 새로 발급.
 */
import prisma from '../src/config/database';
import { runWithTenant } from '../src/middlewares/tenantContext';
import { createAgent } from '../src/services/haccpAdminService';

async function main() {
  const cd = process.env.TENANT_CD?.trim();
  const nm = process.env.AGENT_NM?.trim();
  if (!cd || !nm) throw new Error('TENANT_CD, AGENT_NM 환경변수가 필요합니다.');

  const company = await prisma.tbCompany.findUnique({ where: { company_cd: cd } });
  if (!company) throw new Error(`회사 ${cd} 가 없습니다. 먼저 prisma/create-tenant.ts 로 생성하세요.`);

  // 해당 회사 컨텍스트에서 생성 → 테넌트 확장이 company_cd 강제
  const created = await runWithTenant({ companyCd: cd, bypass: false, adminWriteCompanyCd: null }, () =>
    createAgent({ agent_nm: nm }, 'script'),
  );

  console.log(`✅ 에이전트 발급: agent_id=${created.agent_id} 회사=${cd} 이름=${created.agent_nm}`);
  console.log('   아래 키는 다시 볼 수 없습니다. 안전한 경로로 수집업체에 전달하세요.');
  console.log(`   X-Agent-Key: ${created.agent_key}`);
}

main()
  .catch((e) => { console.error('❌ 발급 실패:', e.message); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
