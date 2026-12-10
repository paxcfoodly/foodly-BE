-- 스마트HACCP 메뉴 + 역할 권한 (foodly-BE#4) — 데이터만 추가, 스키마 변경 없음
-- seed.ts의 menus(12, 1201) · permMatrix[12]와 동일하게 유지
-- 롤백: prisma/rollback/20261211_haccp_menu_rollback.sql
BEGIN;

INSERT INTO tb_menu (menu_id, parent_menu_id, menu_nm, menu_url, sort_order, depth, use_yn, create_by, update_dt)
VALUES
  (12,   NULL, '스마트HACCP',  NULL,                12, 1, 'Y', 'SYSTEM', now()),
  (1201, 12,   '수신 모니터링', '/haccp/monitoring', 1,  2, 'Y', 'SYSTEM', now())
ON CONFLICT (menu_id) DO NOTHING;

-- (역할, C, R, U, D) — 대메뉴·하위메뉴 동일 권한
INSERT INTO tb_role_menu (role_cd, menu_id, can_create, can_read, can_update, can_delete, create_by, update_dt)
SELECT p.role_cd, m.menu_id, p.c, p.r, p.u, p.d, 'SYSTEM', now()
FROM (VALUES
  ('SYS_ADMIN',    'Y', 'Y', 'Y', 'Y'),
  ('QC_MGR',       'Y', 'Y', 'Y', 'Y'),
  ('MES_USER',     'Y', 'Y', 'Y', 'Y'),
  ('PLANT_MGR',    'N', 'Y', 'N', 'N'),
  ('QC_INSPECTOR', 'N', 'Y', 'N', 'N'),
  ('VIEWER',       'N', 'Y', 'N', 'N')
) AS p(role_cd, c, r, u, d)
JOIN tb_role ro ON ro.role_cd = p.role_cd
CROSS JOIN (VALUES (12), (1201)) AS m(menu_id)
ON CONFLICT (role_cd, menu_id) DO NOTHING;

COMMIT;
