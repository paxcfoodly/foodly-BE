-- 20261211_haccp_menu.sql 롤백 — 스마트HACCP 메뉴·역할 권한 삭제
BEGIN;
DELETE FROM tb_role_menu WHERE menu_id IN (12, 1201);
DELETE FROM tb_menu WHERE menu_id IN (1201, 12);
COMMIT;
