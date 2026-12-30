-- Migración D1 V4: limpieza final de tablas obsoletas y claves legacy en app_settings.
-- IMPORTANTE: Antes de aplicar en una base con datos históricos, asegúrate de que no queden filas en
-- work_order_evidence con storage_type != 'inline_data_url' ni relaciones pendientes desde app_data
-- (ejecutando `npm run db:migrate:local` en local o verificando SELECT COUNT(*) ... en remoto).

DROP TABLE IF EXISTS telmex_line_requests;
DROP TABLE IF EXISTS telmex_lines;
DROP TABLE IF EXISTS app_data;

DELETE FROM app_settings
WHERE key IN ('debug_log', 'notifications', 'deleteRequests');

INSERT INTO app_settings (key, value_json, updated_at)
VALUES ('relational_schema_version', '{"version":"v4.0-clean-relational-20261229"}', CURRENT_TIMESTAMP)
ON CONFLICT(key) DO UPDATE SET
  value_json = excluded.value_json,
  updated_at = excluded.updated_at;

INSERT INTO schema_migrations (version, applied_at, notes)
VALUES (
  '0002_cleanup_obsolete_tables_v4',
  CURRENT_TIMESTAMP,
  'Eliminación de telmex_line_requests, telmex_lines, app_data y depuración de app_settings'
)
ON CONFLICT(version) DO NOTHING;
