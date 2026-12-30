const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
const apiSrc = fs.readFileSync(path.join(root, 'public/assets/js/api.js'), 'utf8');
const planPlansSrc = fs.readFileSync(path.join(root, 'public/assets/js/planificar-plans.js'), 'utf8');
const planSrc = fs.readFileSync(path.join(root, 'public/assets/js/planificar.js'), 'utf8');
const swSrc = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
const dashboardSrc = fs.readFileSync(path.join(root, 'public/assets/js/dashboard.js'), 'utf8');
const ordenesSrc = fs.readFileSync(path.join(root, 'public/assets/js/ordenes.js'), 'utf8');
const presetSrc = fs.readFileSync(path.join(root, 'public/assets/js/preset-routes.js'), 'utf8');

function extractFn(source, name) {
  const asyncMarker = `async function ${name}(`;
  const syncMarker = `function ${name}(`;
  const start = source.indexOf(asyncMarker) >= 0 ? source.indexOf(asyncMarker) : source.indexOf(syncMarker);
  if (start < 0) throw new Error(`No encontrada ${name}`);
  const sig = source.indexOf(')', start);
  const brace = source.indexOf('{', sig);
  let depth = 0;
  for (let i = brace; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') depth--;
    if (depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Desbalanceada ${name}`);
}

function createD1Adapter(sqlite) {
  return {
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) { bound = args; return stmt; },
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
        }
      };
      return stmt;
    },
    async batch(stmts) {
      const res = [];
      for (const s of stmts) res.push(await s.run());
      return res;
    }
  };
}

(async () => {
  // 1. Backend SQLite D1 verification: non-real categories excluded from map/nodes/equipment/stats, delivered in planning
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(root, 'schema-relational-v3.sql'), 'utf8'));
  db.exec(`
    INSERT INTO roles (id, code, name) VALUES (1, 'admin', 'Administrador'), (2, 'tecnico', 'Técnico');
    INSERT INTO zones (id, code, name) VALUES (1, 'HEROES', 'HEROES');
    INSERT INTO users (id, name, username, role_id, status, active) VALUES ('u-tech', 'Tech Uno', 'tech1', 2, 'activo', 1);
    INSERT INTO technicians (id, user_id, name, status) VALUES ('t-1', 'u-tech', 'Tech Uno', 'activo');
    INSERT INTO equipment (id, name, ip, lat, lng, zone_id) VALUES ('eq-1', 'TORRE PRUEBA', '10.0.0.1', 17.5, -99.5, 1);
    INSERT INTO nodes (id, node_code, town, zone_id, lat, lng) VALUES ('nd-1', 'R99', 'PUEBLO TEST', 1, 17.52, -99.48);
    INSERT INTO materials (id, name, unit, status, stock) VALUES ('mat-1', 'Cable UTP', 'm', 'activo', 100);
    INSERT INTO routes (id, name) VALUES ('rt-1', 'Ruta Centro');
    INSERT INTO plans (id, name, scope_type, scope_key, day_key, technician_id, status) VALUES ('pl-1', 'Plan Tech 1', 'general', '__shared__', 'general', 't-1', 'activo');
    INSERT INTO plan_assignments (id, plan_id, technician_id) VALUES ('pa-1', 'pl-1', 't-1');
    INSERT INTO plan_stops (id, plan_id, position, stop_type, node_id, name, lat, lng, site_status) VALUES ('st-1', 'pl-1', 0, 'node', 'nd-1', 'R99 · PUEBLO TEST', 17.52, -99.48, 'pendiente');
    INSERT INTO work_orders (id, title, category, detail_kind, node_id, equipment_id, zone_id, priority, status, created_at) VALUES
      ('wo-reub', 'Reubicar antena cliente', 'reubicacion_antena', 'physical', 'nd-1', 'eq-1', 1, 'alta', 'pendiente', '2026-12-29T10:00:00Z'),
      ('wo-res',  'Resurtir CPE en sitio',  'resurtir_antena',    'physical', 'nd-1', 'eq-1', 1, 'muy_alta', 'pendiente', '2026-12-29T10:01:00Z'),
      ('wo-resp', 'Respaldo energético',    'solicitud_respaldo', 'physical', 'nd-1', 'eq-1', 1, 'alta', 'pendiente', '2026-12-29T10:02:00Z'),
      ('wo-otro', 'Visita informativa',     'otro',               'physical', 'nd-1', 'eq-1', 1, 'muy_alta', 'pendiente', '2026-12-29T10:03:00Z'),
      ('wo-prop', 'Enlace así a propósito', 'antena_inalambrica_proposito', 'physical', 'nd-1', 'eq-1', 1, 'muy_alta', 'pendiente', '2026-12-29T10:04:00Z');
  `);

  const store = await import(pathToFileURL(path.join(root, 'relational-store.js')).href);
  const env = { DB: createD1Adapter(db), SKIP_RUNTIME_DDL: '1' };

  const opsStats = await store.loadStatePart(env, 'operations', { windowed: '1', detailKind: 'physical', limit: '20', offset: '0' });
  assert.equal(opsStats.stats.total, 0, 'Backend operations physical stats must exclude reubicacion/resurtir/respaldo/otro/proposito');
  assert.equal(opsStats.stats.pending, 0);
  assert.equal(opsStats.stats.critical, 0);

  const nodePart = await store.loadStatePart(env, 'nodes', { paged: '1', limit: '20', offset: '0' });
  assert.equal(nodePart.stats.critical, 0, 'Node stats must not be critical due to non-detail categories');
  assert.equal(nodePart.stats.warning, 0);
  assert.equal(nodePart.stats.clear, 1);

  const planningPart = await store.loadStatePart(env, 'planning', { includeMapCatalog: '1', viewerId: 'u-tech' });
  assert.equal(planningPart.nodes[0].mapDetailTotal, 0, 'Node mapDetailTotal must be 0');
  assert.equal(planningPart.nodes[0].mapVeryHigh, 0, 'Node mapVeryHigh must be 0');
  assert.equal(planningPart.nodes[0].mapUnattendedCount, 0, 'Node mapUnattendedCount must be 0');
  assert.equal(planningPart.workOrders.length, 5, 'Technician planning payload MUST still receive all 5 details to resolve');
  assert.equal(planningPart.materials.length, 1, 'Planning payload includes materials for offline use');
  assert.equal(planningPart.routes.length, 1, 'Planning payload includes routes for offline use');
  db.close();

  // 2. Frontend exclusion & visibility rules (dashboard, ordenes, api, planificar, preset-routes)
  assert.ok(dashboardSrc.includes("'otro'"), 'dashboard.js must exclude otro from physical metrics');
  assert.ok(ordenesSrc.includes("'otro'"), 'ordenes.js must exclude otro from physical stats');

  const sampleOrders = [
    { id: 'wo-reub', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'reubicacion_antena', priority: 'alta', status: 'pendiente' },
    { id: 'wo-res',  nodeId: 'nd-1', equipmentId: 'eq-1', category: 'resurtir_antena', priority: 'muy_alta', status: 'pendiente' },
    { id: 'wo-resp', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'solicitud_respaldo', priority: 'alta', status: 'pendiente' },
    { id: 'wo-otro', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'otro', priority: 'muy_alta', status: 'pendiente' },
    { id: 'wo-prop', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'antena_inalambrica_proposito', priority: 'muy_alta', status: 'pendiente' }
  ];

  const vmCtx = {
    window: {},
    state: {
      equipment: [{ id: 'eq-1', name: 'TORRE PRUEBA', linkedNodeIds: ['nd-1'] }],
      nodes: [{ id: 'nd-1', nodeCode: 'R99', town: 'PUEBLO TEST' }],
      workOrders: sampleOrders
    },
    isOpenOrder: o => Boolean(o && !o.deletedAt && o.status !== 'completada' && o.status !== 'no_realizado'),
    getStopDetails: stop => vmCtx.state.workOrders.filter(w => (stop.detailIds || []).includes(w.id)),
    isDetailCompletedInStop: d => d.status === 'completada' || d.status === 'no_realizado',
    isDetailPendingInStop: d => d.status !== 'completada' && d.status !== 'no_realizado'
  };
  vmCtx.window = vmCtx;
  vm.createContext(vmCtx);
  vm.runInContext([
    extractFn(apiSrc, 'isNonRealDetailCategory'),
    extractFn(apiSrc, 'isInformationalNonDetailCategory'),
    extractFn(apiSrc, 'getEntityOpenDetails'),
    extractFn(apiSrc, 'getPriorityStatusFromDetails'),
    extractFn(apiSrc, 'getMapEntityDetailStats'),
    extractFn(planPlansSrc, 'getStopProgress'),
    extractFn(planPlansSrc, 'isPhysicalCoverageOrder'),
    presetSrc
  ].join('\n'), vmCtx);

  assert.equal(vmCtx.isNonRealDetailCategory('alineacion_antena'), false);
  assert.equal(vmCtx.isNonRealDetailCategory('antena_inalambrica'), false);
  for (const cat of ['reubicacion_antena', 'resurtir_antena', 'solicitud_respaldo', 'otro', 'antena_inalambrica_proposito', 'instalacion']) {
    assert.equal(vmCtx.isNonRealDetailCategory(cat), true, `${cat} must be excluded from detail counts`);
  }
  assert.equal(vmCtx.getEntityOpenDetails('node', 'nd-1').length, 0);
  assert.equal(vmCtx.getEntityOpenDetails('node', 'nd-1', { includeNonReal: true }).length, 5);
  assert.equal(vmCtx.getPriorityStatusFromDetails(sampleOrders).key, 'despejado');
  assert.equal(vmCtx.getMapEntityDetailStats('node', 'nd-1').total, 0);
  assert.equal(sampleOrders.filter(vmCtx.isPhysicalCoverageOrder).length, 0, 'Coverage must exclude non-real categories');

  const stop = { id: 'st-1', detailIds: sampleOrders.map(o => o.id), siteStatus: 'pendiente' };
  const prog = vmCtx.getStopProgress(stop);
  assert.equal(prog.total, 0);
  assert.equal(prog.complete, false, 'Stop remains incomplete until technician resolves all 5 items');

  // Preset routes must STILL include non-counting categories for assignment, while countableOnly=true filters badge numbers
  const presetAll = vmCtx.window.getStopRegisteredDetails('PUEBLO TEST');
  const presetBadgeOnly = vmCtx.window.getStopRegisteredDetails('PUEBLO TEST', { countableOnly: true });
  assert.equal(presetAll.length, 5, 'Preset routes must include all 5 details for technician work');
  assert.equal(presetBadgeOnly.length, 0, 'Preset route countable badge count must be 0');

  // 3. Technician view: unlimited timeout on fetchRemoteState, SW assets, and offline mutation preservation
  const timers = new Set();
  const netCtx = {
    API: 'https://example.test',
    location: { pathname: '/planificar.html' },
    window: {},
    document: { body: { classList: { contains: c => c === 'plan-technician-view' } }, documentElement: { classList: { contains: () => true } } },
    localStorage: { getItem: () => JSON.stringify({ id: 'u-tech', role: 'tecnico' }) },
    URLSearchParams,
    AbortController,
    isTechnicianPlanView: () => true,
    normalizeRole: r => String(r || '').toLowerCase(),
    getCurrentUser: () => ({ id: 'u-tech', role: 'tecnico' }),
    getPageDataParts: () => ['planning'],
    safeParse: v => Array.isArray(v) ? v : [],
    normalizeWorkOrderLocationList: () => {},
    createApiError: res => Object.assign(new Error('HTTP'), { httpStatus: res.status }),
    isOfflineOrNetworkFailure: () => false,
    buildOfflineCacheUrlKey: () => 'k',
    readOfflineGetCache: async () => null,
    saveOfflineGetCache: () => {},
    setTimeout: (cb, ms) => { if (ms >= 5000) timers.add(ms); queueMicrotask(cb); return 1; },
    clearTimeout: () => {},
    fetch: async (url) => {
      assert.ok(String(url).includes('includeMapCatalog=1'), 'Technician planning load must request includeMapCatalog=1');
      return { ok: true, json: async () => ({ weekPlan: {}, materials: [], routes: [] }) };
    }
  };
  vm.createContext(netCtx);
  vm.runInContext([
    extractFn(apiSrc, 'isTechnicianOfflineUnlimitedMode'),
    extractFn(apiSrc, 'fetchRemoteState')
  ].join('\n'), netCtx);
  await netCtx.fetchRemoteState(0, { noTimeout: true });
  assert.equal(timers.size, 0, 'Technician mode must NOT schedule any abort timeout');

  // Verify IndexedDB snapshot + download backup + allowMutations() in offline loadDB
  assert.ok(planSrc.includes('PLANIFICAR_OFFLINE_IDB_KEY') && planSrc.includes('hydratePlanificarFromIndexedDBAsync'));
  assert.ok(planSrc.includes('requestTechnicianPersistentStorage') && planSrc.includes('downloadTechnicianLocalBackupFile'));
  assert.ok(planSrc.includes('precacheTechnicianEvidenceImages') && planSrc.includes('openTechnicianOfflineCacheModal'));
  assert.ok(swSrc.includes('/planificar.html') && swSrc.includes('EVIDENCE_CACHE_NAME') && swSrc.includes("url.pathname.startsWith('/api/')"));
  assert.ok(apiSrc.includes('hasLoadedPlanData(state)') && apiSrc.includes('allowMutations();'));

  console.log('NON-COUNTABLE CATEGORIES, PRESET VISIBILITY & TECH UNLIMITED OFFLINE CACHE TESTS: OK');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
