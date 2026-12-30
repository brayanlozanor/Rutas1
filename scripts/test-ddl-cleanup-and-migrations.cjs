const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
const { processDatabase } = require('./apply-local-migration.cjs');

function createD1Adapter(sqlite) {
  return {
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async first() {
          const row = sqlite.prepare(sql).get(...bound);
          return row === undefined ? null : row;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bound) };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...bound);
          return { success: true, meta: { changes: info.changes, last_row_id: info.lastInsertRowid } };
        },
        __sql: sql,
        __binds: () => bound
      };
      return stmt;
    },
    async batch(statements) {
      const results = [];
      for (const s of statements) results.push(await s.run());
      return results;
    }
  };
}

(async () => {
  const schemaSql = fs.readFileSync(path.join(root, 'schema-relational-v3.sql'), 'utf8');
  const wranglerRaw = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
  assert.ok(wranglerRaw.includes('"migrations_dir": "migrations"'), 'wrangler.jsonc debe configurar migrations_dir');
  assert.ok(schemaSql.includes("ui_font_scale TEXT"), 'schema-relational-v3.sql debe incluir columnas de perfil en users');
  assert.ok(schemaSql.includes("DEFAULT 'inline_data_url'"), 'work_order_evidence debe usar inline_data_url por defecto');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rutas-v4-mig-'));
  const tmpDbPath = path.join(tmpDir, 'test.sqlite');
  const fakePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  try {
    const db = new DatabaseSync(tmpDbPath);
    db.exec(schemaSql);
    db.exec(`
      CREATE TABLE app_data (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);
      CREATE TABLE telmex_lines (id TEXT PRIMARY KEY, phone TEXT);
      CREATE TABLE telmex_line_requests (id TEXT PRIMARY KEY, phone TEXT);
      INSERT INTO roles (id, code, name) VALUES (1, 'admin', 'Administrador');
      INSERT INTO zones (id, code, name) VALUES (1, 'HEROES', 'HEROES');
      INSERT INTO users (id, name, username, role_id, status, active) VALUES ('u-1', 'Admin', 'admin', 1, 'activo', 1);
      INSERT INTO work_orders (id, title, detail_kind, zone_id, status, unresolvable) VALUES ('wo-1', 'Test WO', 'physical', 1, 'completada', 0);
      INSERT INTO work_order_reports (id, work_order_id, result, solution, raw_json) VALUES ('wr-1', 'wo-1', 'terminado', 'Ok', '{}');
      INSERT INTO app_settings (key, value_json, updated_at) VALUES
        ('dashboardGoal', '{"monthlyGoal":120}', '2026-12-28T00:00:00Z'),
        ('debug_log', '{"x":1}', '2026-12-28T00:00:00Z'),
        ('notifications', '[]', '2026-12-28T00:00:00Z'),
        ('deleteRequests', '[]', '2026-12-28T00:00:00Z');
      INSERT INTO app_data (key, value, updated_at) VALUES
        ('evidence:wo-1-img-b', '${JSON.stringify({ dataUrl: fakePng })}', '2026-12-28T00:00:00Z'),
        ('workOrders', '${JSON.stringify([{ id: 'wo-1', technicianReport: { evidencePhotos: [fakePng] } }])}', '2026-12-28T00:00:00Z');
      INSERT INTO telmex_lines (id, phone) VALUES ('tl-1', '7331000000');
      INSERT INTO work_order_evidence (id, work_order_id, report_id, evidence_type, storage_type, storage_key, created_at) VALUES
        ('we-rep', 'wo-1', 'wr-1', 'photo', 'legacy_work_order_report', 'workOrders:wo-1:technicianReport:we-rep', '2026-12-28T00:00:01Z'),
        ('we-app', 'wo-1', 'wr-1', 'photo', 'legacy_app_data', 'evidence:wo-1-img-b', '2026-12-28T00:00:02Z'),
        ('we-ref', 'wo-1', 'wr-1', 'photo', 'legacy_reference', '/api/evidence/wo-1-img-b', '2026-12-28T00:00:03Z');
    `);
    db.close();

    const res1 = processDatabase(tmpDbPath, { skipVacuum: true, skipBackup: true });
    assert.strictEqual(res1.evidenceMigrated, 3, 'Debe migrar exactamente 3 evidencias legacy a inline_data_url');
    assert.deepStrictEqual(res1.appliedMigrations, [
      '0001_relational_v4_baseline',
      '0002_cleanup_obsolete_tables_v4',
      '0003_security_push_and_sync_v4'
    ]);
    assert.strictEqual(res1.integrity, 'ok');

    // Test idempotency on run #2
    const res2 = processDatabase(tmpDbPath, { skipVacuum: true, skipBackup: true });
    assert.strictEqual(res2.evidenceMigrated, 0);
    assert.deepStrictEqual(res2.appliedMigrations, []);

    const verifyDb = new DatabaseSync(tmpDbPath);
    const tables = verifyDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
    assert.ok(!tables.includes('app_data'), 'app_data debe haber sido eliminada');
    assert.ok(!tables.includes('telmex_lines'), 'telmex_lines debe haber sido eliminada');
    assert.ok(!tables.includes('telmex_line_requests'), 'telmex_line_requests debe haber sido eliminada');
    assert.ok(tables.includes('login_rate_limits'), 'login_rate_limits debe existir tras 0003');
    assert.ok(tables.includes('push_subscriptions'), 'push_subscriptions debe existir tras 0003');

    const settingsKeys = verifyDb.prepare('SELECT key FROM app_settings ORDER BY key').all().map(r => r.key);
    assert.ok(settingsKeys.includes('dashboardGoal'), 'dashboardGoal debe conservarse');
    assert.ok(settingsKeys.includes('relational_schema_version'), 'relational_schema_version debe actualizarse');
    assert.ok(!settingsKeys.includes('debug_log') && !settingsKeys.includes('notifications') && !settingsKeys.includes('deleteRequests'), 'Claves obsoletas deben eliminarse de app_settings');

    // Verify store behavior without app_data and with SKIP_RUNTIME_DDL
    const store = await import(pathToFileURL(path.join(root, 'relational-store.js')).href);
    const envSkip = { DB: createD1Adapter(verifyDb), SKIP_RUNTIME_DDL: '1' };
    await store.ensureRelationalSchema(envSkip);
    assert.strictEqual(store.isRelationalSchemaReady(), true);

    for (const evId of ['we-rep', 'we-app', 'we-ref']) {
      const dataUrl = await store.getEvidenceDataUrl(envSkip, evId);
      assert.strictEqual(dataUrl, fakePng, `Evidencia ${evId} debe servirse tras eliminar app_data`);
    }

    // Even if a leftover broken legacy row somehow existed without app_data, getEvidenceDataUrl must return '' without throwing
    verifyDb.prepare("INSERT INTO work_order_evidence (id, work_order_id, evidence_type, storage_type, storage_key) VALUES ('we-orphan', 'wo-1', 'photo', 'legacy_reference', '/api/evidence/missing')").run();
    const orphanRes = await store.getEvidenceDataUrl(envSkip, 'we-orphan');
    assert.strictEqual(orphanRes, '', 'Evidencia huerfana sin app_data no debe lanzar excepcion');

    verifyDb.close();
    console.log('DDL cleanup, D1 migrations, legacy evidence migration & SKIP_RUNTIME_DDL checks: OK');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
