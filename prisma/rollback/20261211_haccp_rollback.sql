-- 20261211_haccp.sql 롤백 — 스마트HACCP 테이블 9개 삭제 (기존 테이블 영향 없음)
-- ⚠️ 수집된 측정값·설정이 모두 삭제된다. 필요하면 먼저 pg_dump -t 'tb_haccp_*' 로 백업.
BEGIN;
DROP TABLE IF EXISTS "tb_haccp_sensor";
DROP TABLE IF EXISTS "tb_haccp_agent";
DROP TABLE IF EXISTS "tb_haccp_measurement";
DROP TABLE IF EXISTS "tb_haccp_config";
DROP TABLE IF EXISTS "tb_haccp_infra";
DROP TABLE IF EXISTS "tb_haccp_limit_dtl";
DROP TABLE IF EXISTS "tb_haccp_product";
DROP TABLE IF EXISTS "tb_haccp_process";
DROP TABLE IF EXISTS "tb_haccp_api_log";
COMMIT;
