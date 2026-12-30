const LIST_KEYS = new Set([
  'users', 'technicians', 'nodes', 'equipment', 'materials', 'routes',
  'workOrders', 'materialMovements', 'deletionRequests', 'techAccessLog', 'auditLog'
]);

const DAY_KEYS = ['lunes','martes','miercoles','jueves','viernes','sabado','domingo','general'];
const PASSWORD_SCHEME = 'pbkdf2_sha256';
// Cloudflare Workers Web Crypto acepta como máximo 100,000 iteraciones PBKDF2.
const PASSWORD_ITERATIONS = 100000;
const D1_IN_CHUNK_SIZE = 90;
const INSTALLATION_CATEGORIES = Object.freeze([
  'instalacion',
  'nueva_instalacion',
  'instalacion_nueva'
]);
const PHYSICAL_STATS_EXCLUDED_CATEGORIES = Object.freeze([
  ...INSTALLATION_CATEGORIES,
  'nueva instalacion',
  'nueva instalación',
  'instalacion nueva',
  'instalación nueva',
  'antena_inalambrica_proposito',
  'inalambrica a proposito',
  'inalámbrica a propósito',
  'antena inalambrica a proposito',
  'antena inalámbrica a propósito',
  'reubicacion_antena',
  'reubicacion',
  'reubicacion de antena',
  'reubicación de antena',
  'resurtir_antena',
  'surtir_antena',
  'resurtir antena',
  'solicitud_respaldo',
  'solicitud_de_respaldo',
  'solicitud de respaldo',
  'otro'
]);
const NON_COUNTABLE_PHYSICAL_SQL = PHYSICAL_STATS_EXCLUDED_CATEGORIES.map(c => `'${c}'`).join(',');

function chunkValues(values,size=D1_IN_CHUNK_SIZE) {
  const source=Array.isArray(values)?values:[];
  const chunks=[];
  for(let offset=0;offset<source.length;offset+=size)chunks.push(source.slice(offset,offset+size));
  return chunks;
}

function parseJson(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}

function text(value, fallback = '') {
  return value === null || value === undefined ? fallback : String(value);
}

function nullableText(value) {
  const s = text(value).trim();
  return s === '' ? null : s;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function boolInt(value, fallback = true) {
  if (value === null || value === undefined) return fallback ? 1 : 0;
  return value === false || value === 0 || String(value).toLowerCase() === 'false' ? 0 : 1;
}

function normalizeRole(role) {
  const value = text(role).trim().toLowerCase();
  return value === 'admin' ? 'administrador' : (value || 'tecnico');
}

function clone(value) {
  try { return JSON.parse(JSON.stringify(value)); } catch { return value; }
}

function generatedId(prefix = 'id') {
  return `${prefix}-${crypto.randomUUID()}`;
}

function workOrderFolio(order) {
  const isNetwork = order?.detail_kind === 'network' || /_red$|^red_/.test(String(order?.category || ''));
  const prefix = isNetwork ? 'RED' : (order?.detail_kind === 'residential' && order?.category === 'instalacion_residencial' ? 'NEWR' : (order?.category === 'instalacion' ? 'NEW' : 'DET'));
  const source = text(order?.id || order?.created_at || 'detalle');
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) hash = ((hash * 31) + source.charCodeAt(index)) >>> 0;
  return `${prefix}-${String(hash % 1000000).padStart(6, '0')}`;
}

function isInstallationCategory(category) {
  return INSTALLATION_CATEGORIES.includes(text(category).trim().toLowerCase());
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function derivePassword(password, salt, iterations = PASSWORD_ITERATIONS) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(password || '')),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name:'PBKDF2', hash:'SHA-256', salt, iterations },
    material,
    256
  );
  return new Uint8Array(bits);
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePassword(password, salt);
  return `${PASSWORD_SCHEME}$${PASSWORD_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`;
}

async function verifyPassword(password, encoded) {
  const parts = String(encoded || '').split('$');
  if (parts.length !== 4 || parts[0] !== PASSWORD_SCHEME) return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations !== 100000) return false;
  try {
    const expected = base64UrlToBytes(parts[3]);
    const actual = await derivePassword(password, base64UrlToBytes(parts[2]), iterations);
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let index = 0; index < actual.length; index += 1) difference |= actual[index] ^ expected[index];
    return difference === 0;
  } catch {
    return false;
  }
}

async function all(env, sql, binds = []) {
  const result = await env.DB.prepare(sql).bind(...binds).all();
  return result.results || [];
}

async function first(env, sql, binds = []) {
  return env.DB.prepare(sql).bind(...binds).first();
}

async function run(env, sql, binds = []) {
  return env.DB.prepare(sql).bind(...binds).run();
}

async function getLegacyAppDataValue(env, key) {
  try {
    const row = await first(env, 'SELECT value FROM app_data WHERE key=?', [key]);
    return row?.value ?? null;
  } catch (error) {
    if (/no such table:\s*app_data/i.test(String(error?.message || error))) return null;
    throw error;
  }
}

async function ensureTechnicianMaterialStockTable(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS technician_material_stock (
    material_id TEXT NOT NULL,
    technician_id TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0 CHECK(quantity >= 0),
    updated_at TEXT,
    PRIMARY KEY(material_id, technician_id),
    FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE,
    FOREIGN KEY(technician_id) REFERENCES technicians(id) ON DELETE CASCADE
  )`);
}

async function ensureMaterialTrackingTables(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS material_photos (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL UNIQUE,
    storage_type TEXT NOT NULL DEFAULT 'inline_data_url',
    storage_key TEXT NOT NULL,
    created_at TEXT,
    FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE
  )`);
  await run(env, `CREATE TABLE IF NOT EXISTS material_movements (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    technician_id TEXT,
    returned_change REAL NOT NULL DEFAULT 0,
    returned_damaged REAL NOT NULL DEFAULT 0,
    used_quantity REAL NOT NULL DEFAULT 0,
    new_installations INTEGER NOT NULL DEFAULT 0,
    reference TEXT,
    reason TEXT,
    created_by TEXT,
    created_by_name_legacy TEXT,
    created_at TEXT NOT NULL,
    status TEXT DEFAULT 'pending_receipt',
    accepted_at TEXT,
    accepted_by TEXT,
    accepted_by_name TEXT,
    handover_accepted_at TEXT,
    handover_accepted_by TEXT,
    handover_accepted_by_name TEXT,
    notes TEXT,
    updated_at TEXT,
    raw_json TEXT,
    FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE,
    FOREIGN KEY(technician_id) REFERENCES technicians(id) ON DELETE SET NULL
  )`);
  await run(env, 'CREATE INDEX IF NOT EXISTS idx_material_movements_material_at ON material_movements(material_id,created_at DESC)');
  const columns = new Set((await all(env, 'PRAGMA table_info(material_movements)')).map(c => c.name));
  const movementCols = [
    ['status', "TEXT DEFAULT 'pending_receipt'"],
    ['accepted_at', 'TEXT'],
    ['accepted_by', 'TEXT'],
    ['accepted_by_name', 'TEXT'],
    ['handover_accepted_at', 'TEXT'],
    ['handover_accepted_by', 'TEXT'],
    ['handover_accepted_by_name', 'TEXT'],
    ['notes', 'TEXT'],
    ['updated_at', 'TEXT'],
    ['raw_json', 'TEXT']
  ];
  for (const [name, definition] of movementCols) {
    if (columns.has(name)) continue;
    try {
      await run(env, `ALTER TABLE material_movements ADD COLUMN ${name} ${definition}`);
    } catch (e) {
      if (!/duplicate column name/i.test(String(e?.message || e))) throw e;
    }
  }
}

async function syncMaterialInventorySchema(env) {
  const columns = new Set((await all(env, 'PRAGMA table_info(materials)')).map(column => column.name));
  const requiredColumns = [
    ['stock', 'REAL NOT NULL DEFAULT 0'],
    ['minimum_stock', 'REAL NOT NULL DEFAULT 0'],
    ['category', 'TEXT'],
    ['price', 'REAL NOT NULL DEFAULT 0'],
    ['package_size', 'REAL NOT NULL DEFAULT 1']
  ];
  for (const [name, definition] of requiredColumns) {
    if (columns.has(name)) continue;
    try {
      await run(env, `ALTER TABLE materials ADD COLUMN ${name} ${definition}`);
    } catch (error) {
      // Dos solicitudes pueden detectar la misma columna faltante al mismo tiempo.
      // Si otra ya la agrego, la migracion esta completa y podemos continuar.
      if (!/duplicate column name/i.test(String(error?.message || error))) throw error;
    }
  }
  await ensureTechnicianMaterialStockTable(env);
  await ensureMaterialTrackingTables(env);
}

async function syncWorkOrderColumns(env) {
  let colInfo;
  try {
    colInfo = await all(env, 'PRAGMA table_info(work_orders)');
  } catch (e) {
    return;
  }
  if (!colInfo || colInfo.length === 0) return;
  const columns = new Set(colInfo.map(column => column.name));
  const hadDetailKind = columns.has('detail_kind');
  const requiredColumns = [
    ['category', 'TEXT'],
    ['client_phone', 'TEXT'],
    ['detail_kind', "TEXT NOT NULL DEFAULT 'physical'"],
    ['review_opened_at', 'TEXT'],
    ['review_opened_by', 'TEXT'],
    ['reviewed_at', 'TEXT'],
    ['last_resent_at', 'TEXT'],
    ['follow_ups_json', 'TEXT'],
    ['source_order_id', 'TEXT'],
    ['assigned_user_id', 'TEXT'],
    ['assigned_user_name', 'TEXT'],
    ['target_role', 'TEXT'],
    ['origin_role', 'TEXT'],
    ['unresolvable', 'INTEGER NOT NULL DEFAULT 0']
  ];
  for (const [name, definition] of requiredColumns) {
    if (columns.has(name)) continue;
    try {
      await run(env, `ALTER TABLE work_orders ADD COLUMN ${name} ${definition}`);
    } catch (error) {
      if (!/duplicate column name/i.test(String(error?.message || error))) {
        // Ignorar si ya existe
      }
    }
  }
  if (hadDetailKind) {
    const migrationKey = 'work_orders_physical_backfill_v1';
    try {
      const migrated = await first(env, 'SELECT value_json FROM app_settings WHERE key=?', [migrationKey]);
      if (!migrated) {
        await run(env, "UPDATE work_orders SET detail_kind='physical' WHERE COALESCE(detail_kind,'')=''");
        await run(env, `INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING`, [migrationKey,JSON.stringify({completed:true}),new Date().toISOString()]);
      }
    } catch (e) {
      // Ignore if app_settings is not ready yet
    }
  }
  try {
    const unresKey = 'work_orders_unresolvable_backfill_v1';
    const migratedUnres = await first(env, 'SELECT value_json FROM app_settings WHERE key=?', [unresKey]);
    if (!migratedUnres) {
      await run(env, `UPDATE work_orders SET unresolvable = 1 WHERE status = 'no_realizado' OR id IN (SELECT work_order_id FROM work_order_reports WHERE result IN ('no_realizable','no_realizado') OR COALESCE(raw_json,'') LIKE '%"unresolvable":true%' OR COALESCE(raw_json,'') LIKE '%"unresolvableConfirmed":true%' OR COALESCE(raw_json,'') LIKE '%"confirmedUnresolvable":true%')`);
      await run(env, `INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING`, [unresKey, JSON.stringify({ completed: true }), new Date().toISOString()]);
    }
  } catch (e) {
    // Ignore if app_settings or work_order_reports is not ready yet
  }
}

async function syncUserColumns(env, { force = false } = {}) {
  if (env?.SKIP_RUNTIME_DDL === '1' && !force) return;
  try {
    const colInfo = await all(env, 'PRAGMA table_info(users)');
    if (!colInfo || colInfo.length === 0) return;
    const columns = new Set(colInfo.map(c => c.name));
    if (!columns.has('color')) {
      await run(env, 'ALTER TABLE users ADD COLUMN color TEXT');
    }
    if (!columns.has('email')) {
      await run(env, 'ALTER TABLE users ADD COLUMN email TEXT');
    }
    if (!columns.has('ui_accent')) {
      await run(env, 'ALTER TABLE users ADD COLUMN ui_accent TEXT');
    }
    if (!columns.has('ui_font_scale')) {
      await run(env, 'ALTER TABLE users ADD COLUMN ui_font_scale TEXT');
    }
    // Liberar usernames de usuarios eliminados históricamente para evitar bloqueos por UNIQUE constraint
    await run(env, "UPDATE users SET username = username || '__deleted_' || id WHERE deleted_at IS NOT NULL AND username NOT LIKE '%__deleted_%'");
  } catch (e) {
    // Ignore if already added or concurrency
  }
}

async function ensurePlansColumns(env) {
  try {
    const colInfo = await all(env, 'PRAGMA table_info(plans)');
    if (!colInfo || colInfo.length === 0) return;
    const columns = new Set(colInfo.map(c => c.name));
    if (!columns.has('scheduled_date')) {
      try {
        await run(env, 'ALTER TABLE plans ADD COLUMN scheduled_date TEXT');
      } catch (e) {
        if (!/duplicate column name/i.test(String(e?.message || e))) throw e;
      }
    }
  } catch (e) {
    // Table plans might not exist yet
  }
}

async function ensurePerformanceIndices(env) {
  const stmts = [
    'CREATE INDEX IF NOT EXISTS idx_work_orders_detail_kind ON work_orders(detail_kind)',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_target_role ON work_orders(target_role)',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_origin_role ON work_orders(origin_role)',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_assigned_user ON work_orders(assigned_user_id)',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_unresolvable ON work_orders(unresolvable)',
    'CREATE INDEX IF NOT EXISTS idx_audit_log_target_at ON audit_log(target_id, at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_audit_log_at_id ON audit_log(at DESC, id DESC)',
    'CREATE INDEX IF NOT EXISTS idx_work_order_materials_order ON work_order_materials(work_order_id, id)',
    'CREATE INDEX IF NOT EXISTS idx_work_order_reports_order ON work_order_reports(work_order_id)',
    'CREATE INDEX IF NOT EXISTS idx_work_order_evidence_order_created ON work_order_evidence(work_order_id, created_at, id)',
    'CREATE INDEX IF NOT EXISTS idx_equipment_radios_equipment_position ON equipment_radios(equipment_id, position)',
    'CREATE INDEX IF NOT EXISTS idx_equipment_nodes_equipment_position ON equipment_nodes(equipment_id, position, node_id)',
    'CREATE INDEX IF NOT EXISTS idx_equipment_nodes_node_id ON equipment_nodes(node_id)',
    'CREATE INDEX IF NOT EXISTS idx_plan_stops_plan_position ON plan_stops(plan_id, position)',
    'CREATE INDEX IF NOT EXISTS idx_plan_stops_equipment ON plan_stops(equipment_id)',
    'CREATE INDEX IF NOT EXISTS idx_plan_stops_node ON plan_stops(node_id)',
    'CREATE INDEX IF NOT EXISTS idx_plan_stop_orders_work_order ON plan_stop_orders(work_order_id)',
    'CREATE INDEX IF NOT EXISTS idx_plan_stop_orders_stop_position ON plan_stop_orders(plan_stop_id, position, work_order_id)',
    'CREATE INDEX IF NOT EXISTS idx_plan_assignments_tech ON plan_assignments(technician_id, plan_id)',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_deleted_kind_status ON work_orders(deleted_at, detail_kind, status)',
    'CREATE INDEX IF NOT EXISTS idx_wo_node_eq_pri ON work_orders(node_id, equipment_id, priority, status) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_work_orders_created_by ON work_orders(created_by)',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_created ON work_orders(detail_kind, created_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_status_created ON work_orders(detail_kind, status, created_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_priority_created ON work_orders(detail_kind, priority, created_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_assigned_created ON work_orders(detail_kind, assigned_user_id, created_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_assigned_status ON work_orders(detail_kind, assigned_user_id, status, created_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_creator ON work_orders(detail_kind, created_by, status) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_node_eq ON work_orders(detail_kind, node_id, equipment_id, status) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_kind_updated ON work_orders(detail_kind, updated_at DESC) WHERE deleted_at IS NULL',
    'CREATE INDEX IF NOT EXISTS idx_wo_net_status_created ON work_orders(status, created_at DESC) WHERE deleted_at IS NULL AND detail_kind = \'network\'',
    'CREATE INDEX IF NOT EXISTS idx_wo_net_assigned ON work_orders(assigned_user_id, status, created_at DESC) WHERE deleted_at IS NULL AND detail_kind = \'network\'',
    'CREATE INDEX IF NOT EXISTS idx_wo_net_creator ON work_orders(created_by, status) WHERE deleted_at IS NULL AND detail_kind = \'network\'',
    'CREATE INDEX IF NOT EXISTS idx_wo_net_node_eq ON work_orders(node_id, equipment_id, status) WHERE deleted_at IS NULL AND detail_kind = \'network\''
  ];
  try {
    await batchChunks(env, stmts.map(sql => env.DB.prepare(sql)), 30);
    return;
  } catch (_) {
    // Respaldo individual si alguna tabla opcional aún no existe en entornos antiguos
  }
  for (const sql of stmts) {
    try {
      await run(env, sql);
    } catch (_) {
      // Ignorar si los índices o tablas aún no existen
    }
  }
}

const RELATIONAL_SCHEMA_VERSION = 'v4.0-clean-relational-20261229';
const RELATIONAL_SCHEMA_KEY = 'relational_schema_version';
let schemaEnsured = false;

async function migrateLegacyPasswords(env) {
  try {
    const legacyRows = await all(
      env,
      `SELECT id, password_legacy FROM users
       WHERE password_legacy IS NOT NULL AND trim(password_legacy) <> ''
         AND (password_hash IS NULL OR trim(password_hash) = '')`
    );
    if (!legacyRows.length) return;
    const now = new Date().toISOString();
    const stmts = [];
    for (const row of legacyRows) {
      const plain = text(row.password_legacy).trim();
      if (!plain) continue;
      const hashed = await hashPassword(plain);
      stmts.push(
        env.DB.prepare('UPDATE users SET password_hash=?, password_legacy=NULL, updated_at=? WHERE id=?')
          .bind(hashed, now, row.id)
      );
    }
    if (stmts.length) await batchChunks(env, stmts, 40);
  } catch (e) {
    console.warn('[migrateLegacyPasswords]', e);
  }
}

function upperTownText(value) {
  return value === undefined || value === null ? '' : String(value).trim().toLocaleUpperCase('es-MX');
}

async function ensureNodesUppercase(env) {
  const migrationKey = 'nodes_uppercase_v1';
  try {
    if (await first(env, 'SELECT value_json FROM app_settings WHERE key=?', [migrationKey])) return;
  } catch (_) {}
  try {
    const rows = await all(env, 'SELECT id, node_code, town FROM nodes');
    const stmts = [];
    for (const row of rows || []) {
      const nextCode = upperTownText(row.node_code);
      const nextTown = upperTownText(row.town);
      if (nextCode !== String(row.node_code ?? '') || nextTown !== String(row.town ?? '')) {
        stmts.push(env.DB.prepare('UPDATE nodes SET node_code=?, town=? WHERE id=?').bind(nextCode, nextTown, row.id));
      }
    }
    if (stmts.length) {
      await batchChunks(env, stmts, 80);
    }
    await run(
      env,
      `INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`,
      [migrationKey, JSON.stringify({ updated: stmts.length }), new Date().toISOString()]
    );
  } catch (e) {
    console.warn('[ensureNodesUppercase]', e);
  }
}

export function isRelationalSchemaReady() {
  return schemaEnsured;
}

let equipmentColumnsEnsured = false;
async function ensureEquipmentColumns(env, { force = false } = {}) {
  if ((equipmentColumnsEnsured || env?.SKIP_RUNTIME_DDL === '1') && !force) {
    if (env?.SKIP_RUNTIME_DDL === '1') equipmentColumnsEnsured = true;
    return;
  }
  let colInfo;
  try {
    colInfo = await all(env, 'PRAGMA table_info(equipment)');
  } catch (e) {
    return;
  }
  if (!colInfo || colInfo.length === 0) return;
  const columns = new Set(colInfo.map(column => column.name));
  const requiredColumns = [
    ['tower_material_notes', 'TEXT'],
    ['tower_sections', 'TEXT'],
    ['tower_radios', 'TEXT'],
    ['tower_batteries', 'TEXT'],
    ['tower_panels', 'TEXT'],
    ['tower_extra_notes', 'TEXT'],
    ['tower_material_photos_json', 'TEXT'],
    ['tower_material_slots_json', 'TEXT'],
    ['tower_material_updated_at', 'TEXT'],
    ['tower_material_updated_by_name', 'TEXT'],
    ['tower_material_updated_by', 'TEXT'],
    ['balancer_port_count', 'INTEGER DEFAULT 9'],
    ['balancer_ports_json', 'TEXT']
  ];
  for (const [name, definition] of requiredColumns) {
    if (columns.has(name)) continue;
    try {
      await run(env, `ALTER TABLE equipment ADD COLUMN ${name} ${definition}`);
    } catch (error) {
      if (!/duplicate column name/i.test(String(error?.message || error))) throw error;
    }
  }
  equipmentColumnsEnsured = true;
}

export async function ensureRelationalSchema(env, { force = false } = {}) {
  // Nunca compartir una Promise de D1 entre peticiones concurrentes en Cloudflare Workers:
  // compartir I/O entre distintos requests provoca el error de runtime
  // "Cannot perform I/O on behalf of a different request".
  if (schemaEnsured && !force) return;
  if (env?.SKIP_RUNTIME_DDL === '1' && !force) {
    schemaEnsured = true;
    equipmentColumnsEnsured = true;
    workOrderRelationRecoveryChecked = true;
    return;
  }
  if (!force) {
    try {
      const versionRow = await first(env, 'SELECT value_json FROM app_settings WHERE key=?', [RELATIONAL_SCHEMA_KEY]);
      const stamped = parseJson(versionRow?.value_json, null);
      if (stamped && stamped.version === RELATIONAL_SCHEMA_VERSION) {
        schemaEnsured = true;
        equipmentColumnsEnsured = true;
        workOrderRelationRecoveryChecked = true;
        return;
      }
    } catch (_) {
      // app_settings aún no existe o necesita inicialización
    }
  }

  try {
    await run(env, `CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value_json TEXT, updated_at TEXT)`);
  } catch (_) {
    // Ignorar si ya existe o hay concurrencia
  }
  await Promise.all([
    syncWorkOrderColumns(env).catch(e => console.warn('[ensureRelationalSchema] work_orders:', e)),
    syncUserColumns(env, { force }).catch(e => console.warn('[ensureRelationalSchema] users:', e)),
    syncMaterialInventorySchema(env).catch(e => console.warn('[ensureRelationalSchema] materials:', e)),
    ensureEquipmentColumns(env, { force }).catch(e => console.warn('[ensureRelationalSchema] equipment:', e)),
    ensurePlansColumns(env).catch(e => console.warn('[ensureRelationalSchema] plans:', e))
  ]);
  await ensurePerformanceIndices(env).catch(e => console.warn('[ensureRelationalSchema] indices:', e));
  await ensureWorkOrderRelationRecovery(env).catch(e => console.warn('[ensureRelationalSchema] recovery:', e));
  await ensureNodesUppercase(env).catch(e => console.warn('[ensureRelationalSchema] nodes uppercase:', e));
  await ensureUserNotificationsTable(env).catch(e => console.warn('[ensureRelationalSchema] user_notifications:', e));
  await ensureLoginRateLimitsTable(env).catch(e => console.warn('[ensureRelationalSchema] login_rate_limits:', e));
  await ensurePushSubscriptionsTable(env).catch(e => console.warn('[ensureRelationalSchema] push_subscriptions:', e));
  await migrateLegacyPasswords(env);
  await ensureResidentialFoliosTable(env);
  try {
    await run(
      env,
      `INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`,
      [RELATIONAL_SCHEMA_KEY, JSON.stringify({ version: RELATIONAL_SCHEMA_VERSION }), new Date().toISOString()]
    );
  } catch (_) {
    // No bloquear la respuesta si falla el sellado concurrente
  }
  schemaEnsured = true;
}

async function batchChunks(env, statements, size = 80) {
  for (let i = 0; i < statements.length; i += size) {
    await env.DB.batch(statements.slice(i, i + size));
  }
}

let workOrderRelationRecoveryChecked = false;

async function ensureWorkOrderRelationRecovery(env) {
  if (workOrderRelationRecoveryChecked) return;
  const migrationKey='work_order_relation_recovery_v1';
  if(await first(env,'SELECT value_json FROM app_settings WHERE key=?',[migrationKey])) {
    workOrderRelationRecoveryChecked = true;
    return;
  }

  const missingRows=await all(env,`SELECT id,equipment_id,node_id,equipment_name_legacy,node_code_legacy,node_name_legacy,town_legacy
    FROM work_orders
    WHERE deleted_at IS NULL AND (equipment_id IS NULL OR node_id IS NULL)`);
  const missingById=new Map(missingRows.map(row=>[row.id,row]));
  const [equipmentRows,nodeRows]=await Promise.all([
    all(env,'SELECT id,name FROM equipment WHERE deleted_at IS NULL'),
    all(env,'SELECT id,node_code,town FROM nodes WHERE deleted_at IS NULL')
  ]);
  const equipmentById=new Map(equipmentRows.map(row=>[row.id,row]));
  const nodeById=new Map(nodeRows.map(row=>[row.id,row]));
  const statements=[];
  const queueRecovery=(row,source={})=>{
    if(!row)return;
    const requestedEquipmentId=nullableText(source.equipmentId);
    const requestedNodeId=nullableText(source.nodeId);
    const equipmentId=!row.equipment_id&&requestedEquipmentId&&equipmentById.has(requestedEquipmentId)?requestedEquipmentId:null;
    const nodeId=!row.node_id&&requestedNodeId&&nodeById.has(requestedNodeId)?requestedNodeId:null;
    const equipment=equipmentById.get(equipmentId||row.equipment_id)||null;
    const node=nodeById.get(nodeId||row.node_id)||null;
    const equipmentName=nullableText(source.equipmentName)||equipment?.name||null;
    const nodeCode=nullableText(source.nodeCode)||node?.node_code||null;
    const town=nullableText(source.town)||node?.town||null;
    const nodeName=nullableText(source.nodeName)||(nodeCode&&town?`${nodeCode} · ${town}`:town)||null;
    const recoveredRelation=!!equipmentId||!!nodeId;
    const labelOnlyRecovery=!row.equipment_id&&!row.node_id&&(!!equipmentName||!!nodeCode||!!nodeName||!!town);
    if(!recoveredRelation&&!labelOnlyRecovery)return;
    statements.push(env.DB.prepare(`UPDATE work_orders SET
      equipment_id=COALESCE(equipment_id,?),node_id=COALESCE(node_id,?),
      equipment_name_legacy=COALESCE(NULLIF(equipment_name_legacy,''),?),
      node_code_legacy=COALESCE(NULLIF(node_code_legacy,''),?),
      node_name_legacy=COALESCE(NULLIF(node_name_legacy,''),?),
      town_legacy=COALESCE(NULLIF(town_legacy,''),?) WHERE id=?`)
      .bind(equipmentId,nodeId,equipmentName,nodeCode,nodeName,town,row.id));
    if(equipmentId)row.equipment_id=equipmentId;
    if(nodeId)row.node_id=nodeId;
  };

  const legacyOrders=parseJson(await getLegacyAppDataValue(env,'workOrders'),[]);
  if(Array.isArray(legacyOrders)){
    for(const legacy of legacyOrders)queueRecovery(missingById.get(legacy?.id),legacy);
  }

  const planLinks=await all(env,`SELECT pso.work_order_id,ps.equipment_id,ps.node_id,ps.name,ps.raw_json
    FROM plan_stop_orders pso JOIN plan_stops ps ON ps.id=pso.plan_stop_id
    ORDER BY COALESCE(ps.created_at,'' ) DESC,ps.rowid DESC`);
  for(const link of planLinks){
    const raw=parseJson(link.raw_json,{})||{};
    queueRecovery(missingById.get(link.work_order_id),{
      equipmentId:link.equipment_id||raw.equipmentId,
      nodeId:link.node_id||raw.nodeId,
      equipmentName:raw.equipmentName||(link.node_id?'':link.name),
      nodeCode:raw.nodeCode,
      nodeName:raw.nodeName||(link.node_id?link.name:''),
      town:raw.town
    });
  }
  if(statements.length)await batchChunks(env,statements);
  await run(env,`INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING`,[migrationKey,JSON.stringify({completed:true,recovered:statements.length}),new Date().toISOString()]);
  workOrderRelationRecoveryChecked = true;
}

async function getZoneMaps(env) {
  const rows = await all(env, 'SELECT id, code, name FROM zones');
  return {
    byId: new Map(rows.map(row => [Number(row.id), row.code])),
    byCode: new Map(rows.map(row => [row.code, Number(row.id)]))
  };
}

async function ensureZone(env, code) {
  const clean = nullableText(code);
  if (!clean) return null;
  let row = await first(env, 'SELECT id FROM zones WHERE code = ?', [clean]);
  if (row?.id) return Number(row.id);
  await run(env, 'INSERT OR IGNORE INTO zones(code, name) VALUES (?, ?)', [clean, clean.replaceAll('_', ' ').toUpperCase()]);
  row = await first(env, 'SELECT id FROM zones WHERE code = ?', [clean]);
  return row?.id ? Number(row.id) : null;
}

async function ensureRole(env, role) {
  const code = normalizeRole(role);
  let row = await first(env, 'SELECT id FROM roles WHERE code = ?', [code]);
  if (row?.id) return Number(row.id);
  await run(env, 'INSERT OR IGNORE INTO roles(code, name) VALUES (?, ?)', [code, code.replaceAll('_', ' ')]);
  row = await first(env, 'SELECT id FROM roles WHERE code = ?', [code]);
  return row?.id ? Number(row.id) : null;
}

async function resolveValidUserId(env, candidateId) {
  const id = nullableText(candidateId);
  if (!id) return null;
  const direct = await first(env, 'SELECT id FROM users WHERE id = ?', [id]);
  if (direct?.id) return direct.id;
  const byTech = await first(env, 'SELECT user_id FROM technicians WHERE id = ? AND user_id IS NOT NULL', [id]);
  if (byTech?.user_id) {
    const u = await first(env, 'SELECT id FROM users WHERE id = ?', [byTech.user_id]);
    if (u?.id) return u.id;
  }
  const cleanUser = id.replace(/^@+/, '').trim();
  if (cleanUser) {
    const byUsername = await first(env, 'SELECT id FROM users WHERE lower(username) = lower(?)', [cleanUser]);
    if (byUsername?.id) return byUsername.id;
  }
  return null;
}

async function resolveValidTechnicianId(env, candidateId) {
  const id = nullableText(candidateId);
  if (!id) return null;
  const direct = await first(env, 'SELECT id FROM technicians WHERE id = ? OR user_id = ?', [id, id]);
  if (direct?.id) return direct.id;
  const cleanUser = id.replace(/^@+/, '').trim();
  if (cleanUser) {
    const byLegacy = await first(env, 'SELECT id FROM technicians WHERE lower(username_legacy) = lower(?) OR lower(name) = lower(?)', [cleanUser, id]);
    if (byLegacy?.id) return byLegacy.id;
  }
  // Si el ID corresponde a un usuario real que aún no tiene fila espejo en technicians,
  // crearla automáticamente para no perder jamás asignaciones de equipo al guardar en D1.
  const userRow = await first(
    env,
    'SELECT id, name, username, phone, active, status FROM users WHERE (id = ? OR lower(username) = lower(?)) AND deleted_at IS NULL',
    [id, cleanUser || id]
  );
  if (userRow?.id) {
    const mirrorId = `tech-${userRow.id}`;
    try {
      await run(
        env,
        'INSERT OR IGNORE INTO technicians(id, user_id, name, username_legacy, phone, active, status, created_at) VALUES(?,?,?,?,?,?,?,?)',
        [mirrorId, userRow.id, userRow.name || userRow.username || 'Técnico', userRow.username || '', userRow.phone || '', userRow.active ?? 1, userRow.status || 'activo', new Date().toISOString()]
      );
      const created = await first(env, 'SELECT id FROM technicians WHERE id = ? OR user_id = ?', [mirrorId, userRow.id]);
      if (created?.id) return created.id;
    } catch (_) {
      const retry = await first(env, 'SELECT id FROM technicians WHERE user_id = ?', [userRow.id]);
      if (retry?.id) return retry.id;
    }
  }
  return null;
}

async function resolveValidEquipmentId(env, candidateId) {
  const id = nullableText(candidateId);
  if (!id) return null;
  const row = await first(env, 'SELECT id FROM equipment WHERE id = ?', [id]);
  return row?.id || null;
}

async function resolveValidNodeId(env, candidateId) {
  const id = nullableText(candidateId);
  if (!id) return null;
  const row = await first(env, 'SELECT id FROM nodes WHERE id = ?', [id]);
  return row?.id || null;
}

async function getUserMap(env) {
  let rows;
  try {
    rows = await all(env, `SELECT u.id,u.name,u.username,COALESCE(u.color,'') AS color,u.active,u.deleted_at,r.code AS role FROM users u JOIN roles r ON r.id=u.role_id`);
  } catch (_) {
    rows = await all(env, `SELECT u.id,u.name,u.username,'' AS color,u.active,u.deleted_at,r.code AS role FROM users u JOIN roles r ON r.id=u.role_id`);
  }
  return new Map(rows.map(row => [row.id, row]));
}

async function getLatestAuditMap(env, targetIds = null) {
  const ids = Array.isArray(targetIds) ? targetIds.filter(Boolean) : null;
  if (ids && !ids.length) return new Map();
  if (ids && ids.length > D1_IN_CHUNK_SIZE) {
    const chunks = await Promise.all(chunkValues(ids).map(idsChunk => getLatestAuditMap(env, idsChunk)));
    const combined = new Map();
    for (const chunk of chunks) {
      for (const [targetId, row] of chunk) combined.set(targetId, row);
    }
    return combined;
  }
  const filter = ids ? ` AND target_id IN (${ids.map(() => '?').join(',')})` : '';
  const rows = await all(env, `
    SELECT a.target_id,a.action,a.at,a.by_name_legacy,a.by_role_legacy
    FROM audit_log a
    INNER JOIN (
      SELECT target_id, MAX(COALESCE(at, '')) AS latest_at
      FROM audit_log WHERE target_id IS NOT NULL AND target_id <> ''${filter} GROUP BY target_id
    ) x ON x.target_id=a.target_id AND COALESCE(a.at,'')=x.latest_at
  `, ids || []);
  const map = new Map();
  for (const row of rows) if (!map.has(row.target_id)) map.set(row.target_id, row);
  return map;
}

function addActorFields(out, prefix, user) {
  if (!user) return;
  out[`${prefix}Id`] = user.id;
  out[`${prefix}Name`] = user.name || '';
  out[`${prefix}Username`] = String(user.username || '').split('__deleted_')[0];
  out[`${prefix}Role`] = normalizeRole(user.role);
}

function addLastAction(out, audit) {
  if (!audit) return;
  out.lastAction = audit.action || '';
  out.lastActionAt = audit.at || '';
  out.lastActionBy = audit.by_name_legacy || '';
  out.lastActionByRole = audit.by_role_legacy || '';
}

async function loadEquipment(env, ctx, page = null) {
  await ensureEquipmentColumns(env);
  const limit = page?.paged === '1' ? Math.max(1, Math.min(100, Number(page.limit) || 50)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const requestedId = nullableText(page?.id);
  const query = nullableText(page?.q)?.toLowerCase();
  const clauses = [];
  const binds = [];
  if (page?.windowed === '1'||page?.scoped==='1') clauses.push('e.deleted_at IS NULL');
  if (requestedId) { clauses.push('e.id=?'); binds.push(requestedId); }
  const requestedIds=csvValues(page?.equipmentIds);
  if(requestedIds.length){clauses.push(`e.id IN (${requestedIds.map(()=>'?').join(',')})`);binds.push(...requestedIds);}
  const requestedNodeIds=csvValues(page?.nodeIds);
  if(requestedNodeIds.length){clauses.push(`EXISTS (SELECT 1 FROM equipment_nodes en WHERE en.equipment_id=e.id AND en.node_id IN (${requestedNodeIds.map(()=>'?').join(',')}))`);binds.push(...requestedNodeIds);}
  if (query) {
    clauses.push("e.deleted_at IS NULL AND (lower(e.name) LIKE ? OR lower(e.ip) LIKE ? OR lower(COALESCE(e.ssid,'')) LIKE ? OR lower(COALESCE(e.notes,'')) LIKE ? OR lower(COALESCE(z.code,'')) LIKE ?)");
    const like = `%${query}%`;
    binds.push(like,like,like,like,like);
  }
  const zone=nullableText(page?.zone);
  if (zone&&zone!=='all') { clauses.push('z.code=?'); binds.push(zone); }
  const north=nullableNumber(page?.north),south=nullableNumber(page?.south),east=nullableNumber(page?.east),west=nullableNumber(page?.west);
  if(north!==null&&south!==null&&east!==null&&west!==null){clauses.push('e.lat BETWEEN ? AND ? AND e.lng BETWEEN ? AND ?');binds.push(south,north,west,east);}
  const priority=nullableText(page?.priority);
  if (priority === 'fuera_region') {
    clauses.push('(e.lat IS NULL OR e.lng IS NULL OR e.lat < 14 OR e.lat > 33 OR e.lng < -118 OR e.lng > -86)');
  } else if (priority&&priority!=='all') {
    const priorityCase="CASE WHEN COALESCE(p.very_high,0)>0 OR COALESCE(p.high_count,0)>=3 THEN 'critico' WHEN COALESCE(p.high_count,0)>0 OR COALESCE(p.medium_count,0)>=2 OR COALESCE(p.low_count,0)>=4 THEN 'atencion' WHEN COALESCE(p.medium_count,0)>0 OR COALESCE(p.low_count,0)>0 THEN 'pendiente' ELSE 'despejado' END";
    clauses.push(`${priorityCase}=?`); binds.push(priority);
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const pagination = !requestedId && limit ? ' LIMIT ? OFFSET ?' : '';
  if (pagination) binds.push(limit,offset);
  const priorityJoin=` LEFT JOIN (SELECT equipment_id,SUM(CASE WHEN priority='muy_alta' THEN 1 ELSE 0 END) very_high,SUM(CASE WHEN priority='alta' THEN 1 ELSE 0 END) high_count,SUM(CASE WHEN priority='media' THEN 1 ELSE 0 END) medium_count,SUM(CASE WHEN priority='baja' THEN 1 ELSE 0 END) low_count FROM work_orders WHERE deleted_at IS NULL AND COALESCE(status,'pendiente') NOT IN ('completada','done','no_realizado','concluido','cancelada','eliminada') AND node_id IS NULL AND COALESCE(NULLIF(trim(detail_kind),''),'physical') = 'physical' AND lower(trim(COALESCE(category,''))) NOT IN (${NON_COUNTABLE_PHYSICAL_SQL}) GROUP BY equipment_id) p ON p.equipment_id=e.id`;
  const rows = await all(env, `SELECT e.*, z.code AS zone_code FROM equipment e LEFT JOIN zones z ON z.id=e.zone_id${priorityJoin}${where} ORDER BY e.rowid${pagination}`, binds);
  if (!rows.length) return [];
  if (!ctx.audit) ctx.audit = await getLatestAuditMap(env, rows.map(row => row.id));
  const ids = rows.map(row => row.id);
  const radios = [];
  const links = [];
  for (let offset = 0; offset < ids.length; offset += 90) {
    const chunk = ids.slice(offset, offset + 90);
    const placeholders = chunk.map(() => '?').join(',');
    const [chunkRadios,chunkLinks] = await Promise.all([
      all(env, `SELECT * FROM equipment_radios WHERE equipment_id IN (${placeholders}) ORDER BY equipment_id, position`, chunk),
      all(env, `SELECT equipment_id,node_id,position FROM equipment_nodes WHERE equipment_id IN (${placeholders}) ORDER BY equipment_id,position,node_id`, chunk)
    ]);
    radios.push(...chunkRadios);
    links.push(...chunkLinks);
  }
  const radiosBy = new Map();
  for (const r of radios) {
    const list = radiosBy.get(r.equipment_id) || [];
    list.push({ name:r.name||'', model:r.model||'', antennaType:r.antenna_type||'', sector:r.sector||'', port:r.port||'', ip:r.ip||'', ssid:r.ssid||'', gateway:r.gateway||'', location:r.location_raw||'', lat:r.lat ?? '', lng:r.lng ?? '' });
    radiosBy.set(r.equipment_id, list);
  }
  const linksBy = new Map();
  for (const link of links) {
    const list = linksBy.get(link.equipment_id) || [];
    list.push(link.node_id); linksBy.set(link.equipment_id, list);
  }
  return rows.map(row => {
    const out = {
      id:row.id, name:row.name, ip:row.ip||'', type:row.type||'', lat:row.lat ?? '', lng:row.lng ?? '',
      status:row.status||'', provider:row.provider||'', notes:row.notes||'', region:row.zone_code||''
    };
    if (row.ssid !== null) out.ssid = row.ssid || '';
    if (row.radio_summary_legacy) out.radioSummary = row.radio_summary_legacy;
    if (row.radio_models_legacy) out.radioModels = row.radio_models_legacy;
    if (row.radio_names_legacy) out.radioNames = row.radio_names_legacy;
    if (row.station_names_legacy) out.stationNames = row.station_names_legacy;
    if (row.radio_free_text_legacy) out.radioFreeText = row.radio_free_text_legacy;
    if (radiosBy.has(row.id)) out.radioLinks = radiosBy.get(row.id);
    out.linkedNodeIds = linksBy.get(row.id) || [];
    if (row.tower_material_notes !== null && row.tower_material_notes !== undefined) out.towerMaterialNotes = row.tower_material_notes || '';
    if (row.tower_sections !== null && row.tower_sections !== undefined) out.towerSections = row.tower_sections || '';
    if (row.tower_radios !== null && row.tower_radios !== undefined) out.towerRadios = row.tower_radios || '';
    if (row.tower_batteries !== null && row.tower_batteries !== undefined) out.towerBatteries = row.tower_batteries || '';
    if (row.tower_panels !== null && row.tower_panels !== undefined) out.towerPanels = row.tower_panels || '';
    if (row.tower_extra_notes !== null && row.tower_extra_notes !== undefined) out.towerExtraNotes = row.tower_extra_notes || '';
    if (row.tower_material_photos_json) out.towerMaterialPhotos = parseJson(row.tower_material_photos_json, []) || [];
    if (row.tower_material_slots_json) out.towerMaterialSlots = parseJson(row.tower_material_slots_json, null) || null;
    if (row.tower_material_updated_at) out.towerMaterialUpdatedAt = row.tower_material_updated_at;
    if (row.tower_material_updated_by_name) out.towerMaterialUpdatedByName = row.tower_material_updated_by_name;
    if (row.tower_material_updated_by) out.towerMaterialUpdatedById = row.tower_material_updated_by;
    if (row.balancer_port_count !== null && row.balancer_port_count !== undefined) out.balancerPortCount = Number(row.balancer_port_count) || 9;
    if (row.balancer_ports_json) out.balancerPorts = parseJson(row.balancer_ports_json, []) || [];
    if (row.created_at) out.createdAt = row.created_at;
    if (row.updated_at) out.updatedAt = row.updated_at;
    if (row.deleted_at) out.deletedAt = row.deleted_at;
    if (row.purged_at) out.purgedAt = row.purged_at;
    addActorFields(out, 'createdBy', ctx.users.get(row.created_by));
    addActorFields(out, 'updatedBy', ctx.users.get(row.updated_by));
    addLastAction(out, ctx.audit.get(row.id));
    return out;
  });
}

async function loadNodes(env, ctx, page = null) {
  const limit = page?.paged === '1' ? Math.max(1, Math.min(100, Number(page.limit) || 50)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const requestedId = nullableText(page?.id);
  const query = nullableText(page?.q)?.toLowerCase();
  const clauses = [];
  const binds = [];
  if (page?.windowed === '1'||page?.scoped==='1') clauses.push('n.deleted_at IS NULL');
  if (requestedId) { clauses.push('n.id=?'); binds.push(requestedId); }
  const requestedIds=csvValues(page?.nodeIds);
  if(requestedIds.length){clauses.push(`n.id IN (${requestedIds.map(()=>'?').join(',')})`);binds.push(...requestedIds);}
  if (query) {
    clauses.push("n.deleted_at IS NULL AND (lower(n.node_code) LIKE ? OR lower(n.town) LIKE ? OR lower(COALESCE(n.notes,'')) LIKE ? OR lower(COALESCE(z.code,'')) LIKE ?)");
    const like = `%${query}%`;
    binds.push(like,like,like,like);
  }
  const zone=nullableText(page?.zone);
  if (zone&&zone!=='all') { clauses.push('z.code=?'); binds.push(zone); }
  const north=nullableNumber(page?.north),south=nullableNumber(page?.south),east=nullableNumber(page?.east),west=nullableNumber(page?.west);
  if(north!==null&&south!==null&&east!==null&&west!==null){clauses.push('n.lat BETWEEN ? AND ? AND n.lng BETWEEN ? AND ?');binds.push(south,north,west,east);}
  const priority=nullableText(page?.priority);
  if (priority === 'fuera_region') {
    clauses.push('(n.lat IS NULL OR n.lng IS NULL OR n.lat < 14 OR n.lat > 33 OR n.lng < -118 OR n.lng > -86)');
  } else if (priority&&priority!=='all') {
    const priorityCase="CASE WHEN COALESCE(p.very_high,0)>0 OR COALESCE(p.high_count,0)>=3 THEN 'critico' WHEN COALESCE(p.high_count,0)>0 OR COALESCE(p.medium_count,0)>=2 OR COALESCE(p.low_count,0)>=4 THEN 'atencion' WHEN COALESCE(p.medium_count,0)>0 OR COALESCE(p.low_count,0)>0 THEN 'pendiente' ELSE 'despejado' END";
    clauses.push(`${priorityCase}=?`); binds.push(priority);
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const pagination = !requestedId && limit ? ' LIMIT ? OFFSET ?' : '';
  if (pagination) binds.push(limit,offset);
  const priorityJoin=` LEFT JOIN (SELECT node_id,SUM(CASE WHEN priority='muy_alta' THEN 1 ELSE 0 END) very_high,SUM(CASE WHEN priority='alta' THEN 1 ELSE 0 END) high_count,SUM(CASE WHEN priority='media' THEN 1 ELSE 0 END) medium_count,SUM(CASE WHEN priority='baja' THEN 1 ELSE 0 END) low_count FROM work_orders WHERE deleted_at IS NULL AND COALESCE(status,'pendiente') NOT IN ('completada','done','no_realizado','concluido','cancelada','eliminada') AND node_id IS NOT NULL AND COALESCE(NULLIF(trim(detail_kind),''),'physical') = 'physical' AND lower(trim(COALESCE(category,''))) NOT IN (${NON_COUNTABLE_PHYSICAL_SQL}) GROUP BY node_id) p ON p.node_id=n.id`;
  const rows = await all(env, `SELECT n.*, z.code AS zone_code FROM nodes n LEFT JOIN zones z ON z.id=n.zone_id${priorityJoin}${where} ORDER BY n.rowid${pagination}`, binds);
  if (!ctx.audit) ctx.audit = await getLatestAuditMap(env, rows.map(row => row.id));
  return rows.map(row => {
    const out = { id:row.id, createdAt:row.created_at||'', nodeCode:upperTownText(row.node_code), town:upperTownText(row.town), zone:row.zone_code||'', lat:row.lat ?? '', lng:row.lng ?? '', status:row.status||'', notes:row.notes||'' };
    if (row.updated_at) out.updatedAt = row.updated_at;
    if (row.deleted_at) out.deletedAt = row.deleted_at;
    addActorFields(out,'createdBy',ctx.users.get(row.created_by));
    addActorFields(out,'updatedBy',ctx.users.get(row.updated_by));
    addActorFields(out,'deletedBy',ctx.users.get(row.deleted_by));
    addLastAction(out, ctx.audit.get(row.id));
    return out;
  });
}

async function loadPlanningMapCatalog(env) {
  await ensureEquipmentColumns(env);
  const [equipmentRows,nodeRows,linkRows]=await Promise.all([
    all(env,`SELECT e.id,e.name,e.ip,e.type,e.lat,e.lng,e.status,e.provider,e.notes,e.ssid,
      e.tower_material_notes,e.tower_sections,e.tower_radios,e.tower_batteries,e.tower_panels,e.tower_extra_notes,
      e.tower_material_photos_json,e.tower_material_slots_json,e.tower_material_updated_at,e.tower_material_updated_by_name,e.tower_material_updated_by,
      e.balancer_port_count,e.balancer_ports_json,z.code AS region,
      COALESCE(p.very_high,0) AS map_very_high,COALESCE(p.high_count,0) AS map_high,
      COALESCE(p.medium_count,0) AS map_medium,COALESCE(p.low_count,0) AS map_low,
      COALESCE(p.planned_open,0) AS map_planned_open,COALESCE(p.detail_total,0) AS map_detail_total,
      COALESCE(p.detail_resolved,0) AS map_detail_resolved
      FROM equipment e LEFT JOIN zones z ON z.id=e.zone_id
      LEFT JOIN (
        SELECT w.equipment_id AS entity_id,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='muy_alta' THEN 1 ELSE 0 END) AS very_high,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='alta' THEN 1 ELSE 0 END) AS high_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='media' THEN 1 ELSE 0 END) AS medium_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='baja' THEN 1 ELSE 0 END) AS low_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND planned.work_order_id IS NOT NULL THEN 1 ELSE 0 END) AS planned_open,
          COUNT(*) AS detail_total,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') IN ('completada','no_realizado','done') THEN 1 ELSE 0 END) AS detail_resolved
        FROM work_orders w LEFT JOIN (SELECT DISTINCT work_order_id FROM plan_stop_orders) planned ON planned.work_order_id=w.id
        WHERE w.deleted_at IS NULL AND w.node_id IS NULL AND COALESCE(NULLIF(trim(w.detail_kind),''),'physical') = 'physical' AND lower(COALESCE(w.category,'')) NOT LIKE '%_red' AND lower(COALESCE(w.category,'')) NOT LIKE 'red_%' AND lower(trim(COALESCE(w.category,''))) NOT IN (${NON_COUNTABLE_PHYSICAL_SQL}) GROUP BY w.equipment_id
      ) p ON p.entity_id=e.id
      WHERE e.deleted_at IS NULL AND e.lat IS NOT NULL AND e.lng IS NOT NULL ORDER BY e.rowid`),
    all(env,`SELECT n.id,n.node_code,n.town,n.lat,n.lng,n.status,n.notes,z.code AS zone,
      COALESCE(p.very_high,0) AS map_very_high,COALESCE(p.high_count,0) AS map_high,
      COALESCE(p.medium_count,0) AS map_medium,COALESCE(p.low_count,0) AS map_low,
      COALESCE(p.planned_open,0) AS map_planned_open,COALESCE(p.detail_total,0) AS map_detail_total,
      COALESCE(p.detail_resolved,0) AS map_detail_resolved,
      p.oldest_pending_at AS map_oldest_pending_at,
      p.latest_resolved_at AS map_latest_resolved_at,
      p.unattended_count AS map_unattended_count
      FROM nodes n LEFT JOIN zones z ON z.id=n.zone_id
      LEFT JOIN (
        SELECT w.node_id AS entity_id,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='muy_alta' THEN 1 ELSE 0 END) AS very_high,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='alta' THEN 1 ELSE 0 END) AS high_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='media' THEN 1 ELSE 0 END) AS medium_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND w.priority='baja' THEN 1 ELSE 0 END) AS low_count,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','done') AND planned.work_order_id IS NOT NULL THEN 1 ELSE 0 END) AS planned_open,
          COUNT(*) AS detail_total,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') IN ('completada','no_realizado','done') THEN 1 ELSE 0 END) AS detail_resolved,
          MIN(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','no_realizado','done') THEN COALESCE(w.created_at, w.updated_at) ELSE NULL END) AS oldest_pending_at,
          MAX(CASE WHEN COALESCE(w.status,'pendiente') IN ('completada','no_realizado','done') THEN COALESCE(w.updated_at, w.created_at) ELSE NULL END) AS latest_resolved_at,
          SUM(CASE WHEN COALESCE(w.status,'pendiente') NOT IN ('completada','no_realizado','done') THEN 1 ELSE 0 END) AS unattended_count
        FROM work_orders w LEFT JOIN (SELECT DISTINCT work_order_id FROM plan_stop_orders) planned ON planned.work_order_id=w.id
        WHERE w.deleted_at IS NULL AND w.node_id IS NOT NULL AND COALESCE(NULLIF(trim(w.detail_kind),''),'physical') = 'physical' AND lower(COALESCE(w.category,'')) NOT LIKE '%_red' AND lower(COALESCE(w.category,'')) NOT LIKE 'red_%' AND lower(trim(COALESCE(w.category,''))) NOT IN (${NON_COUNTABLE_PHYSICAL_SQL}) GROUP BY w.node_id
      ) p ON p.entity_id=n.id
      WHERE n.deleted_at IS NULL AND n.lat IS NOT NULL AND n.lng IS NOT NULL ORDER BY n.rowid`),
    all(env,`SELECT en.equipment_id,en.node_id FROM equipment_nodes en JOIN equipment e ON e.id=en.equipment_id JOIN nodes n ON n.id=en.node_id WHERE e.deleted_at IS NULL AND n.deleted_at IS NULL ORDER BY en.equipment_id,en.position,en.node_id`)
  ]);
  const linksByEquipment=new Map();
  for(const row of linkRows){const list=linksByEquipment.get(row.equipment_id)||[];list.push(row.node_id);linksByEquipment.set(row.equipment_id,list);}
  return {
    equipment:equipmentRows.map(row=>({
      id:row.id,name:row.name||'',ip:row.ip||'',type:row.type||'',lat:row.lat,lng:row.lng,status:row.status||'',provider:row.provider||'',notes:row.notes||'',region:row.region||'',ssid:row.ssid||'',
      linkedNodeIds:linksByEquipment.get(row.id)||[],
      towerMaterialNotes:row.tower_material_notes||'',towerSections:row.tower_sections||'',towerRadios:row.tower_radios||'',towerBatteries:row.tower_batteries||'',towerPanels:row.tower_panels||'',towerExtraNotes:row.tower_extra_notes||'',
      towerMaterialPhotos:row.tower_material_photos_json?(parseJson(row.tower_material_photos_json,[])||[]):[],
      towerMaterialSlots:row.tower_material_slots_json?(parseJson(row.tower_material_slots_json,null)||null):null,
      towerMaterialUpdatedAt:row.tower_material_updated_at||'',towerMaterialUpdatedByName:row.tower_material_updated_by_name||'',towerMaterialUpdatedById:row.tower_material_updated_by||'',
      balancerPortCount:row.balancer_port_count!==null&&row.balancer_port_count!==undefined?(Number(row.balancer_port_count)||9):9,
      balancerPorts:row.balancer_ports_json?(parseJson(row.balancer_ports_json,[])||[]):[],
      mapVeryHigh:Number(row.map_very_high)||0,mapHigh:Number(row.map_high)||0,mapMedium:Number(row.map_medium)||0,mapLow:Number(row.map_low)||0,mapPlannedOpen:Number(row.map_planned_open)||0,mapDetailTotal:Number(row.map_detail_total)||0,mapDetailResolved:Number(row.map_detail_resolved)||0
    })),
    nodes:nodeRows.map(row=>({
      id:row.id,nodeCode:upperTownText(row.node_code),town:upperTownText(row.town),lat:row.lat,lng:row.lng,status:row.status||'',notes:row.notes||'',zone:row.zone||'',
      mapVeryHigh:Number(row.map_very_high)||0,mapHigh:Number(row.map_high)||0,mapMedium:Number(row.map_medium)||0,mapLow:Number(row.map_low)||0,
      mapPlannedOpen:Number(row.map_planned_open)||0,mapDetailTotal:Number(row.map_detail_total)||0,mapDetailResolved:Number(row.map_detail_resolved)||0,
      mapOldestPendingAt:row.map_oldest_pending_at||'',mapLatestResolvedAt:row.map_latest_resolved_at||'',mapUnattendedCount:Number(row.map_unattended_count)||0
    }))
  };
}

async function loadReportsAndEvidence(env, workOrderIds = null) {
  const ids = Array.isArray(workOrderIds) ? workOrderIds.filter(Boolean) : null;
  if (ids && !ids.length) return new Map();
  const idChunks = ids ? chunkValues(ids) : [null];
  const [reportChunks, evidenceChunks] = await Promise.all([
    Promise.all(idChunks.map(idsChunk => {
      const filter = idsChunk ? ` WHERE work_order_id IN (${idsChunk.map(() => '?').join(',')})` : '';
      return all(env, `SELECT * FROM work_order_reports${filter}`, idsChunk || []);
    })),
    Promise.all(idChunks.map(idsChunk => {
      const filter = idsChunk ? ` WHERE work_order_id IN (${idsChunk.map(() => '?').join(',')})` : '';
      return all(env, `SELECT id,work_order_id,created_at FROM work_order_evidence${filter} ORDER BY created_at,id`, idsChunk || []);
    }))
  ]);
  const reports = reportChunks.flat();
  const evidence = evidenceChunks.flat();
  // La columna storage_key puede contener la foto completa como data URL.
  // Para armar la lista solo necesitamos metadatos; no cargamos las imagenes
  // (decenas de MB) en cada GET /api/data.
  const evidenceBy = new Map();
  for (const ev of evidence) {
    const list = evidenceBy.get(ev.work_order_id) || [];
    list.push(`/api/evidence/${encodeURIComponent(ev.id)}`);
    evidenceBy.set(ev.work_order_id, list);
  }
  const map = new Map();
  const reportsByOrder = new Map(reports.map(row => [row.work_order_id, row]));
  const allOrderIds = new Set([...reportsByOrder.keys(), ...evidenceBy.keys()]);
  for (const workOrderId of allOrderIds) {
    const row = reportsByOrder.get(workOrderId);
    const report = row ? (parseJson(row.raw_json, {}) || {}) : {};
    if (row) {
      report.result = row.result || report.result || '';
      report.solution = row.solution || report.solution || '';
      report.materialUsed = row.material_used || report.materialUsed || '';
      report.reason = row.reason || report.reason || '';
      report.completedBy = row.completed_by || report.completedBy || '';
      report.completedByName = row.completed_by_name_legacy || report.completedByName || '';
      report.completedAt = row.completed_at || report.completedAt || '';
    }
    const photos = evidenceBy.get(workOrderId) || [];
    report.evidencePhoto = photos[0] || '';
    report.evidencePhotos = photos;
    map.set(workOrderId, report);
  }
  return map;
}

function csvValues(value) {
  return [...new Set(text(value).split(',').map(item => item.trim()).filter(Boolean))].slice(0,D1_IN_CHUNK_SIZE);
}

function entitySummaryQuery(part,page={}) {
  const equipment=part==='equipment';
  const alias=equipment?'e':'n';
  const table=equipment?'equipment e':'nodes n';
  const idColumn=equipment?'equipment_id':'node_id';
  const ownOrders=equipment?' AND node_id IS NULL':' AND node_id IS NOT NULL';
  const clauses=[`${alias}.deleted_at IS NULL`];
  const binds=[];
  const requestedId=nullableText(page?.id);
  if(requestedId){clauses.push(`${alias}.id=?`);binds.push(requestedId);}
  const query=nullableText(page?.q)?.toLowerCase();
  if(query){const like=`%${query}%`;clauses.push(equipment?"(lower(e.name) LIKE ? OR lower(e.ip) LIKE ? OR lower(COALESCE(e.ssid,'')) LIKE ? OR lower(COALESCE(e.notes,'')) LIKE ? OR lower(COALESCE(z.code,'')) LIKE ?)":"(lower(n.node_code) LIKE ? OR lower(n.town) LIKE ? OR lower(COALESCE(n.notes,'')) LIKE ? OR lower(COALESCE(z.code,'')) LIKE ?)");binds.push(like,like,like,like,...(equipment?[like]:[]));}
  const zone=nullableText(page?.zone);
  if(zone&&zone!=='all'){clauses.push('z.code=?');binds.push(zone);}
  const priorityCase="CASE WHEN COALESCE(p.very_high,0)>0 OR COALESCE(p.high_count,0)>=3 THEN 'critico' WHEN COALESCE(p.high_count,0)>0 OR COALESCE(p.medium_count,0)>=2 OR COALESCE(p.low_count,0)>=4 THEN 'atencion' WHEN COALESCE(p.medium_count,0)>0 OR COALESCE(p.low_count,0)>0 THEN 'pendiente' ELSE 'despejado' END";
  const priority=nullableText(page?.priority);
  if (priority === 'fuera_region') {
    clauses.push(`(${alias}.lat IS NULL OR ${alias}.lng IS NULL OR ${alias}.lat < 14 OR ${alias}.lat > 33 OR ${alias}.lng < -118 OR ${alias}.lng > -86)`);
  } else if(priority&&priority!=='all'){clauses.push(`${priorityCase}=?`);binds.push(priority);}
  const join=` LEFT JOIN zones z ON z.id=${alias}.zone_id LEFT JOIN (SELECT ${idColumn} entity_id,SUM(CASE WHEN priority='muy_alta' THEN 1 ELSE 0 END) very_high,SUM(CASE WHEN priority='alta' THEN 1 ELSE 0 END) high_count,SUM(CASE WHEN priority='media' THEN 1 ELSE 0 END) medium_count,SUM(CASE WHEN priority='baja' THEN 1 ELSE 0 END) low_count FROM work_orders WHERE deleted_at IS NULL AND COALESCE(status,'pendiente') NOT IN ('completada','done','no_realizado','concluido','cancelada','eliminada') AND COALESCE(NULLIF(trim(detail_kind),''),'physical') = 'physical' AND lower(trim(COALESCE(category,''))) NOT IN (${NON_COUNTABLE_PHYSICAL_SQL})${ownOrders} GROUP BY ${idColumn}) p ON p.entity_id=${alias}.id`;
  return {sql:`SELECT ${priorityCase} priority_key, CASE WHEN ${alias}.lat IS NULL OR ${alias}.lng IS NULL OR ${alias}.lat < 14 OR ${alias}.lat > 33 OR ${alias}.lng < -118 OR ${alias}.lng > -86 THEN 1 ELSE 0 END AS is_out_of_region FROM ${table}${join} WHERE ${clauses.join(' AND ')}`,binds};
}

function workOrderQuery(page = {}) {
  const requestedId = nullableText(page?.id);
  if (requestedId) {
    const cleanId = requestedId.trim();
    const folioIds = Array.isArray(page?._workOrderFolioIds) ? page._workOrderFolioIds.filter(Boolean) : [];
    const folioClause = folioIds.length ? ` OR w.id IN (${folioIds.map(() => '?').join(',')})` : '';
    return {
      where: ` WHERE (w.id = ? OR w.id LIKE ?${folioClause}) AND w.deleted_at IS NULL`,
      binds: [cleanId, `%${cleanId}%`, ...folioIds],
      orderBy: 'w.rowid DESC'
    };
  }
  const clauses = [];
  const binds = [];
  if (page?.openOnly === '1') {
    clauses.push('w.deleted_at IS NULL');
    if (page?.includeNoRealizado === '1') {
      clauses.push("COALESCE(w.status,'pendiente') NOT IN ('completada','eliminada')");
    } else {
      clauses.push("COALESCE(w.status,'pendiente') NOT IN ('completada','no_realizado','eliminada')");
    }
  } else if (page?.windowed === '1'||page?.scoped==='1') {
    clauses.push('w.deleted_at IS NULL');
  }
  const query = nullableText(page?.q)?.toLowerCase();
  if (query) {
    const like = `%${query}%`;
    const folioIds=Array.isArray(page?._workOrderFolioIds)?page._workOrderFolioIds.filter(Boolean):[];
    const folioClause=folioIds.length?` OR w.id IN (${folioIds.map(()=>'?').join(',')})`:'';
    clauses.push(`(lower(w.id) LIKE ? OR lower(COALESCE(w.client_name,'')) LIKE ? OR lower(COALESCE(w.title,'')) LIKE ? OR lower(COALESCE(w.description,'')) LIKE ? OR lower(COALESCE(w.node_code_legacy,'')) LIKE ? OR lower(COALESCE(w.node_name_legacy,'')) LIKE ? OR lower(COALESCE(w.town_legacy,'')) LIKE ? OR lower(COALESCE(w.equipment_name_legacy,'')) LIKE ? OR lower(COALESCE(z.code,'')) LIKE ?${folioClause})`);
    binds.push(like,like,like,like,like,like,like,like,like);
    binds.push(...folioIds);
  }
  const unresolvableSql = "(w.unresolvable = 1 OR w.status = 'no_realizado' OR (w.status IN ('completada','concluido','done') AND EXISTS (SELECT 1 FROM work_order_reports r WHERE r.work_order_id = w.id AND (r.result IN ('no_realizable','no_realizado') OR COALESCE(r.raw_json,'') LIKE '%\"unresolvable\":true%' OR COALESCE(r.raw_json,'') LIKE '%\"unresolvableConfirmed\":true%' OR COALESCE(r.raw_json,'') LIKE '%\"confirmedUnresolvable\":true%'))))";
  const filterColumns = {status:'w.status',type:'w.visit_type',zone:'z.code',priority:'w.priority',category:'w.category',creator:'w.created_by'};
  for (const [key,column] of Object.entries(filterColumns)) {
    let values = csvValues(page?.[key]);
    if (!values.length) continue;
    if (key === 'status') {
      const normalized = new Set(values.map(v => String(v || '').trim().toLowerCase()));
      const statusClauses = [];
      if (normalized.has('no_realizable') || normalized.has('no_realizado')) {
        statusClauses.push(unresolvableSql);
        normalized.delete('no_realizable');
        normalized.delete('no_realizado');
      }
      if (normalized.has('completada') || normalized.has('concluido') || normalized.has('done')) {
        statusClauses.push(`(w.status IN ('completada','concluido','done') AND NOT ${unresolvableSql})`);
        normalized.delete('completada');
        normalized.delete('concluido');
        normalized.delete('done');
      }
      if (normalized.has('resuelto_soporte')) {
        normalized.add('por_confirmar');
        normalized.add('resuelto');
      }
      const remaining = [...normalized];
      if (remaining.length) {
        statusClauses.push(`w.status IN (${remaining.map(() => '?').join(',')})`);
        binds.push(...remaining);
      }
      if (statusClauses.length) {
        clauses.push(`(${statusClauses.join(' OR ')})`);
      }
      continue;
    }
    if (key === 'type' && values.includes('instalacion_otro')) {
      const normalTypes = values.filter(v => v !== 'instalacion_otro');
      const otherCond = "(COALESCE(w.visit_type,'') NOT IN ('instalacion_1500','instalacion_2500') OR EXISTS (SELECT 1 FROM work_order_reports r WHERE r.work_order_id = w.id AND COALESCE(r.raw_json,'') LIKE '%\"installationCost\":%' AND COALESCE(r.raw_json,'') NOT LIKE '%\"installationCost\":\"1500\"%' AND COALESCE(r.raw_json,'') NOT LIKE '%\"installationCost\":\"2500\"%' AND COALESCE(r.raw_json,'') NOT LIKE '%\"installationCost\":\"\"%'))";
      if (normalTypes.length) {
        clauses.push(`(${column} IN (${normalTypes.map(() => '?').join(',')}) OR ${otherCond})`);
        binds.push(...normalTypes);
      } else {
        clauses.push(otherCond);
      }
      continue;
    }
    clauses.push(`${column} IN (${values.map(() => '?').join(',')})`);
    binds.push(...values);
  }
  const assigneeValues = csvValues(page?.assignee || page?.assigned);
  if (assigneeValues.length) {
    const assigneeClauses = [];
    assigneeValues.forEach(val => {
      if (val === 'unassigned') {
        assigneeClauses.push("(w.assigned_user_id IS NULL OR w.assigned_user_id = '')");
      } else {
        assigneeClauses.push("(w.assigned_user_id LIKE ? OR lower(COALESCE(w.assigned_user_name,'')) LIKE ?)");
        binds.push(`%${val}%`, `%${val.toLowerCase()}%`);
      }
    });
    clauses.push(`(${assigneeClauses.join(' OR ')})`);
  }
  const myAssignments = nullableText(page?.onlyMyAssignments);
  if (myAssignments) {
    clauses.push("COALESCE(w.status,'pendiente') NOT IN ('completada','concluido','done')");
    if (nullableText(page?.detailKind) === 'network') {
      // Para detalles de red se conservan todos los activos (tanto pendientes de atender como por confirmar/devolver)
    } else {
      clauses.push("(w.assigned_user_id LIKE ? OR lower(COALESCE(w.assigned_user_name,'')) LIKE ? OR w.review_opened_by LIKE ? OR w.created_by LIKE ?)");
      binds.push(`%${myAssignments}%`, `%${myAssignments.toLowerCase()}%`, `%${myAssignments}%`, `%${myAssignments}%`);
    }
  }
  const dateFilter = nullableText(page?.date);
  if (dateFilter) {
    const dateVals = csvValues(dateFilter);
    const dateClauses = [];
    dateVals.forEach(df => {
      if (df === 'today') {
        dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) = date('now', 'localtime')");
      } else if (df === 'yesterday') {
        dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) = date('now', '-1 day', 'localtime')");
      } else if (df === 'last7') {
        dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) >= date('now', '-7 days', 'localtime')");
      } else if (df === 'last30') {
        dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) >= date('now', '-30 days', 'localtime')");
      } else if (df === 'this_month') {
        dateClauses.push("strftime('%Y-%m', COALESCE(w.created_at, w.updated_at)) = strftime('%Y-%m', 'now', 'localtime')");
      } else if (df.startsWith('range:') || df.includes('_')) {
        const parts = df.replace('range:', '').split('_');
        const dFrom = parts[0];
        const dTo = parts[1];
        if (dFrom && dTo) {
          dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) >= date(?) AND date(COALESCE(w.created_at, w.updated_at)) <= date(?)");
          binds.push(dFrom, dTo);
        } else if (dFrom) {
          dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) >= date(?)");
          binds.push(dFrom);
        } else if (dTo) {
          dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) <= date(?)");
          binds.push(dTo);
        }
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(df)) {
        dateClauses.push("date(COALESCE(w.created_at, w.updated_at)) = ?");
        binds.push(df);
      }
    });
    if (dateClauses.length) clauses.push(`(${dateClauses.join(' OR ')})`);
  }
  const detailKind=nullableText(page?.detailKind);
  if(detailKind === 'network'){
    clauses.push("w.detail_kind = 'network'");
  } else if (detailKind === 'physical') {
    clauses.push("(w.detail_kind = 'physical' OR w.detail_kind IS NULL OR w.detail_kind = '') AND lower(COALESCE(w.category,'')) NOT LIKE '%_red' AND lower(COALESCE(w.category,'')) NOT LIKE 'red_%'");
  } else if (detailKind === 'residential') {
    if (page?.residentialView === 'details') {
      clauses.push("((COALESCE(w.detail_kind,'physical') = 'residential' AND COALESCE(w.category,'') <> 'instalacion_residencial') OR (w.detail_kind = 'network' AND lower(COALESCE(w.category,'')) = 'detalle_modem_red'))");
    } else if (['new', 'installed'].includes(page?.residentialView)) {
      clauses.push("COALESCE(w.detail_kind,'physical') = 'residential'");
      clauses.push("w.category = 'instalacion_residencial'");
      clauses.push(page.residentialView === 'installed'
        ? "w.status = 'completada'"
        : "COALESCE(w.status,'pendiente') <> 'completada'");
    } else {
      clauses.push("COALESCE(w.detail_kind,'physical') = 'residential'");
    }
  } else if (detailKind) {
    clauses.push("COALESCE(w.detail_kind,'physical')=?");
    binds.push(detailKind);
  }
  const equipmentIds=csvValues(page?.equipmentIds);
  if (equipmentIds.length) { clauses.push(`w.equipment_id IN (${equipmentIds.map(()=>'?').join(',')}) AND w.node_id IS NULL`); binds.push(...equipmentIds); }
  const nodeIds=csvValues(page?.nodeIds);
  if (nodeIds.length) { clauses.push(`w.node_id IN (${nodeIds.map(()=>'?').join(',')})`); binds.push(...nodeIds); }
  const workOrderIds=csvValues(page?.workOrderIds);
  if(workOrderIds.length){clauses.push(`w.id IN (${workOrderIds.map(()=>'?').join(',')})`);binds.push(...workOrderIds);}
  const from=nullableText(page?.from),to=nullableText(page?.to);
  if(from){clauses.push('(w.created_at>=? OR w.completed_at>=? OR (w.detail_kind=\'network\' AND w.status=\'resuelto_soporte\' AND w.updated_at>=?))');binds.push(from,from,from);}
  if(to){clauses.push('(w.created_at<? OR w.completed_at<? OR (w.detail_kind=\'network\' AND w.status=\'resuelto_soporte\' AND w.updated_at<?))');binds.push(to,to,to);}
  const sort = text(page?.sort);
  const date = "COALESCE(NULLIF(w.created_at,''),NULLIF(w.updated_at,''),'1970-01-01T00:00:00.000Z')";
  const zoneSortExpr = "lower(COALESCE(NULLIF((SELECT code FROM zones WHERE id=w.zone_id),''),''))";
  const townSortExpr = "lower(COALESCE(NULLIF(w.town_legacy,''),NULLIF(w.node_name_legacy,''),w.node_code_legacy,''))";
  const clientSortExpr = "lower(COALESCE(w.client_name,''))";
  if (detailKind === 'physical') {
    const priority = "CASE lower(COALESCE(NULLIF(w.priority,''),'media')) WHEN 'muy_alta' THEN 0 WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END";
    const antenna = "CASE WHEN w.node_id IS NULL AND (w.equipment_id IS NOT NULL OR NULLIF(w.equipment_name_legacy,'') IS NOT NULL) THEN 0 ELSE 1 END";
    const place = "lower(COALESCE(NULLIF((SELECT name FROM equipment WHERE id=w.equipment_id),''),NULLIF(w.equipment_name_legacy,''),NULLIF(w.node_name_legacy,''),w.town_legacy,''))";
    const group = "COALESCE(NULLIF(w.equipment_id,''),NULLIF(w.node_id,''),'')";
    const tieBreak = `${priority}, ${antenna}, ${place}, ${group}, ${date} DESC, w.id ASC`;
    const physStatusExpr = "CASE WHEN w.status IN ('completada','concluido','done') THEN 5 WHEN w.status IN ('resuelto_soporte','no_realizado','revisado') THEN 3 WHEN w.status='devuelto_soporte' THEN 1 ELSE 2 END";
    const orderBy = sort === 'newest' ? `${date} DESC, ${tieBreak}`
      : sort === 'oldest' ? `${date} ASC, ${tieBreak}`
      : sort === 'priority_desc' ? `${priority} ASC, ${date} DESC, w.id ASC`
      : sort === 'priority_asc' ? `${priority} DESC, ${date} DESC, w.id ASC`
      : (sort === 'zone' || sort === 'zone_asc') ? `${zoneSortExpr} ASC, ${tieBreak}`
      : sort === 'zone_desc' ? `${zoneSortExpr} DESC, ${tieBreak}`
      : sort === 'town' ? `${townSortExpr} ASC, ${tieBreak}`
      : sort === 'town_desc' ? `${townSortExpr} DESC, ${tieBreak}`
      : sort === 'client' ? `${clientSortExpr} ASC, ${tieBreak}`
      : sort === 'client_desc' ? `${clientSortExpr} DESC, ${tieBreak}`
      : sort === 'status' ? `${physStatusExpr} ASC, ${tieBreak}`
      : sort === 'status_desc' ? `${physStatusExpr} DESC, ${tieBreak}`
      : tieBreak;
    return { where: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', binds, orderBy };
  }
  const statusRank = `CASE
    WHEN w.status IN ('resuelto_soporte', 'no_realizado') THEN 0
    WHEN COALESCE(w.status,'pendiente') IN ('pendiente','devuelto_soporte') THEN 1
    WHEN w.status = 'en_revision' THEN 2
    WHEN w.status = 'revisado' THEN 3
    WHEN w.status = 'completada' THEN 4
    ELSE 3
  END`;
  const detailedStatusRank = `CASE
    WHEN w.status = 'resuelto_soporte' THEN 0
    WHEN w.status = 'no_realizado' THEN 1
    WHEN w.status = 'devuelto_soporte' THEN 2
    WHEN COALESCE(w.status,'pendiente') = 'pendiente' THEN 3
    WHEN w.status = 'en_revision' THEN 4
    WHEN w.status = 'revisado' THEN 5
    WHEN w.status = 'completada' THEN 6
    ELSE 5
  END`;
  const resentFirst = "CASE WHEN w.status='pendiente' AND w.last_resent_at IS NOT NULL THEN 0 ELSE 1 END, w.last_resent_at DESC";
  const priorityRank = "CASE COALESCE(w.priority,'media') WHEN 'muy_alta' THEN 0 WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END";
  const orderBy = sort === 'newest' ? `${statusRank} ASC, ${date} DESC, w.rowid DESC`
    : sort === 'oldest' ? `${statusRank} ASC, ${date} ASC, w.rowid ASC`
    : sort === 'priority_desc' ? `${statusRank} ASC, ${priorityRank} ASC, ${date} DESC, w.rowid DESC`
    : sort === 'priority_asc' ? `${statusRank} ASC, ${priorityRank} DESC, ${date} DESC, w.rowid DESC`
    : sort === 'status' ? `${statusRank} ASC, ${detailedStatusRank} ASC, ${priorityRank} ASC, ${date} DESC, w.rowid DESC`
    : sort === 'status_desc' ? `${statusRank} DESC, ${detailedStatusRank} DESC, ${priorityRank} ASC, ${date} DESC, w.rowid DESC`
    : (sort === 'zone' || sort === 'zone_asc') ? `${statusRank} ASC, ${zoneSortExpr} ASC, ${priorityRank} ASC, ${date} DESC, w.rowid DESC`
    : sort === 'zone_desc' ? `${statusRank} ASC, ${zoneSortExpr} DESC, ${priorityRank} ASC, ${date} DESC, w.rowid DESC`
    : sort === 'town' ? `${statusRank} ASC, ${townSortExpr} ASC, ${date} DESC, w.rowid ASC`
    : sort === 'town_desc' ? `${statusRank} ASC, ${townSortExpr} DESC, ${date} DESC, w.rowid DESC`
    : sort === 'client' ? `${statusRank} ASC, ${clientSortExpr} ASC, ${date} DESC, w.rowid ASC`
    : sort === 'client_desc' ? `${statusRank} ASC, ${clientSortExpr} DESC, ${date} DESC, w.rowid DESC`
    : `${statusRank} ASC, ${resentFirst}, ${priorityRank}, COALESCE(w.completed_at, w.created_at) DESC, w.rowid DESC`;
  return {where:clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '',binds,orderBy};
}

async function withSchemaAutoHeal(env, errorRegex, healFn, fn) {
  try {
    return await fn();
  } catch (err) {
    if (!errorRegex.test(String(err?.message || err))) throw err;
    await healFn(env);
    return await fn();
  }
}

async function ensureUserNotificationsTable(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS user_notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    order_id TEXT,
    title TEXT,
    message TEXT,
    notif_type TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL
  )`);
  await run(env, 'CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created ON user_notifications(user_id, created_at DESC)').catch(() => {});
}

async function ensureLoginRateLimitsTable(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS login_rate_limits (
    rate_key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  )`);
}

async function ensurePushSubscriptionsTable(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS push_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  await run(env, 'CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)').catch(() => {});
}

async function ensureResidentialFoliosTable(env) {
  await run(env, `CREATE TABLE IF NOT EXISTS residential_folios (number INTEGER PRIMARY KEY AUTOINCREMENT, work_order_id TEXT NOT NULL UNIQUE)`);
  await run(env, `INSERT INTO residential_folios(work_order_id)
    SELECT w.id FROM work_orders w WHERE w.detail_kind='residential' AND w.category='instalacion_residencial'
    AND NOT EXISTS (SELECT 1 FROM residential_folios f WHERE f.work_order_id=w.id)
    ORDER BY w.created_at,w.id`);
}

function withResidentialFoliosRetry(env, fn) {
  return withSchemaAutoHeal(env, /no such table:\s*residential_folios/i, ensureResidentialFoliosTable, fn);
}

async function resolveExactWorkOrderFolioSearch(env,page) {
  if(!page||page._workOrderFolioResolved)return;
  page._workOrderFolioResolved=true;
  const requested=text(page.q || page.id).trim().toUpperCase();
  if (/^NEWR-\d{3,}$/.test(requested)) {
    const match = await withResidentialFoliosRetry(env, () => first(env, 'SELECT work_order_id FROM residential_folios WHERE number=?', [Number(requested.slice(5))]));
    page._workOrderFolioIds = match ? [match.work_order_id] : [];
    return;
  }
  const prefixed=/^(DET|NEW|NEWR|RED)-\d{6}$/.test(requested);
  const numberOnly=/^\d{6}$/.test(requested);
  if(!prefixed&&!numberOnly)return;
  const detailKind=['network','physical','residential'].includes(page?.detailKind)?page.detailKind:'';
  const rows=detailKind === 'network'
    ? await all(env,"SELECT id,category,detail_kind FROM work_orders WHERE deleted_at IS NULL AND detail_kind='network'")
    : detailKind === 'physical'
    ? await all(env,"SELECT id,category,detail_kind FROM work_orders WHERE deleted_at IS NULL AND (detail_kind='physical' OR detail_kind IS NULL)")
    : detailKind === 'residential'
    ? await all(env,"SELECT id,category,detail_kind FROM work_orders WHERE deleted_at IS NULL AND (detail_kind='residential' OR (detail_kind='network' AND lower(COALESCE(category,''))='detalle_modem_red'))")
    : await all(env,'SELECT id,category,detail_kind FROM work_orders WHERE deleted_at IS NULL');
  page._workOrderFolioIds=rows.filter(row=>{
    const folio=workOrderFolio(row);
    return prefixed ? folio===requested : folio.endsWith(`-${requested}`);
  }).map(row=>row.id);
}

async function loadWorkOrders(env, ctx, page = null) {
  await resolveExactWorkOrderFolioSearch(env,page);
  const requestedId = nullableText(page?.id);
  const isBgPoll = page?.bgPoll === '1';
  const isDashboardLite = page?.dashboardLite === '1';
  const maxLimit = (page?.adminStats === '1' || isDashboardLite) ? 2000 : (page?.showAll === '1' ? 5000 : 100);
  const limit = page ? Math.max(1, Math.min(maxLimit, Number(page.limit) || 75)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const query = workOrderQuery(page);
  const pagination = !requestedId && limit ? ' LIMIT ? OFFSET ?' : '';
  const binds = [...query.binds];
  if (pagination) binds.push(limit,offset);
  const orderClause = query.orderBy ? ` ORDER BY ${query.orderBy}` : ' ORDER BY w.rowid DESC';
  const rows = await all(env, `SELECT w.*,z.code AS zone_code,e.name AS linked_equipment_name FROM work_orders w LEFT JOIN zones z ON z.id=w.zone_id LEFT JOIN equipment e ON e.id=w.equipment_id${query.where}${orderClause}${pagination}`, binds);
  const ids = rows.map(row => row.id);
  if (!ids.length) return [];
  const residentialFolioRows = rows.some(row => row.detail_kind === 'residential' && row.category === 'instalacion_residencial')
    ? (await withResidentialFoliosRetry(env, () => Promise.all(chunkValues(ids).map(chunk => all(env, `SELECT work_order_id,number FROM residential_folios WHERE work_order_id IN (${chunk.map(() => '?').join(',')})`, chunk))))).flat() : [];
  const residentialFolios = new Map(residentialFolioRows.map(row => [row.work_order_id, row.number]));
  const isAdminStats = page?.adminStats === '1';
  const skipHeavy = isAdminStats || isBgPoll || isDashboardLite;
  const needMaterials = !skipHeavy && page?.detailKind !== 'network';
  const loadLiteReports = async () => {
    const chunks = await Promise.all(chunkValues(ids).map(idsChunk => {
      const placeholders = idsChunk.map(() => '?').join(',');
      return all(
        env,
        `SELECT work_order_id,result,completed_at,completed_by,completed_by_name_legacy,json_extract(raw_json, '$.residentialInstallation') AS residential_installation_json FROM work_order_reports WHERE work_order_id IN (${placeholders})`,
        idsChunk
      );
    }));
    const map = new Map();
    for (const r of chunks.flat()) {
      const liteReport = {
        result: r.result || '',
        completedAt: r.completed_at || '',
        completedBy: r.completed_by || '',
        completedById: r.completed_by || '',
        completedByName: r.completed_by_name_legacy || ''
      };
      if (r.residential_installation_json) {
        const parsedRes = parseJson(r.residential_installation_json, null);
        if (parsedRes && typeof parsedRes === 'object') {
          const cleanRes = {};
          for (const [k, v] of Object.entries(parsedRes)) {
            if (typeof v === 'string' && v.startsWith('data:image/')) continue;
            if (/photo|image/i.test(k) && Array.isArray(v)) continue;
            cleanRes[k] = v;
          }
          liteReport.residentialInstallation = cleanRes;
        }
      }
      map.set(r.work_order_id, liteReport);
    }
    return map;
  };
  const [auditMap, materialChunks, reports] = await Promise.all([
    ctx.audit ? Promise.resolve(ctx.audit) : (skipHeavy ? Promise.resolve(new Map()) : getLatestAuditMap(env, ids)),
    needMaterials
      ? Promise.all(chunkValues(ids).map(idsChunk => {
          const placeholders = idsChunk.map(() => '?').join(',');
          return all(env, `SELECT * FROM work_order_materials WHERE work_order_id IN (${placeholders}) ORDER BY work_order_id,id`, idsChunk);
        }))
      : Promise.resolve([]),
    isDashboardLite ? loadLiteReports().catch(() => new Map()) : ((isAdminStats || isBgPoll) ? Promise.resolve(new Map()) : loadReportsAndEvidence(env, ids))
  ]);
  if (!ctx.audit) ctx.audit = auditMap;
  const materials = materialChunks.flat();
  const matsBy = new Map();
  for (const row of materials) {
    const list = matsBy.get(row.work_order_id) || [];
    const raw = parseJson(row.raw_json, null);
    list.push(raw || { id:row.material_id||'', name:row.material_name_legacy||'', quantity:row.quantity ?? 0, unit:row.unit_legacy||'' });
    matsBy.set(row.work_order_id, list);
  }
  return rows.map(row => {
    const isInstallation = isInstallationCategory(row.category);
    const out = {
      id:row.id, title:row.title, category:row.category||'', detailKind:row.detail_kind||'physical', priority:row.priority||'', visitType:row.visit_type||'', region:row.zone_code||'', status:isInstallation?'completada':row.status||'', createdAt:row.created_at||'', followUps:parseJson(row.follow_ups_json,[])||[]
    };
    if (row.unresolvable) out.unresolvable = true;
    out.equipmentId = row.equipment_id || '';
    if (residentialFolios.has(row.id)) out.folio = `NEWR-${String(residentialFolios.get(row.id)).padStart(3, '0')}`;
    out.nodeId = row.node_id || '';
    out.equipmentName = row.linked_equipment_name || row.equipment_name_legacy || '';
    out.nodeCode = row.node_code_legacy || '';
    out.nodeName = row.node_name_legacy || '';
    out.town = row.town_legacy || '';
    if (row.legacy_technician_id !== null) out.technicianId = row.legacy_technician_id || '';
    if (row.legacy_desc !== null) out.desc = row.legacy_desc || '';
    if (row.description !== null) out.description = row.description || '';
    out.materials = matsBy.get(row.id) || [];
    if (row.lat !== null) out.lat = row.lat;
    if (row.lng !== null) out.lng = row.lng;
    if (row.detail_location !== null) out.detailLocation = row.detail_location || '';
    if (row.client_name !== null) out.clientName = row.client_name || '';
    if (row.client_phone !== null && row.client_phone !== undefined) out.clientPhone = row.client_phone || '';
    if (row.updated_at) out.updatedAt = row.updated_at;
    const completedAt = isInstallation ? (row.completed_at || row.created_at) : row.completed_at;
    if (completedAt) out.completedAt = completedAt;
    if (row.review_opened_at) out.reviewOpenedAt = row.review_opened_at;
    addActorFields(out,'reviewOpenedBy',ctx.users.get(row.review_opened_by));
    out.assignedUserId = row.assigned_user_id || '';
    const firstAssignedId = String(row.assigned_user_id || '').split(',')[0].trim();
    const normAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    let assignedUserObj = firstAssignedId ? ctx.users?.get(firstAssignedId) : null;
    if (!assignedUserObj && firstAssignedId && ctx.users) {
      const targetId = normAccents(firstAssignedId);
      for (const u of ctx.users.values()) {
        if (normAccents(u.id) === targetId || normAccents(u.username) === targetId || normAccents(u.name) === targetId) {
          assignedUserObj = u;
          break;
        }
      }
    }
    if (!assignedUserObj && row.assigned_user_name && ctx.users) {
      const targetName = normAccents(String(row.assigned_user_name).split(',')[0]);
      if (targetName) {
        for (const u of ctx.users.values()) {
          const uName = normAccents(u.name);
          const uUser = normAccents(u.username);
          if (uName === targetName || uUser === targetName || (uName && (uName.includes(targetName) || targetName.includes(uName)))) {
            assignedUserObj = u;
            break;
          }
        }
      }
    }
    out.assignedUserName = assignedUserObj?.name || row.assigned_user_name || '';
    if (assignedUserObj?.role) out.assignedUserRole = normalizeRole(assignedUserObj.role);
    out.targetRole = row.target_role || (out.assignedUserRole === 'atencion_clientes' || out.assignedUserRole === 'soporte' ? out.assignedUserRole : '');
    out.originRole = row.origin_role || '';
    if (row.reviewed_at) out.reviewedAt = row.reviewed_at;
    if (row.last_resent_at) out.lastResentAt = row.last_resent_at;
    if (row.source_order_id) out.sourceOrderId = row.source_order_id;
    if (row.deleted_at) out.deletedAt = row.deleted_at;
    addActorFields(out,'createdBy',ctx.users.get(row.created_by));
    addActorFields(out,'updatedBy',ctx.users.get(row.updated_by));
    addActorFields(out,'deletedBy',ctx.users.get(row.deleted_by));
    addLastAction(out,ctx.audit.get(row.id));
    if (reports.has(row.id)) out.technicianReport = reports.get(row.id);
    if (out.folio && out.technicianReport?.residentialInstallation) out.technicianReport.residentialInstallation.number = out.folio;
    return out;
  });
}

async function loadAllWorkOrderPages(env, users, page) {
  const result=[];
  const limit=100;
  for(let offset=0;;offset+=limit){
    const rows=await loadWorkOrders(env,{users,audit:new Map()},{...page,limit:String(limit),offset:String(offset)});
    result.push(...rows);
    if(rows.length<limit)break;
  }
  return result;
}

async function markPlannedWorkOrders(env, workOrders) {
  const rows = Array.isArray(workOrders) ? workOrders : [];
  const ids = rows.map(order => order?.id).filter(Boolean);
  if (!ids.length) return rows;
  const planned = new Set();
  for (const idsChunk of chunkValues(ids)) {
    const placeholders = idsChunk.map(() => '?').join(',');
    const links = await all(env, `SELECT DISTINCT work_order_id FROM plan_stop_orders WHERE work_order_id IN (${placeholders})`, idsChunk);
    links.forEach(link => planned.add(link.work_order_id));
  }
  rows.forEach(order => { order.isPlanned = planned.has(order.id); });
  return rows;
}

function userQuery(page={}) {
  const clauses=[];
  const binds=[];
  if (page?.windowed==='1'||page?.scoped==='1') clauses.push('u.deleted_at IS NULL');
  if (page?.hidePrincipal==='1') clauses.push("lower(u.username)<>'abraham'");
  const query=nullableText(page?.q)?.toLowerCase();
  if (query) { const like=`%${query}%`; clauses.push("(lower(u.name) LIKE ? OR lower(u.username) LIKE ? OR lower(COALESCE(u.phone,'')) LIKE ?)"); binds.push(like,like,like); }
  const role=nullableText(page?.role);
  if (role && role!=='all') { clauses.push('r.code=?'); binds.push(role); }
  const status=nullableText(page?.status)?.toLowerCase();
  if (status==='activo') {
    clauses.push("COALESCE(u.active,1)<>0 AND COALESCE(NULLIF(lower(u.status),''),'activo')='activo'");
  } else if (status==='inactivo') {
    clauses.push("(COALESCE(u.active,1)=0 OR lower(COALESCE(u.status,''))='inactivo')");
  }
  const zone=nullableText(page?.zone)?.toLowerCase();
  if (zone && zone!=='all') {
    clauses.push('EXISTS (SELECT 1 FROM user_zones uz JOIN zones z ON z.id=uz.zone_id WHERE uz.user_id=u.id AND lower(z.code)=?)');
    binds.push(zone);
  }
  return {where:clauses.length?` WHERE ${clauses.join(' AND ')}`:'',binds};
}

async function loadUsers(env, page = null) {
  const limit = page?.paged === '1' ? Math.max(1,Math.min(100,Number(page.limit)||50)) : null;
  const offset = page ? Math.max(0,Number(page.offset)||0) : 0;
  const query=userQuery(page);
  const binds=[...query.binds];
  if (limit) binds.push(limit,offset);
  const rows = await all(env, `SELECT u.*,r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id${query.where} ORDER BY lower(u.name),u.rowid${limit?' LIMIT ? OFFSET ?':''}`,binds);
  if (!rows.length) return [];
  const zones = await all(env, `SELECT uz.user_id,z.code FROM user_zones uz JOIN zones z ON z.id=uz.zone_id ORDER BY uz.user_id,z.id`);
  const zonesBy = new Map();
  for (const row of zones) { const list=zonesBy.get(row.user_id)||[]; list.push(row.code); zonesBy.set(row.user_id,list); }
  const ctx = {
    users:await getUserMap(env),
    audit:await getLatestAuditMap(env, rows.map(row => row.id))
  };
  return rows.map(row => {
    const cleanUsername = String(row.username || '').split('__deleted_')[0];
    const out = { id:row.id,name:row.name,username:cleanUsername,role:normalizeRole(row.role_code),active:!!row.active,phone:row.phone||'',color:row.color||'',status:row.status||'activo',zones:zonesBy.get(row.id)||[],notes:row.notes||'',hasPassword:!!(row.password_hash||row.password_legacy) };
    if (row.created_at) out.createdAt=row.created_at;
    if (row.updated_at) out.updatedAt=row.updated_at;
    if (row.deleted_at) out.deletedAt=row.deleted_at;
    addActorFields(out,'createdBy',ctx.users.get(row.created_by));
    addActorFields(out,'updatedBy',ctx.users.get(row.updated_by));
    addLastAction(out,ctx.audit.get(row.id));
    return out;
  });
}

async function loadTechnicians(env, userIds = null) {
  const selectedIds=Array.isArray(userIds)?userIds.filter(Boolean):null;
  if (selectedIds && !selectedIds.length) return [];
  if(selectedIds&&selectedIds.length>D1_IN_CHUNK_SIZE){
    const combined=[];
    for(const idsChunk of chunkValues(selectedIds))combined.push(...await loadTechnicians(env,idsChunk));
    return combined;
  }
  const where=selectedIds?` WHERE user_id IN (${selectedIds.map(()=>'?').join(',')}) OR user_id IS NULL`:'';
  const rows = await all(env, `SELECT * FROM technicians${where} ORDER BY rowid`,selectedIds||[]);
  if (!rows.length) return [];
  const zones = await all(env, `SELECT tz.technician_id,z.code FROM technician_zones tz JOIN zones z ON z.id=tz.zone_id ORDER BY tz.technician_id,z.id`);
  const zonesBy = new Map();
  for (const row of zones) { const list=zonesBy.get(row.technician_id)||[]; list.push(row.code); zonesBy.set(row.technician_id,list); }
  return rows.map(row => ({ id:row.id,nombre:row.name,telefono:row.phone||'',estado:row.status||'',regiones:zonesBy.get(row.id)||[],notas:row.notes||'',...(row.username_legacy!==null?{usuario:row.username_legacy||''}:{}),...(row.created_at?{createdAt:row.created_at}:{}),...(row.deleted_at?{deletedAt:row.deleted_at}:{}),...(row.user_id?{userId:row.user_id}:{}) }));
}

function routeQuery(page={}) {
  const query=nullableText(page?.q)?.toLowerCase();
  return query ? {where:" WHERE lower(name) LIKE ? OR lower(COALESCE(region_legacy,'')) LIKE ?",binds:[`%${query}%`,`%${query}%`]} : {where:'',binds:[]};
}

function materialQuery(page={}) {
  const clauses=[];
  const binds=[];
  if (page?.windowed==='1') clauses.push('deleted_at IS NULL');
  const query=nullableText(page?.q)?.toLowerCase();
  if (query) { clauses.push("(lower(name) LIKE ? OR lower(COALESCE(notes,'')) LIKE ? OR lower(COALESCE(category,'')) LIKE ?)"); const like=`%${query}%`; binds.push(like,like,like); }
  const category=nullableText(page?.category);
  if (category&&category!=='all') { clauses.push('category=?'); binds.push(category); }
  const status=nullableText(page?.stockStatus);
  if (status==='available') clauses.push('stock > minimum_stock');
  if (status==='low') clauses.push('stock > 0 AND stock <= minimum_stock');
  if (status==='empty') clauses.push('stock <= 0');
  return {where:clauses.length?` WHERE ${clauses.join(' AND ')}`:'',binds};
}

function auditQuery(page={}) {
  const clauses=[];
  const binds=[];
  if (page?.hidePrincipal==='1') clauses.push("NOT (lower(COALESCE(by_username_legacy,''))='abraham' OR lower(COALESCE(by_name_legacy,'')) IN ('abraham','abraham paula iglesias') OR user_id IN (SELECT id FROM users WHERE lower(username)='abraham'))");
  const query=nullableText(page?.q)?.toLowerCase();
  if (query) { const like=`%${query}%`; clauses.push("(lower(COALESCE(by_name_legacy,'')) LIKE ? OR lower(COALESCE(by_username_legacy,'')) LIKE ? OR lower(COALESCE(action,'')) LIKE ? OR lower(COALESCE(target_name,'')) LIKE ? OR lower(COALESCE(target_type,'')) LIKE ? OR lower(COALESCE(target_id,'')) LIKE ?)"); binds.push(like,like,like,like,like,like); }
  const from=nullableText(page?.from);
  const to=nullableText(page?.to);
  if (from) { clauses.push('at>=?'); binds.push(from); }
  if (to) { clauses.push('at<?'); binds.push(to); }
  const user=nullableText(page?.user);
  if (user) { clauses.push('(user_id=? OR by_username_legacy=? OR by_name_legacy=?)'); binds.push(user,user,user); }
  const action=nullableText(page?.action);
  if (action==='session-login') clauses.push("lower(action) LIKE '%sesi%n%'");
  else if (action==='new-installation') clauses.push("lower(action) LIKE '%instalaci%n%'");
  else if (action==='detail-completed') clauses.push("lower(action) LIKE '%complet%' AND lower(action) LIKE '%detalle%'");
  else if (action==='detail-not-done') clauses.push("lower(action) LIKE '%no%realizado%'");
  else if (action?.startsWith('action:')) { clauses.push('lower(action)=?'); binds.push(action.slice(7).toLowerCase()); }
  const viewerRole=nullableText(page?.viewerRole);
  const viewerId=nullableText(page?.viewerId);
  if (viewerRole==='atencion_clientes') clauses.push("lower(COALESCE(by_role_legacy,''))='tecnico'");
  else if (viewerRole && viewerRole!=='administrador' && viewerRole!=='admin' && viewerId) { clauses.push('user_id=?'); binds.push(viewerId); }
  return {where:clauses.length?` WHERE ${clauses.join(' AND ')}`:'',binds};
}

async function loadRoutes(env, page = null) {
  const limit = page?.paged === '1' ? Math.max(1, Math.min(100, Number(page.limit) || 50)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const query=routeQuery(page);
  const binds=[...query.binds];
  if (limit) binds.push(limit,offset);
  const rows = await all(env, `SELECT * FROM routes${query.where} ORDER BY rowid${limit ? ' LIMIT ? OFFSET ?' : ''}`, binds);
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  const points=[];
  for(const idsChunk of chunkValues(ids)){
    const placeholders=idsChunk.map(()=>'?').join(',');
    points.push(...await all(env,`SELECT * FROM route_points WHERE route_id IN (${placeholders}) ORDER BY route_id,position`,idsChunk));
  }
  const by = new Map();
  for (const p of points) { const list=by.get(p.route_id)||[]; list.push({lat:p.lat,lng:p.lng,name:p.name||''}); by.set(p.route_id,list); }
  return rows.map(row => ({ id:row.id,n:row.name,r:row.region_legacy||'',coords:by.get(row.id)||[] }));
}

async function loadMaterials(env, page = null) {
  const limit = page?.paged === '1' ? Math.max(1, Math.min(100, Number(page.limit) || 50)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const query=materialQuery(page);
  const binds=[...query.binds];
  if (limit) binds.push(limit,offset);
  const rows = await all(env, `SELECT * FROM materials${query.where} ORDER BY rowid${limit ? ' LIMIT ? OFFSET ?' : ''}`, binds);
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  let assigned=[];
  try {
    for(const idsChunk of chunkValues(ids)){
      const placeholders=idsChunk.map(()=>'?').join(',');
      assigned.push(...await all(env,`SELECT * FROM technician_material_stock WHERE quantity > 0 AND material_id IN (${placeholders}) ORDER BY material_id,technician_id`,idsChunk));
    }
  } catch (error) {
    if (!String(error?.message || error).includes('no such table: technician_material_stock')) throw error;
    await ensureTechnicianMaterialStockTable(env);
    assigned=[];
    for(const idsChunk of chunkValues(ids)){
      const placeholders=idsChunk.map(()=>'?').join(',');
      assigned.push(...await all(env,`SELECT * FROM technician_material_stock WHERE quantity > 0 AND material_id IN (${placeholders}) ORDER BY material_id,technician_id`,idsChunk));
    }
  }
  const byMaterial = new Map();
  for (const row of assigned) { const list=byMaterial.get(row.material_id)||[]; list.push({technicianId:row.technician_id,quantity:Number(row.quantity)||0,updatedAt:row.updated_at||''}); byMaterial.set(row.material_id,list); }
  const photos=[];
  const movements=[];
  for (const idsChunk of chunkValues(ids)) {
    const placeholders=idsChunk.map(()=>'?').join(',');
    photos.push(...await all(env,`SELECT id,material_id FROM material_photos WHERE material_id IN (${placeholders})`,idsChunk));
    movements.push(...await all(env,`SELECT * FROM material_movements WHERE material_id IN (${placeholders}) ORDER BY created_at DESC LIMIT 100`,idsChunk));
  }
  const photoByMaterial = new Map(photos.map(photo => [photo.material_id,`/api/material-photo/${encodeURIComponent(photo.id)}`]));
  const movementsByMaterial = new Map();
  for (const movement of movements) {
    const list=movementsByMaterial.get(movement.material_id)||[];
    let extra = {};
    if (movement.raw_json) {
      try { extra = JSON.parse(movement.raw_json) || {}; } catch (e) {}
    }
    list.push({
      ...extra,
      id:movement.id,
      materialId:movement.material_id,
      type:movement.movement_type||extra.type||'',
      quantity:Number(movement.quantity)||Number(extra.quantity)||0,
      technicianId:movement.technician_id||extra.technicianId||'',
      returnedChange:Number(movement.returned_change)||Number(extra.returnedChange)||0,
      returnedDamaged:Number(movement.returned_damaged)||Number(extra.returnedDamaged)||0,
      usedQuantity:Number(movement.used_quantity)||Number(extra.usedQuantity)||0,
      newInstallations:!!movement.new_installations,
      reference:movement.reference||extra.reference||'',
      reason:movement.reason||extra.reason||'',
      createdBy:movement.created_by||extra.createdBy||'',
      createdByName:movement.created_by_name_legacy||extra.createdByName||'',
      at:movement.created_at||extra.at||'',
      status:movement.status||extra.status||'pending_receipt',
      acceptedAt:movement.accepted_at||extra.acceptedAt||null,
      acceptedBy:movement.accepted_by||extra.acceptedBy||null,
      acceptedByName:movement.accepted_by_name||extra.acceptedByName||null,
      handoverAcceptedAt:movement.handover_accepted_at||extra.handoverAcceptedAt||null,
      handoverAcceptedBy:movement.handover_accepted_by||extra.handoverAcceptedBy||null,
      handoverAcceptedByName:movement.handover_accepted_by_name||extra.handoverAcceptedByName||null,
      notes:movement.notes||extra.notes||'',
      updatedAt:movement.updated_at||extra.updatedAt||movement.created_at||''
    });
    movementsByMaterial.set(movement.material_id,list);
  }
  return rows.map(row => ({ id:row.id,name:row.name,unit:row.unit||'',status:row.status||'',notes:row.notes||'',stock:Number(row.stock)||0,minimumStock:Number(row.minimum_stock)||0,category:row.category||'',price:Number(row.price)||0,packageSize:Number(row.package_size)||1,photo:photoByMaterial.get(row.id)||'',movements:movementsByMaterial.get(row.id)||[],allocations:byMaterial.get(row.id)||[],...(row.created_at?{createdAt:row.created_at}:{}),...(row.updated_at?{updatedAt:row.updated_at}:{}),...(row.deleted_at?{deletedAt:row.deleted_at}:{}) }));
}

async function loadAllMaterialMovements(env) {
  await ensureMaterialTrackingTables(env);
  const rows = await all(env, `SELECT mm.*, t.name AS tech_db_name, t.user_id AS tech_db_user_id 
    FROM material_movements mm 
    LEFT JOIN technicians t ON t.id = mm.technician_id 
    WHERE (mm.movement_type IN ('give', 'dispatch', 'settle', 'reception', 'return') OR (mm.technician_id IS NOT NULL AND mm.technician_id != ''))
      AND mm.movement_type NOT IN ('entry', 'adjustment', 'initial')
    ORDER BY mm.created_at DESC`);
  return rows.map(movement => {
    let extra = {};
    if (movement.raw_json) {
      try { extra = JSON.parse(movement.raw_json) || {}; } catch (e) {}
    }
    const items = Array.isArray(extra.items) && extra.items.length ? extra.items : [{
      materialId: movement.material_id,
      materialName: extra.materialName || movement.material_name || 'Material',
      quantity: Number(movement.quantity) || 0,
      unit: extra.unit || movement.unit || 'pieza'
    }];

    const src = String(movement.id || movement.created_at || 'delivery');
    let hash = 0;
    for (let i = 0; i < src.length; i++) hash = ((hash * 31) + src.charCodeAt(i)) >>> 0;
    const numHash = Math.abs(hash) % 1000000;
    const numFolioStr = String(numHash).padStart(6, '0');

    let deliveryFolio = extra.deliveryFolio || '';
    if (!deliveryFolio || !String(deliveryFolio).startsWith('ENT-')) {
      if (String(movement.id).startsWith('ENT-')) {
        deliveryFolio = movement.id;
      } else {
        deliveryFolio = `ENT-${numFolioStr}`;
      }
    }

    let receiptFolio = extra.receiptFolio || (extra.returnDetails && extra.returnDetails.folio) || null;
    const hasReturn = movement.status === 'pending_handover' || movement.status === 'completed' || extra.returnDetails || movement.returned_change > 0 || movement.used_quantity > 0 || movement.returned_damaged > 0;
    if (!receiptFolio && hasReturn) {
      receiptFolio = `REC-${numFolioStr}`;
    }

    // El folio actual visible cambia según el estado del ciclo de vida
    const isReceivedOrClosed = movement.status === 'pending_handover' || movement.status === 'completed';
    const currentFolio = isReceivedOrClosed ? (receiptFolio || `REC-${numFolioStr}`) : deliveryFolio;

    return {
      ...extra,
      id: movement.id,
      folio: currentFolio,
      currentFolio: currentFolio,
      deliveryFolio: deliveryFolio,
      receiptFolio: receiptFolio || `REC-${numFolioStr}`,
      materialId: movement.material_id,
      materialName: extra.materialName || movement.material_name || (items.length > 1 ? `${items[0].materialName} (+${items.length - 1} más)` : items[0].materialName),
      quantity: Number(movement.quantity) || Number(extra.quantity) || items.reduce((s, it) => s + (Number(it.quantity) || 0), 0),
      unit: extra.unit || movement.unit || items[0].unit || 'pieza',
      items: items,
      technicianId: movement.technician_id || extra.technicianId || '',
      technicianUserId: movement.tech_db_user_id || extra.technicianUserId || '',
      technicianName: extra.technicianName || movement.tech_db_name || movement.technician_name || '',
      type: movement.movement_type || extra.type || 'give',
      returnedChange: Number(movement.returned_change) || Number(extra.returnedChange) || 0,
      returnedDamaged: Number(movement.returned_damaged) || Number(extra.returnedDamaged) || 0,
      usedQuantity: Number(movement.used_quantity) || Number(extra.usedQuantity) || 0,
      reference: movement.reference || extra.reference || '',
      reason: movement.reason || extra.reason || '',
      status: movement.status || extra.status || 'pending_receipt',
      createdBy: movement.created_by || extra.createdBy || '',
      createdByName: movement.created_by_name_legacy || extra.createdByName || 'Soporte',
      at: movement.created_at || extra.at || '',
      createdAt: movement.created_at || extra.createdAt || '',
      acceptedAt: movement.accepted_at || extra.acceptedAt || null,
      acceptedBy: movement.accepted_by || extra.acceptedBy || null,
      acceptedByName: movement.accepted_by_name || extra.acceptedByName || null,
      handoverAcceptedAt: movement.handover_accepted_at || extra.handoverAcceptedAt || null,
      handoverAcceptedBy: movement.handover_accepted_by || extra.handoverAcceptedBy || null,
      handoverAcceptedByName: movement.handover_accepted_by_name || extra.handoverAcceptedByName || null,
      notes: movement.notes || extra.notes || '',
      isEdited: !!extra.isEdited,
      editedAt: extra.editedAt || null,
      editedByName: extra.editedByName || '',
      returnDetails: extra.returnDetails || null,
      updatedAt: movement.updated_at || extra.updatedAt || movement.created_at || ''
    };
  });
}

async function loadAudit(env, page = null) {
  const limit = page ? Math.max(1, Math.min(100, Number(page.limit) || 75)) : null;
  const offset = page ? Math.max(0, Number(page.offset) || 0) : 0;
  const query=auditQuery(page);
  const binds=[...query.binds];
  if (limit) binds.push(limit,offset);
  const rows = await all(env, `SELECT * FROM audit_log${query.where} ORDER BY at DESC,id DESC${limit ? ' LIMIT ? OFFSET ?' : ''}`, binds);
  const orderIds = [...new Set(rows.map(row => row.target_id).filter(Boolean))];
  const orders = [];
  for (const idsChunk of chunkValues(orderIds)) {
    const placeholders = idsChunk.map(() => '?').join(',');
    orders.push(...await all(env, `SELECT id,category,detail_kind FROM work_orders WHERE id IN (${placeholders})`, idsChunk));
  }
  const ordersById = new Map(orders.map(order => [order.id,order]));
  return rows.map(row => {
    const raw = parseJson(row.raw_json,{}) || {};
    const order = ordersById.get(row.target_id);
    return { id:row.id,action:row.action||'',at:row.at||'',byId:row.user_id||'',byName:row.by_name_legacy||'',byUsername:row.by_username_legacy||'',byRole:row.by_role_legacy||'',targetId:row.target_id||'',targetName:row.target_name||'',targetType:row.target_type||'',...(order?{orderId:order.id,orderCategory:order.category||''}:{}),...(raw.updatedAt?{updatedAt:raw.updatedAt}:{}) };
  });
}

async function loadTechAccess(env) {
  const rows = await all(env, 'SELECT * FROM tech_access_log ORDER BY rowid');
  return rows.map(row => ({ id:row.id,technicianId:row.technician_id||'',technicianName:row.technician_name_legacy||'',routeScope:row.route_scope||'',scopeLabel:row.scope_label||'',at:row.at||'',userAgent:row.user_agent||'',...(row.updated_at?{updatedAt:row.updated_at}:{}) }));
}

async function loadDeletionRequests(env) {
  const rows = await all(env, 'SELECT * FROM deletion_requests ORDER BY rowid');
  return rows.map(row => {
    const raw = parseJson(row.raw_json,{}) || {};
    return { ...raw,id:row.id,targetType:row.target_type||raw.targetType,targetId:row.target_id||raw.targetId,targetName:row.target_name||raw.targetName,nodeId:row.node_id||raw.nodeId,detailId:row.detail_id||raw.detailId,requestedByUserId:row.requested_by||raw.requestedByUserId,requestedByName:row.requested_by_name_legacy||raw.requestedByName,status:row.status||raw.status,code:row.code||raw.code,createdAt:row.created_at||raw.createdAt,updatedAt:row.updated_at||raw.updatedAt,resolvedAt:row.resolved_at||raw.resolvedAt,approvedBy:row.approved_by_name_legacy||raw.approvedBy,rejectedBy:row.rejected_by_name_legacy||raw.rejectedBy,completedBy:row.completed_by_name_legacy||raw.completedBy };
  });
}

async function loadWeekPlan(env,page={}) {
  let plans;
  const viewerRole=nullableText(page?.viewerRole),rawViewerId=nullableText(page?.viewerId);
  const viewerIds=csvValues(rawViewerId);
  const viewerId=viewerIds[0]||'';
  let scopedTechnicianId='';
  if(viewerRole==='tecnico'&&viewerId){
    const normTechText = v => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const viewerNorms = [...new Set(viewerIds.map(normTechText).filter(Boolean))];
    const viewerFirstNames = [...new Set(viewerNorms.map(n => n.split(' ')[0]).filter(t => t && t.length >= 3))];
    const allActiveTechs = await all(env, 'SELECT id, user_id, name, username_legacy FROM technicians WHERE deleted_at IS NULL ORDER BY rowid');
    const userRow = viewerId ? await first(env, 'SELECT id, username, name FROM users WHERE id=?', [viewerId]) : null;
    if (userRow) {
      if (userRow.username) viewerNorms.push(normTechText(userRow.username));
      if (userRow.name) {
        const un = normTechText(userRow.name);
        viewerNorms.push(un);
        const fn = un.split(' ')[0];
        if (fn && fn.length >= 3) viewerFirstNames.push(fn);
      }
    }
    const viewerIdSet = new Set(viewerIds.filter(Boolean));
    const viewerNormSet = new Set(viewerNorms.filter(Boolean));
    const matchedTechs = (allActiveTechs || []).filter(t => {
      if (!t) return false;
      if (viewerIdSet.has(String(t.id || '')) || viewerIdSet.has(String(t.user_id || ''))) return true;
      const tUser = normTechText(t.username_legacy);
      const tName = normTechText(t.name);
      if (tUser && viewerNormSet.has(tUser)) return true;
      if (tName && viewerNormSet.has(tName)) return true;
      if (tName && [...viewerNormSet].some(vn => vn.length >= 3 && (tName.includes(vn) || vn.includes(tName)))) return true;
      return false;
    });
    const matchedTechIds = [...new Set([...matchedTechs.map(t => String(t.id)), ...matchedTechs.map(t => String(t.user_id || '')), ...viewerIds].filter(Boolean))];
    scopedTechnicianId = matchedTechs[0]?.id || viewerId;
    const techFirstName = (matchedTechs[0]?.name || userRow?.name || viewerIds[2] || viewerIds[1] || '').trim().split(/\s+/)[0].toLowerCase();
    const nameMatch = techFirstName ? `%${techFirstName}%` : '__no_match__';
    if (matchedTechIds.length) {
      const scopeMarks = matchedTechIds.map(() => '?').join(',');
      const assignMarks = matchedTechIds.map(() => '?').join(',');
      plans = await all(
        env,
        `SELECT DISTINCT p.* FROM plans p LEFT JOIN plan_assignments a ON a.plan_id=p.id WHERE COALESCE(p.scope_key,p.technician_id,'') IN (${scopeMarks},'','__shared__') OR a.technician_id IN (${assignMarks}) OR lower(p.name) LIKE ? ORDER BY p.rowid`,
        [...matchedTechIds, ...matchedTechIds, nameMatch]
      );
    } else {
      plans = [];
    }
  }else plans=await all(env,'SELECT * FROM plans ORDER BY rowid');
  const planIds=plans.map(plan=>plan.id);
  const assignments=[];
  const stops=[];
  for(const idsChunk of chunkValues(planIds)){
    const planFilter=` WHERE plan_id IN (${idsChunk.map(()=>'?').join(',')})`;
    assignments.push(...await all(env,`SELECT * FROM plan_assignments${planFilter} ORDER BY assigned_at,rowid`,idsChunk));
    stops.push(...await all(env,`SELECT * FROM plan_stops${planFilter} ORDER BY plan_id,position`,idsChunk));
  }
  const stopIds=stops.map(stop=>stop.id);
  const links=[];
  for(const idsChunk of chunkValues(stopIds))links.push(...await all(env,`SELECT * FROM plan_stop_orders WHERE plan_stop_id IN (${idsChunk.map(()=>'?').join(',')}) ORDER BY plan_stop_id,position,work_order_id`,idsChunk));
  const assignmentByPlan = new Map();
  for (const assignment of assignments) {
    const list = assignmentByPlan.get(assignment.plan_id) || [];
    list.push(assignment);
    assignmentByPlan.set(assignment.plan_id, list);
  }
  const detailsByStop = new Map();
  for (const link of links) { const list=detailsByStop.get(link.plan_stop_id)||[]; list.push(link.work_order_id); detailsByStop.set(link.plan_stop_id,list); }
  const stopsByPlan = new Map();
  for (const row of stops) {
    const raw = parseJson(row.raw_json,{}) || {};
    const stop = { ...raw,id:raw.id || row.id,type:row.stop_type||raw.type||'',name:row.name||raw.name||'',lat:row.lat ?? raw.lat ?? '',lng:row.lng ?? raw.lng ?? '',detailIds:detailsByStop.get(row.id)||[],notes:row.notes||raw.notes||'',createdAt:row.created_at||raw.createdAt||'' };
    if (row.equipment_id) stop.equipmentId=row.equipment_id;
    if (row.node_id) stop.nodeId=row.node_id;
    if (row.auto_assigned !== null && row.auto_assigned !== undefined) stop.autoAssigned=!!row.auto_assigned;
    const list=stopsByPlan.get(row.plan_id)||[]; list.push(stop); stopsByPlan.set(row.plan_id,list);
  }
  const out = {};
  const ensureScope = key => {
    if (!out[key]) out[key] = {lunes:[],martes:[],miercoles:[],jueves:[],viernes:[],sabado:[],domingo:[],general:[]};
    return out[key];
  };
  const technicianRows = scopedTechnicianId?[{id:scopedTechnicianId}]:await all(env, 'SELECT id FROM technicians ORDER BY rowid');
  ensureScope('__shared__');
  ensureScope('');
  for (const technician of technicianRows) ensureScope(technician.id);
  for (const plan of plans) {
    const scopeKey = plan.scope_key ?? plan.technician_id ?? '';
    const scope = ensureScope(scopeKey);
    const planStops = stopsByPlan.get(plan.id)||[];
    if (plan.legacy_source === 'weekPlan _generalPlans') {
      if (!Array.isArray(scope._generalPlans)) scope._generalPlans=[];
      const planAssignments = assignmentByPlan.get(plan.id) || [];
      const assignment = planAssignments[0];
      const latestAssignedAt = planAssignments.reduce((max, item) => {
        const at = String(item?.assigned_at || '');
        return at > max ? at : max;
      }, '');
      const assignedTechIds = [...new Set(planAssignments.map(item => item.technician_id).filter(Boolean))];
      scope._generalPlans.push({
        id:plan.id,
        name:plan.name,
        stops:planStops,
        assignedTechId:assignedTechIds[0] || '',
        assignedTechIds,
        assignedAt:latestAssignedAt || assignment?.assigned_at || '',
        scheduledDate:plan.scheduled_date || '',
        ...(plan.created_at?{createdAt:plan.created_at}:{})
      });
    } else {
      const day = DAY_KEYS.includes(plan.day_key) ? plan.day_key : 'general';
      scope[day] = planStops;
    }
  }
  return out;
}

async function getAppSetting(env, key, fallback = {}) {
  const row = await first(env, 'SELECT value_json FROM app_settings WHERE key=?', [key]);
  if (row) return parseJson(row.value_json, fallback);
  return parseJson(await getLegacyAppDataValue(env,key), fallback);
}

async function setAppSetting(env,key,value) {
  const now=new Date().toISOString();
  await run(env, `INSERT INTO app_settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`, [key,JSON.stringify(value??{}),now]);
  return now;
}

export async function getDashboardGoal(env) {
  const setting=await getAppSetting(env,'dashboardGoal',{});
  const monthlyGoal=Number(setting?.monthlyGoal);
  return {
    monthlyGoal:Number.isInteger(monthlyGoal)&&monthlyGoal>0?monthlyGoal:350,
    updatedAt:String(setting?.updatedAt||'')
  };
}

export async function setDashboardGoal(env,monthlyGoal) {
  const value=Number(monthlyGoal);
  if(!Number.isInteger(value)||value<1||value>100000) throw new Error('La meta mensual debe ser un entero entre 1 y 100000');
  const updatedAt=new Date().toISOString();
  await setAppSetting(env,'dashboardGoal',{monthlyGoal:value,updatedAt});
  return {monthlyGoal:value,updatedAt};
}

export async function loadState(env) {
  const [usersMap,auditMap] = await Promise.all([getUserMap(env),getLatestAuditMap(env)]);
  const ctx={users:usersMap,audit:auditMap};
  const [equipment,nodes,workOrders,technicians,users,techAccessLog,deletionRequests,auditLog,materials,routes,weekPlan,prepChecked,syncMeta] = await Promise.all([
    loadEquipment(env,ctx),loadNodes(env,ctx),loadWorkOrders(env,ctx),loadTechnicians(env),loadUsers(env),loadTechAccess(env),loadDeletionRequests(env),loadAudit(env),loadMaterials(env),loadRoutes(env),loadWeekPlan(env),getAppSetting(env,'prepChecked',{}),getAppSetting(env,'syncMeta',{})
  ]);
  return {equipment,nodes,workOrders,technicians,users,techAccessLog,deletionRequests,auditLog,materials,routes,weekPlan,prepChecked,syncMeta:syncMeta||{}};
}

export function loadStatePart(env, part, page = {}) {
  return withSchemaAutoHeal(
    env,
    /no (?:such table|such column|column named)/i,
    e => ensureRelationalSchema(e, { force: true }),
    () => loadStatePartImpl(env, part, page)
  );
}

async function loadStatePartImpl(env, part, page = {}) {
  if (part === 'map') {
    // El mapa necesita ubicaciones, relaciones y estados, no los reportes completos.
    // Cargarlos una sola vez evita repetir las mismas ordenes por cada pagina de sitios.
    const users = await getUserMap(env);
    const ctx = { users, audit: new Map() };
    const [equipment,nodes,orders] = await Promise.all([
      loadEquipment(env,ctx,{scoped:'1'}),
      loadNodes(env,ctx,{scoped:'1'}),
      withResidentialFoliosRetry(env, () => all(env,`SELECT w.id,w.equipment_id,w.node_id,w.node_code_legacy,w.status,w.priority,w.category,w.detail_kind,
        w.title,w.description,w.client_name,w.town_legacy,w.detail_location,w.lat,w.lng,w.visit_type,COALESCE(z.code,'') AS zone_code,
        (SELECT f.number FROM residential_folios f WHERE f.work_order_id=w.id) AS residential_number,
        EXISTS(SELECT 1 FROM plan_stop_orders pso WHERE pso.work_order_id=w.id) AS is_planned
        FROM work_orders w LEFT JOIN zones z ON z.id=w.zone_id
        WHERE w.deleted_at IS NULL AND (w.equipment_id IS NOT NULL OR w.node_id IS NOT NULL OR (w.lat IS NOT NULL AND w.lng IS NOT NULL))`))
    ]);
    const workOrders = orders.map(row=>({
      id:row.id,...(row.residential_number ? {folio:`NEWR-${String(row.residential_number).padStart(3,'0')}`} : {}),equipmentId:row.equipment_id||'',nodeId:row.node_id||'',nodeCode:row.node_code_legacy||'',
      detailKind:row.detail_kind||'physical',category:row.category||'',title:row.title||'',description:row.description||'',
      clientName:row.client_name||'',town:row.town_legacy||'',detailLocation:row.detail_location||'',lat:row.lat,lng:row.lng,
      visitType:row.visit_type||'',region:row.zone_code||'',
      status:isInstallationCategory(row.category)?'completada':row.status||'',priority:row.priority||'',isPlanned:!!row.is_planned
    }));
    return {equipment,nodes,workOrders};
  }
  if (part === 'equipment' || part === 'nodes') {
    const usersMap = await getUserMap(env);
    const ctx={users:usersMap,audit:null};
    const key = part;
    const records = part === 'equipment' ? await loadEquipment(env,ctx,page) : await loadNodes(env,ctx,page);
    const summary=entitySummaryQuery(part,page);
    const summaryRows=await all(env,summary.sql,summary.binds);
    const stats={total:summaryRows.length,critical:0,warning:0,pending:0,clear:0,outOfRegion:0};
    for(const row of summaryRows){
      if(row.priority_key==='critico')stats.critical+=1;else if(row.priority_key==='atencion')stats.warning+=1;else if(row.priority_key==='pendiente')stats.pending+=1;else stats.clear+=1;
      if(Number(row.is_out_of_region))stats.outOfRegion+=1;
    }
    const result={[key]:records,total:summaryRows.length,stats};
    if(page?.includeRelated==='1'&&records.length){
      const ids=records.map(record=>record.id);
      result.workOrders=[];
      const relationKey=part==='equipment'?'equipmentIds':'nodeIds';
      for(const idsChunk of chunkValues(ids)){
        for(let relatedOffset=0;;relatedOffset+=100){
          const related=await loadWorkOrders(env,{users:usersMap,audit:null},{limit:'100',offset:String(relatedOffset),windowed:'1',[relationKey]:idsChunk.join(',')});
          result.workOrders.push(...related);
          if(related.length<100)break;
        }
      }
      result.workOrders=[...new Map(result.workOrders.map(order=>[order.id,order])).values()];
      await markPlannedWorkOrders(env,result.workOrders);
      const detailIds=new Set(result.workOrders.map(order=>order.id));
      const idSet=new Set(ids);
      result.deletionRequests=(await loadDeletionRequests(env)).filter(request=>idSet.has(request.targetId)||detailIds.has(request.targetId)||idSet.has(request.nodeId)||detailIds.has(request.detailId));
      if(part==='equipment'){
        const nodeIds=[...new Set(records.flatMap(record=>record.linkedNodeIds||[]))];
        result.nodes=[];
        for(const idsChunk of chunkValues(nodeIds))result.nodes.push(...await loadNodes(env,ctx,{paged:'1',limit:'100',nodeIds:idsChunk.join(',')}));
        // Incluir todos los pueblos disponibles para permitir vinculación en antenas
        const allSystemNodes = await loadNodes(env,ctx,{limit:'1000'});
        const existingNodeIdSet = new Set(result.nodes.map(n => n.id));
        for (const n of allSystemNodes) {
          if (!existingNodeIdSet.has(n.id)) result.nodes.push(n);
        }
      } else {
        const linked=[];
        for(const idsChunk of chunkValues(ids))linked.push(...await all(env,`SELECT DISTINCT equipment_id FROM equipment_nodes WHERE node_id IN (${idsChunk.map(()=>'?').join(',')})`,idsChunk));
        const equipmentIds=linked.map(row=>row.equipment_id);
        result.equipment=[];
        for(const idsChunk of chunkValues([...new Set(equipmentIds)]))result.equipment.push(...await loadEquipment(env,ctx,{paged:'1',limit:'100',equipmentIds:idsChunk.join(',')}));
      }
    }
    return result;
  }
  if (part === 'materials') {
    const query=materialQuery(page);
    const [materials,totalRow,statsRow,materialMovements] = await Promise.all([
      loadMaterials(env,page),
      first(env,`SELECT COUNT(*) AS total FROM materials${query.where}`,query.binds),
      first(env,`SELECT COUNT(*) AS total,SUM(CASE WHEN stock<=minimum_stock THEN 1 ELSE 0 END) AS low FROM materials WHERE deleted_at IS NULL`),
      loadAllMaterialMovements(env)
    ]);
    const technicians = await loadTechnicians(env);
    return {materials,materialMovements,technicians,total:Number(totalRow?.total)||0,stats:{total:Number(statsRow?.total)||0,low:Number(statsRow?.low)||0}};
  }
  if (part === 'routes') {
    const query=routeQuery(page);
    const [routes,totalRow] = await Promise.all([loadRoutes(env,page),first(env,`SELECT COUNT(*) AS total FROM routes${query.where}`,query.binds)]);
    return {routes,total:Number(totalRow?.total)||0};
  }
  if (part === 'infrastructure') {
    const [usersMap,auditMap] = await Promise.all([getUserMap(env),getLatestAuditMap(env)]);
    const ctx={users:usersMap,audit:auditMap};
    const [equipment,nodes,materials,routes] = await Promise.all([
      loadEquipment(env,ctx),loadNodes(env,ctx),loadMaterials(env),loadRoutes(env)
    ]);
    return {equipment,nodes,materials,routes};
  }
  if (part === 'operations') {
    if (!schemaEnsured) await ensureRelationalSchema(env).catch(() => {});
    const requestedSingleId = nullableText(page?.id);
    const isWindowed = page?.windowed === '1';
    const isScoped = page?.scoped === '1';
    const query = workOrderQuery(page);
    const needsZoneJoin = query.where.includes('z.');
    const totalJoin = needsZoneJoin ? ' LEFT JOIN zones z ON z.id=w.zone_id' : '';
    const statsDetailKind = ['network','physical','residential'].includes(page?.detailKind) ? page.detailKind : 'physical';
    const excludedStatsCategories = statsDetailKind === 'physical' ? PHYSICAL_STATS_EXCLUDED_CATEGORIES : [];
    const creatorKindClause = statsDetailKind === 'network' ? " AND w.detail_kind = 'network'" : (statsDetailKind === 'residential' ? " AND (w.detail_kind = 'residential' OR (w.detail_kind = 'network' AND lower(COALESCE(w.category,'')) = 'detalle_modem_red'))" : " AND (w.detail_kind = 'physical' OR w.detail_kind IS NULL)");

    const usersMap = await getUserMap(env);
    const activeUsers = [...usersMap.values()].filter(u => !u.deleted_at && (u.active === null || u.active === undefined || Number(u.active) === 1));
    const sortByName = (a, b) => String(a.name || a.username || '').toLowerCase().localeCompare(String(b.name || b.username || '').toLowerCase());
    const mappedSupportUsers = activeUsers
      .filter(u => ['administrador', 'admin', 'soporte'].includes(String(u.role || '').toLowerCase()))
      .sort(sortByName)
      .map(user => ({ id: user.id, name: user.name || user.username || 'Soporte', username: user.username, color: user.color || '', role: normalizeRole(user.role) }));
    const mappedAttentionUsers = activeUsers
      .filter(u => ['administrador', 'admin', 'atencion_clientes', 'atencion'].includes(String(u.role || '').toLowerCase()))
      .sort(sortByName)
      .map(user => ({ id: user.id, name: user.name || user.username || 'Atención', username: user.username, color: user.color || '', role: normalizeRole(user.role) }));

    const fetchCreators = async () => {
      if (!isWindowed) return [];
      try {
        return await all(env, `SELECT DISTINCT u.id,u.name,u.username,COALESCE(u.color,'') AS color FROM work_orders w JOIN users u ON u.id=w.created_by JOIN roles r ON r.id=u.role_id WHERE w.deleted_at IS NULL${creatorKindClause} AND r.code IN ('administrador','admin','soporte','atencion_clientes','atencion') ORDER BY lower(u.name),lower(u.username)`);
      } catch (_) {
        try {
          return await all(env, `SELECT DISTINCT u.id,u.name,u.username,'' AS color FROM work_orders w JOIN users u ON u.id=w.created_by JOIN roles r ON r.id=u.role_id WHERE w.deleted_at IS NULL${creatorKindClause} AND r.code IN ('administrador','admin','soporte','atencion_clientes','atencion') ORDER BY lower(u.name),lower(u.username)`);
        } catch (__) {
          return [];
        }
      }
    };

    const isBgPoll = page?.bgPoll === '1';
    const [workOrders, placeNodeRows, rawDeletionRequests, creatorRows, totalRow, statsRow, netStatsRow] = await Promise.all([
      loadWorkOrders(env, { users: usersMap, audit: null }, page),
      !isBgPoll && page?.includeMapCatalog === '1'
        ? all(env, `SELECT n.id, n.node_code, n.town,
                           e.id AS equipment_id, e.name AS equipment_name, e.ip AS equipment_ip, z.code AS equipment_region
                    FROM nodes n
                    LEFT JOIN equipment_nodes en ON en.node_id = n.id
                    LEFT JOIN equipment e ON e.id = en.equipment_id AND e.deleted_at IS NULL
                    LEFT JOIN zones z ON z.id = e.zone_id
                    WHERE n.deleted_at IS NULL
                    ORDER BY n.rowid, en.position`)
        : Promise.resolve([]),
      !isBgPoll && (isWindowed || isScoped) ? loadDeletionRequests(env) : Promise.resolve([]),
      isBgPoll ? Promise.resolve([]) : fetchCreators(),
      isBgPoll || requestedSingleId
        ? Promise.resolve(null)
        : first(env, `SELECT COUNT(*) AS total FROM work_orders w${totalJoin}${query.where}`, query.binds),
      isBgPoll || !isWindowed
        ? Promise.resolve(null)
        : (statsDetailKind === 'network'
            ? first(env, `SELECT COUNT(*) AS total, SUM(CASE WHEN COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') AND NOT (status='resuelto_soporte') THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') AND priority IN ('muy_alta','alta') THEN 1 ELSE 0 END) AS critical, SUM(CASE WHEN status='completada' OR status='resuelto_soporte' THEN 1 ELSE 0 END) AS done FROM work_orders WHERE deleted_at IS NULL AND detail_kind = 'network'`)
            : statsDetailKind === 'residential'
            ? first(env, `SELECT COUNT(*) AS total,
                SUM(CASE WHEN COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') AND priority IN ('muy_alta','alta') THEN 1 ELSE 0 END) AS critical,
                SUM(CASE WHEN status='completada' THEN 1 ELSE 0 END) AS done,
                SUM(CASE WHEN detail_kind='residential' AND category='instalacion_residencial' AND COALESCE(status,'pendiente') <> 'completada' THEN 1 ELSE 0 END) AS pending_installations,
                SUM(CASE WHEN detail_kind='residential' AND category='instalacion_residencial' AND status='completada' THEN 1 ELSE 0 END) AS installed_total,
                SUM(CASE WHEN (detail_kind='residential' AND COALESCE(category,'') <> 'instalacion_residencial') OR (detail_kind='network' AND lower(COALESCE(category,''))='detalle_modem_red') THEN 1 ELSE 0 END) AS details_total,
                SUM(CASE WHEN ((detail_kind='residential' AND COALESCE(category,'') <> 'instalacion_residencial') OR (detail_kind='network' AND lower(COALESCE(category,''))='detalle_modem_red')) AND COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') THEN 1 ELSE 0 END) AS details_pending
              FROM work_orders WHERE deleted_at IS NULL AND (detail_kind = 'residential' OR (detail_kind = 'network' AND lower(COALESCE(category,'')) = 'detalle_modem_red'))`)
            : first(env, `WITH phys AS (
                SELECT COALESCE(status,'pendiente') AS st, priority,
                       CASE WHEN lower(trim(COALESCE(category,''))) IN (${excludedStatsCategories.map(() => '?').join(',')}) THEN 1 ELSE 0 END AS is_excluded
                FROM work_orders
                WHERE deleted_at IS NULL AND COALESCE(NULLIF(trim(detail_kind),''),'physical') = 'physical'
              )
              SELECT
                SUM(CASE WHEN is_excluded = 0 THEN 1 ELSE 0 END) AS total,
                SUM(CASE WHEN is_excluded = 0 AND st NOT IN ('completada','no_realizado','done','concluido','cancelada','eliminada') THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN is_excluded = 0 AND st NOT IN ('completada','no_realizado','done','concluido','cancelada','eliminada') AND priority IN ('muy_alta','alta') THEN 1 ELSE 0 END) AS critical,
                SUM(CASE WHEN is_excluded = 0 AND st IN ('completada','concluido','done') THEN 1 ELSE 0 END) AS done,
                SUM(CASE WHEN is_excluded = 1 THEN 1 ELSE 0 END) AS excluded_total,
                SUM(CASE WHEN is_excluded = 1 AND st NOT IN ('completada','no_realizado','done','concluido','cancelada','eliminada') THEN 1 ELSE 0 END) AS excluded_pending
              FROM phys`, excludedStatsCategories)),
      isBgPoll || !isWindowed || statsDetailKind !== 'physical'
        ? Promise.resolve(null)
        : first(env, `SELECT COUNT(*) AS total, SUM(CASE WHEN COALESCE(status,'pendiente') NOT IN ('completada','no_realizado') AND NOT (status='resuelto_soporte') THEN 1 ELSE 0 END) AS pending FROM work_orders WHERE deleted_at IS NULL AND detail_kind = 'network'`)
    ]);

    const placeNodeMap = new Map();
    for (const row of placeNodeRows || []) {
      if (!row?.id) continue;
      const existing = placeNodeMap.get(row.id);
      if (!existing) {
        placeNodeMap.set(row.id, {
          id: row.id,
          nodeCode: row.node_code || '',
          town: row.town || '',
          equipmentId: row.equipment_id || '',
          equipmentName: row.equipment_name || '',
          equipmentIp: row.equipment_ip || '',
          equipmentRegion: row.equipment_region || ''
        });
      } else if (!existing.equipmentId && row.equipment_id) {
        existing.equipmentId = row.equipment_id;
        existing.equipmentName = row.equipment_name || '';
        existing.equipmentIp = row.equipment_ip || '';
        existing.equipmentRegion = row.equipment_region || '';
      }
    }
    const placeNodes = [...placeNodeMap.values()];
    const visibleIds = new Set(workOrders.map(order => order.id));
    const deletionRequests = (isWindowed || isScoped)
      ? rawDeletionRequests.filter(request => visibleIds.has(request.targetId) || visibleIds.has(request.detailId))
      : [];
    const totalCount = requestedSingleId ? workOrders.length : (Number(totalRow?.total) || 0);

    if (!isWindowed) {
      return { workOrders, deletionRequests, total: totalCount, supportUsers: mappedSupportUsers, attentionUsers: mappedAttentionUsers };
    }
    return {
      workOrders,
      deletionRequests,
      total: totalCount,
      stats: {
        total: Number(statsRow?.total) || 0,
        pending: Number(statsRow?.pending) || 0,
        critical: Number(statsRow?.critical) || 0,
        done: Number(statsRow?.done) || 0,
        ...(statsDetailKind === 'physical' ? {
          excludedTotal: Number(statsRow?.excluded_total) || 0,
          excludedPending: Number(statsRow?.excluded_pending) || 0
        } : {}),
        ...(statsDetailKind === 'residential' ? {
          pendingInstallations: Number(statsRow?.pending_installations) || 0,
          installedTotal: Number(statsRow?.installed_total) || 0,
          detailsTotal: Number(statsRow?.details_total) || 0,
          detailsPending: Number(statsRow?.details_pending) || 0
        } : {})
      },
      ...(netStatsRow ? { networkStats: { total: Number(netStatsRow?.total) || 0, pending: Number(netStatsRow?.pending) || 0 } } : {}),
      creators: creatorRows.map(user => ({ id: user.id, name: user.name || user.username || 'Usuario', color: user.color || '' })),
      supportUsers: mappedSupportUsers,
      attentionUsers: mappedAttentionUsers,
      ...(placeNodes.length ? { nodes: placeNodes } : {})
    };
  }
  if (part === 'people') {
    const query=userQuery(page);
    const [users,totalRow,statsRow] = await Promise.all([
      loadUsers(env,page),
      first(env,`SELECT COUNT(*) AS total FROM users u JOIN roles r ON r.id=u.role_id${query.where}`,query.binds),
      first(env,page?.hidePrincipal==='1'?"SELECT COUNT(*) AS total FROM users WHERE deleted_at IS NULL AND lower(username)<>'abraham'":'SELECT COUNT(*) AS total FROM users WHERE deleted_at IS NULL')
    ]);
    const technicians=await loadTechnicians(env);
    return {technicians,users,total:Number(totalRow?.total)||0,stats:{total:Number(statsRow?.total)||0}};
  }
  if (part === 'activity') {
    const [techAccessLog,deletionRequests] = await Promise.all([
      loadTechAccess(env),loadDeletionRequests(env)
    ]);
    return {techAccessLog,deletionRequests};
  }
  if (part === 'audit') {
    const query=auditQuery(page);
    const auditLog=await loadAudit(env,page);
    const statsRow=await first(env,`SELECT COUNT(*) AS total,SUM(CASE WHEN lower(action) LIKE '%elimin%' OR lower(action) LIKE '%borr%' THEN 1 ELSE 0 END) AS deleted,SUM(CASE WHEN lower(action) LIKE '%cre%' OR lower(action) LIKE '%agreg%' OR lower(action) LIKE '%registr%' THEN 1 ELSE 0 END) AS created,SUM(CASE WHEN lower(action) LIKE '%complet%' OR lower(action) LIKE '%termin%' THEN 1 ELSE 0 END) AS completed FROM audit_log${query.where}`,query.binds);
    const total=Number(statsRow?.total)||0;
    const directoryQuery=auditQuery({...page,q:'',user:'',action:''});
    const actorRows=await all(env,`SELECT user_id,MAX(by_name_legacy) name,MAX(by_username_legacy) username,MAX(by_role_legacy) role FROM audit_log${directoryQuery.where} GROUP BY COALESCE(user_id,by_username_legacy,by_name_legacy) ORDER BY lower(MAX(by_name_legacy))`,directoryQuery.binds);
    const users=actorRows.map(row=>({id:row.user_id||row.username||row.name,name:row.name||row.username||'Usuario',username:row.username||'',role:normalizeRole(row.role||'')}));
    return {auditLog,users,total,stats:{total,created:Number(statsRow?.created)||0,completed:Number(statsRow?.completed)||0,deleted:Number(statsRow?.deleted)||0,updated:Math.max(0,total-(Number(statsRow?.created)||0)-(Number(statsRow?.completed)||0)-(Number(statsRow?.deleted)||0))}};
  }
  if (part === 'planning') {
    const includeMapCatalog=page?.includeMapCatalog==='1';
    const [weekPlan,prepChecked,syncMeta,mapCatalog,usersMap] = await Promise.all([
      loadWeekPlan(env,page),getAppSetting(env,'prepChecked',{}),getAppSetting(env,'syncMeta',{}),includeMapCatalog?loadPlanningMapCatalog(env):Promise.resolve(null),getUserMap(env)
    ]);
    const scopes=Object.values(weekPlan||{});
    const stops=[];
    for(const scope of scopes){for(const [day,value] of Object.entries(scope||{})){if(day==='_generalPlans'){for(const plan of value||[])stops.push(...(plan.stops||[]));}else if(Array.isArray(value))stops.push(...value);}}
    const equipmentIds=[...new Set(stops.map(stop=>stop.equipmentId).filter(Boolean))];
    const nodeIds=[...new Set(stops.map(stop=>stop.nodeId).filter(Boolean))];
    const detailIds=[...new Set(stops.flatMap(stop=>stop.detailIds||[]).filter(Boolean))];
    const ctx={users:usersMap,audit:null};
    const [eqChunks, nodeChunks] = await Promise.all([
      mapCatalog ? Promise.resolve([]) : Promise.all(chunkValues(equipmentIds).map(idsChunk => loadEquipment(env,ctx,{paged:'1',limit:'100',equipmentIds:idsChunk.join(',')}))),
      mapCatalog ? Promise.resolve([]) : Promise.all(chunkValues(nodeIds).map(idsChunk => loadNodes(env,ctx,{paged:'1',limit:'100',nodeIds:idsChunk.join(',')})))
    ]);
    const equipment=mapCatalog?.equipment||eqChunks.flat();
    const nodes=mapCatalog?.nodes||nodeChunks.flat();
    const nodeIdsForOrders = new Set(nodeIds);
    const normPlanText = v => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    if (nodes.length) {
      const nodeByName = new Map();
      for (const n of nodes) {
        if (!n || n.deletedAt) continue;
        const k1 = normPlanText(n.name);
        const k2 = normPlanText(n.town);
        if (k1 && !nodeByName.has(k1)) nodeByName.set(k1, n.id);
        if (k2 && !nodeByName.has(k2)) nodeByName.set(k2, n.id);
      }
      for (const stop of stops) {
        if (!stop || stop.deletedAt || stop.nodeId || stop.equipmentId) continue;
        const matchId = nodeByName.get(normPlanText(stop.name)) || nodeByName.get(normPlanText(stop.town));
        if (matchId) nodeIdsForOrders.add(matchId);
      }
    }
    const allNodeIdsForOrders = [...nodeIdsForOrders];
    const workOrdersById=new Map();
    const appendWorkOrders=rows=>rows.forEach(order=>workOrdersById.set(order.id,order));
    const workOrderTasks = [
      ...chunkValues(detailIds).map(idsChunk => loadAllWorkOrderPages(env,usersMap,{workOrderIds:idsChunk.join(',')})),
      ...chunkValues(equipmentIds).map(idsChunk => loadAllWorkOrderPages(env,usersMap,{equipmentIds:idsChunk.join(','),openOnly:'1',includeNoRealizado:'1'})),
      ...chunkValues(allNodeIdsForOrders).map(idsChunk => loadAllWorkOrderPages(env,usersMap,{nodeIds:idsChunk.join(','),openOnly:'1',includeNoRealizado:'1'}))
    ];
    const primaryViewerId = csvValues(page?.viewerId)[0] || '';
    if (primaryViewerId) {
      workOrderTasks.push(loadAllWorkOrderPages(env,usersMap,{assignee:primaryViewerId,openOnly:'1',includeNoRealizado:'1'}));
    }
    const [woBatches, rawDeletionRequests, materialMovements, technicians, userRows, materials, routes] = await Promise.all([
      Promise.all(workOrderTasks),
      loadDeletionRequests(env),
      loadAllMaterialMovements(env),
      loadTechnicians(env),
      all(env, `SELECT u.id,u.name,u.username,u.phone,u.color,u.active,u.status,u.deleted_at,r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE u.deleted_at IS NULL ORDER BY lower(u.name),u.rowid`),
      loadMaterials(env),
      loadRoutes(env)
    ]);
    const users = (userRows || []).map(row => ({
      id: row.id,
      name: row.name,
      username: String(row.username || '').split('__deleted_')[0],
      role: normalizeRole(row.role_code),
      active: !!row.active,
      phone: row.phone || '',
      color: row.color || '',
      status: row.status || 'activo'
    }));
    for (const batch of woBatches) appendWorkOrders(batch);
    const workOrders=[...workOrdersById.values()];
    const visibleIds=new Set([...equipmentIds,...nodeIds,...detailIds]);
    const deletionRequests=rawDeletionRequests.filter(request=>visibleIds.has(request.targetId)||visibleIds.has(request.nodeId)||visibleIds.has(request.detailId));
    return {weekPlan,prepChecked,syncMeta:syncMeta||{},equipment,nodes,workOrders,deletionRequests,materialMovements,technicians,users,materials,routes};
  }
  throw new Error(`Seccion de datos no permitida: ${part}`);
}

export async function getSyncMeta(env) {
  const row=await first(env,'SELECT value_json,updated_at FROM app_settings WHERE key=?',['syncMeta']);
  const value=row ? parseJson(row.value_json,{}) : parseJson(await getLegacyAppDataValue(env,'syncMeta'),{});
  return {updatedAt:value?.updatedAt||row?.updated_at||'',serverTime:new Date().toISOString()};
}

export async function touchSync(env) {
  const now=new Date().toISOString();
  await setAppSetting(env,'syncMeta',{updatedAt:now});
  return now;
}

async function replaceZones(env, ownerTable, ownerColumn, ownerId, zones) {
  const mapTable = ownerTable;
  await run(env, `DELETE FROM ${mapTable} WHERE ${ownerColumn}=?`, [ownerId]);
  const statements=[];
  for (const code of Array.isArray(zones)?zones:[]) {
    const zoneId=await ensureZone(env,code);
    if (!zoneId) continue;
    statements.push(env.DB.prepare(`INSERT OR IGNORE INTO ${mapTable}(${ownerColumn},zone_id) VALUES(?,?)`).bind(ownerId,zoneId));
  }
  if (statements.length) await batchChunks(env,statements);
}

async function upsertEquipment(env, rec) {
  await ensureEquipmentColumns(env);
  const zoneId=await ensureZone(env,rec.region || rec.zone);
  const [createdBy, updatedBy, towerUpdatedBy] = await Promise.all([
    resolveValidUserId(env, rec.createdById),
    resolveValidUserId(env, rec.updatedById),
    resolveValidUserId(env, rec.towerMaterialUpdatedById)
  ]);
  const balancerPortCount = Number.isInteger(Number(rec.balancerPortCount)) && Number(rec.balancerPortCount) >= 1 && Number(rec.balancerPortCount) <= 48
    ? Number(rec.balancerPortCount)
    : 9;
  const balancerPortsJson = JSON.stringify(Array.isArray(rec.balancerPorts) ? rec.balancerPorts : []);
  await withSchemaAutoHeal(env, /no (?:column named|such column|such table)/i, e => ensureEquipmentColumns(e, { force: true }), () => run(env, `INSERT INTO equipment(id,name,ip,type,lat,lng,status,provider,notes,zone_id,ssid,radio_summary_legacy,radio_models_legacy,radio_names_legacy,station_names_legacy,radio_free_text_legacy,created_at,updated_at,deleted_at,purged_at,created_by,updated_by,tower_material_notes,tower_sections,tower_radios,tower_batteries,tower_panels,tower_extra_notes,tower_material_photos_json,tower_material_slots_json,tower_material_updated_at,tower_material_updated_by_name,tower_material_updated_by,balancer_port_count,balancer_ports_json)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,ip=excluded.ip,type=excluded.type,lat=excluded.lat,lng=excluded.lng,status=excluded.status,provider=excluded.provider,notes=excluded.notes,zone_id=excluded.zone_id,ssid=excluded.ssid,radio_summary_legacy=excluded.radio_summary_legacy,radio_models_legacy=excluded.radio_models_legacy,radio_names_legacy=excluded.radio_names_legacy,station_names_legacy=excluded.station_names_legacy,radio_free_text_legacy=excluded.radio_free_text_legacy,created_at=COALESCE(equipment.created_at,excluded.created_at),updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,purged_at=excluded.purged_at,created_by=COALESCE(equipment.created_by,excluded.created_by),updated_by=COALESCE(excluded.updated_by,equipment.updated_by),tower_material_notes=excluded.tower_material_notes,tower_sections=excluded.tower_sections,tower_radios=excluded.tower_radios,tower_batteries=excluded.tower_batteries,tower_panels=excluded.tower_panels,tower_extra_notes=excluded.tower_extra_notes,tower_material_photos_json=excluded.tower_material_photos_json,tower_material_slots_json=excluded.tower_material_slots_json,tower_material_updated_at=excluded.tower_material_updated_at,tower_material_updated_by_name=excluded.tower_material_updated_by_name,tower_material_updated_by=COALESCE(excluded.tower_material_updated_by,equipment.tower_material_updated_by),balancer_port_count=excluded.balancer_port_count,balancer_ports_json=excluded.balancer_ports_json`,
    [rec.id,text(rec.name,'Equipo'),text(rec.ip),text(rec.type),nullableNumber(rec.lat),nullableNumber(rec.lng),text(rec.status,'activo'),text(rec.provider),text(rec.notes),zoneId,rec.ssid??null,rec.radioSummary??null,rec.radioModels??null,rec.radioNames??null,rec.stationNames??null,rec.radioFreeText??null,rec.createdAt??null,rec.updatedAt??null,rec.deletedAt??null,rec.purgedAt??null,createdBy,updatedBy,rec.towerMaterialNotes??null,rec.towerSections??null,rec.towerRadios??null,rec.towerBatteries??null,rec.towerPanels??null,rec.towerExtraNotes??null,JSON.stringify(Array.isArray(rec.towerMaterialPhotos)?rec.towerMaterialPhotos:[]),JSON.stringify(rec.towerMaterialSlots&&typeof rec.towerMaterialSlots==='object'?rec.towerMaterialSlots:{}),rec.towerMaterialUpdatedAt??null,rec.towerMaterialUpdatedByName??null,towerUpdatedBy,balancerPortCount,balancerPortsJson]));
  if (Array.isArray(rec.radioLinks)) {
    await run(env,'DELETE FROM equipment_radios WHERE equipment_id=?',[rec.id]);
    const stmts=rec.radioLinks.map((r,i)=>env.DB.prepare(`INSERT OR REPLACE INTO equipment_radios(id,equipment_id,position,name,model,antenna_type,sector,port,ip,ssid,gateway,location_raw,lat,lng) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(generatedId('er'),rec.id,i,text(r.name),text(r.model),text(r.antennaType),text(r.sector),text(r.port),text(r.ip),text(r.ssid),text(r.gateway),text(r.location),nullableNumber(r.lat),nullableNumber(r.lng)));
    if (stmts.length) await batchChunks(env,stmts);
  }
  if (Array.isArray(rec.linkedNodeIds)) {
    await run(env,'DELETE FROM equipment_nodes WHERE equipment_id=?',[rec.id]);
    const cleanNodeIds = [...new Set(rec.linkedNodeIds.map(id => nullableText(id)).filter(Boolean))];
    if (cleanNodeIds.length) {
      const existingNodeIds = new Set();
      for (const chunk of chunkValues(cleanNodeIds)) {
        const ph = chunk.map(() => '?').join(',');
        const rows = await all(env, `SELECT id FROM nodes WHERE id IN (${ph})`, chunk);
        rows.forEach(r => existingNodeIds.add(r.id));
      }
      const validNodeIds = cleanNodeIds.filter(id => existingNodeIds.has(id));
      if (validNodeIds.length) {
        // Regla: un pueblo solo puede asignarse a una antena
        for (const chunk of chunkValues(validNodeIds)) {
          const ph = chunk.map(() => '?').join(',');
          await run(env, `DELETE FROM equipment_nodes WHERE node_id IN (${ph})`, chunk);
        }
        const stmts=validNodeIds.map((nodeId,i)=>env.DB.prepare('INSERT OR IGNORE INTO equipment_nodes(equipment_id,node_id,position,created_at) VALUES(?,?,?,?)').bind(rec.id,nodeId,i,new Date().toISOString()));
        await batchChunks(env,stmts);
      }
    }
  }
}

async function upsertNode(env,rec) {
  const zoneId=await ensureZone(env,rec.zone || rec.region);
  const [createdBy, updatedBy, deletedBy] = await Promise.all([
    resolveValidUserId(env, rec.createdById),
    resolveValidUserId(env, rec.updatedById),
    resolveValidUserId(env, rec.deletedById)
  ]);
  await run(env, `INSERT INTO nodes(id,node_code,town,zone_id,lat,lng,status,notes,created_at,updated_at,deleted_at,created_by,updated_by,deleted_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET node_code=excluded.node_code,town=excluded.town,zone_id=excluded.zone_id,lat=excluded.lat,lng=excluded.lng,status=excluded.status,notes=excluded.notes,created_at=COALESCE(nodes.created_at,excluded.created_at),updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,created_by=COALESCE(nodes.created_by,excluded.created_by),updated_by=COALESCE(excluded.updated_by,nodes.updated_by),deleted_by=COALESCE(excluded.deleted_by,nodes.deleted_by)`,
   [rec.id,upperTownText(rec.nodeCode),upperTownText(rec.town || rec.name),zoneId,nullableNumber(rec.lat),nullableNumber(rec.lng),text(rec.status,'activo'),text(rec.notes),rec.createdAt??null,rec.updatedAt??null,rec.deletedAt??null,createdBy,updatedBy,deletedBy]);
}

async function validateResidentialUniqueFields(env, rec) {
  if (!rec || rec.deletedAt || rec.detailKind !== 'residential') return;
  const res = rec.technicianReport?.residentialInstallation;
  if (!res || typeof res !== 'object') return;
  const cleanIp = text(res.ip).trim();
  const cleanSerial = text(res.serialNumber).trim().toUpperCase();
  res.ip = cleanIp;
  res.serialNumber = cleanSerial;

  if (cleanIp) {
    const dupIp = await withResidentialFoliosRetry(env, () => first(
      env,
      `SELECT w.id, w.client_name, w.category, rf.number AS residential_folio_num
       FROM work_orders w
       JOIN work_order_reports r ON r.work_order_id = w.id
       LEFT JOIN residential_folios rf ON rf.work_order_id = w.id
       WHERE w.deleted_at IS NULL
         AND w.detail_kind = 'residential'
         AND w.id <> ?
         AND lower(trim(COALESCE(json_extract(r.raw_json, '$.residentialInstallation.ip'), ''))) = lower(?)
       LIMIT 1`,
      [rec.id, cleanIp]
    ));
    if (dupIp) {
      const client = text(dupIp.client_name, 'otro cliente');
      const folio = dupIp.residential_folio_num
        ? `NEWR-${String(dupIp.residential_folio_num).padStart(3, '0')}`
        : workOrderFolio({ id: dupIp.id, detail_kind: 'residential', category: dupIp.category });
      const err = new Error(`La IP ${cleanIp} ya está asignada a ${client} (${folio}). No se puede repetir.`);
      err.status = 400;
      err.code = 'DUPLICATE_RESIDENTIAL_IP';
      err.syncType = 'DATOS_INVALIDOS';
      throw err;
    }
  }

  if (cleanSerial) {
    const dupSerial = await withResidentialFoliosRetry(env, () => first(
      env,
      `SELECT w.id, w.client_name, w.category, rf.number AS residential_folio_num
       FROM work_orders w
       JOIN work_order_reports r ON r.work_order_id = w.id
       LEFT JOIN residential_folios rf ON rf.work_order_id = w.id
       WHERE w.deleted_at IS NULL
         AND w.detail_kind = 'residential'
         AND w.id <> ?
         AND upper(trim(COALESCE(json_extract(r.raw_json, '$.residentialInstallation.serialNumber'), ''))) = ?
       LIMIT 1`,
      [rec.id, cleanSerial]
    ));
    if (dupSerial) {
      const client = text(dupSerial.client_name, 'otro cliente');
      const folio = dupSerial.residential_folio_num
        ? `NEWR-${String(dupSerial.residential_folio_num).padStart(3, '0')}`
        : workOrderFolio({ id: dupSerial.id, detail_kind: 'residential', category: dupSerial.category });
      const err = new Error(`El número de serie ${cleanSerial} ya está registrado en ${client} (${folio}). No se puede repetir.`);
      err.status = 400;
      err.code = 'DUPLICATE_RESIDENTIAL_SERIAL';
      err.syncType = 'DATOS_INVALIDOS';
      throw err;
    }
  }
}

export async function sanitizeTechnicianEquipmentRecord(env, incomingRec) {
  const id = nullableText(incomingRec?.id);
  if (!id || incomingRec?.deletedAt || incomingRec?.purgedAt) return null;
  const rows = await loadEquipment(env, { users: new Map(), audit: new Map() }, { id });
  const existing = rows[0];
  if (!existing || existing.deletedAt || existing.purgedAt) return null;
  const hasKey = (obj, prop) => Object.prototype.hasOwnProperty.call(obj, prop);
  const existingPortCount = Number.isInteger(Number(existing.balancerPortCount)) && Number(existing.balancerPortCount) >= 1 && Number(existing.balancerPortCount) <= 48
    ? Number(existing.balancerPortCount)
    : 9;
  const sanitized = clone(existing);
  delete sanitized.radioLinks;
  delete sanitized.linkedNodeIds;
  const pickText = (prop) => (hasKey(incomingRec, prop) ? (incomingRec[prop] ?? '') : existing[prop]);
  sanitized.towerMaterialNotes = pickText('towerMaterialNotes');
  sanitized.towerSections = pickText('towerSections');
  sanitized.towerRadios = pickText('towerRadios');
  sanitized.towerBatteries = pickText('towerBatteries');
  sanitized.towerPanels = pickText('towerPanels');
  sanitized.towerExtraNotes = pickText('towerExtraNotes');
  sanitized.towerMaterialPhotos = hasKey(incomingRec, 'towerMaterialPhotos')
    ? (Array.isArray(incomingRec.towerMaterialPhotos) ? clone(incomingRec.towerMaterialPhotos) : [])
    : (Array.isArray(existing.towerMaterialPhotos) ? clone(existing.towerMaterialPhotos) : []);
  sanitized.towerMaterialSlots = hasKey(incomingRec, 'towerMaterialSlots')
    ? (incomingRec.towerMaterialSlots && typeof incomingRec.towerMaterialSlots === 'object' ? clone(incomingRec.towerMaterialSlots) : null)
    : (existing.towerMaterialSlots && typeof existing.towerMaterialSlots === 'object' ? clone(existing.towerMaterialSlots) : null);
  sanitized.towerMaterialUpdatedAt = hasKey(incomingRec, 'towerMaterialUpdatedAt') ? (incomingRec.towerMaterialUpdatedAt ?? null) : existing.towerMaterialUpdatedAt;
  sanitized.towerMaterialUpdatedByName = hasKey(incomingRec, 'towerMaterialUpdatedByName') ? (incomingRec.towerMaterialUpdatedByName ?? null) : existing.towerMaterialUpdatedByName;
  sanitized.towerMaterialUpdatedById = hasKey(incomingRec, 'towerMaterialUpdatedById') ? (incomingRec.towerMaterialUpdatedById ?? null) : existing.towerMaterialUpdatedById;
  sanitized.balancerPortCount = existingPortCount;
  if (hasKey(incomingRec, 'balancerPorts') && Array.isArray(incomingRec.balancerPorts)) {
    sanitized.balancerPorts = incomingRec.balancerPorts.slice(0, existingPortCount).map((p, idx) => ({
      port: Number(p?.port) || (idx + 1),
      label: String(p?.label || '').trim(),
      frontPhoto: String(p?.frontPhoto || '').trim(),
      backPhoto: String(p?.backPhoto || '').trim()
    }));
  }
  sanitized.updatedAt = incomingRec.updatedAt || sanitized.towerMaterialUpdatedAt || new Date().toISOString();
  if (hasKey(incomingRec, 'updatedById')) sanitized.updatedById = incomingRec.updatedById;
  return sanitized;
}

export async function getWorkOrderSecurityMeta(env, workOrderId) {
  const id = nullableText(workOrderId);
  if (!id) return null;
  return await first(
    env,
    `SELECT w.id, w.detail_kind, w.category, w.target_role, w.origin_role, w.created_by,
            w.assigned_user_id, w.deleted_at,
            EXISTS(SELECT 1 FROM plan_stop_orders pso WHERE pso.work_order_id = w.id) AS is_in_plan,
            json_extract(r.raw_json, '$.residentialInstallation.ip') AS residential_ip
     FROM work_orders w
     LEFT JOIN work_order_reports r ON r.work_order_id = w.id
     WHERE w.id = ?
     LIMIT 1`,
    [id]
  );
}

function computeWorkOrderUnresolvableFlag(rec) {
  if (!rec || typeof rec !== 'object') return 0;
  const rep = rec.technicianReport && typeof rec.technicianReport === 'object' ? rec.technicianReport : {};
  if (
    rec.unresolvable === true
    || rep.unresolvable === true
    || rep.unresolvableConfirmed === true
    || rep.confirmedUnresolvable === true
    || rep.result === 'no_realizable'
    || rep.result === 'no_realizado'
    || String(rec.status || '').trim().toLowerCase() === 'no_realizado'
  ) {
    return 1;
  }
  return 0;
}

const NETWORK_MODEM_DETAIL_CATEGORY = 'detalle_modem_red';

async function validateNetworkModemPriority(env, rec) {
  if (!rec || rec.deletedAt) return;
  const category = text(rec.category).trim().toLowerCase();
  if (category !== NETWORK_MODEM_DETAIL_CATEGORY) return;
  rec.detailKind = 'network';
  const prio = text(rec.priority).trim().toLowerCase();
  if (!prio) {
    const existing = rec.id ? await first(env, 'SELECT priority FROM work_orders WHERE id=?', [rec.id]) : null;
    const existingPrio = text(existing?.priority).trim().toLowerCase();
    rec.priority = ['media', 'alta', 'muy_alta'].includes(existingPrio) ? existingPrio : 'media';
    return;
  }
  if (!['media', 'alta', 'muy_alta'].includes(prio)) {
    const err = new Error('Los detalles de módem en Detalles de red deben tener prioridad Media o superior.');
    err.status = 400;
    err.code = 'NETWORK_MODEM_PRIORITY_TOO_LOW';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }
  rec.priority = prio;
}

async function checkWorkOrderOptimisticConflict(env, rec) {
  if (!rec || !rec.id || rec._forceOverwrite === true) return;
  const baseRaw = text(rec._baseUpdatedAt).trim();
  if (!baseRaw || !env?.DB) return;
  const baseMs = Date.parse(baseRaw);
  if (!Number.isFinite(baseMs)) return;
  const existing = await first(env, 'SELECT id, updated_at FROM work_orders WHERE id = ? LIMIT 1', [rec.id]);
  if (!existing?.updated_at) return;
  const existingMs = Date.parse(existing.updated_at);
  if (Number.isFinite(existingMs) && existingMs > baseMs + 1000) {
    const usersMap = await getUserMap(env);
    const latestList = await loadWorkOrders(env, { users: usersMap, audit: null }, { id: rec.id });
    const latestRecord = latestList[0] || null;
    const editorName = latestRecord?.updatedByName || latestRecord?.lastActionBy || 'otro usuario';
    const err = new Error(`El detalle fue actualizado por ${editorName} (${existing.updated_at}) mientras editabas o estabas sin conexión.`);
    err.status = 409;
    err.type = 'CONFLICTO';
    err.code = 'CONFLICT_STALE_RECORD';
    err.latestRecord = latestRecord;
    throw err;
  }
}

async function upsertWorkOrder(env,rec) {
  await checkWorkOrderOptimisticConflict(env, rec);
  delete rec._baseUpdatedAt;
  delete rec._forceOverwrite;
  await validateResidentialUniqueFields(env, rec);
  await validateNetworkModemPriority(env, rec);
  if (rec.detailKind === 'residential' && rec.category === 'instalacion_residencial') {
    const folio = await withResidentialFoliosRetry(env, async () => {
      await run(env, `INSERT INTO residential_folios(work_order_id) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM residential_folios WHERE work_order_id=?)`, [rec.id, rec.id]);
      return first(env, 'SELECT number FROM residential_folios WHERE work_order_id=?', [rec.id]);
    });
    rec.folio = `NEWR-${String(folio.number).padStart(3, '0')}`;
    if (rec.technicianReport?.residentialInstallation) rec.technicianReport.residentialInstallation.number = rec.folio;
  }
  const zoneId=await ensureZone(env,rec.region || rec.zone);
  const isInstallation=isInstallationCategory(rec.category);
  const status=isInstallation?'completada':text(rec.status,'pendiente');
  const completedAt=isInstallation?(rec.completedAt||rec.technicianReport?.completedAt||rec.createdAt||new Date().toISOString()):(rec.completedAt??null);
  const relationProperties=['equipmentId','nodeId','equipmentName','nodeCode','nodeName','town'];
  const missingRelationProperty=relationProperties.some(property=>!Object.prototype.hasOwnProperty.call(rec,property));
  const existingRelation=missingRelationProperty&&rec.id
    ? await first(env,'SELECT equipment_id,node_id,equipment_name_legacy,node_code_legacy,node_name_legacy,town_legacy FROM work_orders WHERE id=?',[rec.id])
    : null;
  const relationValue=(property,column)=>Object.prototype.hasOwnProperty.call(rec,property)?rec[property]:(existingRelation?.[column]??null);
  const equipmentId=nullableText(relationValue('equipmentId','equipment_id'));
  const nodeId=nullableText(relationValue('nodeId','node_id'));
  const equipmentName=relationValue('equipmentName','equipment_name_legacy');
  const nodeCode=relationValue('nodeCode','node_code_legacy');
  const nodeName=relationValue('nodeName','node_name_legacy');
  const town=relationValue('town','town_legacy');
  const assignedUserId=nullableText(rec.assignedUserId || rec.assignedTo || rec.assignedToUserId);
  const assignedUserName=nullableText(rec.assignedUserName || rec.assignedToName);
  const targetRole=nullableText(rec.targetRole);
  const originRole=nullableText(rec.originRole);
  const [validEquipmentId, validNodeId, validReviewOpenedBy, validCreatedBy, validUpdatedBy, validDeletedBy] = await Promise.all([
    resolveValidEquipmentId(env, equipmentId),
    resolveValidNodeId(env, nodeId),
    resolveValidUserId(env, rec.reviewOpenedById),
    resolveValidUserId(env, rec.createdById),
    resolveValidUserId(env, rec.updatedById),
    resolveValidUserId(env, rec.deletedById)
  ]);
  const unresolvableFlag = computeWorkOrderUnresolvableFlag(rec);
  const insertSql = `INSERT INTO work_orders(id,title,category,detail_kind,review_opened_at,review_opened_by,reviewed_at,last_resent_at,follow_ups_json,source_order_id,description,legacy_desc,client_name,client_phone,equipment_id,node_id,equipment_name_legacy,node_code_legacy,node_name_legacy,town_legacy,priority,visit_type,zone_id,status,detail_location,lat,lng,legacy_technician_id,created_at,updated_at,completed_at,deleted_at,created_by,updated_by,deleted_by,target_role,origin_role,assigned_user_id,assigned_user_name,unresolvable)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET title=excluded.title,category=excluded.category,detail_kind=excluded.detail_kind,review_opened_at=CASE WHEN excluded.status='pendiente' AND excluded.last_resent_at IS NOT NULL THEN NULL ELSE COALESCE(NULLIF(work_orders.review_opened_at,''),NULLIF(excluded.review_opened_at,'')) END,review_opened_by=CASE WHEN excluded.status='pendiente' AND excluded.last_resent_at IS NOT NULL THEN NULL WHEN NULLIF(work_orders.review_opened_at,'') IS NULL THEN excluded.review_opened_by ELSE work_orders.review_opened_by END,reviewed_at=excluded.reviewed_at,last_resent_at=excluded.last_resent_at,follow_ups_json=excluded.follow_ups_json,source_order_id=excluded.source_order_id,description=excluded.description,legacy_desc=excluded.legacy_desc,client_name=excluded.client_name,client_phone=excluded.client_phone,equipment_id=excluded.equipment_id,node_id=excluded.node_id,equipment_name_legacy=excluded.equipment_name_legacy,node_code_legacy=excluded.node_code_legacy,node_name_legacy=excluded.node_name_legacy,town_legacy=excluded.town_legacy,priority=excluded.priority,visit_type=excluded.visit_type,zone_id=excluded.zone_id,status=CASE WHEN work_orders.status='en_revision' AND excluded.status='pendiente' AND excluded.last_resent_at IS NULL THEN work_orders.status ELSE excluded.status END,detail_location=excluded.detail_location,lat=excluded.lat,lng=excluded.lng,legacy_technician_id=excluded.legacy_technician_id,created_at=COALESCE(work_orders.created_at,excluded.created_at),updated_at=excluded.updated_at,completed_at=excluded.completed_at,deleted_at=excluded.deleted_at,created_by=COALESCE(work_orders.created_by,excluded.created_by),updated_by=COALESCE(excluded.updated_by,work_orders.updated_by),deleted_by=COALESCE(excluded.deleted_by,work_orders.deleted_by),target_role=COALESCE(excluded.target_role,work_orders.target_role),origin_role=COALESCE(excluded.origin_role,work_orders.origin_role),assigned_user_id=excluded.assigned_user_id,assigned_user_name=excluded.assigned_user_name,unresolvable=excluded.unresolvable`;
  const resolvedTitle = text(rec.title) || text(rec.description) || [text(rec.category), text(rec.clientName), text(nodeName || town || equipmentName)].filter(Boolean).join(' · ') || 'Registro operativo';
  const insertBinds = [rec.id,resolvedTitle,rec.category??null,['network','residential'].includes(rec.detailKind)?rec.detailKind:'physical',nullableText(rec.reviewOpenedAt),validReviewOpenedBy,rec.reviewedAt??null,rec.lastResentAt??null,JSON.stringify(Array.isArray(rec.followUps)?rec.followUps:[]),nullableText(rec.sourceOrderId),rec.description??null,rec.desc??null,rec.clientName??null,rec.clientPhone??rec.phone??null,validEquipmentId,validNodeId,equipmentName,nodeCode,nodeName,town,text(rec.priority),text(rec.visitType),zoneId,status,rec.detailLocation??null,nullableNumber(rec.lat),nullableNumber(rec.lng),rec.technicianId??null,rec.createdAt??null,rec.updatedAt??null,completedAt,rec.deletedAt??null,validCreatedBy,validUpdatedBy,validDeletedBy,targetRole,originRole,assignedUserId,assignedUserName,unresolvableFlag];

  try {
    await run(env, insertSql, insertBinds);
  } catch (error) {
    if (/no (?:column named|such column)/i.test(String(error?.message || error))) {
      await syncWorkOrderColumns(env);
      await ensureRelationalSchema(env, { force: true });
      await run(env, insertSql, insertBinds);
    } else {
      throw error;
    }
  }
  if (Array.isArray(rec.materials)) {
    await run(env,'DELETE FROM work_order_materials WHERE work_order_id=?',[rec.id]);
    const stmts=[];
    for (let i=0;i<rec.materials.length;i++) {
      const m=rec.materials[i];
      const obj=typeof m==='object'&&m?m:{name:text(m)};
      const materialId=nullableText(obj.id);
      const materialExists=materialId ? await first(env,'SELECT id FROM materials WHERE id=?',[materialId]) : null;
      stmts.push(env.DB.prepare('INSERT INTO work_order_materials(id,work_order_id,material_id,material_name_legacy,quantity,unit_legacy,raw_json) VALUES(?,?,?,?,?,?,?)').bind(generatedId(`wom-${i}`),rec.id,materialExists?.id||null,obj.name||obj.nombre||text(m),nullableNumber(obj.quantity??obj.cantidad),obj.unit||obj.unidad||'',JSON.stringify(obj)));
    }
    if (stmts.length) await batchChunks(env,stmts);
  }
  if (rec.technicianReport && typeof rec.technicianReport==='object') await upsertWorkOrderReport(env,rec);
}

async function upsertUser(env,rec) {
  const roleId=await ensureRole(env,rec.role);
  const password = text(rec.password).trim();
  const passwordHash = password ? await hashPassword(password) : null;
  const rawUsername = text(rec.username).trim().replace(/^@+/, '').trim();
  if (!rawUsername) {
    const err = new Error('El nombre de usuario es obligatorio');
    err.status = 400;
    err.code = 'MISSING_USERNAME';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const isDeleting = Boolean(rec.deletedAt);

  // Verificar si otro usuario (activo o eliminado) ya tiene este mismo username
  const existingWithSameUsername = await first(env, 'SELECT id, name, deleted_at FROM users WHERE lower(username) = lower(?) AND id <> ?', [rawUsername, rec.id]);

  if (existingWithSameUsername) {
    if (existingWithSameUsername.deleted_at) {
      // El registro existente fue eliminado previamente: liberar su username para permitir la inserción del nuevo usuario
      await run(env, "UPDATE users SET username = username || '__deleted_' || id WHERE id = ?", [existingWithSameUsername.id]);
    } else if (!isDeleting) {
      // Usuario activo existente: mensaje de validación claro con HTTP 400
      const err = new Error(`El nombre de usuario "${rawUsername}" ya está en uso por "${existingWithSameUsername.name}". Por favor elige otro.`);
      err.status = 400;
      err.code = 'USERNAME_ALREADY_EXISTS';
      err.syncType = 'DATOS_INVALIDOS';
      throw err;
    }
  }

  // Si este usuario se está eliminando, sufijar su username con su ID único para no bloquear registros futuros
  const finalUsername = isDeleting
    ? (rawUsername.includes('__deleted_') ? rawUsername : `${rawUsername}__deleted_${rec.id}`)
    : rawUsername;

  const existing = await first(env,'SELECT id,password_hash,password_legacy FROM users WHERE id=?',[rec.id]);
  if (!existing && !passwordHash && !isDeleting && !rec.hasPassword) {
    const err = new Error('La contrasena es obligatoria para usuarios nuevos');
    err.status = 400;
    err.code = 'MISSING_PASSWORD';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }
  const [createdBy, updatedBy] = await Promise.all([
    resolveValidUserId(env, rec.createdById),
    resolveValidUserId(env, rec.updatedById)
  ]);
  const normalizedStatus = (rec.active === false || Number(rec.active) === 0 || String(rec.status || '').trim().toLowerCase() === 'inactivo')
    ? 'inactivo'
    : 'activo';
  const normalizedActive = normalizedStatus === 'activo' ? 1 : 0;
  await withSchemaAutoHeal(env, /no (?:column named|such column|such table)/i, e => syncUserColumns(e, { force: true }), () => run(env, `INSERT INTO users(id,name,username,password_legacy,password_hash,role_id,legacy_role,phone,color,status,active,notes,created_at,updated_at,deleted_at,created_by,updated_by) VALUES(?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,username=excluded.username,password_legacy=CASE WHEN excluded.password_hash IS NOT NULL THEN NULL ELSE users.password_legacy END,password_hash=COALESCE(excluded.password_hash,users.password_hash),role_id=excluded.role_id,legacy_role=excluded.legacy_role,phone=excluded.phone,color=excluded.color,status=excluded.status,active=excluded.active,notes=excluded.notes,created_at=COALESCE(users.created_at,excluded.created_at),updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,created_by=COALESCE(users.created_by,excluded.created_by),updated_by=COALESCE(excluded.updated_by,users.updated_by)`,
    [rec.id,text(rec.name,rawUsername),finalUsername,passwordHash,roleId,text(rec.role),text(rec.phone),nullableText(rec.color),normalizedStatus,normalizedActive,text(rec.notes),rec.createdAt??null,rec.updatedAt??null,rec.deletedAt??null,createdBy,updatedBy]));
  await replaceZones(env,'user_zones','user_id',rec.id,rec.zones || rec.regions);
}

async function upsertTechnician(env,rec) {
  const validUserId = await resolveValidUserId(env, rec.userId || rec.usuario || rec.username);
  await run(env, `INSERT INTO technicians(id,user_id,name,phone,status,username_legacy,password_legacy,notes,created_at,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET user_id=COALESCE(excluded.user_id,technicians.user_id),name=excluded.name,phone=excluded.phone,status=excluded.status,username_legacy=excluded.username_legacy,password_legacy=COALESCE(excluded.password_legacy,technicians.password_legacy),notes=excluded.notes,created_at=COALESCE(technicians.created_at,excluded.created_at),deleted_at=excluded.deleted_at`,
    [rec.id,validUserId,text(rec.nombre||rec.name,'Técnico'),text(rec.telefono||rec.phone),text(rec.estado||rec.status,'activo'),rec.usuario??rec.username??null,rec.password??null,text(rec.notas||rec.notes),rec.createdAt??null,rec.deletedAt??null]);
  await replaceZones(env,'technician_zones','technician_id',rec.id,rec.regiones||rec.zones);
}

async function upsertMaterial(env,rec) {
  await run(env, `INSERT INTO materials(id,name,unit,status,notes,created_at,updated_at,deleted_at,stock,minimum_stock,category,price,package_size) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,unit=excluded.unit,status=excluded.status,notes=excluded.notes,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,stock=excluded.stock,minimum_stock=excluded.minimum_stock,category=excluded.category,price=excluded.price,package_size=excluded.package_size`, [rec.id,text(rec.name||rec.nombre,'Material'),text(rec.unit||rec.unidad),text(rec.status,'activo'),text(rec.notes||rec.desc),rec.createdAt??null,rec.updatedAt??new Date().toISOString(),rec.deletedAt??null,Number(rec.stock??rec.cantidad)||0,Number(rec.minimumStock)||0,text(rec.category||rec.categoria),Number(rec.price??rec.precio)||0,Math.max(1,Number(rec.packageSize)||1)]);
  if (Object.prototype.hasOwnProperty.call(rec,'photo')) {
    await run(env,'DELETE FROM material_photos WHERE material_id=?',[rec.id]);
    if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(String(rec.photo||''))) {
      await run(env,'INSERT OR REPLACE INTO material_photos(id,material_id,storage_type,storage_key,created_at) VALUES(?,?,?,?,?)',[generatedId('mp'),rec.id,'inline_data_url',rec.photo,rec.updatedAt||new Date().toISOString()]);
    }
  }
  if (Array.isArray(rec.allocations)) {
    await run(env,'DELETE FROM technician_material_stock WHERE material_id=?',[rec.id]);
    const now=new Date().toISOString();
    const mergedByTech = new Map();
    for (const x of rec.allocations) {
      const q = Number(x?.quantity);
      if (!x?.technicianId || !Number.isFinite(q) || q <= 0) continue;
      const validTechId = await resolveValidTechnicianId(env, x.technicianId);
      if (!validTechId) continue;
      const prev = mergedByTech.get(validTechId);
      mergedByTech.set(validTechId, {
        quantity: (prev?.quantity || 0) + q,
        updatedAt: x.updatedAt || prev?.updatedAt || now
      });
    }
    const stmts=[...mergedByTech.entries()].map(([techId, info])=>env.DB.prepare('INSERT OR REPLACE INTO technician_material_stock(material_id,technician_id,quantity,updated_at) VALUES(?,?,?,?)').bind(rec.id,techId,info.quantity,info.updatedAt));
    if (stmts.length) await batchChunks(env,stmts);
  }
  const movements = Array.isArray(rec.movements) ? rec.movements : (rec.movement && typeof rec.movement === 'object' ? [rec.movement] : []);
  for (const movement of movements) {
    if (!movement?.id) continue;
    await upsertMaterialMovement(env, { ...movement, materialId: movement.materialId || rec.id });
  }
}

async function upsertMaterialMovement(env, movement) {
  if (!movement?.id) throw new Error('Movimiento de material sin id');
  await ensureMaterialTrackingTables(env);
  const now = movement.updatedAt || new Date().toISOString();
  let materialId = movement.materialId || movement.material_id;
  if (!materialId) {
    materialId = 'mat-' + Math.random().toString(36).slice(2, 10);
  }

  // Asegurar que el material exista en la tabla materials para que no falle la foreign key de SQLite
  const matExists = await first(env, 'SELECT id FROM materials WHERE id = ?', [materialId]);
  if (!matExists) {
    await run(env, `INSERT INTO materials(id, name, unit, stock, minimum_stock, package_size) VALUES(?, ?, ?, 0, 0, 1)`, [
      materialId,
      movement.materialName || 'Material general',
      movement.unit || 'pieza'
    ]);
  }

  // Asegurar que el technician_id sea válido para la foreign key a technicians
  let techId = nullableText(movement.technicianId || movement.technician_id);
  let techName = movement.technicianName || movement.technician_name || '';
  if (techId) {
    const tech = await first(env, 'SELECT id, name FROM technicians WHERE id = ? OR user_id = ?', [techId, techId]);
    if (tech) {
      techId = tech.id;
      if (!techName) techName = tech.name;
    } else {
      techId = null;
    }
  }

  const rawMovement = {
    ...movement,
    technicianId: techId || movement.technicianId || '',
    technicianName: techName || movement.technicianName || ''
  };

  await run(env, `INSERT INTO material_movements(
    id, material_id, movement_type, quantity, technician_id,
    returned_change, returned_damaged, used_quantity, new_installations,
    reference, reason, created_by, created_by_name_legacy, created_at,
    status, accepted_at, accepted_by, accepted_by_name,
    handover_accepted_at, handover_accepted_by, handover_accepted_by_name,
    notes, updated_at, raw_json
  ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    material_id = excluded.material_id,
    movement_type = excluded.movement_type,
    quantity = excluded.quantity,
    technician_id = excluded.technician_id,
    returned_change = excluded.returned_change,
    returned_damaged = excluded.returned_damaged,
    used_quantity = excluded.used_quantity,
    new_installations = excluded.new_installations,
    reference = excluded.reference,
    reason = excluded.reason,
    status = excluded.status,
    accepted_at = excluded.accepted_at,
    accepted_by = excluded.accepted_by,
    accepted_by_name = excluded.accepted_by_name,
    handover_accepted_at = excluded.handover_accepted_at,
    handover_accepted_by = excluded.handover_accepted_by,
    handover_accepted_by_name = excluded.handover_accepted_by_name,
    notes = excluded.notes,
    updated_at = excluded.updated_at,
    raw_json = excluded.raw_json`, [
    movement.id, materialId, text(movement.type || movement.movementType, 'give'),
    Number(movement.quantity) || 0, techId,
    Number(movement.returnedChange || movement.returned_change) || 0,
    Number(movement.returnedDamaged || movement.returned_damaged) || 0,
    Number(movement.usedQuantity || movement.used_quantity) || 0,
    movement.newInstallations || movement.new_installations ? 1 : 0,
    text(movement.reference), text(movement.reason),
    nullableText(movement.createdBy || movement.created_by),
    text(movement.createdByName || movement.created_by_name_legacy),
    movement.at || movement.createdAt || movement.created_at || now,
    text(movement.status, 'pending_receipt'),
    nullableText(movement.acceptedAt || movement.accepted_at),
    nullableText(movement.acceptedBy || movement.accepted_by),
    nullableText(movement.acceptedByName || movement.accepted_by_name),
    nullableText(movement.handoverAcceptedAt || movement.handover_accepted_at),
    nullableText(movement.handoverAcceptedBy || movement.handover_accepted_by),
    nullableText(movement.handoverAcceptedByName || movement.handover_accepted_by_name),
    text(movement.notes), now,
    JSON.stringify(rawMovement)
  ]);
}

async function upsertRoute(env,rec) {
  await run(env, `INSERT INTO routes(id,name,region_legacy) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,region_legacy=excluded.region_legacy`, [rec.id,text(rec.n||rec.name,'Ruta'),text(rec.r||rec.region)]);
  if (Array.isArray(rec.coords)) {
    await run(env,'DELETE FROM route_points WHERE route_id=?',[rec.id]);
    const stmts=rec.coords.map((p,i)=>env.DB.prepare('INSERT OR REPLACE INTO route_points(id,route_id,position,name,lat,lng) VALUES(?,?,?,?,?,?)').bind(generatedId('rp'),rec.id,i,text(p.name),nullableNumber(p.lat),nullableNumber(p.lng)));
    if (stmts.length) await batchChunks(env,stmts);
  }
}

export async function deleteRecord(env,listKey,id) {
  const targetId=nullableText(id);
  if (!targetId) throw new Error('Registro sin id');
  const now=new Date().toISOString();
  switch (listKey) {
    case 'routes':
      await run(env,'DELETE FROM route_points WHERE route_id=?',[targetId]);
      await run(env,'DELETE FROM routes WHERE id=?',[targetId]);
      break;
    case 'users':
      await run(env,"UPDATE users SET deleted_at=?, updated_at=?, active=0, status='inactivo', username = CASE WHEN username LIKE '%__deleted_%' THEN username ELSE username || '__deleted_' || id END WHERE id=?",[now,now,targetId]);
      await run(env,"UPDATE technicians SET deleted_at=?, status='inactivo' WHERE user_id=?",[now,targetId]);
      break;
    case 'technicians':
      await run(env,"UPDATE technicians SET deleted_at=?, status='inactivo' WHERE id=?",[now,targetId]);
      break;
    case 'equipment':
      await run(env,'UPDATE equipment SET deleted_at=?, updated_at=? WHERE id=?',[now,now,targetId]);
      await run(env,'DELETE FROM equipment_nodes WHERE equipment_id=?',[targetId]);
      break;
    case 'nodes':
      await run(env,'UPDATE nodes SET deleted_at=?, updated_at=? WHERE id=?',[now,now,targetId]);
      await run(env,'DELETE FROM equipment_nodes WHERE node_id=?',[targetId]);
      break;
    case 'workOrders':
      await run(env,'UPDATE work_orders SET deleted_at=?, updated_at=? WHERE id=?',[now,now,targetId]);
      break;
    case 'materials':
      await run(env,'UPDATE materials SET deleted_at=?, updated_at=? WHERE id=?',[now,now,targetId]);
      break;
    case 'materialMovements':
      await run(env,'DELETE FROM material_movements WHERE id=?',[targetId]);
      break;
    case 'deletionRequests':
      await run(env,'DELETE FROM deletion_requests WHERE id=?',[targetId]);
      break;
    case 'auditLog':
      await run(env,'DELETE FROM audit_log WHERE id=?',[targetId]);
      break;
    case 'techAccessLog':
      await run(env,'DELETE FROM tech_access_log WHERE id=?',[targetId]);
      break;
    default:
      throw new Error(`Coleccion no soportada para eliminacion: ${listKey}`);
  }
  return touchSync(env);
}

async function upsertAudit(env,rec) {
  const validUserId = await resolveValidUserId(env, rec.byId || rec.userId);
  await run(env, `INSERT INTO audit_log(id,action,at,user_id,by_name_legacy,by_username_legacy,by_role_legacy,target_id,target_name,target_type,raw_json) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET action=excluded.action,at=excluded.at,user_id=COALESCE(excluded.user_id,audit_log.user_id),by_name_legacy=excluded.by_name_legacy,by_username_legacy=excluded.by_username_legacy,by_role_legacy=excluded.by_role_legacy,target_id=excluded.target_id,target_name=excluded.target_name,target_type=excluded.target_type,raw_json=excluded.raw_json`, [rec.id,text(rec.action),text(rec.at)||new Date().toISOString(),validUserId,text(rec.byName),text(rec.byUsername),text(rec.byRole),text(rec.targetId),text(rec.targetName),text(rec.targetType),JSON.stringify(rec)]);
}

async function upsertTechAccess(env,rec) {
  const validTechId = await resolveValidTechnicianId(env, rec.technicianId);
  await run(env, `INSERT INTO tech_access_log(id,technician_id,technician_name_legacy,route_scope,scope_label,at,user_agent,updated_at,raw_json) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET technician_id=COALESCE(excluded.technician_id,tech_access_log.technician_id),technician_name_legacy=excluded.technician_name_legacy,route_scope=excluded.route_scope,scope_label=excluded.scope_label,at=excluded.at,user_agent=excluded.user_agent,updated_at=excluded.updated_at,raw_json=excluded.raw_json`, [rec.id,validTechId,text(rec.technicianName),text(rec.routeScope),text(rec.scopeLabel),text(rec.at)||new Date().toISOString(),text(rec.userAgent),rec.updatedAt??null,JSON.stringify(rec)]);
}

async function upsertDeletionRequest(env,rec) {
  const validRequestedBy = await resolveValidUserId(env, rec.requestedByUserId || rec.requestedBy);
  await run(env, `INSERT INTO deletion_requests(id,target_type,target_id,target_name,node_id,detail_id,requested_by,requested_by_name_legacy,status,code,created_at,updated_at,resolved_at,approved_by_name_legacy,rejected_by_name_legacy,completed_by_name_legacy,raw_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET target_type=excluded.target_type,target_id=excluded.target_id,target_name=excluded.target_name,node_id=excluded.node_id,detail_id=excluded.detail_id,requested_by=COALESCE(excluded.requested_by,deletion_requests.requested_by),requested_by_name_legacy=excluded.requested_by_name_legacy,status=excluded.status,code=excluded.code,created_at=COALESCE(deletion_requests.created_at,excluded.created_at),updated_at=excluded.updated_at,resolved_at=excluded.resolved_at,approved_by_name_legacy=excluded.approved_by_name_legacy,rejected_by_name_legacy=excluded.rejected_by_name_legacy,completed_by_name_legacy=excluded.completed_by_name_legacy,raw_json=excluded.raw_json`, [rec.id,rec.targetType??null,rec.targetId??null,rec.targetName??null,rec.nodeId??null,rec.detailId??null,validRequestedBy,rec.requestedByName??null,text(rec.status,'pendiente'),rec.code??null,rec.createdAt??null,rec.updatedAt??null,rec.resolvedAt??null,rec.approvedBy??null,rec.rejectedBy??null,rec.completedBy??null,JSON.stringify(rec)]);
}

async function upsertRecordInternal(env,key,rec) {
  if (!rec?.id) throw new Error(`Registro ${key} sin id`);
  switch(key) {
    case 'equipment': return upsertEquipment(env,rec);
    case 'nodes': return upsertNode(env,rec);
    case 'workOrders': return upsertWorkOrder(env,rec);
    case 'users': return upsertUser(env,rec);
    case 'technicians': return upsertTechnician(env,rec);
    case 'materials': return upsertMaterial(env,rec);
    case 'materialMovements': return upsertMaterialMovement(env,rec);
    case 'routes': return upsertRoute(env,rec);
    case 'auditLog': return upsertAudit(env,rec);
    case 'techAccessLog': return upsertTechAccess(env,rec);
    case 'deletionRequests': return upsertDeletionRequest(env,rec);
    default: throw new Error(`Coleccion no soportada: ${key}`);
  }
}

export async function upsertRecord(env,key,rec) {
  if (!LIST_KEYS.has(key)) throw new Error(`Coleccion no permitida: ${key}`);
  await upsertRecordInternal(env,key,rec);
  const now=await touchSync(env);
  return {record:rec,time:now};
}

export async function upsertRecords(env,key,records,{touch=true}={}) {
  if (!LIST_KEYS.has(key)) throw new Error(`Coleccion no permitida: ${key}`);
  for (const rec of Array.isArray(records)?records:[]) await upsertRecordInternal(env,key,rec);
  return touch ? touchSync(env) : null;
}

function planStopSqlRecord(planId,stop,index) {
  return { dbId:`ps-${planId}-${index}-${stop.id||index}`, planId, position:index, stop };
}

async function replaceWeekPlanUnsafe(env,weekPlan) {
  const incoming=weekPlan&&typeof weekPlan==='object'?weekPlan:{};
  const planStatements=[];
  const assignmentStatements=[];
  const stopRecords=[];
  const seenPlanIds=new Set();
  const equipmentIds=new Set((await all(env,'SELECT id FROM equipment')).map(row=>row.id));
  const nodeIds=new Set((await all(env,'SELECT id FROM nodes')).map(row=>row.id));
  const workOrderIds=new Set((await all(env,'SELECT id FROM work_orders')).map(row=>row.id));
  const sortedEntries = Object.entries(incoming).sort(([a], [b]) => a === '__shared__' ? -1 : b === '__shared__' ? 1 : 0);
  for (const [scopeKey,scopeValue] of sortedEntries) {
    const scope=scopeValue&&typeof scopeValue==='object'?scopeValue:{};
    const resolvedScopeTechId = scopeKey && scopeKey!=='__shared__' ? await resolveValidTechnicianId(env,scopeKey) : null;
    for (const day of DAY_KEYS) {
      const stops=Array.isArray(scope[day])?scope[day]:[];
      if (!stops.length) continue;
      const planId=`pl-${scopeKey||'blank'}-${day}`;
      if (seenPlanIds.has(planId)) continue;
      seenPlanIds.add(planId);
      planStatements.push(env.DB.prepare('INSERT OR REPLACE INTO plans(id,name,scope_type,scope_key,day_key,technician_id,status,scheduled_date,created_at,legacy_source) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(planId,`Legacy ${scopeKey} ${day}`,scopeKey==='__shared__'?'shared':'technician',scopeKey,day,resolvedScopeTechId,'activo',null,null,'weekPlan array'));
      stops.forEach((stop,i)=>stopRecords.push(planStopSqlRecord(planId,stop,i)));
    }
    const seenScopeGeneralPlanIds = new Set();
    for (const plan of Array.isArray(scope._generalPlans)?scope._generalPlans:[]) {
      const planId=plan.id||generatedId('gp');
      if (seenScopeGeneralPlanIds.has(planId)) {
        throw new Error(`Plan duplicado en weekPlan: ${planId}`);
      }
      seenScopeGeneralPlanIds.add(planId);
      if (seenPlanIds.has(planId)) continue;
      seenPlanIds.add(planId);
      planStatements.push(env.DB.prepare('INSERT OR REPLACE INTO plans(id,name,scope_type,scope_key,day_key,technician_id,status,scheduled_date,created_at,legacy_source) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(planId,text(plan.name,'Plan general'),scopeKey==='__shared__'?'shared':'technician',scopeKey,'general',resolvedScopeTechId,'activo',plan.scheduledDate??null,plan.createdAt??null,'weekPlan _generalPlans'));
      const rawAssignedIds = Array.isArray(plan.assignedTechIds)
        ? [...new Set([...plan.assignedTechIds, ...(plan.assignedTechIds.length === 0 && !plan.explicitlyUnassigned && plan.assignedTechId ? [plan.assignedTechId] : [])].filter(Boolean))]
        : [...new Set([plan.assignedTechId].filter(Boolean))];
      const seenAssignedTechs = new Set();
      const stampAt = plan.assignedAt || plan.updatedAt || new Date().toISOString();
      for (const techId of rawAssignedIds) {
        const validTechId = await resolveValidTechnicianId(env, techId);
        if (validTechId && !seenAssignedTechs.has(validTechId)) {
          seenAssignedTechs.add(validTechId);
          assignmentStatements.push(env.DB.prepare('INSERT OR REPLACE INTO plan_assignments(id,plan_id,technician_id,assigned_at) VALUES(?,?,?,?)').bind(`pa-${planId}-${validTechId}`,planId,validTechId,stampAt));
        }
      }
      (Array.isArray(plan.stops)?plan.stops:[]).forEach((stop,i)=>stopRecords.push(planStopSqlRecord(planId,stop,i)));
    }
  }
  // Ejecutar DELETE FROM plans + INSERT plans + INSERT plan_assignments de forma atómica
  // dentro del mismo lote D1 para evitar ventanas donde una consulta concurrente vea
  // asignaciones vacías y desasigne técnicos del equipo.
  const coreStatements = [
    env.DB.prepare('DELETE FROM plans'),
    ...planStatements,
    ...assignmentStatements
  ];
  if (coreStatements.length <= 100) {
    await env.DB.batch(coreStatements);
  } else {
    await env.DB.batch([env.DB.prepare('DELETE FROM plans'), ...planStatements]);
    if (assignmentStatements.length) await batchChunks(env, assignmentStatements);
  }
  const stopStatements=[];
  const linkStatements=[];
  for (const item of stopRecords) {
    const s=item.stop||{};
    const equipmentId=equipmentIds.has(s.equipmentId)?s.equipmentId:null;
    const nodeId=nodeIds.has(s.nodeId)?s.nodeId:null;
    stopStatements.push(env.DB.prepare('INSERT OR REPLACE INTO plan_stops(id,plan_id,position,stop_type,equipment_id,node_id,name,lat,lng,notes,site_status,auto_assigned,created_at,raw_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(item.dbId,item.planId,item.position,text(s.type),equipmentId,nodeId,text(s.name),nullableNumber(s.lat),nullableNumber(s.lng),text(s.notes),s.siteStatus??null,s.autoAssigned===undefined?null:boolInt(s.autoAssigned),s.createdAt??null,JSON.stringify(s)));
    (Array.isArray(s.detailIds)?s.detailIds:[]).forEach((workOrderId,i)=>{
      if (workOrderIds.has(workOrderId)) linkStatements.push(env.DB.prepare('INSERT OR IGNORE INTO plan_stop_orders(plan_stop_id,work_order_id,position) VALUES(?,?,?)').bind(item.dbId,workOrderId,i));
    });
  }
  if (stopStatements.length) await batchChunks(env,stopStatements);
  if (linkStatements.length) await batchChunks(env,linkStatements);
}

export async function replaceWeekPlan(env,weekPlan,{touch=true}={}) {
  const previous=await loadWeekPlan(env);
  try {
    await replaceWeekPlanUnsafe(env,weekPlan);
  } catch (error) {
    // D1 no ofrece una transaccion interactiva entre varios lotes. Restauramos
    // el ultimo plan valido si algun lote posterior al DELETE llega a fallar.
    try { await replaceWeekPlanUnsafe(env,previous); }
    catch (restoreError) { console.error('No se pudo restaurar weekPlan',restoreError); }
    throw error;
  }
  return touch ? touchSync(env) : null;
}

export async function updatePlanStopSchedule(env,planId,stopId,scheduledDate,position=null) {
  const cleanPlanId=text(planId).trim();
  const cleanStopId=text(stopId).trim();
  const cleanDate=text(scheduledDate).trim();
  if(!cleanPlanId||!cleanStopId) throw new Error('Plan o parada invalida');
  if(cleanDate&&!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Fecha invalida');
  const rows=await all(env,'SELECT id,raw_json FROM plan_stops WHERE plan_id=? ORDER BY position',[cleanPlanId]);
  const row=rows.find(item=>String(parseJson(item.raw_json,{})?.id||'')===cleanStopId);
  if(!row) throw new Error('No se encontro la parada en el plan indicado');
  const stop=parseJson(row.raw_json,{})||{};
  stop.scheduledDate=cleanDate;
  stop.updatedAt=new Date().toISOString();
  if (position !== null && position !== undefined) {
    const requestedPosition=Number(position);
    if (!Number.isInteger(requestedPosition)) throw new Error('Posicion invalida');
    const ordered=rows.filter(item=>item.id!==row.id);
    ordered.splice(Math.max(0,Math.min(ordered.length,requestedPosition)),0,{...row,raw_json:JSON.stringify(stop)});
    await run(env,'UPDATE plan_stops SET position=position+1000000 WHERE plan_id=?',[cleanPlanId]);
    await batchChunks(env,ordered.map((item,index)=>env.DB.prepare('UPDATE plan_stops SET position=?,raw_json=? WHERE id=? AND plan_id=?').bind(index,item.id===row.id?JSON.stringify(stop):item.raw_json,item.id,cleanPlanId)));
  } else {
    await run(env,'UPDATE plan_stops SET raw_json=? WHERE id=? AND plan_id=?',[JSON.stringify(stop),row.id,cleanPlanId]);
  }
  return {time:await touchSync(env),stop};
}

export async function deletePlans(env, planIds) {
  const ids = [...new Set(
    (Array.isArray(planIds) ? planIds : [])
      .map(id => text(id).trim())
      .filter(Boolean)
  )];
  if (!ids.length) throw new Error('No se recibieron planes para eliminar');

  const placeholders = ids.map(() => '?').join(',');
  const existing = await all(env, `SELECT id FROM plans WHERE id IN (${placeholders})`, ids);
  const existingIds = existing.map(row => row.id);
  if (!existingIds.length) return {deletedIds:ids,time:await touchSync(env)};

  const marks = existingIds.map(() => '?').join(',');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM plan_stop_orders WHERE plan_stop_id IN (SELECT id FROM plan_stops WHERE plan_id IN (${marks}))`).bind(...existingIds),
    env.DB.prepare(`DELETE FROM plan_stops WHERE plan_id IN (${marks})`).bind(...existingIds),
    env.DB.prepare(`DELETE FROM plan_assignments WHERE plan_id IN (${marks})`).bind(...existingIds),
    env.DB.prepare(`DELETE FROM plans WHERE id IN (${marks})`).bind(...existingIds)
  ]);

  const remaining = await all(env, `SELECT id FROM plans WHERE id IN (${marks})`, existingIds);
  if (remaining.length) throw new Error('D1 no confirmó la eliminación de todos los planes');
  return {deletedIds:ids,time:await touchSync(env)};
}

export async function applyChanges(env,changes) {
  const touched=[];
  const priorityOrder = [...LIST_KEYS, 'weekPlan', 'prepChecked'];
  const sortedChanges = (Array.isArray(changes) ? [...changes] : []).sort((a, b) => {
    const idxA = priorityOrder.indexOf(text(a?.key).trim());
    const idxB = priorityOrder.indexOf(text(b?.key).trim());
    return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
  });
  for (const change of sortedChanges) {
    const key=text(change?.key).trim();
    if (LIST_KEYS.has(key)) {
      const records=Array.isArray(change.records)?change.records:(Array.isArray(change.value)?change.value:[]);
      if (records.length) { await upsertRecords(env,key,records,{touch:false}); touched.push(key); }
    } else if (key==='weekPlan' && change.value && typeof change.value==='object') {
      const current=await loadWeekPlan(env);
      const merged=mergeWeekPlan(current,change.value);
      await replaceWeekPlan(env,merged,{touch:false}); touched.push(key);
    } else if (key==='prepChecked') {
      const current=await getAppSetting(env,'prepChecked',{});
      await setAppSetting(env,'prepChecked',{...(current||{}),...(change.value||{})}); touched.push(key);
    }
  }
  const now=await touchSync(env);
  return {touched:[...new Set(touched)],time:now};
}

function recordTime(item) {
  const fields=['deletedAt','updatedAt','assignedAt','lastActionAt','completedAt','createdAt'];
  return fields.reduce((max,key)=>{ const t=Date.parse(item?.[key]||''); return Number.isFinite(t)?Math.max(max,t):max; },0);
}
function mergeRecords(remote,incoming) {
  const map=new Map((Array.isArray(remote)?remote:[]).filter(x=>x?.id).map(x=>[x.id,clone(x)]));
  for (const item of Array.isArray(incoming)?incoming:[]) {
    if (!item?.id) continue;
    const prev=map.get(item.id);
    if (!prev) map.set(item.id,clone(item));
    else map.set(item.id,recordTime(item)>=recordTime(prev)?{...prev,...clone(item)}:{...clone(item),...prev});
  }
  return [...map.values()];
}

// Para planificación el ORDEN del arreglo entrante es dato de negocio.
// Conservamos ese orden y solo mezclamos campos por id. Los registros remotos
// que no llegaron se anexan al final para no desaparecer cambios concurrentes.
function mergeRecordsKeepIncomingOrder(remote,incoming) {
  const r=Array.isArray(remote)?remote:[];
  const l=Array.isArray(incoming)?incoming:[];
  const remoteById=new Map(r.filter(x=>x?.id).map(x=>[x.id,x]));
  const incomingIds=new Set();
  const out=[];
  for (const item of l) {
    if (!item?.id) continue;
    incomingIds.add(item.id);
    const prev=remoteById.get(item.id);
    if (!prev) out.push(clone(item));
    else out.push(recordTime(item)>=recordTime(prev)?{...clone(prev),...clone(item)}:{...clone(item),...clone(prev)});
  }
  for (const item of r) {
    if (item?.id && !incomingIds.has(item.id)) out.push(clone(item));
  }
  return out;
}
function mergePlanObject(remote,local) {
  const out={...(remote||{}),...(local||{})};
  for (const key of new Set([...Object.keys(remote||{}),...Object.keys(local||{})])) {
    if (key==='_generalPlans') {
      const r=Array.isArray(remote?.[key])?remote[key]:[]; const l=Array.isArray(local?.[key])?local[key]:[];
      const plans=mergeRecordsKeepIncomingOrder(r,l);
      out[key]=plans.map(p=>{
        const rp=r.find(x=>x.id===p.id)||{};
        const lp=l.find(x=>x.id===p.id)||{};
        const mergedPlan={...p,stops:mergeRecordsKeepIncomingOrder(rp.stops,lp.stops)};
        if (lp && lp.id && recordTime(lp) >= recordTime(rp)) {
          if (Array.isArray(lp.assignedTechIds)) {
            const cleanIds = [...new Set(lp.assignedTechIds.filter(Boolean).map(String))];
            mergedPlan.assignedTechIds = cleanIds;
            mergedPlan.assignedTechId = cleanIds[0] || '';
            mergedPlan.explicitlyUnassigned = cleanIds.length === 0;
          }
        }
        return mergedPlan;
      });
    } else if (Array.isArray(remote?.[key])||Array.isArray(local?.[key])) out[key]=mergeRecordsKeepIncomingOrder(remote?.[key],local?.[key]);
  }
  return out;
}
function mergeWeekPlan(remote,local) {
  const out={};
  for (const key of new Set([...Object.keys(remote||{}),...Object.keys(local||{})])) out[key]=mergePlanObject(remote?.[key],local?.[key]);
  return out;
}

export async function saveFullState(env,state) {
  for (const key of LIST_KEYS) {
    const records=Array.isArray(state?.[key])?state[key]:[];
    if (records.length) await upsertRecords(env,key,records,{touch:false});
  }
  if (state?.weekPlan && typeof state.weekPlan==='object') {
    const current=await loadWeekPlan(env);
    await replaceWeekPlan(env,mergeWeekPlan(current,state.weekPlan),{touch:false});
  }
  if (state?.prepChecked && typeof state.prepChecked==='object') await setAppSetting(env,'prepChecked',state.prepChecked);
  return touchSync(env);
}

async function findLegacyEvidenceDataUrl(env,workOrderId,index=0) {
  const list=parseJson(await getLegacyAppDataValue(env,'workOrders'),[]);
  const order=Array.isArray(list)?list.find(item=>item?.id===workOrderId):null;
  const report=order?.technicianReport;
  const photos=[];
  if (Array.isArray(report?.evidencePhotos)) photos.push(...report.evidencePhotos.filter(Boolean));
  if (report?.evidencePhoto && !photos.includes(report.evidencePhoto)) photos.push(report.evidencePhoto);
  return photos[index]||'';
}

function decodeDataUrlImage(dataUrl) {
  const match = String(dataUrl || '').match(/^data:(image\/([a-z0-9.+-]+));base64,(.+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const rawExt = match[2].toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = rawExt === 'jpeg' ? 'jpg' : (rawExt || 'bin');
  const bytes = Uint8Array.from(atob(match[3]), ch => ch.charCodeAt(0));
  return { contentType, ext, bytes };
}

export async function getEvidenceAsset(env, evidenceId) {
  const row = await first(env, 'SELECT * FROM work_order_evidence WHERE id=?', [evidenceId]);
  if (!row) return null;
  if (row.storage_type === 'r2' && env.EVIDENCE_BUCKET && typeof env.EVIDENCE_BUCKET.get === 'function') {
    const obj = await env.EVIDENCE_BUCKET.get(row.storage_key);
    if (obj) {
      return {
        body: obj.body,
        contentType: obj.httpMetadata?.contentType || 'image/jpeg'
      };
    }
  }
  const dataUrl = await getEvidenceDataUrl(env, evidenceId);
  return dataUrl ? { dataUrl } : null;
}

export async function getEvidenceDataUrl(env,evidenceId) {
  const row=await first(env,'SELECT * FROM work_order_evidence WHERE id=?',[evidenceId]);
  if (!row) return '';
  if (row.storage_type==='inline_data_url') return row.storage_key||'';
  if (row.storage_type==='legacy_app_data') {
    return parseJson(await getLegacyAppDataValue(env,row.storage_key),{})?.dataUrl||'';
  }
  if (row.storage_type==='legacy_work_order_report') {
    const siblings=await all(env,'SELECT id FROM work_order_evidence WHERE work_order_id=? ORDER BY created_at,id',[row.work_order_id]);
    const index=Math.max(0,siblings.findIndex(x=>x.id===row.id));
    return findLegacyEvidenceDataUrl(env,row.work_order_id,index);
  }
  if (row.storage_type==='legacy_reference') {
    const key = text(row.storage_key).trim();
    if (/^data:image\//i.test(key)) return key;
    const refSlug = key.startsWith('/api/evidence/') ? decodeURIComponent(key.slice('/api/evidence/'.length).split(/[?#]/)[0]) : '';
    if (refSlug) {
      const byAppData = parseJson(await getLegacyAppDataValue(env, `evidence:${refSlug}`), {})?.dataUrl || '';
      if (byAppData) return byAppData;
    }
    return '';
  }
  return '';
}

export async function getMaterialPhotoDataUrl(env,photoId) {
  const row=await first(env,'SELECT storage_type,storage_key FROM material_photos WHERE id=?',[photoId]);
  if (!row || row.storage_type!=='inline_data_url') return '';
  return row.storage_key||'';
}

export async function recordWorkOrderReviewExit(env,workOrderId,actor={}) {
  const id=nullableText(workOrderId);
  if(!id)return {recorded:false,reason:'missing_id'};
  const row=await first(env,'SELECT id,status,review_opened_at,follow_ups_json FROM work_orders WHERE id=? AND deleted_at IS NULL',[id]);
  if(!row)return {recorded:false,reason:'not_found'};
  if(row.review_opened_at||['completada','no_realizado','revisado','en_revision'].includes(text(row.status)))return {recorded:false,reason:'decision_completed'};
  const followUps=Array.isArray(parseJson(row.follow_ups_json,[]))?parseJson(row.follow_ups_json,[]):[];
  const actorId=text(actor.id).trim();
  const now=new Date();
  const duplicate=followUps.slice().reverse().find(item=>item?.action==='review_exit_unconfirmed'&&text(item.byId).trim()===actorId&&now.getTime()-new Date(item.at||0).getTime()<60000);
  if(duplicate)return {recorded:true,deduplicated:true};
  followUps.push({id:generatedId('ofu'),action:'review_exit_unconfirmed',label:'Salió sin confirmar la revisión',note:'El administrador salió o recargó la página sin responder si atendería el detalle.',at:now.toISOString(),byId:actorId,byName:text(actor.name||actor.username||'Administrador')});
  await run(env,"UPDATE work_orders SET follow_ups_json=? WHERE id=? AND review_opened_at IS NULL AND COALESCE(status,'pendiente') NOT IN ('completada','no_realizado','revisado','en_revision')",[JSON.stringify(followUps.slice(-50)),id]);
  await touchSync(env);
  return {recorded:true};
}

export async function upsertWorkOrderReport(env,incomingWorkOrder) {
  if (!incomingWorkOrder?.id) throw new Error('Detalle tecnico invalido');
  const exists=await first(env,'SELECT id FROM work_orders WHERE id=?',[incomingWorkOrder.id]);
  const rec=clone(incomingWorkOrder);
  await checkWorkOrderOptimisticConflict(env, rec);
  delete rec._baseUpdatedAt;
  delete rec._forceOverwrite;
  if (!exists && !rec.title && !rec.desc && !rec.description && !rec.clientName) {
    throw new Error('No se encontro el detalle en D1');
  }
  if (!rec.title) rec.title = rec.desc || rec.description || rec.clientName || 'Detalle técnico';
  const report=rec.technicianReport&&typeof rec.technicianReport==='object'?rec.technicianReport:null;
  if (!report) { await upsertWorkOrder(env,rec); const time=await touchSync(env); return {record:rec,time}; }
  const photos=[];
  const seenPhoto = new Set();
  const pushPhoto = (p) => {
    if (p && typeof p === 'string' && !seenPhoto.has(p)) {
      seenPhoto.add(p);
      photos.push(p);
    }
  };
  if (Array.isArray(report.evidencePhotos)) report.evidencePhotos.forEach(pushPhoto);
  pushPhoto(report.evidencePhoto);
  const cleanReport={...report}; delete cleanReport.evidencePhoto; delete cleanReport.evidencePhotos;
  const completedUserId = await resolveValidUserId(env, report.completedBy);
  const reportRow=await first(env,'SELECT id FROM work_order_reports WHERE work_order_id=?',[rec.id]);
  const reportId=reportRow?.id||generatedId('wr');
  const existingEvidence = await all(env,'SELECT * FROM work_order_evidence WHERE work_order_id=?',[rec.id]);
  const existingEvidenceById = new Map(existingEvidence.map(item => [item.id, item]));
  // Extraer fotos inline de residentialInstallation a work_order_evidence para no inflar raw_json
  const storedDataUrlMap = new Map();
  const normalizeResPhoto = (val) => {
    if (!val || typeof val !== 'string') return val;
    if (/^\/api\/evidence\//.test(val)) {
      pushPhoto(val);
      return val;
    }
    if (/^data:image\//i.test(val)) {
      if (storedDataUrlMap.has(val)) return storedDataUrlMap.get(val);
      const evId = generatedId('we');
      const apiUrl = `/api/evidence/${encodeURIComponent(evId)}`;
      storedDataUrlMap.set(val, { evId, apiUrl });
      pushPhoto(val);
      return apiUrl;
    }
    return val;
  };
  if (cleanReport.residentialInstallation && typeof cleanReport.residentialInstallation === 'object') {
    const resCopy = { ...cleanReport.residentialInstallation };
    for (const key of ['passwordPhoto', 'contractPhoto', 'paymentProofPhoto', 'modemPhoto', 'serialPhoto']) {
      if (resCopy[key]) {
        const mapped = normalizeResPhoto(resCopy[key]);
        resCopy[key] = typeof mapped === 'object' ? mapped.apiUrl : mapped;
      }
    }
    if (Array.isArray(resCopy.contractPhotos)) {
      resCopy.contractPhotos = resCopy.contractPhotos.map(p => {
        const mapped = normalizeResPhoto(p);
        return typeof mapped === 'object' ? mapped.apiUrl : mapped;
      });
    }
    if (Array.isArray(resCopy.installationPhotos)) {
      resCopy.installationPhotos = resCopy.installationPhotos.map(p => {
        const mapped = normalizeResPhoto(p);
        return typeof mapped === 'object' ? mapped.apiUrl : mapped;
      });
    }
    cleanReport.residentialInstallation = resCopy;
  }
  await validateResidentialUniqueFields(env, { ...rec, technicianReport: cleanReport });
  rec.unresolvable = Boolean(computeWorkOrderUnresolvableFlag(rec));
  delete rec.technicianReport;
  await upsertWorkOrder(env,rec);
  await run(env, `INSERT INTO work_order_reports(id,work_order_id,result,solution,material_used,reason,completed_by,completed_by_name_legacy,completed_at,evidence_photo_legacy,raw_json) VALUES(?,?,?,?,?,?,?,?,?,NULL,?)
    ON CONFLICT(work_order_id) DO UPDATE SET result=excluded.result,solution=excluded.solution,material_used=excluded.material_used,reason=excluded.reason,completed_by=excluded.completed_by,completed_by_name_legacy=excluded.completed_by_name_legacy,completed_at=excluded.completed_at,evidence_photo_legacy=NULL,raw_json=excluded.raw_json`, [reportId,rec.id,text(report.result),text(report.solution),text(report.materialUsed),text(report.reason),completedUserId,text(report.completedByName),report.completedAt??null,JSON.stringify(cleanReport)]);
  await run(env,'DELETE FROM work_order_evidence WHERE work_order_id=?',[rec.id]);
  const stmts=[];
  for (let i=0;i<photos.length;i++) {
    const photo=photos[i];
    if (!photo) continue;
    if (/^\/api\/evidence\//.test(photo)) {
      const id=decodeURIComponent(photo.split('/api/evidence/')[1].split(/[?#]/)[0]);
      const old=existingEvidenceById.get(id) || null;
      if (old) {
        const validOldCreatedBy = await resolveValidUserId(env, old.created_by);
        stmts.push(env.DB.prepare('INSERT OR REPLACE INTO work_order_evidence(id,work_order_id,report_id,evidence_type,storage_type,storage_key,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(old.id,rec.id,reportId,'photo',old.storage_type,old.storage_key,validOldCreatedBy,old.created_at));
      }
    } else if (/^data:image\//i.test(photo)) {
      const mapped = storedDataUrlMap.get(photo);
      const evId = mapped ? mapped.evId : generatedId('we');
      let storageType = 'inline_data_url';
      let storageKey = photo;
      if (env.EVIDENCE_BUCKET && typeof env.EVIDENCE_BUCKET.put === 'function') {
        const decoded = decodeDataUrlImage(photo);
        if (decoded) {
          const objectKey = `evidence/${rec.id}/${evId}.${decoded.ext}`;
          await env.EVIDENCE_BUCKET.put(objectKey, decoded.bytes, { httpMetadata: { contentType: decoded.contentType } });
          storageType = 'r2';
          storageKey = objectKey;
        }
      }
      stmts.push(env.DB.prepare('INSERT INTO work_order_evidence(id,work_order_id,report_id,evidence_type,storage_type,storage_key,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(evId,rec.id,reportId,'photo',storageType,storageKey,completedUserId,report.completedAt||new Date().toISOString()));
    }
  }
  if (stmts.length) await batchChunks(env,stmts,20);
  const time=await touchSync(env);
  const stateOrder=(await loadWorkOrders(env,{users:await getUserMap(env),audit:null},{id:rec.id}))[0];
  return {record:stateOrder,time};
}

const ALLOWED_UI_FONT_SCALES = new Set(['sm', 'md', 'lg', 'xl']);

function sanitizeUiAccent(value) {
  const raw = text(value).trim();
  if (!raw) return '';
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : '';
}

function sanitizeUiFontScale(value) {
  const raw = text(value, 'md').trim().toLowerCase();
  return ALLOWED_UI_FONT_SCALES.has(raw) ? raw : 'md';
}

async function queryUserProfileRow(env, whereSql, bindVal) {
  try {
    return await first(
      env,
      `SELECT u.id,u.name,u.username,u.phone,u.email,u.color,u.ui_accent,u.ui_font_scale,u.notes,u.status,u.active,u.deleted_at,u.updated_at,u.password_legacy,u.password_hash,r.code AS role
       FROM users u JOIN roles r ON r.id=u.role_id WHERE ${whereSql} LIMIT 1`,
      [bindVal]
    );
  } catch (err) {
    // Fallback si la tabla aún no tiene columnas opcionales (email/ui_accent/ui_font_scale)
    return await first(
      env,
      `SELECT u.id,u.name,u.username,u.phone,u.color,u.notes,u.status,u.active,u.deleted_at,u.updated_at,u.password_legacy,u.password_hash,r.code AS role
       FROM users u JOIN roles r ON r.id=u.role_id WHERE ${whereSql} LIMIT 1`,
      [bindVal]
    );
  }
}

function formatSafeUserProfile(row, zones = []) {
  return {
    id: row.id,
    name: row.name || '',
    username: row.username || '',
    role: normalizeRole(row.role),
    status: row.status || 'activo',
    phone: row.phone || '',
    email: row.email || '',
    color: row.color || '',
    uiAccent: sanitizeUiAccent(row.ui_accent),
    uiFontScale: sanitizeUiFontScale(row.ui_font_scale),
    notes: row.notes || '',
    zones: Array.isArray(zones) ? zones : [],
    updatedAt: row.updated_at || ''
  };
}

export async function getUserProfile(env, userId) {
  const cleanId = text(userId).trim();
  if (!cleanId) return null;
  const row = await queryUserProfileRow(env, 'u.id=?', cleanId);
  if (!row || row.deleted_at || row.active === 0) return null;
  let zones = [];
  try {
    const zoneRows = await all(
      env,
      `SELECT z.code FROM user_zones uz JOIN zones z ON z.id=uz.zone_id WHERE uz.user_id=?`,
      [cleanId]
    );
    zones = (zoneRows || []).map(z => z.code).filter(Boolean);
  } catch (e) {}
  return formatSafeUserProfile(row, zones);
}

export async function updateUserProfile(env, userId, payload = {}) {
  const cleanId = text(userId).trim();
  if (!cleanId) {
    const err = new Error('Sesión de usuario inválida');
    err.status = 401;
    err.code = 'UNAUTHORIZED';
    err.syncType = 'AUTENTICACION';
    throw err;
  }
  await syncUserColumns(env);
  const current = await queryUserProfileRow(env, 'u.id=?', cleanId);
  if (!current || current.deleted_at || current.active === 0) {
    const err = new Error('Usuario no encontrado o inactivo');
    err.status = 404;
    err.code = 'USER_NOT_FOUND';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const nextName = Object.prototype.hasOwnProperty.call(payload, 'name')
    ? text(payload.name).trim()
    : text(current.name).trim();
  if (!nextName || nextName.length > 120) {
    const err = new Error('El nombre es obligatorio y debe tener máximo 120 caracteres.');
    err.status = 400;
    err.code = 'INVALID_NAME';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const nextUsername = Object.prototype.hasOwnProperty.call(payload, 'username')
    ? text(payload.username).trim().replace(/^@+/, '').trim()
    : text(current.username).trim();
  if (!nextUsername || nextUsername.length < 2 || nextUsername.length > 60 || /\s/.test(nextUsername)) {
    const err = new Error('El nombre de usuario debe tener entre 2 y 60 caracteres sin espacios.');
    err.status = 400;
    err.code = 'INVALID_USERNAME';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  if (nextUsername.toLowerCase() !== text(current.username).trim().toLowerCase()) {
    const collision = await first(
      env,
      'SELECT id, name, deleted_at FROM users WHERE lower(username) = lower(?) AND id <> ?',
      [nextUsername, cleanId]
    );
    if (collision) {
      if (collision.deleted_at) {
        await run(env, "UPDATE users SET username = username || '__deleted_' || id WHERE id = ?", [collision.id]);
      } else {
        const err = new Error(`El nombre de usuario "${nextUsername}" ya está en uso. Por favor elige otro.`);
        err.status = 400;
        err.code = 'USERNAME_ALREADY_EXISTS';
        err.syncType = 'DATOS_INVALIDOS';
        throw err;
      }
    }
  }

  const nextPhone = Object.prototype.hasOwnProperty.call(payload, 'phone')
    ? text(payload.phone).trim().slice(0, 40)
    : text(current.phone).trim();

  const nextEmail = Object.prototype.hasOwnProperty.call(payload, 'email')
    ? text(payload.email).trim().slice(0, 120)
    : text(current.email).trim();
  if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    const err = new Error('El correo electrónico no tiene un formato válido.');
    err.status = 400;
    err.code = 'INVALID_EMAIL';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const nextUiAccent = Object.prototype.hasOwnProperty.call(payload, 'uiAccent')
    ? sanitizeUiAccent(payload.uiAccent)
    : sanitizeUiAccent(current.ui_accent);
  if (Object.prototype.hasOwnProperty.call(payload, 'uiAccent') && text(payload.uiAccent).trim() && !nextUiAccent) {
    const err = new Error('El color principal debe ser un código hexadecimal válido (ejemplo: #0b6ef3).');
    err.status = 400;
    err.code = 'INVALID_ACCENT_COLOR';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const nextUiFontScale = Object.prototype.hasOwnProperty.call(payload, 'uiFontScale')
    ? sanitizeUiFontScale(payload.uiFontScale)
    : sanitizeUiFontScale(current.ui_font_scale);

  const now = new Date().toISOString();
  await withSchemaAutoHeal(env, /no (?:column named|such column)/i, e => syncUserColumns(e, { force: true }), () => run(
    env,
    `UPDATE users SET name=?, username=?, phone=?, email=?, ui_accent=?, ui_font_scale=?, updated_at=?, updated_by=? WHERE id=?`,
    [nextName, nextUsername, nextPhone, nextEmail || null, nextUiAccent || null, nextUiFontScale, now, cleanId, cleanId]
  ));

  try {
    await run(
      env,
      `UPDATE technicians SET name=?, phone=?, username_legacy=? WHERE user_id=?`,
      [nextName, nextPhone, nextUsername, cleanId]
    );
  } catch (e) {}

  try {
    await upsertAudit(env, {
      id: generatedId('au'),
      action: 'actualizó su perfil',
      at: now,
      byId: cleanId,
      byName: nextName,
      byUsername: nextUsername,
      byRole: normalizeRole(current.role),
      targetId: cleanId,
      targetName: nextName,
      targetType: 'usuario'
    });
  } catch (e) {}

  const time = await touchSync(env);
  const profile = await getUserProfile(env, cleanId);
  return { profile, time };
}

export async function updateUserPassword(env, userId, currentPassword, newPassword) {
  const cleanId = text(userId).trim();
  if (!cleanId) {
    const err = new Error('Sesión de usuario inválida');
    err.status = 401;
    err.code = 'UNAUTHORIZED';
    err.syncType = 'AUTENTICACION';
    throw err;
  }
  const suppliedCurrent = text(currentPassword).trim();
  const suppliedNew = text(newPassword).trim();

  if (!suppliedCurrent) {
    const err = new Error('Ingresa tu contraseña actual.');
    err.status = 400;
    err.code = 'MISSING_CURRENT_PASSWORD';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }
  if (!suppliedNew || suppliedNew.length < 6 || suppliedNew.length > 128) {
    const err = new Error('La nueva contraseña debe tener entre 6 y 128 caracteres.');
    err.status = 400;
    err.code = 'WEAK_PASSWORD';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const row = await first(
    env,
    `SELECT u.id,u.name,u.username,u.password_legacy,u.password_hash,u.status,u.active,u.deleted_at,r.code AS role
     FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? LIMIT 1`,
    [cleanId]
  );
  if (!row || row.deleted_at || row.active === 0) {
    const err = new Error('Usuario no encontrado o inactivo');
    err.status = 404;
    err.code = 'USER_NOT_FOUND';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  let valid = row.password_hash ? await verifyPassword(suppliedCurrent, row.password_hash) : false;
  if (!row.password_hash && text(row.password_legacy).trim() === suppliedCurrent) {
    valid = true;
  }
  if (!valid) {
    const err = new Error('La contraseña actual es incorrecta.');
    err.status = 400;
    err.code = 'INVALID_CURRENT_PASSWORD';
    err.syncType = 'DATOS_INVALIDOS';
    throw err;
  }

  const now = new Date().toISOString();
  const nextHash = await hashPassword(suppliedNew);
  await run(
    env,
    'UPDATE users SET password_hash=?, password_legacy=NULL, updated_at=?, updated_by=? WHERE id=?',
    [nextHash, now, cleanId, cleanId]
  );

  try {
    await upsertAudit(env, {
      id: generatedId('au'),
      action: 'cambió su contraseña',
      at: now,
      byId: cleanId,
      byName: row.name || row.username,
      byUsername: row.username || '',
      byRole: normalizeRole(row.role),
      targetId: cleanId,
      targetName: row.name || row.username,
      targetType: 'usuario'
    });
  } catch (e) {}

  const time = await touchSync(env);
  return { ok: true, time };
}

export async function findLoginUser(env,username,password) {
  const row=await queryUserProfileRow(env, 'lower(u.username)=lower(?)', username);
  if (!row || row.deleted_at || row.active===0 || text(row.status,'activo').toLowerCase()==='inactivo') return null;
  const supplied = text(password).trim();
  let valid = row.password_hash ? await verifyPassword(supplied,row.password_hash) : false;
  if (!row.password_hash && text(row.password_legacy).trim()===supplied) {
    valid = true;
    await run(env,'UPDATE users SET password_hash=?,password_legacy=NULL,updated_at=? WHERE id=?',[await hashPassword(supplied),new Date().toISOString(),row.id]);
  }
  if (!valid) return null;
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: normalizeRole(row.role),
    status: row.status || 'activo',
    phone: row.phone || '',
    email: row.email || '',
    color: row.color || '',
    uiAccent: sanitizeUiAccent(row.ui_accent),
    uiFontScale: sanitizeUiFontScale(row.ui_font_scale)
  };
}

export async function getUserNotifications(env, userId) {
  const uid = nullableText(userId);
  if (!uid) return [];
  const rows = await withSchemaAutoHeal(env, /no such table:\s*user_notifications/i, ensureUserNotificationsTable, () => all(
    env,
    `SELECT id, order_id, title, message, notif_type, read_at, created_at
     FROM user_notifications
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 100`,
    [uid]
  ));
  return rows.map(row => ({
    id: row.id,
    orderId: row.order_id || '',
    title: row.title || '',
    message: row.message || '',
    type: row.notif_type || 'info',
    read: Boolean(row.read_at),
    readAt: row.read_at || '',
    createdAt: row.created_at
  }));
}

export async function saveUserNotifications(env, userId, incoming) {
  const uid = nullableText(userId);
  if (!uid) return [];
  const items = Array.isArray(incoming) ? incoming.slice(0, 30) : (incoming && typeof incoming === 'object' ? [incoming] : []);
  if (!items.length) return getUserNotifications(env, uid);
  await withSchemaAutoHeal(env, /no such table:\s*user_notifications/i, ensureUserNotificationsTable, async () => {
    const stmts = [];
    for (const item of items) {
      const id = nullableText(item?.id) || generatedId('ntf');
      const createdAt = text(item?.createdAt) || new Date().toISOString();
      const readAt = item?.read ? (text(item?.readAt) || createdAt) : (nullableText(item?.readAt));
      stmts.push(
        env.DB.prepare(
          `INSERT INTO user_notifications(id, user_id, order_id, title, message, notif_type, read_at, created_at)
           VALUES(?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET
             read_at = COALESCE(user_notifications.read_at, excluded.read_at),
             title = COALESCE(NULLIF(excluded.title, ''), user_notifications.title),
             message = COALESCE(NULLIF(excluded.message, ''), user_notifications.message)`
        ).bind(
          id,
          uid,
          nullableText(item?.orderId),
          text(item?.title).slice(0, 180),
          text(item?.message).slice(0, 500),
          text(item?.type, 'info').slice(0, 60),
          readAt,
          createdAt
        )
      );
    }
    if (stmts.length) await batchChunks(env, stmts, 25);
  });
  await run(
    env,
    `DELETE FROM user_notifications
     WHERE user_id = ? AND id NOT IN (
       SELECT id FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 120
     )`,
    [uid, uid]
  ).catch(() => {});
  return getUserNotifications(env, uid);
}

export async function markUserNotificationsRead(env, userId, { ids = [], orderId = '', all: markAll = false } = {}) {
  const uid = nullableText(userId);
  if (!uid) return { ok: true };
  const now = new Date().toISOString();
  return withSchemaAutoHeal(env, /no such table:\s*user_notifications/i, ensureUserNotificationsTable, async () => {
    if (markAll) {
      await run(env, 'UPDATE user_notifications SET read_at = COALESCE(read_at, ?) WHERE user_id = ? AND read_at IS NULL', [now, uid]);
      return { ok: true, time: now };
    }
    const cleanOrderId = nullableText(orderId);
    if (cleanOrderId) {
      await run(env, 'UPDATE user_notifications SET read_at = COALESCE(read_at, ?) WHERE user_id = ? AND order_id = ? AND read_at IS NULL', [now, uid, cleanOrderId]);
    }
    const cleanIds = Array.isArray(ids) ? ids.map(v => nullableText(v)).filter(Boolean) : [];
    if (cleanIds.length) {
      for (const chunk of chunkValues(cleanIds)) {
        const ph = chunk.map(() => '?').join(',');
        await run(env, `UPDATE user_notifications SET read_at = COALESCE(read_at, ?) WHERE user_id = ? AND id IN (${ph}) AND read_at IS NULL`, [now, uid, ...chunk]);
      }
    }
    return { ok: true, time: now };
  });
}

export async function isSessionUserActive(env, userId) {
  const uid = nullableText(userId);
  if (!uid || !env?.DB) return false;
  try {
    const row = await first(env, 'SELECT active, status, deleted_at FROM users WHERE id = ?', [uid]);
    if (!row || row.deleted_at) return false;
    if (Number(row.active) === 0) return false;
    if (String(row.status || 'activo').trim().toLowerCase() === 'inactivo') return false;
    return true;
  } catch (_) {
    return true;
  }
}

export async function createPasswordResetRequest(env, username, note = '') {
  const cleanUser = text(username).trim().replace(/^@+/, '').toLowerCase();
  if (!cleanUser) {
    const err = new Error('Debes indicar tu nombre de usuario.');
    err.status = 400;
    err.type = 'DATOS_INVALIDOS';
    throw err;
  }
  const target = await first(
    env,
    'SELECT u.id, u.name, u.username, r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE lower(u.username)=? AND u.deleted_at IS NULL',
    [cleanUser]
  );
  if (!target) return { ok: true, delivered: false };
  const now = new Date().toISOString();
  const cleanNote = text(note).slice(0, 220);
  const admins = await all(
    env,
    "SELECT u.id FROM users u JOIN roles r ON r.id=u.role_id WHERE u.deleted_at IS NULL AND COALESCE(u.active,1)=1 AND lower(COALESCE(u.status,'activo'))='activo' AND r.code IN ('administrador','admin')"
  );
  for (const adm of admins) {
    await saveUserNotifications(env, adm.id, [{
      id: `pwreset-${target.id}-${Date.now().toString(36)}`,
      title: `Restablecer contraseña: @${target.username}`,
      message: `${target.name || target.username} (${target.role_code}) solicitó apoyo para restablecer su contraseña.${cleanNote ? ` Nota: ${cleanNote}` : ''} Ve a Usuarios para asignarle una nueva.`,
      type: 'password_reset',
      read: false,
      createdAt: now
    }]).catch(() => {});
  }
  await upsertAudit(env, {
    id: `au-pwr-${generatedId('r')}`,
    action: 'solicitó restablecimiento de contraseña',
    at: now,
    byId: target.id,
    byName: target.name || target.username,
    byUsername: target.username,
    byRole: target.role_code,
    targetId: target.id,
    targetName: target.name || target.username,
    targetType: 'usuario'
  }).catch(() => {});
  return { ok: true, delivered: true };
}

export async function listTrashItems(env) {
  const [eqRows, nodeRows, woRows, userRows, matRows] = await Promise.all([
    all(env, "SELECT id, name, type, deleted_at FROM equipment WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 80").catch(() => []),
    all(env, "SELECT id, node_code, town, deleted_at FROM nodes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 80").catch(() => []),
    all(env, "SELECT id, title, client_name, category, detail_kind, deleted_at FROM work_orders WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 120").catch(() => []),
    all(env, "SELECT id, name, username, legacy_role, deleted_at FROM users WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 80").catch(() => []),
    all(env, "SELECT id, name, unit, deleted_at FROM materials WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 80").catch(() => [])
  ]);
  const items = [];
  eqRows.forEach(r => items.push({ listKey: 'equipment', kindLabel: 'Antena', id: r.id, title: r.name || r.id, subtitle: r.type || 'Antena', deletedAt: r.deleted_at }));
  nodeRows.forEach(r => items.push({ listKey: 'nodes', kindLabel: 'Pueblo', id: r.id, title: [r.node_code, r.town].filter(Boolean).join(' · ') || r.id, subtitle: 'Pueblo / Nodo', deletedAt: r.deleted_at }));
  woRows.forEach(r => items.push({
    listKey: 'workOrders',
    kindLabel: r.detail_kind === 'network' ? 'Detalle de red' : (r.detail_kind === 'residential' ? 'Residencial' : 'Detalle físico'),
    id: r.id,
    title: r.client_name || r.title || r.id,
    subtitle: `${workOrderFolio(r)} · ${r.title || r.category || ''}`.trim(),
    deletedAt: r.deleted_at
  }));
  userRows.forEach(r => items.push({ listKey: 'users', kindLabel: 'Usuario', id: r.id, title: r.name || r.username || r.id, subtitle: `@${String(r.username || '').replace(/^@+/, '')} · ${r.legacy_role || ''}`, deletedAt: r.deleted_at }));
  matRows.forEach(r => items.push({ listKey: 'materials', kindLabel: 'Material', id: r.id, title: r.name || r.id, subtitle: r.unit || 'Inventario', deletedAt: r.deleted_at }));
  return items.sort((a, b) => String(b.deletedAt || '').localeCompare(String(a.deletedAt || '')));
}

export async function restoreTrashItem(env, listKey, id, actor = null) {
  const tableMap = { equipment: 'equipment', nodes: 'nodes', workOrders: 'work_orders', users: 'users', materials: 'materials' };
  const table = tableMap[String(listKey || '').trim()];
  const cleanId = nullableText(id);
  if (!table || !cleanId) {
    const err = new Error('Registro inválido para restaurar.');
    err.status = 400;
    throw err;
  }
  if (table === 'users') {
    const userRow = await first(env, 'SELECT id, name, username FROM users WHERE id = ?', [cleanId]);
    if (!userRow) throw new Error('Usuario no encontrado en papelera.');
    const conflict = await first(env, 'SELECT id FROM users WHERE lower(username)=lower(?) AND id<>? AND deleted_at IS NULL', [userRow.username, cleanId]);
    if (conflict) {
      const err = new Error(`Ya existe un usuario activo con el nombre @${userRow.username}.`);
      err.status = 400;
      err.type = 'DATOS_INVALIDOS';
      throw err;
    }
    await run(env, "UPDATE users SET deleted_at=NULL, active=1, status='activo', updated_at=? WHERE id=?", [new Date().toISOString(), cleanId]);
    await run(env, 'UPDATE technicians SET deleted_at=NULL WHERE user_id=?', [cleanId]).catch(() => {});
  } else if (table === 'equipment') {
    await run(env, 'UPDATE equipment SET deleted_at=NULL, purged_at=NULL, updated_at=? WHERE id=?', [new Date().toISOString(), cleanId]);
  } else if (table === 'work_orders') {
    await run(env, 'UPDATE work_orders SET deleted_at=NULL, deleted_by=NULL, updated_at=? WHERE id=?', [new Date().toISOString(), cleanId]);
  } else {
    await run(env, `UPDATE ${table} SET deleted_at=NULL WHERE id=?`, [cleanId]);
  }
  const now = await touchSync(env);
  await upsertAudit(env, {
    id: `au-rest-${generatedId('r')}`,
    action: 'restauró desde papelera',
    at: now,
    byId: actor?.id || '',
    byName: actor?.name || actor?.username || 'Administrador',
    byUsername: actor?.username || '',
    byRole: actor?.role || 'administrador',
    targetId: cleanId,
    targetName: cleanId,
    targetType: listKey
  }).catch(() => {});
  return { ok: true, time: now, listKey, id: cleanId };
}

export async function checkPersistentRateLimit(env, rateKey, windowMs = 5 * 60 * 1000, maxAttempts = 15, now = Date.now()) {
  if (!env?.DB || !rateKey) return null;
  try {
    const row = await withSchemaAutoHeal(env, /no such table:\s*login_rate_limits/i, ensureLoginRateLimitsTable, () =>
      first(env, 'SELECT attempts, window_start FROM login_rate_limits WHERE rate_key = ? LIMIT 1', [rateKey])
    );
    if (!row) return { limited: false, retryAfter: 0 };
    const start = Number(row.window_start) || 0;
    const attempts = Number(row.attempts) || 0;
    if (now - start >= windowMs) {
      await run(env, 'DELETE FROM login_rate_limits WHERE rate_key = ?', [rateKey]).catch(() => {});
      return { limited: false, retryAfter: 0 };
    }
    if (attempts >= maxAttempts) {
      return { limited: true, retryAfter: Math.max(1, Math.ceil((windowMs - (now - start)) / 1000)) };
    }
    return { limited: false, retryAfter: 0 };
  } catch (_) {
    return null;
  }
}

export async function recordPersistentRateLimitAttempt(env, rateKey, windowMs = 5 * 60 * 1000, now = Date.now()) {
  if (!env?.DB || !rateKey) return false;
  try {
    const nowIso = new Date(now).toISOString();
    await withSchemaAutoHeal(env, /no such table:\s*login_rate_limits/i, ensureLoginRateLimitsTable, async () => {
      const row = await first(env, 'SELECT attempts, window_start FROM login_rate_limits WHERE rate_key = ? LIMIT 1', [rateKey]);
      const start = Number(row?.window_start) || 0;
      if (!row || now - start >= windowMs) {
        await run(
          env,
          `INSERT INTO login_rate_limits(rate_key, attempts, window_start, updated_at) VALUES(?,1,?,?)
           ON CONFLICT(rate_key) DO UPDATE SET attempts=1, window_start=excluded.window_start, updated_at=excluded.updated_at`,
          [rateKey, now, nowIso]
        );
      } else {
        await run(
          env,
          'UPDATE login_rate_limits SET attempts = attempts + 1, updated_at = ? WHERE rate_key = ?',
          [nowIso, rateKey]
        );
      }
    });
    return true;
  } catch (_) {
    return false;
  }
}

export async function clearPersistentRateLimit(env, rateKey) {
  if (!env?.DB || !rateKey) return;
  await run(env, 'DELETE FROM login_rate_limits WHERE rate_key = ?', [rateKey]).catch(() => {});
}

export async function savePushSubscription(env, userId, subscription, userAgent = '') {
  const uid = nullableText(userId);
  const endpoint = text(subscription?.endpoint).trim();
  const p256dh = text(subscription?.keys?.p256dh || subscription?.p256dh).trim();
  const auth = text(subscription?.keys?.auth || subscription?.auth).trim();
  if (!uid || !endpoint || !p256dh || !auth) {
    const err = new Error('Suscripción push incompleta.');
    err.status = 400;
    err.type = 'DATOS_INVALIDOS';
    throw err;
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(endpoint);
  } catch {
    parsedUrl = null;
  }
  if (!parsedUrl || parsedUrl.protocol !== 'https:') {
    const err = new Error('Endpoint push inválido (se requiere HTTPS).');
    err.status = 400;
    err.type = 'DATOS_INVALIDOS';
    throw err;
  }
  const now = new Date().toISOString();
  const subId = generatedId('psub');
  await withSchemaAutoHeal(env, /no such table:\s*push_subscriptions/i, ensurePushSubscriptionsTable, () => run(
    env,
    `INSERT INTO push_subscriptions(id, user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at)
     VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id=excluded.user_id,
       p256dh=excluded.p256dh,
       auth=excluded.auth,
       user_agent=excluded.user_agent,
       updated_at=excluded.updated_at`,
    [subId, uid, endpoint, p256dh, auth, text(userAgent).slice(0, 240), now, now]
  ));
  return { ok: true, endpoint, userId: uid };
}

export async function deletePushSubscription(env, userId, endpoint) {
  const uid = nullableText(userId);
  const ep = text(endpoint).trim();
  if (!uid || !ep) return { ok: true, deleted: 0 };
  await withSchemaAutoHeal(env, /no such table:\s*push_subscriptions/i, ensurePushSubscriptionsTable, () =>
    run(env, 'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [uid, ep])
  );
  return { ok: true, endpoint: ep };
}

export async function getUserPushSubscriptions(env, userId) {
  const uid = nullableText(userId);
  if (!uid || !env?.DB) return [];
  return withSchemaAutoHeal(env, /no such table:\s*push_subscriptions/i, ensurePushSubscriptionsTable, () =>
    all(env, 'SELECT id, user_id, endpoint, p256dh, auth, created_at, updated_at FROM push_subscriptions WHERE user_id = ?', [uid])
  ).catch(() => []);
}

export async function dispatchWebPushForUser(env, userId, payload = {}, sender = null) {
  const publicKey = text(env?.VAPID_PUBLIC_KEY).trim();
  const privateKey = text(env?.VAPID_PRIVATE_KEY).trim();
  if (!publicKey || !privateKey) return { ok: true, sent: 0, skipped: 'vapid_not_configured' };
  const subs = await getUserPushSubscriptions(env, userId);
  if (!subs.length) return { ok: true, sent: 0 };
  let sendFn = typeof sender === 'function' ? sender : null;
  if (!sendFn) {
    const mod = await import('./web-push-crypto.js');
    sendFn = mod.sendEncryptedWebPush;
  }
  const subject = text(env?.VAPID_SUBJECT || 'mailto:soporte@wifimex.local').trim();
  let sent = 0;
  for (const sub of subs) {
    try {
      const result = await sendFn(sub, payload, { publicKey, privateKey, subject });
      if (result.ok) sent += 1;
      if (result.gone) {
        await run(env, 'DELETE FROM push_subscriptions WHERE id = ?', [sub.id]).catch(() => {});
      }
    } catch (_) {
      // No interrumpir otras entregas si un endpoint falla
    }
  }
  return { ok: true, sent };
}

export async function exportDatabaseBackup(env) {
  const usersMap = await getUserMap(env);
  const ctx = { users: usersMap, audit: new Map() };
  const [equipment, nodes, routes, workOrders, materials, materialMovements, rawUsers, technicians, deletionRequests, auditLog, weekPlan, prepChecked, syncMeta] = await Promise.all([
    loadEquipment(env, ctx),
    loadNodes(env, ctx),
    loadRoutes(env),
    loadWorkOrders(env, ctx, { windowed: '1', limit: '5000', dashboardLite: '1' }),
    loadMaterials(env),
    loadAllMaterialMovements(env),
    loadUsers(env),
    loadTechnicians(env),
    loadDeletionRequests(env),
    loadAudit(env, { limit: '100', offset: '0' }),
    loadWeekPlan(env),
    getAppSetting(env, 'prepChecked', {}),
    getSyncMeta(env)
  ]);
  const users = (Array.isArray(rawUsers) ? rawUsers : []).map(u => {
    const clean = { ...u };
    delete clean.password;
    delete clean.passwordHash;
    delete clean.passwordLegacy;
    delete clean.password_hash;
    delete clean.password_legacy;
    return clean;
  });
  return {
    schemaVersion: 'v4',
    exportedAt: new Date().toISOString(),
    counts: {
      equipment: equipment.length,
      nodes: nodes.length,
      routes: routes.length,
      workOrders: workOrders.length,
      materials: materials.length,
      materialMovements: materialMovements.length,
      users: users.length,
      technicians: technicians.length
    },
    data: {
      equipment,
      nodes,
      routes,
      workOrders,
      materials,
      materialMovements,
      users,
      technicians,
      deletionRequests,
      auditLog,
      weekPlan,
      prepChecked,
      syncMeta
    }
  };
}

export async function migrateEvidenceToR2Batch(env, { limit = 50 } = {}) {
  if (!env?.EVIDENCE_BUCKET || typeof env.EVIDENCE_BUCKET.put !== 'function') {
    const err = new Error('El bucket R2 EVIDENCE_BUCKET no está configurado en el Worker. Crea el bucket en Cloudflare y habilita r2_buckets en wrangler.jsonc.');
    err.status = 400;
    err.type = 'CONFIGURACION';
    err.code = 'R2_BUCKET_NOT_CONFIGURED';
    throw err;
  }
  const maxBatch = Math.max(1, Math.min(200, Number(limit) || 50));
  const rows = await all(
    env,
    "SELECT id, work_order_id, storage_key FROM work_order_evidence WHERE storage_type = 'inline_data_url' ORDER BY created_at ASC LIMIT ?",
    [maxBatch]
  );
  let migrated = 0;
  for (const row of rows) {
    const decoded = decodeDataUrlImage(row.storage_key);
    if (!decoded) continue;
    const objectKey = `evidence/${row.work_order_id}/${row.id}.${decoded.ext}`;
    await env.EVIDENCE_BUCKET.put(objectKey, decoded.bytes, { httpMetadata: { contentType: decoded.contentType } });
    await run(env, "UPDATE work_order_evidence SET storage_type = 'r2', storage_key = ? WHERE id = ?", [objectKey, row.id]);
    migrated += 1;
  }
  const remRow = await first(env, "SELECT COUNT(*) AS c FROM work_order_evidence WHERE storage_type = 'inline_data_url'");
  return { ok: true, migrated, remainingInline: Number(remRow?.c) || 0 };
}

export { LIST_KEYS };
