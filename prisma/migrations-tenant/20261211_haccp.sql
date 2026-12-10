-- 스마트HACCP 연동 스키마 (foodly-BE#4 / #5) — 신규 테이블 9개만 생성, 기존 테이블 변경 없음
-- 생성: prisma migrate diff (schema.prisma 기준) + 수동 추가(CHECK, 부분 유니크 인덱스)
-- 롤백: prisma/rollback/20261211_haccp_rollback.sql
BEGIN;


-- CreateTable
CREATE TABLE "tb_haccp_agent" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "agent_id" SERIAL NOT NULL,
    "agent_nm" VARCHAR(100) NOT NULL,
    "key_hash" CHAR(64) NOT NULL,
    "key_prefix" VARCHAR(8) NOT NULL,
    "use_yn" CHAR(1) NOT NULL DEFAULT 'Y',
    "last_seen_dt" TIMESTAMPTZ(3),
    "last_ip" VARCHAR(45),
    "agent_ver" VARCHAR(30),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_agent_pkey" PRIMARY KEY ("agent_id")
);

-- CreateTable
CREATE TABLE "tb_haccp_sensor" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "sensor_seq" SERIAL NOT NULL,
    "sensor_id" VARCHAR(100) NOT NULL,
    "agent_id" INTEGER NOT NULL,
    "infra_id" VARCHAR(30),
    "limit_crtr_artcl_cd" VARCHAR(30),
    "map_status" VARCHAR(10) NOT NULL DEFAULT 'UNMAPPED',
    "last_value" VARCHAR(50),
    "last_measured_dt" TIMESTAMPTZ(3),
    "last_received_dt" TIMESTAMPTZ(3),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_sensor_pkey" PRIMARY KEY ("sensor_seq")
);

-- CreateTable
CREATE TABLE "tb_haccp_measurement" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "meas_id" BIGSERIAL NOT NULL,
    "agent_id" INTEGER NOT NULL,
    "sensor_id" VARCHAR(100) NOT NULL,
    "client_msg_id" VARCHAR(100),
    "msrmt_vl" VARCHAR(50) NOT NULL,
    "measured_dt" TIMESTAMPTZ(3) NOT NULL,
    "received_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "infra_id" VARCHAR(30),
    "limit_crtr_artcl_cd" VARCHAR(30),
    "process_id" INTEGER,
    "send_status" VARCHAR(10) NOT NULL,
    "retry_cnt" INTEGER NOT NULL DEFAULT 0,
    "next_retry_dt" TIMESTAMPTZ(3),
    "last_error" VARCHAR(500),
    "infra_data_no" VARCHAR(30),
    "brkw_yn" CHAR(1),
    "sent_dt" TIMESTAMPTZ(3),
    "imvct_cn" VARCHAR(1000),
    "imvct_status" VARCHAR(10) NOT NULL DEFAULT 'NONE',
    "imvct_by" VARCHAR(50),
    "imvct_dt" TIMESTAMPTZ(3),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_measurement_pkey" PRIMARY KEY ("meas_id")
);

-- CreateTable
CREATE TABLE "tb_haccp_config" (
    "company_cd" VARCHAR(20) NOT NULL,
    "lcpmt_no" VARCHAR(20) NOT NULL,
    "api_key_enc" TEXT NOT NULL,
    "api_env" VARCHAR(10) NOT NULL DEFAULT 'TEST',
    "use_yn" CHAR(1) NOT NULL DEFAULT 'N',
    "idle_timeout_min" INTEGER NOT NULL DEFAULT 10,
    "last_sync_dt" TIMESTAMPTZ(3),
    "last_test_dt" TIMESTAMPTZ(3),
    "last_test_ok" CHAR(1),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_config_pkey" PRIMARY KEY ("company_cd")
);

-- CreateTable
CREATE TABLE "tb_haccp_infra" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "infra_id" VARCHAR(30) NOT NULL,
    "infra_nm" VARCHAR(100),
    "wkplc_nm" VARCHAR(100),
    "ccp_type_cd" VARCHAR(10),
    "ccp_type_nm" VARCHAR(50),
    "infra_oprtng_yn" CHAR(1),
    "active_yn" CHAR(1) NOT NULL DEFAULT 'Y',
    "limit_crtr_no" VARCHAR(30),
    "default_prdct_id" VARCHAR(30),
    "idle_timeout_min" INTEGER,
    "equip_cd" VARCHAR(20),
    "synced_dt" TIMESTAMPTZ(3),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_infra_pkey" PRIMARY KEY ("company_cd","infra_id")
);

-- CreateTable
CREATE TABLE "tb_haccp_limit_dtl" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "limit_crtr_no" VARCHAR(30) NOT NULL,
    "limit_crtr_artcl_cd" VARCHAR(30) NOT NULL,
    "limit_crtr_nm" VARCHAR(100),
    "ccp_type_cd" VARCHAR(10),
    "rcd_drec_nm" VARCHAR(100),
    "artcl_nm" VARCHAR(100),
    "infra_id" VARCHAR(30),
    "min_vl" DECIMAL(15,5),
    "max_vl" DECIMAL(15,5),
    "unit_nm" VARCHAR(20),
    "event_yn" CHAR(1),
    "limit_crtr_yn" CHAR(1),
    "active_yn" CHAR(1) NOT NULL DEFAULT 'Y',
    "synced_dt" TIMESTAMPTZ(3),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_limit_dtl_pkey" PRIMARY KEY ("company_cd","limit_crtr_no","limit_crtr_artcl_cd")
);

-- CreateTable
CREATE TABLE "tb_haccp_product" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "prdct_id" VARCHAR(30) NOT NULL,
    "prdct_nm" VARCHAR(200),
    "prdct_type_nm" VARCHAR(100),
    "item_cd" VARCHAR(30),
    "active_yn" CHAR(1) NOT NULL DEFAULT 'Y',
    "synced_dt" TIMESTAMPTZ(3),
    "create_by" VARCHAR(50),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_by" VARCHAR(50),
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_product_pkey" PRIMARY KEY ("company_cd","prdct_id")
);

-- CreateTable
CREATE TABLE "tb_haccp_process" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "process_id" SERIAL NOT NULL,
    "infra_id" VARCHAR(30) NOT NULL,
    "limit_crtr_no" VARCHAR(30) NOT NULL,
    "prdct_id" VARCHAR(30),
    "procs_data_no" VARCHAR(30),
    "status" VARCHAR(10) NOT NULL,
    "start_mode" VARCHAR(10) NOT NULL,
    "end_mode" VARCHAR(10),
    "start_dt" TIMESTAMPTZ(3) NOT NULL,
    "end_dt" TIMESTAMPTZ(3),
    "last_data_dt" TIMESTAMPTZ(3),
    "start_by" VARCHAR(50),
    "end_by" VARCHAR(50),
    "error_msg" VARCHAR(500),
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "update_dt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tb_haccp_process_pkey" PRIMARY KEY ("process_id")
);

-- CreateTable
CREATE TABLE "tb_haccp_api_log" (
    "company_cd" VARCHAR(20) NOT NULL DEFAULT '',
    "log_id" BIGSERIAL NOT NULL,
    "endpoint" VARCHAR(100) NOT NULL,
    "req_params" JSONB NOT NULL,
    "http_status" INTEGER,
    "resp_body" TEXT,
    "success_yn" CHAR(1) NOT NULL,
    "duration_ms" INTEGER,
    "create_dt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tb_haccp_api_log_pkey" PRIMARY KEY ("log_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tb_haccp_agent_key_hash_key" ON "tb_haccp_agent"("key_hash");

-- CreateIndex
CREATE INDEX "tb_haccp_agent_company_cd_create_dt_idx" ON "tb_haccp_agent"("company_cd", "create_dt");

-- CreateIndex
CREATE INDEX "tb_haccp_sensor_company_cd_map_status_idx" ON "tb_haccp_sensor"("company_cd", "map_status");

-- CreateIndex
CREATE UNIQUE INDEX "tb_haccp_sensor_company_cd_sensor_id_key" ON "tb_haccp_sensor"("company_cd", "sensor_id");

-- CreateIndex
CREATE INDEX "tb_haccp_measurement_company_cd_send_status_next_retry_dt_idx" ON "tb_haccp_measurement"("company_cd", "send_status", "next_retry_dt");

-- CreateIndex
CREATE INDEX "tb_haccp_measurement_company_cd_infra_id_measured_dt_idx" ON "tb_haccp_measurement"("company_cd", "infra_id", "measured_dt");

-- CreateIndex
CREATE INDEX "tb_haccp_measurement_company_cd_sensor_id_measured_dt_idx" ON "tb_haccp_measurement"("company_cd", "sensor_id", "measured_dt");

-- CreateIndex
CREATE INDEX "tb_haccp_measurement_company_cd_received_dt_idx" ON "tb_haccp_measurement"("company_cd", "received_dt");

-- CreateIndex
CREATE UNIQUE INDEX "tb_haccp_measurement_company_cd_agent_id_client_msg_id_key" ON "tb_haccp_measurement"("company_cd", "agent_id", "client_msg_id");

-- CreateIndex
CREATE INDEX "tb_haccp_limit_dtl_company_cd_infra_id_idx" ON "tb_haccp_limit_dtl"("company_cd", "infra_id");

-- CreateIndex
CREATE INDEX "tb_haccp_process_company_cd_start_dt_idx" ON "tb_haccp_process"("company_cd", "start_dt");

-- CreateIndex
CREATE INDEX "tb_haccp_process_company_cd_infra_id_status_idx" ON "tb_haccp_process"("company_cd", "infra_id", "status");

-- CreateIndex
CREATE INDEX "tb_haccp_api_log_company_cd_create_dt_idx" ON "tb_haccp_api_log"("company_cd", "create_dt");

-- AddForeignKey
ALTER TABLE "tb_haccp_sensor" ADD CONSTRAINT "tb_haccp_sensor_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "tb_haccp_agent"("agent_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── 수동 추가 ──
-- 테넌트 키 빈값 차단 (기존 관행: *_company_cd_not_empty)
ALTER TABLE "tb_haccp_agent" ADD CONSTRAINT "tb_haccp_agent_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_sensor" ADD CONSTRAINT "tb_haccp_sensor_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_measurement" ADD CONSTRAINT "tb_haccp_measurement_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_config" ADD CONSTRAINT "tb_haccp_config_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_infra" ADD CONSTRAINT "tb_haccp_infra_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_limit_dtl" ADD CONSTRAINT "tb_haccp_limit_dtl_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_product" ADD CONSTRAINT "tb_haccp_product_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_process" ADD CONSTRAINT "tb_haccp_process_company_cd_not_empty" CHECK (company_cd <> '');
ALTER TABLE "tb_haccp_api_log" ADD CONSTRAINT "tb_haccp_api_log_company_cd_not_empty" CHECK (company_cd <> '');

-- 자동 종료 시간 범위 (1~120분)
ALTER TABLE "tb_haccp_config" ADD CONSTRAINT "tb_haccp_config_idle_timeout_range" CHECK (idle_timeout_min BETWEEN 1 AND 120);
ALTER TABLE "tb_haccp_infra" ADD CONSTRAINT "tb_haccp_infra_idle_timeout_range" CHECK (idle_timeout_min IS NULL OR idle_timeout_min BETWEEN 1 AND 120);

-- 설비당 활성 공정 1개 (Prisma 스키마로 표현 불가 → SQL에만 존재. db push 사용 금지)
CREATE UNIQUE INDEX "ux_haccp_process_active" ON "tb_haccp_process"("company_cd", "infra_id") WHERE status IN ('STARTING','RUNNING','ENDING');

-- 이탈 목록 조회용 부분 인덱스
CREATE INDEX "ix_haccp_meas_brkw" ON "tb_haccp_measurement"("company_cd", "imvct_status", "measured_dt") WHERE brkw_yn = 'Y';

-- Supabase Data API(PostgREST) 노출 차단: RLS ON + 정책 없음(= anon/authenticated 전면 거부)
-- 앱(Prisma)은 테이블 소유자 postgres(BYPASSRLS)로 접속하므로 영향 없음. 회사 격리는 Prisma 테넌트 확장이 담당.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tb_haccp_agent','tb_haccp_sensor','tb_haccp_measurement','tb_haccp_config',
    'tb_haccp_infra','tb_haccp_limit_dtl','tb_haccp_product','tb_haccp_process','tb_haccp_api_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I FROM anon', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated', t);
    END IF;
  END LOOP;
END $$;

COMMIT;
