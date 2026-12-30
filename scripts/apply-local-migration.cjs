const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const baseDir = path.resolve(__dirname, '..');
const migrationsDir = path.join(baseDir, 'migrations');
const archiveDir = path.join(baseDir, 'archive', 'data');

function parseCliArgs(argv) {
  const args = { dbPaths: [], skipVacuum: false, skipBackup: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--db' && argv[i + 1]) {
      args.dbPaths.push(path.resolve(baseDir, argv[i + 1]));
      i += 1;
    } else if (arg === '--no-vacuum') {
      args.skipVacuum = true;
    } else if (arg === '--no-backup') {
      args.skipBackup = true;
    }
  }
  return args;
}

function discoverLocalD1Databases() {
  const roots = [
    path.join(baseDir, '.wrangler-prod-relational', 'v3', 'd1', 'miniflare-D1DatabaseObject'),
    path.join(baseDir, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject')
  ];
  const found = [];
  for (const dir of roots) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.sqlite') || entry === 'metadata.sqlite') continue;
      const fullPath = path.join(dir, entry);
      if (fs.statSync(fullPath).isFile()) found.push(fullPath);
    }
  }
  return found;
}

function getUserTables(db) {
  return new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")
      .all()
      .map(r => r.name)
  );
}

function safeParseJson(raw, fallback = null) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isDataImageUrl(val) {
  return typeof val === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(val.trim());
}

function resolveSlugToAppDataImage(slugOrUrl, appDataMap) {
  const raw = String(slugOrUrl || '').trim();
  if (!raw) return '';
  if (isDataImageUrl(raw)) return raw;
  let slug = raw;
  if (slug.startsWith('/api/evidence/')) {
    slug = decodeURIComponent(slug.slice('/api/evidence/'.length).split(/[?#]/)[0]);
  }
  if (!slug.startsWith('evidence:')) slug = `evidence:${slug}`;
  const jsonText = appDataMap.get(slug);
  if (!jsonText) return '';
  const parsed = safeParseJson(jsonText, null);
  return isDataImageUrl(parsed?.dataUrl) ? parsed.dataUrl.trim() : '';
}

function backupLegacyStateIfPresent(db, dbPath, tables) {
  const hasAppData = tables.has('app_data');
  const hasTelmex = tables.has('telmex_lines');
  const hasTelmexReq = tables.has('telmex_line_requests');
  let obsoleteSettings = [];
  if (tables.has('app_settings')) {
    obsoleteSettings = db.prepare(
      "SELECT key, value_json, updated_at FROM app_settings WHERE key IN ('debug_log', 'notifications', 'deleteRequests') ORDER BY key"
    ).all();
  }
  if (!hasAppData && !hasTelmex && !hasTelmexReq && obsoleteSettings.length === 0) {
    return null;
  }

  fs.mkdirSync(archiveDir, { recursive: true });
  const envTag = dbPath.includes('.wrangler-prod-relational') ? 'prod-local' : 'wrangler-state';
  const backupPath = path.join(archiveDir, `legacy-tables-backup-20261229-${envTag}.json`);

  const snapshot = {
    backedUpAt: new Date().toISOString(),
    sourceDatabase: path.relative(baseDir, dbPath),
    tables: {
      app_data: hasAppData ? db.prepare('SELECT key, value, updated_at FROM app_data ORDER BY key').all() : [],
      telmex_lines: hasTelmex ? db.prepare('SELECT * FROM telmex_lines ORDER BY id').all() : [],
      telmex_line_requests: hasTelmexReq ? db.prepare('SELECT * FROM telmex_line_requests ORDER BY id').all() : []
    },
    obsolete_app_settings: obsoleteSettings
  };

  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, JSON.stringify(snapshot, null, 2));
  }
  return backupPath;
}

function migrateLegacyEvidenceToInline(db, tables) {
  if (!tables.has('work_order_evidence')) return { migrated: 0, remainingLegacy: 0 };

  const nonInlineRows = db.prepare(
    "SELECT id, work_order_id, report_id, evidence_type, storage_type, storage_key, created_at FROM work_order_evidence WHERE storage_type NOT IN ('inline_data_url', 'r2') ORDER BY work_order_id, created_at, id"
  ).all();

  if (nonInlineRows.length === 0) return { migrated: 0, remainingLegacy: 0 };

  if (!tables.has('app_data')) {
    throw new Error(`Existen ${nonInlineRows.length} filas de evidencia no inline pero falta la tabla app_data.`);
  }

  const appDataRows = db.prepare('SELECT key, value FROM app_data').all();
  const appDataMap = new Map(appDataRows.map(r => [r.key, r.value]));
  const appOrders = safeParseJson(appDataMap.get('workOrders'), []);
  const ordersById = new Map(Array.isArray(appOrders) ? appOrders.filter(o => o?.id).map(o => [o.id, o]) : []);

  const updateStmt = db.prepare(
    "UPDATE work_order_evidence SET storage_type = 'inline_data_url', storage_key = ? WHERE id = ?"
  );
  const siblingsStmt = db.prepare(
    'SELECT id FROM work_order_evidence WHERE work_order_id = ? ORDER BY created_at, id'
  );

  let migrated = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of nonInlineRows) {
      let dataUrl = '';
      if (row.storage_type === 'legacy_app_data' || row.storage_type === 'legacy_reference') {
        dataUrl = resolveSlugToAppDataImage(row.storage_key, appDataMap);
      } else if (row.storage_type === 'legacy_work_order_report') {
        const order = ordersById.get(row.work_order_id);
        const report = order?.technicianReport || {};
        const candidatePhotos = [];
        const pushUnique = (val) => {
          if (val && typeof val === 'string' && !candidatePhotos.includes(val)) candidatePhotos.push(val);
        };
        if (Array.isArray(report.evidencePhotos)) report.evidencePhotos.forEach(pushUnique);
        pushUnique(report.evidencePhoto);
        if (candidatePhotos.length === 0 && Array.isArray(order?.photos)) {
          order.photos.forEach(pushUnique);
        }
        const siblings = siblingsStmt.all(row.work_order_id);
        const idx = Math.max(0, siblings.findIndex(x => x.id === row.id));
        const selected = candidatePhotos[idx] || candidatePhotos[0] || '';
        dataUrl = resolveSlugToAppDataImage(selected, appDataMap);
      }

      if (!isDataImageUrl(dataUrl)) {
        throw new Error(`No se pudo convertir evidencia ${row.id} (${row.storage_type}, work_order_id=${row.work_order_id}) a inline_data_url.`);
      }
      updateStmt.run(dataUrl, row.id);
      migrated += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const remainingLegacy = db.prepare(
    "SELECT COUNT(*) AS c FROM work_order_evidence WHERE storage_type NOT IN ('inline_data_url', 'r2')"
  ).get().c;
  if (remainingLegacy > 0) {
    throw new Error(`Aún quedan ${remainingLegacy} filas legacy en work_order_evidence; abortando limpieza.`);
  }
  return { migrated, remainingLegacy };
}

function ensureUpgradeColumnsOnExistingTables(db, tables) {
  const addColumnIfMissing = (table, col, def) => {
    if (!tables.has(table)) return;
    const cols = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
    if (!cols.has(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };
  addColumnIfMissing('users', 'color', 'TEXT');
  addColumnIfMissing('users', 'email', 'TEXT');
  addColumnIfMissing('users', 'ui_accent', 'TEXT');
  addColumnIfMissing('users', 'ui_font_scale', 'TEXT');
  addColumnIfMissing('plans', 'scheduled_date', 'TEXT');
  addColumnIfMissing('work_orders', 'unresolvable', 'INTEGER NOT NULL DEFAULT 0');
}

function applyMigrationsDirectory(db, tables) {
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`No existe el directorio de migraciones: ${migrationsDir}`);
  }
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  const appliedVersions = tables.has('schema_migrations')
    ? new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version))
    : new Set();

  const appliedNow = [];
  for (const file of files) {
    const version = path.basename(file, '.sql');
    if (appliedVersions.has(version)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.exec('COMMIT');
      appliedNow.push(version);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Error aplicando migración ${file}: ${err.message}`);
    }
  }
  return appliedNow;
}

function processDatabase(dbPath, { skipVacuum = false, skipBackup = false } = {}) {
  const db = new DatabaseSync(dbPath);
  try {
    const tablesBefore = getUserTables(db);
    if (!tablesBefore.has('work_orders') && !tablesBefore.has('app_settings') && !tablesBefore.has('users')) {
      return { dbPath, skipped: true, reason: 'not-app-database' };
    }

    const backupPath = skipBackup ? null : backupLegacyStateIfPresent(db, dbPath, tablesBefore);
    const evidenceResult = migrateLegacyEvidenceToInline(db, tablesBefore);
    ensureUpgradeColumnsOnExistingTables(db, tablesBefore);
    const appliedMigrations = applyMigrationsDirectory(db, tablesBefore);

    if (tablesBefore.has('app_data') || tablesBefore.has('telmex_lines') || tablesBefore.has('telmex_line_requests')) {
      db.exec('PRAGMA optimize');
      if (!skipVacuum) db.exec('VACUUM');
    }

    const integrity = db.prepare('PRAGMA integrity_check').get()?.integrity_check;
    const tablesAfter = getUserTables(db);
    const remainingNonInline = tablesAfter.has('work_order_evidence')
      ? db.prepare("SELECT COUNT(*) AS c FROM work_order_evidence WHERE storage_type NOT IN ('inline_data_url', 'r2')").get().c
      : 0;

    if (integrity !== 'ok') {
      throw new Error(`PRAGMA integrity_check falló en ${dbPath}: ${integrity}`);
    }
    if (tablesAfter.has('telmex_lines') || tablesAfter.has('telmex_line_requests') || tablesAfter.has('app_data')) {
      throw new Error(`Tablas obsoletas aún presentes en ${dbPath}`);
    }
    if (remainingNonInline > 0) {
      throw new Error(`Quedan ${remainingNonInline} evidencias sin migrar en ${dbPath}`);
    }

    return {
      dbPath: path.relative(baseDir, dbPath),
      skipped: false,
      backupPath: backupPath ? path.relative(baseDir, backupPath) : null,
      evidenceMigrated: evidenceResult.migrated,
      appliedMigrations,
      integrity
    };
  } finally {
    db.close();
  }
}

function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const targets = cli.dbPaths.length ? cli.dbPaths : discoverLocalD1Databases();
  if (targets.length === 0) {
    console.log('No se encontraron bases D1 locales en .wrangler-prod-relational ni .wrangler/state.');
    return;
  }
  const results = targets.map(dbPath => processDatabase(dbPath, { skipVacuum: cli.skipVacuum, skipBackup: cli.skipBackup }));
  console.log(JSON.stringify(results, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { processDatabase };
