const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { pathToFileURL } = require('url');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const storeSrc = fs.readFileSync(path.join(root, 'relational-store.js'), 'utf8');
const apiSrc = fs.readFileSync(path.join(root, 'public/assets/js/api.js'), 'utf8');
const commonSrc = fs.readFileSync(path.join(root, 'public/assets/js/common.js'), 'utf8');
const ordenesSrc = ["ordenes.js","ordenes-modals.js"].map(part => fs.readFileSync((path.join(root, 'public/assets/js/ordenes.js')).replace(/ordenes\.js$/, part), 'utf8')).join('\n');
const planificarSrc = ["planificar.js","planificar-plans.js","planificar-maps-modals.js"].map(part => fs.readFileSync((path.join(root, 'public/assets/js/planificar.js')).replace(/planificar\.js$/, part), 'utf8')).join('\n');
const residencialesSrc = fs.readFileSync(path.join(root, 'public/assets/js/residenciales.js'), 'utf8');
const styleCssSrc = fs.readFileSync(path.join(root, 'public/assets/css/style.css'), 'utf8');
const ordersCssSrc = fs.readFileSync(path.join(root, 'public/assets/css/orders-design-v2.css'), 'utf8');
const ordenesHtml = fs.readFileSync(path.join(root, 'public/ordenes.html'), 'utf8');
const antenasHtml = fs.readFileSync(path.join(root, 'public/antenas.html'), 'utf8');
const manifestJson = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
const versionJson = JSON.parse(fs.readFileSync(path.join(root, 'public/version.json'), 'utf8'));

// 1. Dead code removed & redirects active
assert.ok(!fs.existsSync(path.join(root, 'worker.legacy-app-data.js')), 'worker.legacy-app-data.js should be removed');
assert.ok(!fs.existsSync(path.join(root, 'public/tecnico-ruta.html')), 'tecnico-ruta.html should be removed');
assert.ok(!fs.existsSync(path.join(root, 'public/assets/js/tecnico-ruta.js')), 'tecnico-ruta.js should be removed');
assert.ok(!fs.existsSync(path.join(root, 'public/assets/css/tecnico-ruta.css')), 'tecnico-ruta.css should be removed');
assert.ok(!fs.existsSync(path.join(root, 'public/usuarios.html')), 'usuarios.html should be removed');
assert.ok(!workerSrc.includes('/api/residential-megas'), 'dead /api/residential-megas route must be gone');
assert.ok(!workerSrc.includes('/api/extension-token'), 'dead /api/extension-token route must be gone');
assert.ok(!workerSrc.includes('chrome-extension://'), 'chrome-extension origin bypass must be gone');
assert.ok(workerSrc.includes("url.pathname === '/tecnico-ruta.html'"), 'legacy tecnico-ruta redirect missing');
assert.ok(workerSrc.includes("url.pathname === '/usuarios.html'"), 'legacy usuarios redirect missing');
assert.ok(manifestJson.short_name === 'WiFiMex' && Array.isArray(manifestJson.icons), 'PWA manifest invalid');
assert.ok(versionJson.version && versionJson.version.startsWith('v2026.12.29-v'), 'version.json must include unified asset release tag');
assert.ok(apiSrc.includes(`const APP_VERSION = '${versionJson.version}'`), 'api.js APP_VERSION must match version.json');
assert.ok(commonSrc.includes(`const NETOPS_THEME_PRO_VERSION = '${versionJson.assetTag}'`) && commonSrc.includes(`const NETOPS_PERFIL_JS_VERSION = '${versionJson.assetTag}'`), 'common.js dynamic loader tags must match version.json assetTag');
assert.ok(!antenasHtml.includes('unpkg.com/leaflet'), 'antenas.html should use unified cdnjs leaflet');

// 2. Worker auth & permissions
assert.ok(workerSrc.includes('assertWorkOrderWriteAllowed'), 'worker.js must enforce workOrder auth');
assert.ok(workerSrc.includes("errorCode: 'IP_ROLE_RESTRICTED'"), 'worker.js must restrict IP assignment to Admin/Soporte');
assert.ok(workerSrc.includes("'/api/notifications'") && workerSrc.includes("'/api/notifications/read'"), 'worker.js missing D1 notification routes');
assert.ok(storeSrc.includes('validateResidentialUniqueFields'), 'relational-store.js missing IP/serial uniqueness');
assert.ok(storeSrc.includes('migrateLegacyPasswords'), 'relational-store.js missing legacy password migration');

// 3. Admin selectable by BOTH Soporte and Atención
assert.ok(
  storeSrc.includes("['administrador', 'admin', 'atencion_clientes', 'atencion']"),
  'mappedAttentionUsers must include admin so Soporte can select Admin'
);
assert.ok(
  ordenesSrc.includes("['administrador', 'admin', 'atencion_clientes', 'atencion']"),
  'getAvailableAttentionUsers must include admin'
);
assert.ok(
  ordenesSrc.includes('isSentToAttention ? getAvailableAttentionUsers() : getAvailableSupportUsers()'),
  'openReassignNetworkOrder must allow Soporte and Atención to reassign including Admin'
);

// 4. Test real JS logic for duplicate IP / serial & Admin role isolation in VM
const store = new Map();
const sandbox = {
  window: {},
  navigator: { onLine: true },
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  },
  state: {
    users: [
      { id: 'u-adm', name: 'Carlos Admin', username: 'admin', role: 'administrador', active: true },
      { id: 'u-sop', name: 'Ana Soporte', username: 'soporte', role: 'soporte', active: true },
      { id: 'u-ate', name: 'Luis Atención', username: 'atencion', role: 'atencion_clientes', active: true }
    ],
    workOrders: [
      {
        id: 'wo-res-1',
        folio: 'NEWR-001',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Cliente Uno',
        technicianReport: {
          residentialInstallation: { ip: '192.168.10.20', serialNumber: 'ZTEG12345678' }
        }
      }
    ]
  },
  getGlobalWorkOrdersCache: () => ({}),
  getDetailFolio: (w) => w.folio || w.id,
  console
};
vm.createContext(sandbox);
const extractFn = (src, name) => {
  const idx = src.indexOf(`function ${name}(`);
  if (idx < 0) throw new Error('Missing fn ' + name);
  const sig = src.indexOf(') {', idx);
  const b = src.indexOf('{', sig);
  let d = 0;
  for (let i = b; i < src.length; i++) {
    if (src[i] === '{') d++;
    else if (src[i] === '}') { d--; if (d === 0) return src.slice(idx, i + 1); }
  }
  throw new Error('Unclosed fn ' + name);
};
vm.runInContext([
  extractFn(commonSrc, 'getKnownUsersByArea'),
  extractFn(commonSrc, 'resolveUserAreaRole'),
  extractFn(commonSrc, 'isValidOptionalIPv4'),
  extractFn(commonSrc, 'findDuplicateResidentialModemOrIp')
].join('\n'), sandbox);

sandbox.window.netopsAttentionUsers = [sandbox.state.users[0], sandbox.state.users[2]];
sandbox.window.netopsSupportUsers = [sandbox.state.users[0], sandbox.state.users[1]];
assert.strictEqual(sandbox.resolveUserAreaRole('u-adm', 'Carlos Admin', ''), '', 'Admin role should stay area-neutral');
assert.strictEqual(sandbox.resolveUserAreaRole('u-ate', 'Luis Atención', ''), 'atencion_clientes');
assert.strictEqual(sandbox.resolveUserAreaRole('u-sop', 'Ana Soporte', ''), 'soporte');

assert.ok(sandbox.findDuplicateResidentialModemOrIp({ orderId: 'wo-new', ip: '192.168.10.20' })?.reason === 'duplicate');
assert.ok(sandbox.findDuplicateResidentialModemOrIp({ orderId: 'wo-new', ip: '999.1.1.1' })?.reason === 'invalid');
assert.strictEqual(sandbox.findDuplicateResidentialModemOrIp({ orderId: 'wo-res-1', ip: '192.168.10.20' }), null, 'Editing same record IP allowed');
assert.strictEqual(sandbox.findDuplicateResidentialModemOrIp({ orderId: 'wo-new', ip: '' }), null, 'Empty IP allowed');
assert.ok(sandbox.findDuplicateResidentialModemOrIp({ orderId: 'wo-new', serialNumber: 'zteg12345678' })?.field === 'serialNumber');

// 5. Technician IP hidden + Instalados admin completion + CSV Export + Modern Chat CSS
assert.ok(planificarSrc.includes('tech-install-ip-wrap') && planificarSrc.includes("userHasRole('administrador', 'admin', 'soporte')"));
assert.ok(residencialesSrc.includes('Solo Soporte / Admin'));
assert.ok(ordenesHtml.includes('exportOrdersToCsv()'));
assert.ok(ordenesSrc.includes('openEditResidentialAdminModal') && ordenesSrc.includes('isResidentialMissingAdminData'));
assert.ok(!ordenesSrc.includes("'120vw'") && !ordersCssSrc.includes('width: 120vw'), '120vw oversized modal bug must be gone');
assert.ok(ordersCssSrc.includes('max-height: min(50dvh, 460px)') && ordersCssSrc.includes('.order-inline-chip-btn'));
assert.ok(ordersCssSrc.includes('calc(100vw - 24px)') && ordersCssSrc.includes('calc(100dvh - 24px)'), 'Chat modal must fill native 100% desktop viewport sizing');
assert.ok(!ordersCssSrc.includes('.notif-network-ref-pill'), 'Unused notif-network-ref-pill CSS should be cleaned');

// 6. Real offline outbox keeps changes instead of wiping on offline error
assert.ok(apiSrc.includes('OFFLINE_OUTBOX_IDB_KEY') && apiSrc.includes('isOfflineOrNetworkFailure(e)'));
assert.ok(apiSrc.includes("return 'queued'"), 'saveRecord/runSaveDB must return queued status when offline');

// 7. End-to-end integration test against real SQLite + Worker fetch
function makeD1Shim(sqlite) {
  const mkStmt = (sql, bound = []) => ({
    bind(...args) { return mkStmt(sql, args.map(v => v === undefined ? null : v)); },
    async all() {
      const results = sqlite.prepare(sql).all(...bound);
      return { results };
    },
    async first() {
      const row = sqlite.prepare(sql).get(...bound);
      return row === undefined ? null : row;
    },
    async run() {
      const info = sqlite.prepare(sql).run(...bound);
      return { success: true, meta: { changes: Number(info.changes || 0), last_row_id: Number(info.lastInsertRowid || 0) } };
    },
    _runSync() { return sqlite.prepare(sql).run(...bound); }
  });
  return {
    prepare(sql) { return mkStmt(sql); },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) {
          out.push(await s.run());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    }
  };
}

(async () => {
  const sqlite = new DatabaseSync(':memory:');
  const schemaSql = fs.readFileSync(path.join(root, 'schema-relational-v3.sql'), 'utf8');
  const seedSql = fs.readFileSync(path.join(root, 'seed-users.sql'), 'utf8');
  sqlite.exec(schemaSql);
  sqlite.exec(seedSql);
  sqlite.exec(`
    INSERT OR IGNORE INTO roles(id, code, name) VALUES (4, 'soporte', 'Soporte');
    INSERT OR REPLACE INTO users(id, name, username, password_legacy, role_id, legacy_role, status, active, created_at)
    VALUES
      ('u-sop', 'Soporte Test', 'soporte', 'Soporte@123', 4, 'soporte', 'activo', 1, datetime('now')),
      ('u-tec', 'Tec Test', 'tecnico', 'Tecnico@123', 3, 'tecnico', 'activo', 1, datetime('now'));
  `);

  const env = {
    AUTH_SECRET: 'test-secret-key-at-least-32-chars-long-2026',
    DB: makeD1Shim(sqlite)
  };
  const ctx = { waitUntil: (p) => Promise.resolve(p).catch(() => {}) };
  const workerMod = await import(pathToFileURL(path.join(root, 'worker.js')).href);
  const worker = workerMod.default;

  const callWorker = async (urlPath, opts = {}, cookie = '') => {
    const headers = { ...(opts.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const req = new Request(`https://netops.local${urlPath}`, { method: opts.method || 'GET', headers, body: opts.body });
    return worker.fetch(req, env, ctx);
  };
  const loginAs = async (username, password) => {
    const res = await callWorker('/api/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    assert.strictEqual(res.status, 200, `Login failed for ${username}`);
    const data = await res.json();
    assert.ok(!data.extensionToken, 'extensionToken must no longer be returned');
    const setCookie = res.headers.get('Set-Cookie') || '';
    const match = setCookie.match(/netops_session=[^;]+/);
    assert.ok(match, 'Session cookie missing');
    return match[0];
  };

  // Redirect checks
  const rTech = await callWorker('/tecnico-ruta.html?plan=general');
  assert.strictEqual(rTech.status, 302);
  assert.ok((rTech.headers.get('Location') || '').includes('/planificar.html?plan=general'));
  const rUsers = await callWorker('/usuarios.html');
  assert.strictEqual(rUsers.status, 302);
  assert.ok((rUsers.headers.get('Location') || '').includes('/tecnicos.html'));

  // Auth & Legacy password migration check
  const adminCookie = await loginAs('brayan', 'Brayan@123');
  const legacyAfter = sqlite.prepare("SELECT id, password_legacy, password_hash FROM users WHERE id = 'u-sop'").get();
  assert.strictEqual(legacyAfter.password_legacy, null, 'ensureRelationalSchema must hash & clear password_legacy');
  assert.ok(String(legacyAfter.password_hash).startsWith('pbkdf2_sha256$'), 'password_hash must be PBKDF2');

  const soporteCookie = await loginAs('soporte', 'Soporte@123');
  const atencionCookie = await loginAs('atencion', 'Atencion@123');
  const techCookie = await loginAs('tecnico', 'Tecnico@123');

  // Removed routes & origin blocks
  assert.strictEqual((await callWorker('/api/residential-megas', {}, adminCookie)).status, 404);
  assert.strictEqual((await callWorker('/api/extension-token', {}, adminCookie)).status, 404);
  const extPost = await callWorker('/api/ping', {
    method: 'POST',
    headers: { Origin: 'chrome-extension://abcdef', Authorization: 'Bearer fake' }
  });
  assert.strictEqual(extPost.status, 403, 'chrome-extension origin must be blocked');

  // Operations candidates + includeMapCatalog returns nodes with linked tower metadata
  const eqInsert = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'equipment', record: { id: 'eq-sur', name: 'Torre Sur', ip: '10.10.1.2', status: 'activo' } })
  }, adminCookie);
  assert.strictEqual(eqInsert.status, 200);
  const ndInsert = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'nodes', record: { id: 'nd-boveda', nodeCode: 'R56', town: 'LA BOVEDA', zone: 'huitzuco' } })
  }, adminCookie);
  assert.strictEqual(ndInsert.status, 200);
  const eqLinkInsert = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'equipment', record: { id: 'eq-sur', name: 'Torre Sur', ip: '10.10.1.2', status: 'activo', linkedNodeIds: ['nd-boveda'] } })
  }, adminCookie);
  assert.strictEqual(eqLinkInsert.status, 200);

  const opsRes = await callWorker('/api/data?part=operations&detailKind=network&windowed=1&includeMapCatalog=1', {}, soporteCookie);
  assert.strictEqual(opsRes.status, 200);
  const opsData = await opsRes.json();
  assert.ok(opsData.supportUsers.some(u => u.username === 'brayan'), 'supportUsers must include Admin');
  assert.ok(opsData.attentionUsers.some(u => u.username === 'brayan'), 'attentionUsers must include Admin so Soporte can select Admin');
  const bovedaNode = (opsData.nodes || []).find(n => n.id === 'nd-boveda');
  assert.ok(bovedaNode && bovedaNode.equipmentId === 'eq-sur' && bovedaNode.equipmentName === 'Torre Sur', 'Operations map catalog node must include linked antenna metadata');

  // Verify frontend resolver resolves "R56 · LA BOVEDA" -> Torre Sur even without state.equipment loaded
  sandbox.state.nodes = opsData.nodes;
  sandbox.state.equipment = [];
  sandbox.getNodeLabel = (n) => [n.nodeCode, n.town].filter(Boolean).join(' · ');
  sandbox.getNodeLinkedEquipment = () => [];
  const fnResolveNode = extractFn(commonSrc, 'resolveOrderRegisteredNode');
  const fnResolveEq = extractFn(ordenesSrc, 'resolveOrderAssociatedEquipment');
  vm.runInContext([fnResolveNode, fnResolveEq].join('\n'), sandbox);
  const resolvedEq = sandbox.resolveOrderAssociatedEquipment({ id: 'wo-test', nodeId: '', nodeName: 'R56 · LA BOVEDA', town: '' });
  assert.strictEqual(resolvedEq.equipmentId, 'eq-sur');
  assert.strictEqual(resolvedEq.equipmentName, 'Torre Sur');

  // Technician CANNOT set an IP on modem install (403)
  const techWithIp = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-tech-blocked',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Client IP Test',
        status: 'completada',
        technicianReport: { residentialInstallation: { ip: '192.168.55.10', serialNumber: 'SN0001' } }
      }
    })
  }, techCookie);
  assert.strictEqual(techWithIp.status, 403, 'Technician must be blocked from assigning IP');

  // Technician CAN install modem without IP
  const techNoIp = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-tech-ok',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Client Tech OK',
        status: 'completada',
        technicianReport: { residentialInstallation: { ip: '', serialNumber: 'ZTEG55551111' } }
      }
    })
  }, techCookie);
  assert.strictEqual(techNoIp.status, 200, 'Technician modem install without IP must succeed');

  // Soporte assigns IP to wo-tech-ok
  const sopAssignIp = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-tech-ok',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Client Tech OK',
        status: 'completada',
        technicianReport: { residentialInstallation: { ip: '192.168.55.25', serialNumber: 'ZTEG55551111' } }
      }
    })
  }, soporteCookie);
  assert.strictEqual(sopAssignIp.status, 200, 'Soporte must be able to assign IP');

  // Duplicate IP blocked (400)
  const dupIp = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-res-dup-ip',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Client Dup IP',
        status: 'completada',
        technicianReport: { residentialInstallation: { ip: '192.168.55.25', serialNumber: 'OTHER999' } }
      }
    })
  }, adminCookie);
  assert.strictEqual(dupIp.status, 400, 'Duplicate IP must be rejected with 400');

  // Duplicate serial blocked (400)
  const dupSerial = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-res-dup-ser',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        clientName: 'Client Dup Serial',
        status: 'completada',
        technicianReport: { residentialInstallation: { ip: '192.168.55.26', serialNumber: 'zteg55551111' } }
      }
    })
  }, adminCookie);
  assert.strictEqual(dupSerial.status, 400, 'Duplicate serial must be rejected with 400');

  // Delete restriction: soporte cannot hard-delete workOrders (403), CAN delete routes (200), admin CAN delete workOrders
  const sopDelWo = await callWorker('/api/delete-record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'workOrders', id: 'wo-tech-ok' })
  }, soporteCookie);
  assert.strictEqual(sopDelWo.status, 403, 'Soporte must not bypass admin approval to delete workOrders');

  const sopDelRoute = await callWorker('/api/delete-record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'routes', id: 'rt-nonexistent' })
  }, soporteCookie);
  assert.strictEqual(sopDelRoute.status, 200, 'Soporte can still delete preset routes');

  // Network report permissions: Soporte->Attention order assigned to Admin
  const netCreate = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-net-adm',
        detailKind: 'network',
        category: 'preguntar_luz',
        clientName: 'Cliente Luz',
        targetRole: 'atencion_clientes',
        originRole: 'soporte',
        assignedUserId: 'u-brayan',
        assignedUserName: 'Brayan',
        status: 'pendiente'
      }
    })
  }, soporteCookie);
  assert.strictEqual(netCreate.status, 200);

  // Soporte CANNOT report resolution on a support->attention order
  const sopWrongReport = await callWorker('/api/work-order-report', {
    method: 'POST',
    body: JSON.stringify({ workOrder: { id: 'wo-net-adm', detailKind: 'network', targetRole: 'atencion_clientes', originRole: 'soporte', technicianReport: { solution: 'hack' } } })
  }, soporteCookie);
  assert.strictEqual(sopWrongReport.status, 403, 'Soporte must not resolve order targeting attention');

  // Admin CAN resolve it
  const admReport = await callWorker('/api/work-order-report', {
    method: 'POST',
    body: JSON.stringify({ workOrder: { id: 'wo-net-adm', detailKind: 'network', targetRole: 'atencion_clientes', originRole: 'soporte', status: 'resuelto_soporte', technicianReport: { solution: 'Atendido por admin' } } })
  }, adminCookie);
  assert.strictEqual(admReport.status, 200, 'Admin selected for report must be able to resolve it');

  // Unresolvable order persisted in indexed column & filterable via /api/data?status=no_realizable
  const unresCreate = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-net-unres',
        detailKind: 'network',
        category: 'antena_danada',
        clientName: 'Cliente Sin Cobertura',
        status: 'completada',
        technicianReport: { unresolvable: true, result: 'no_realizado', reason: 'Sin línea de vista' }
      }
    })
  }, soporteCookie);
  assert.strictEqual(unresCreate.status, 200);
  const unresRow = sqlite.prepare("SELECT unresolvable FROM work_orders WHERE id = 'wo-net-unres'").get();
  assert.strictEqual(unresRow.unresolvable, 1, 'work_orders.unresolvable column must be indexed as 1');
  const filterUnres = await (await callWorker('/api/data?part=operations&detailKind=network&status=no_realizable', {}, soporteCookie)).json();
  assert.ok(filterUnres.workOrders.some(w => w.id === 'wo-net-unres'), 'status=no_realizable filter must return confirmed unresolvable order');
  const filterDone = await (await callWorker('/api/data?part=operations&detailKind=network&status=completada', {}, soporteCookie)).json();
  assert.ok(!filterDone.workOrders.some(w => w.id === 'wo-net-unres'), 'status=completada filter must exclude unresolvable order');

  // Dashboard goal allowed for active administrator without hardcoded abraham username
  const goalPost = await callWorker('/api/dashboard-goal', {
    method: 'POST',
    body: JSON.stringify({ monthlyGoal: 42 })
  }, adminCookie);
  assert.strictEqual(goalPost.status, 200, 'Any active administrador must be able to update dashboard goal');

  // Login rate limiter blocks brute force attempts after 15 failures
  for (let i = 0; i < 15; i += 1) {
    const rFail = await callWorker('/api/login', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '198.51.100.77' },
      body: JSON.stringify({ username: 'soporte', password: 'WrongPassword!' })
    });
    assert.strictEqual(rFail.status, 401);
  }
  const rLimited = await callWorker('/api/login', {
    method: 'POST',
    headers: { 'cf-connecting-ip': '198.51.100.77' },
    body: JSON.stringify({ username: 'soporte', password: 'WrongPassword!' })
  });
  assert.strictEqual(rLimited.status, 429, '16th failed login from same IP must be rate-limited with 429');

  // Notifications persistence in D1
  const nPost = await callWorker('/api/notifications', {
    method: 'POST',
    body: JSON.stringify({ notification: { id: 'ntf-1', orderId: 'wo-net-adm', title: 'Nuevo reporte', message: 'Cliente Luz', type: 'new' } })
  }, adminCookie);
  assert.strictEqual(nPost.status, 200);
  const nGet = await callWorker('/api/notifications', {}, adminCookie);
  const nList = await nGet.json();
  assert.strictEqual(nList.notifications.length, 1);
  assert.strictEqual(nList.notifications[0].read, false);
  await callWorker('/api/notifications/read', { method: 'POST', body: JSON.stringify({ orderId: 'wo-net-adm' }) }, adminCookie);
  const nList2 = await (await callWorker('/api/notifications', {}, adminCookie)).json();
  assert.strictEqual(nList2.notifications[0].read, true);

  // 8. antena_inalambrica_proposito: excluded from counts/priority, MUST still appear for technician resolution
  const mapSandbox = {
    DETAIL_CATEGORIES: [],
    ORDER_CATEGORIES: [],
    state: {
      workOrders: [
        { id: 'wo-prop-1', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'antena_inalambrica_proposito', priority: 'muy_alta', status: 'pendiente' },
        { id: 'wo-real-1', nodeId: 'nd-1', equipmentId: 'eq-1', category: 'antena_desconectada', priority: 'baja', status: 'completada' }
      ]
    },
    isOpenOrder: (o) => Boolean(o && !o.deletedAt && o.status !== 'completada' && o.status !== 'no_realizado'),
    getStopDetails: (stop) => mapSandbox.state.workOrders.filter(w => (stop.detailIds || []).includes(w.id)),
    isDetailCompletedInStop: (d) => d.status === 'completada' || d.status === 'no_realizado',
    isDetailPendingInStop: (d) => d.status !== 'completada' && d.status !== 'no_realizado'
  };
  vm.createContext(mapSandbox);
  vm.runInContext([
    extractFn(apiSrc, 'isNonRealDetailCategory'),
    extractFn(apiSrc, 'getEntityOpenDetails'),
    extractFn(apiSrc, 'getPriorityStatusFromDetails'),
    extractFn(commonSrc, 'detailCategoryLabel'),
    extractFn(ordenesSrc, 'orderCategoryLabel'),
    extractFn(planificarSrc, 'planCategoryLabel'),
    extractFn(planificarSrc, 'getStopProgress'),
    extractFn(planificarSrc, 'syncStopCompletion')
  ].join('\n'), mapSandbox);

  assert.strictEqual(mapSandbox.getEntityOpenDetails('node', 'nd-1').length, 0, 'Count default must exclude antena_inalambrica_proposito');
  assert.strictEqual(mapSandbox.getEntityOpenDetails('node', 'nd-1', { includeNonReal: true }).length, 1, 'includeNonReal must reveal antena_inalambrica_proposito');
  assert.strictEqual(
    mapSandbox.getPriorityStatusFromDetails(mapSandbox.state.workOrders).key,
    'despejado',
    'Priority color/count must exclude antena_inalambrica_proposito'
  );

  const infoStop = { id: 'stop-info', detailIds: ['wo-prop-1', 'wo-real-1'], siteStatus: 'pendiente' };
  const progPending = mapSandbox.getStopProgress(infoStop);
  assert.strictEqual(progPending.total, 1, 'total must exclude antena_inalambrica_proposito');
  assert.strictEqual(progPending.done, 1, 'done must exclude antena_inalambrica_proposito');
  assert.strictEqual(progPending.pending, 0, 'pending count must exclude antena_inalambrica_proposito');
  assert.strictEqual(progPending.complete, false, 'Stop must remain incomplete so technician can resolve antena_inalambrica_proposito');
  mapSandbox.syncStopCompletion(infoStop);
  assert.notStrictEqual(infoStop.siteStatus, 'hecho', 'syncStopCompletion must not mark stop hecho while informational item is pending');

  mapSandbox.state.workOrders[0].status = 'completada';
  const progDone = mapSandbox.getStopProgress(infoStop);
  assert.strictEqual(progDone.complete, true, 'Stop becomes complete once technician resolves antena_inalambrica_proposito');
  mapSandbox.syncStopCompletion(infoStop);
  assert.strictEqual(infoStop.siteStatus, 'hecho');

  // 9. Clean UI labels & .wireless-mode-box spacing/grid alignment
  assert.strictEqual(mapSandbox.detailCategoryLabel('antena_inalambrica_proposito'), 'Inalámbrica a propósito');
  assert.strictEqual(mapSandbox.orderCategoryLabel('antena_inalambrica_proposito'), 'Inalámbrica a propósito');
  assert.strictEqual(mapSandbox.planCategoryLabel('antena_inalambrica_proposito'), 'Inalámbrica a propósito');
  assert.ok(!commonSrc.includes('Antena inalámbrica (a propósito · No cuenta)'), 'Duplicate No cuenta text must be removed from common.js');
  assert.ok(!ordenesSrc.includes('Antena inalámbrica (a propósito · No cuenta)'), 'Duplicate No cuenta text must be removed from ordenes.js');
  assert.ok(!planificarSrc.includes('Antena inalámbrica (a propósito · No cuenta)'), 'Duplicate No cuenta text must be removed from planificar.js');
  assert.ok(styleCssSrc.includes('.insert-phys-grid > .wireless-mode-box') && styleCssSrc.includes('grid-column: 1 / -1'));
  assert.ok(commonSrc.includes("gridParent.querySelector('#insert-phys-priority, #pde-priority')"));

  // 10. Technician full completion & edit permissions (no false 403) + catalog protection
  // Create physical work order, network order assigned in plan, and unrouted network order
  const woPhysRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-phys-tech', detailKind: 'physical', category: 'antena_desconectada', clientName: 'Cliente Fisico', nodeId: 'nd-boveda', equipmentId: 'eq-sur', status: 'pendiente' }
    })
  }, adminCookie);
  assert.strictEqual(woPhysRes.status, 200);

  const woNetPlanRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-net-inplan', detailKind: 'network', category: 'antena_danada', clientName: 'Cliente Red En Ruta', nodeId: 'nd-boveda', status: 'pendiente' }
    })
  }, soporteCookie);
  assert.strictEqual(woNetPlanRes.status, 200);

  const woNetUnroutedRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-net-unrouted', detailKind: 'network', category: 'preguntar_luz', clientName: 'Cliente Solo Soporte', status: 'pendiente' }
    })
  }, soporteCookie);
  assert.strictEqual(woNetUnroutedRes.status, 200);

  // Admin links wo-phys-tech & wo-net-inplan in a plan stop
  const planLinkRes = await callWorker('/api/changes', {
    method: 'POST',
    body: JSON.stringify({
      changes: [{
        key: 'weekPlan',
        value: {
          __shared__: {
            _generalPlans: [{
              id: 'gp-tech-perm',
              name: 'Ruta Permisos',
              assignedTechIds: ['u-tec'],
              stops: [{
                id: 'st-tech-1',
                type: 'node',
                nodeId: 'nd-boveda',
                equipmentId: 'eq-sur',
                name: 'LA BOVEDA',
                siteStatus: 'pendiente',
                detailIds: ['wo-phys-tech', 'wo-net-inplan']
              }]
            }]
          }
        }
      }]
    })
  }, adminCookie);
  assert.strictEqual(planLinkRes.status, 200);

  // Technician finishes wo-phys-tech + updates stop + auditLog via /api/changes -> 200 OK
  const techCompleteChanges = await callWorker('/api/changes', {
    method: 'POST',
    body: JSON.stringify({
      changes: [
        {
          key: 'workOrders',
          records: [{
            id: 'wo-phys-tech',
            detailKind: 'physical',
            category: 'antena_desconectada',
            clientName: 'Cliente Fisico',
            nodeId: 'nd-boveda',
            equipmentId: 'eq-sur',
            status: 'completada',
            completedAt: new Date().toISOString(),
            technicianReport: { result: 'terminado', solution: 'Se reconectó POE', materialUsed: 'Conector RJ45', evidencePhotos: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='] }
          }]
        },
        {
          key: 'weekPlan',
          value: {
            __shared__: {
              _generalPlans: [{
                id: 'gp-tech-perm',
                name: 'Ruta Permisos',
                assignedTechIds: ['u-tec'],
                stops: [{
                  id: 'st-tech-1',
                  type: 'node',
                  nodeId: 'nd-boveda',
                  equipmentId: 'eq-sur',
                  name: 'LA BOVEDA',
                  siteStatus: 'pendiente',
                  detailIds: ['wo-phys-tech', 'wo-net-inplan']
                }]
              }]
            }
          }
        },
        {
          key: 'auditLog',
          records: [{ id: 'au-tech-done-1', action: 'marcó detalle hecho con evidencia', at: new Date().toISOString(), byId: 'u-tec', targetId: 'wo-phys-tech', targetType: 'workOrder' }]
        }
      ]
    })
  }, techCookie);
  assert.strictEqual(techCompleteChanges.status, 200, 'Technician must be able to complete planned detail via /api/changes');

  // Technician finishes stop-linked order even if stored as network detailKind -> 200 OK
  const techPlanNetRes = await callWorker('/api/changes', {
    method: 'POST',
    body: JSON.stringify({
      changes: [{
        key: 'workOrders',
        records: [{
          id: 'wo-net-inplan',
          detailKind: 'network',
          category: 'antena_danada',
          status: 'no_realizado',
          technicianReport: { result: 'no_realizado', reason: 'Casa cerrada' }
        }]
      }]
    })
  }, techCookie);
  assert.strictEqual(techPlanNetRes.status, 200, 'Technician must be able to close/report a detail assigned to a route stop');

  // Unrouted network order still blocked for technician -> 403
  const techUnroutedRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-net-unrouted', detailKind: 'network', status: 'completada', technicianReport: { solution: 'Intento' } }
    })
  }, techCookie);
  assert.strictEqual(techUnroutedRes.status, 403, 'Technician must still be blocked from unrouted network-only orders');

  // Technician CAN save mandatory tower material on existing equipment -> 200 OK, and core fields stay immutable
  const techTowerMat = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'equipment',
      record: {
        id: 'eq-sur',
        name: 'NOMBRE_ALTERADO',
        ip: '192.0.2.99',
        towerMaterialNotes: '2 radios Ubiquiti instalados',
        towerSections: '3 secciones',
        towerRadios: '2 LTU Rocket',
        towerMaterialUpdatedAt: new Date().toISOString(),
        towerMaterialUpdatedByName: 'Tec Test',
        towerMaterialUpdatedById: 'u-tec'
      }
    })
  }, techCookie);
  assert.strictEqual(techTowerMat.status, 200, 'Technician must be able to save mandatory tower material');
  const eqRowAfter = sqlite.prepare("SELECT name, ip, tower_material_notes, tower_sections FROM equipment WHERE id = 'eq-sur'").get();
  assert.strictEqual(eqRowAfter.name, 'Torre Sur', 'Technician tower material update must NOT alter antenna name');
  assert.strictEqual(eqRowAfter.ip, '10.10.1.2', 'Technician tower material update must NOT alter antenna IP');
  assert.strictEqual(eqRowAfter.tower_material_notes, '2 radios Ubiquiti instalados');
  const eqNodeLinksAfter = sqlite.prepare("SELECT node_id FROM equipment_nodes WHERE equipment_id = 'eq-sur'").all();
  assert.ok(eqNodeLinksAfter.some(r => r.node_id === 'nd-boveda'), 'Linked nodes must remain intact');

  // Technician CANNOT create new equipment (403) or delete equipment (403) or soft-delete workOrder (403) or write users/routes/nodes/technicians (403)
  assert.strictEqual((await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'equipment', record: { id: 'eq-hack', name: 'New' } }) }, techCookie)).status, 403);
  assert.strictEqual((await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'equipment', record: { id: 'eq-sur', deletedAt: new Date().toISOString() } }) }, techCookie)).status, 403);
  assert.strictEqual((await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-phys-tech', deletedAt: new Date().toISOString() } }) }, techCookie)).status, 403);
  for (const blockedKey of ['users', 'routes', 'nodes', 'technicians']) {
    assert.strictEqual((await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: blockedKey, record: { id: `${blockedKey}-hack` } }) }, techCookie)).status, 403);
  }

  // Verify frontend editPlanDetailFromReport allows technician on completada/no_realizado without warning + api.js filters blocked catalog keys
  let openedTechCompletionId = null;
  let notifiedWarn = null;
  const planSandbox = {
    state: { workOrders: [{ id: 'wo-done-1', status: 'completada' }, { id: 'wo-nodone-1', status: 'no_realizado' }] },
    isTechnicianPlanView: () => true,
    userHasRole: (r) => r === 'tecnico',
    canManagePlanStops: () => false,
    CM: () => {},
    openTechnicianCompletionForm: (id) => { openedTechCompletionId = id; return true; },
    openPlanDetailEditor: () => { throw new Error('Technician should not open admin editor'); },
    notify: (msg, type) => { notifiedWarn = { msg, type }; }
  };
  vm.createContext(planSandbox);
  vm.runInContext(extractFn(planificarSrc, 'editPlanDetailFromReport'), planSandbox);
  planSandbox.editPlanDetailFromReport('st-1', 'general', 'wo-done-1');
  assert.strictEqual(openedTechCompletionId, 'wo-done-1');
  assert.strictEqual(notifiedWarn, null, 'Technician must not receive permiso warning editing completed detail');
  planSandbox.editPlanDetailFromReport('st-1', 'general', 'wo-nodone-1');
  assert.strictEqual(openedTechCompletionId, 'wo-nodone-1');

  assert.ok(apiSrc.includes("const techBlockedCatalogKeys = new Set(['users', 'technicians', 'routes', 'nodes'])"));
  assert.ok(planificarSrc.includes('Atender / Terminar') && planificarSrc.includes('Editar reporte'));

  // 11. Sidebar icons stay visible on reduced screens + Network ref counter on Detalles físicos + Direct Instalados registration
  const sidebarCss = fs.readFileSync(path.join(root, 'public/assets/css/sidebar-compact.css'), 'utf8');
  const themeProCss = fs.readFileSync(path.join(root, 'public/assets/css/theme-pro.css'), 'utf8');
  assert.ok(!styleCssSrc.includes('.topbar.app-sidebar .nav{\n    display:none!important;'), 'Mobile app-sidebar must not hide nav');
  assert.ok(sidebarCss.includes('max-width: 980px') && sidebarCss.includes('overflow-y: auto !important'), 'Sidebar must stay visible and scrollable when reduced');
  assert.ok(themeProCss.includes('max-width: 980px') && themeProCss.includes('.topbar.app-sidebar .nav'), 'theme-pro must preserve sidebar visibility on reduced windows');
  assert.ok(commonSrc.includes('function syncResponsiveSidebarState('));
  assert.ok(!ordenesSrc.includes('Revisar datos'), 'Non-interactive Revisar datos badge must be removed');
  assert.ok(!sidebarCss.includes('156.25dvh') && !sidebarCss.includes('31.25dvh'), 'Sidebar must not use overlapping 156.25dvh/31.25dvh positioning');
  assert.ok(sidebarCss.includes('order:99!important') && sidebarCss.includes('bottom:0!important'), 'Sidebar footer bar must sit cleanly at the bottom');
  assert.ok(ordenesHtml.includes('id="wo-stat-network-ref-card"') && ordenesHtml.includes('id="wo-network-ref"'));
  assert.ok(ordenesSrc.includes('wo-stat-network-ref-card') && ordenesSrc.includes('openDirectResidentialInstalledModal'));
  for (const fieldId of ['res-admin-number', 'res-admin-town', 'res-admin-customerName', 'res-admin-phone', 'res-admin-location', 'res-admin-password', 'res-admin-technician', 'res-admin-installationDate', 'res-admin-serial-input', 'res-admin-install-input', 'res-admin-notes']) {
    assert.ok(ordenesSrc.includes(fieldId), `Completar datos modal must include ${fieldId}`);
  }

  // 12. Anti-FOUC verification: pre-linked theme-pro.css, app-sidebar class, no-sidebar-transition, is-sidebar-hydrated, custom accent preload, no #082f50 flash in mapa.html, residential hero bootstrap in ordenes.html
  const appHtmlPages = ['antenas.html', 'dashboard.html', 'historial.html', 'mapa.html', 'material.html', 'nodos.html', 'ordenes.html', 'planificar.html', 'rutas.html', 'tecnicos.html'];
  for (const page of appHtmlPages) {
    const html = fs.readFileSync(path.join(root, 'public', page), 'utf8');
    assert.ok(html.includes('id="netops-theme-pro-css"') && html.includes(`assets/css/theme-pro.css?v=${versionJson.assetTag}`), `${page} must preload theme-pro.css ${versionJson.assetTag} in <head>`);
    assert.ok(html.includes('class="topbar app-sidebar"'), `${page} must start with .topbar.app-sidebar to avoid sticky topbar flash`);
    assert.ok(html.includes('no-sidebar-transition'), `${page} must suppress sidebar transitions on initial paint`);
    assert.ok(html.includes('netops_boot_ui_prefs_v1'), `${page} must preload desktop custom accent/font scale in <head>`);
    assert.ok(html.includes('window.innerWidth <= 980') || html.includes('window.innerWidth<=980'), `${page} must apply collapsed sidebar check at <=980px before paint`);
  }
  const mapaHtml = fs.readFileSync(path.join(root, 'public/mapa.html'), 'utf8');
  assert.ok(!mapaHtml.includes('#082f50') && !mapaHtml.includes('--sidebar-open:316px'), 'mapa.html inline styles must not flash old dark navy wide sidebar');
  assert.ok(ordenesHtml.includes("k === 'residential'") && ordenesHtml.includes('document.body.dataset.detailKind'), 'ordenes.html must initialize detailKind and residential hero before paint');
  assert.ok(sidebarCss.includes('.topbar.app-sidebar:not(.is-sidebar-hydrated)') && commonSrc.includes('is-sidebar-hydrated'), 'Un-hydrated nav/sbar text must stay hidden until SVG icons hydrate');

  // 13. Full audit cleanup & functional improvements verification
  assert.ok(!fs.existsSync(path.join(root, 'public/assets/css/plan-static-layout.css')), 'Unused plan-static-layout.css must be removed');
  const resCss = fs.readFileSync(path.join(root, 'public/assets/css/residenciales.css'), 'utf8');
  assert.ok(!resCss.includes('residential-megas-add'), 'Removed megas CSS rule must be cleaned up');
  assert.ok(!apiSrc.includes('api.js cargado correctamente') && !commonSrc.includes('alert('), 'Debug banner logs and native alert() must be removed');
  const swSrc = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  assert.ok(swSrc.includes('https://cdn.jsdelivr.net') && swSrc.includes('/assets/js/dashboard.js'), 'sw.js must cache jsdelivr OCR CDN and module assets');
  const indexHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const loginHtml = fs.readFileSync(path.join(root, 'public/login.html'), 'utf8');
  const loginJs = fs.readFileSync(path.join(root, 'public/assets/js/login.js'), 'utf8');
  assert.ok(indexHtml.includes('/api/session'), 'index.html must redirect authenticated users smartly');
  assert.ok(loginHtml.includes('id="remember-me"') && !loginHtml.includes('sidebar-compact.css') && loginJs.includes('rememberMe'), 'login must wire rememberMe and drop unused sidebar-compact.css');

  // Verify Worker rememberMe cookie Max-Age=2592000 vs default Max-Age=28800
  const rememberRes = await callWorker('/api/login', { method: 'POST', body: JSON.stringify({ username: 'brayan', password: 'Brayan@123', rememberMe: true }) });
  assert.strictEqual(rememberRes.status, 200);
  assert.ok((rememberRes.headers.get('Set-Cookie') || '').includes('Max-Age=2592000'), 'rememberMe=true must set 30-day session cookie');
  const shortRes = await callWorker('/api/login', { method: 'POST', body: JSON.stringify({ username: 'brayan', password: 'Brayan@123', rememberMe: false }) });
  assert.strictEqual(shortRes.status, 200);
  assert.ok((shortRes.headers.get('Set-Cookie') || '').includes('Max-Age=28800'), 'rememberMe=false must set 8-hour session cookie');

  // 14. Clickable sortable table headers on Detalles de red / Físicos / Residenciales (only truly sortable columns)
  const sortSelectMock = { value: 'priority' };
  let loadOrderPageCalls = 0;
  let renderWOsCalls = 0;
  const sortSandbox = {
    activeOrderDetailKind: 'network',
    orderCurrentPage: 3,
    document: { getElementById: (id) => (id === 'wo-sort' ? sortSelectMock : null) },
    renderWOs: () => { renderWOsCalls += 1; },
    loadOrderPage: async () => { loadOrderPageCalls += 1; return true; },
    orderEscape: (v) => String(v ?? '')
  };
  vm.createContext(sortSandbox);
  vm.runInContext(extractFn(ordenesSrc, 'getOrderColumnSortState'), sortSandbox);
  vm.runInContext(extractFn(ordenesSrc, 'toggleOrderColumnSort'), sortSandbox);
  const ordenesModalsSrc = fs.readFileSync(path.join(root, 'public/assets/js/ordenes-modals.js'), 'utf8');
  vm.runInContext(extractFn(ordenesModalsSrc, 'renderOrderSortableHeader'), sortSandbox);
  vm.runInContext(extractFn(ordenesModalsSrc, 'renderOrdersTableHead'), sortSandbox);

  // Verify Folio, Detalle, Tipo, Acción are NOT sortable, while Zona, Lugar / Ubicación / Fechas, Cliente, Fecha y hora, Prioridad, Estado ARE sortable
  const netHeadHtml = sortSandbox.renderOrdersTableHead('newest');
  assert.ok(netHeadHtml.includes('data-sort-col="date"') && netHeadHtml.includes('data-sort-col="priority"') && netHeadHtml.includes('data-sort-col="status"') && netHeadHtml.includes('data-sort-col="zone"') && netHeadHtml.includes('data-sort-col="place"') && netHeadHtml.includes('data-sort-col="client"'));
  assert.ok(!netHeadHtml.includes('toggleOrderColumnSort(\'folio\')') && !netHeadHtml.includes('toggleOrderColumnSort(\'detail\')') && !netHeadHtml.includes('toggleOrderColumnSort(\'action\')'));
  sortSandbox.activeOrderDetailKind = 'physical';
  const physHeadHtml = sortSandbox.renderOrdersTableHead('priority_desc');
  assert.ok(physHeadHtml.includes('Ubicación / Fechas') && physHeadHtml.includes("toggleOrderColumnSort('date')") && physHeadHtml.includes('<th>Tipo</th>') && !physHeadHtml.includes("toggleOrderColumnSort('type')"));

  sortSandbox.toggleOrderColumnSort('date');
  assert.strictEqual(sortSelectMock.value, 'newest');
  assert.strictEqual(sortSandbox.orderCurrentPage, 1);
  sortSandbox.toggleOrderColumnSort('date');
  assert.strictEqual(sortSelectMock.value, 'oldest');
  sortSandbox.toggleOrderColumnSort('priority');
  assert.strictEqual(sortSelectMock.value, 'priority_desc');
  sortSandbox.toggleOrderColumnSort('priority');
  assert.strictEqual(sortSelectMock.value, 'priority_asc');
  sortSandbox.toggleOrderColumnSort('status');
  assert.strictEqual(sortSelectMock.value, 'status');
  sortSandbox.toggleOrderColumnSort('status');
  assert.strictEqual(sortSelectMock.value, 'status_desc');
  assert.strictEqual(renderWOsCalls, 6);
  assert.strictEqual(loadOrderPageCalls, 6);

  // Verify SQL /api/data sorting for network & physical columns (keeping workflow groups intact + sorting within each group)
  await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-net-sort-a', title: 'Sort A', clientName: 'Zara Perez', detailKind: 'network', status: 'pendiente', priority: 'baja', region: 'zumpango', createdAt: '2026-12-01T10:00:00.000Z' } }) }, adminCookie);
  await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-net-sort-c', title: 'Sort C', clientName: 'Ana Lopez', detailKind: 'network', status: 'pendiente', priority: 'muy_alta', region: 'acapulco', createdAt: '2026-12-20T10:00:00.000Z' } }) }, adminCookie);
  await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-net-sort-b', title: 'Sort B', clientName: 'Beto Ruiz', detailKind: 'network', status: 'completada', priority: 'muy_alta', region: 'acapulco', createdAt: '2026-12-25T10:00:00.000Z' } }) }, adminCookie);
  const netByDateOld = await (await callWorker('/api/data?part=operations&detailKind=network&sort=oldest&windowed=1&limit=100', {}, adminCookie)).json();
  const idxOldA = netByDateOld.workOrders.findIndex(w => w.id === 'wo-net-sort-a');
  const idxOldC = netByDateOld.workOrders.findIndex(w => w.id === 'wo-net-sort-c');
  const idxOldB = netByDateOld.workOrders.findIndex(w => w.id === 'wo-net-sort-b');
  assert.ok(idxOldA !== -1 && idxOldC !== -1 && idxOldB !== -1 && idxOldA < idxOldC && idxOldC < idxOldB, 'sort=oldest orders active older before newer while keeping Concluidos grouped at bottom');
  const netByPrioDesc = await (await callWorker('/api/data?part=operations&detailKind=network&sort=priority_desc&windowed=1&limit=100', {}, adminCookie)).json();
  assert.ok(netByPrioDesc.workOrders.findIndex(w => w.id === 'wo-net-sort-c') < netByPrioDesc.workOrders.findIndex(w => w.id === 'wo-net-sort-a'), 'sort=priority_desc puts muy_alta before baja inside active group');
  const netByPrioAsc = await (await callWorker('/api/data?part=operations&detailKind=network&sort=priority_asc&windowed=1&limit=100', {}, adminCookie)).json();
  assert.ok(netByPrioAsc.workOrders.findIndex(w => w.id === 'wo-net-sort-a') < netByPrioAsc.workOrders.findIndex(w => w.id === 'wo-net-sort-c'), 'sort=priority_asc puts baja before muy_alta inside active group');
  const netByStatusDesc = await (await callWorker('/api/data?part=operations&detailKind=network&sort=status_desc&windowed=1&limit=100', {}, adminCookie)).json();
  assert.ok(netByStatusDesc.workOrders.findIndex(w => w.id === 'wo-net-sort-b') < netByStatusDesc.workOrders.findIndex(w => w.id === 'wo-net-sort-a'), 'sort=status_desc puts completada before pendiente');
  assert.ok(ordenesModalsSrc.includes('const showTurnDividers = Boolean(activeOrderDetailKind === \'network\' && rows.length > 0 && networkGroupCounts);'), 'Network dividers (Pendientes/Corresponde/Concluidos) must stay visible on all sorts and filters');

  // 15. Residenciales KPI counters: hide De red, expose pendingInstallations / installedTotal / detailsTotal
  assert.ok(resCss.includes(':not([data-detail-kind="physical"]) #wo-stat-network-ref-card') && resCss.includes('display: none !important'), 'De red card must be hidden with !important outside physical view');
  assert.ok(ordenesHtml.includes('id="wo-stat-res-pending-card"') && ordenesHtml.includes('id="wo-stat-res-installed-card"') && ordenesHtml.includes('id="wo-stat-res-details-card"'), 'Residential KPI cards must exist in ordenes.html');
  const resBefore = (await (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=new&windowed=1&limit=10', {}, adminCookie)).json()).stats;
  await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-res-pend-1', title: 'Nueva inst', clientName: 'Luis Pend', detailKind: 'residential', category: 'instalacion_residencial', status: 'pendiente', priority: 'media' } }) }, adminCookie);
  await callWorker('/api/record', { method: 'POST', body: JSON.stringify({ listKey: 'workOrders', record: { id: 'wo-res-det-1', title: 'Detalle res', clientName: 'Luis Det', detailKind: 'residential', category: 'revision_router', status: 'pendiente', priority: 'media' } }) }, adminCookie);
  const resAfter = (await (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=new&windowed=1&limit=10', {}, adminCookie)).json()).stats;
  assert.strictEqual(resAfter.pendingInstallations, (Number(resBefore.pendingInstallations) || 0) + 1);
  assert.strictEqual(resAfter.installedTotal, Number(resBefore.installedTotal) || 0);
  assert.strictEqual(resAfter.detailsTotal, (Number(resBefore.detailsTotal) || 0) + 1);
  assert.strictEqual(resAfter.pendingInstallations + resAfter.installedTotal + resAfter.detailsTotal, resAfter.total);

  // 16. Functional suite: session revocation, password reset, recycle bin, user status/zone filters, instalacion_otro, CSVs, dashboard residential tab, route print/WhatsApp, exclusions respected
  // 16a. Immediate session revocation when user is deactivated
  const createTempUser = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'users',
      record: { id: 'u-temp-revoke', name: 'Temp Revoke', username: 'temprevoke', password: 'TempUser@123', role: 'soporte', active: true, zones: ['huitzuco'] }
    })
  }, adminCookie);
  assert.strictEqual(createTempUser.status, 200);
  const tempLoginRes = await callWorker('/api/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'temprevoke', password: 'TempUser@123' })
  });
  assert.strictEqual(tempLoginRes.status, 200);
  const tempCookie = (tempLoginRes.headers.get('Set-Cookie') || '').split(';')[0];
  const tempSessOkRes = await callWorker('/api/session', {}, tempCookie);
  assert.strictEqual(tempSessOkRes.status, 200, 'Active user session must return 200');
  const tempSessOk = await tempSessOkRes.json();
  assert.strictEqual(tempSessOk.ok, true, 'Active user session must authenticate');

  await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'users',
      record: { id: 'u-temp-revoke', name: 'Temp Revoke', username: 'temprevoke', role: 'soporte', active: false, status: 'inactivo', zones: ['huitzuco'] }
    })
  }, adminCookie);
  const tempSessRevokedRes = await callWorker('/api/session', {}, tempCookie);
  assert.strictEqual(tempSessRevokedRes.status, 401, 'Deactivated user session must be revoked immediately (401)');
  const tempRecordDenied = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'nodes', record: { id: 'nd-denied-revoked', nodeCode: 'X99', town: 'DENIED', zone: 'huitzuco' } })
  }, tempCookie);
  assert.strictEqual(tempRecordDenied.status, 401, 'Deactivated user API call must return 401');

  // 16b. Backend user status & zone filtering
  const inactiveUsersRes = await (await callWorker('/api/data?part=people&status=inactivo&zone=huitzuco', {}, adminCookie)).json();
  assert.ok(inactiveUsersRes.users.some(u => u.id === 'u-temp-revoke'), 'people query must filter status=inactivo and zone');

  // 16c. Password reset request creates admin notification safely
  const resetReqRes = await callWorker('/api/password-reset-request', {
    method: 'POST',
    body: JSON.stringify({ username: 'temprevoke', note: 'Olvide mi clave' })
  });
  assert.strictEqual(resetReqRes.status, 200);
  const resetJson = await resetReqRes.json();
  assert.strictEqual(resetJson.ok, true);

  // 16d. Admin recycle bin (/api/trash and /api/trash/restore)
  await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'nodes', record: { id: 'nd-trash-demo', nodeCode: 'T88', town: 'PAPELERA', zone: 'huitzuco', deletedAt: new Date().toISOString() } })
  }, adminCookie);
  const trashDeniedSoporte = await callWorker('/api/trash', {}, soporteCookie);
  assert.strictEqual(trashDeniedSoporte.status, 403, 'Non-admin cannot access /api/trash');
  const trashAdminRes = await (await callWorker('/api/trash', {}, adminCookie)).json();
  assert.ok(trashAdminRes.ok && trashAdminRes.items.some(i => i.id === 'nd-trash-demo' && i.listKey === 'nodes'), 'Deleted node must appear in /api/trash');
  const restoreRes = await callWorker('/api/trash/restore', {
    method: 'POST',
    body: JSON.stringify({ listKey: 'nodes', id: 'nd-trash-demo' })
  }, adminCookie);
  assert.strictEqual(restoreRes.status, 200);
  const restoreJson = await restoreRes.json();
  assert.strictEqual(restoreJson.ok, true);
  const trashAfterRestore = await (await callWorker('/api/trash', {}, adminCookie)).json();
  assert.ok(!trashAfterRestore.items.some(i => i.id === 'nd-trash-demo'), 'Restored node must leave /api/trash');

  // 16e. Residential instalacion_otro backend query & UI options
  await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-res-otro-1',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        visitType: 'instalacion_otro',
        clientName: 'Cliente Otro Monto',
        status: 'completada',
        technicianReport: { residentialInstallation: { installationCost: '1800', serialNumber: 'SN-OTRO-1' } }
      }
    })
  }, adminCookie);
  const otroFilterRes = await (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=installed&type=instalacion_otro&windowed=1&limit=50', {}, adminCookie)).json();
  assert.ok(otroFilterRes.workOrders.some(w => w.id === 'wo-res-otro-1'), 'type=instalacion_otro must match other installation amounts');

  // 16f. Static/UI verification of exclusions & added capabilities
  assert.ok(ordenesSrc.includes("['instalacion_otro', 'Otro monto / N/A']"), 'ordenes.js must expose instalacion_otro filter option');
  assert.ok(!ordenesSrc.includes('initOrderFontScale') && !ordenesSrc.includes('ensureOrderReviewDecisionModal'), 'Dead stubs must be removed from ordenes.js');
  assert.ok(ordenesHtml.includes('openTrashModal()'), 'ordenes.html must include Admin trash button');
  const antenasHtml = fs.readFileSync(path.join(root, 'public/antenas.html'), 'utf8');
  const nodosHtml = fs.readFileSync(path.join(root, 'public/nodos.html'), 'utf8');
  assert.ok(!antenasHtml.includes('openTrashModal()') && !nodosHtml.includes('openTrashModal()'), 'antenas.html & nodos.html must NOT include Papelera button per user request');
  assert.ok(ordenesModalsSrc.includes('async function shareOrderDetailWhatsApp(') && ordenesModalsSrc.includes('async function createOrderDetailSheetImage('), 'ordenes-modals.js must implement WhatsApp image share instead of printOrderDetailSheet');
  assert.ok(commonSrc.includes('function downloadCsvFile(') && commonSrc.includes('function openTrashModal('), 'common.js must export CSV and Trash helpers');
  const dashboardHtml = fs.readFileSync(path.join(root, 'public/dashboard.html'), 'utf8');
  const dashboardJs = fs.readFileSync(path.join(root, 'public/assets/js/dashboard.js'), 'utf8');
  assert.ok(dashboardHtml.includes('dashboard-tab-residential') && dashboardJs.includes('exportDashboardToCsv'), 'Dashboard must support Residenciales tab & CSV export');
  const historialJs = fs.readFileSync(path.join(root, 'public/assets/js/historial.js'), 'utf8');
  assert.ok(historialJs.includes('exportHistoryCsv') && historialJs.includes('netops_history_cache_v1'), 'Historial must support CSV export & offline cache');
  const usuariosJs = fs.readFileSync(path.join(root, 'public/assets/js/usuarios.js'), 'utf8');
  assert.ok(usuariosJs.includes('exportUsersCsv'), 'Usuarios must support CSV export');
  const materialJs = fs.readFileSync(path.join(root, 'public/assets/js/material.js'), 'utf8');
  assert.ok(materialJs.includes('exportMaterialCatalogCsv') && materialJs.includes('exportMaterialDispatchesCsv'), 'Material must support catalog & dispatch CSV exports');
  const antenasJs = fs.readFileSync(path.join(root, 'public/assets/js/antenas.js'), 'utf8');
  const nodosJs = fs.readFileSync(path.join(root, 'public/assets/js/nodos.js'), 'utf8');
  assert.ok(nodosJs.includes('function nodeRemoteParams('), 'nodos.js must define nodeRemoteParams');
  assert.ok(antenasJs.includes('exportAntennasCsv') && antenasJs.includes('renderAntennaDeletionRequests') && nodosJs.includes('exportNodesCsv'), 'Antenas & Nodos must expose CSV export & deletion requests');
  const planJs = fs.readFileSync(path.join(root, 'public/assets/js/planificar.js'), 'utf8');
  const planMapsJs = fs.readFileSync(path.join(root, 'public/assets/js/planificar-maps-modals.js'), 'utf8');
  const presetRoutesJs = fs.readFileSync(path.join(root, 'public/assets/js/preset-routes.js'), 'utf8');
  assert.ok(planJs.includes('getTechnicianDayProgressStats') && !planJs.includes("function checkTechnicianDailyStopsNotice() {\r\n    return;") && !planJs.includes("function checkTechnicianDailyStopsNotice() {\n    return;"), 'Planificar must implement real technician daily stop notice while keeping productivity briefings silenced');
  assert.ok(planMapsJs.includes('function printDesktopDayRoute(') && planMapsJs.includes('function copyDesktopDayRouteWhatsApp('), 'Planificar must support desktop route print & WhatsApp copy');
  assert.ok(presetRoutesJs.includes('rutas.html'), 'Preset routes modal must link to rutas.html CSV admin');

  // Verify explicitly excluded features remain untouched per user instruction
  assert.ok(!residencialesSrc.includes("userHasRole('administrador', 'admin', 'soporte')") || !extractFn(residencialesSrc, 'canCompleteResidentialInstallation').includes('soporte'), 'EXCLUSION: Soporte must NOT close pending residential installations');
  const mapaJs = fs.readFileSync(path.join(root, 'public/assets/js/mapa.js'), 'utf8');
  assert.ok(mapaJs.includes('exportMapVisibleCsv') && !mapaJs.includes('residencialesInstaladosLayer'), 'EXCLUSION: Mapa keeps only CSV export and no extra residential layer');

  // 17. Aesthetic overhaul: native 100% scale (no body zoom .8), Dark Mode, :focus-visible, uniform SVG icons, modernized rutas.html & labeled lightbox
  const styleCssAll = fs.readFileSync(path.join(root, 'public/assets/css/style.css'), 'utf8');
  const themeProAll = fs.readFileSync(path.join(root, 'public/assets/css/theme-pro.css'), 'utf8');
  assert.ok(!styleCssAll.includes('zoom:.8') && !ordersCssSrc.includes('125vw') && !ordersCssSrc.includes('125dvh'), 'Desktop zoom:0.8 hack and 125vw/125dvh compensations must be removed');
  assert.ok(!themeProAll.includes('html[data-theme="dark"]') && themeProAll.includes(':focus-visible') && themeProAll.includes('.netops-empty-state'), 'theme-pro.css must remove Dark Mode and keep :focus-visible rings and empty states');
  assert.ok(!commonSrc.includes('toggleNetopsThemeMode') && commonSrc.includes('function renderEmptyState(') && commonSrc.includes('evidence-viewer-caption-badge'), 'common.js must remove Dark Mode toggle and keep renderEmptyState and lightbox captions');
  assert.ok(ordenesModalsSrc.includes('function getOrderReportLabeledPhotos('), 'ordenes-modals.js must pass descriptive photo captions to lightbox');
  const rutasHtmlAll = fs.readFileSync(path.join(root, 'public/rutas.html'), 'utf8');
  const rutasJsAll = fs.readFileSync(path.join(root, 'public/assets/js/rutas.js'), 'utf8');
  assert.ok(rutasHtmlAll.includes('routes-hero') && rutasHtmlAll.includes('routes-shell-grid') && !rutasJsAll.includes('â€¹'), 'rutas.html & rutas.js must use modernized hero/grid UI without mojibake');
  for (const page of appHtmlPages) {
    const html = fs.readFileSync(path.join(root, 'public', page), 'utf8');
    assert.ok(html.includes('Manrope') && html.includes('Inter') && html.includes('Space+Mono'), `${page} must load unified font family trio`);
    assert.ok(!html.includes('netops_theme_mode_v1'), `${page} must not include removed Dark Mode bootstrap`);
  }

  // 18. Unread chat count stays 0 after opening even with future server/device timestamps
  const chatReadStore = new Map();
  const chatSandbox = {
    localStorage: {
      getItem: (k) => (chatReadStore.has(k) ? chatReadStore.get(k) : null),
      setItem: (k, v) => chatReadStore.set(k, String(v))
    },
    normalizeName: (s) => String(s || '').trim().toLowerCase(),
    getCurrentUser: () => ({ id: 'u-sop-1', username: 'soporte', name: 'Soporte Uno' }),
    document: { querySelectorAll: () => [] },
    state: { workOrders: [] }
  };
  vm.createContext(chatSandbox);
  vm.runInContext([
    extractFn(ordenesModalsSrc, '_orderChatReadStorageKeys'),
    extractFn(ordenesModalsSrc, '_readOrderChatState'),
    extractFn(ordenesModalsSrc, 'getOrderUnreadMessagesCount'),
    extractFn(ordenesModalsSrc, 'markOrderChatAsRead')
  ].join('\n'), chatSandbox);
  const futureMsgOrder = {
    id: 'wo-chat-skew-1',
    detailKind: 'network',
    followUps: [
      { id: 'f-1', action: 'chat_message', byId: 'u-att-1', byName: 'Atencion', at: new Date(Date.now() + 120000).toISOString(), note: 'Mensaje con reloj adelantado' },
      { id: 'f-2', action: 'chat_message', byId: 'u-sop-1', byName: 'Soporte Uno', at: new Date(Date.now() + 180000).toISOString(), note: 'Mi mensaje propio' }
    ]
  };
  assert.strictEqual(chatSandbox.getOrderUnreadMessagesCount(futureMsgOrder), 1, 'Before opening, 1 message from other party is unread');
  chatSandbox.markOrderChatAsRead(futureMsgOrder.id, chatSandbox.getCurrentUser(), futureMsgOrder);
  assert.strictEqual(chatSandbox.getOrderUnreadMessagesCount(futureMsgOrder), 0, 'After opening chat, unread count must be 0 even if message timestamp was ahead of device clock');

  // Verify unread count also respects server-side followUps action:'viewed' when localStorage is cleared/updated
  chatReadStore.clear();
  const viewedServerOrder = {
    id: 'wo-chat-server-view-1',
    detailKind: 'network',
    followUps: [
      { id: 'f-sv-1', action: 'chat_message', byId: 'u-att-1', byName: 'Atencion', at: '2026-12-30T10:00:00.000Z', note: 'Msg 1' },
      { action: 'viewed', byId: 'u-sop-1', byName: 'Soporte Uno', at: '2026-12-30T10:05:00.000Z' }
    ]
  };
  assert.strictEqual(chatSandbox.getOrderUnreadMessagesCount(viewedServerOrder), 0, 'Server viewed timestamp must clear unread badges across updates/devices');

  // 19. Detalles de red -> detalle_modem_red (min priority media + live read-only mirror in Residenciales/Detalles + chat redirect only)
  assert.ok(ordenesSrc.includes("['detalle_modem_red', 'Detalle de módem']"), 'ORDER_CATEGORIES_BY_KIND.network must include detalle_modem_red');
  assert.ok(ordenesHtml.includes(`v=${versionJson.assetTag}`) && mapaHtml.includes(`v=${versionJson.assetTag}`) && swSrc.includes(versionJson.staticCache), `Asset cache buster and Service Worker must match ${versionJson.assetTag}`);

  // 19a. Backend rejects prioridad 'baja' on detalle_modem_red and mirrors >= media into residentialView=details
  const modemLowRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-net-modem-low',
        detailKind: 'network',
        category: 'detalle_modem_red',
        priority: 'baja',
        status: 'pendiente',
        clientName: 'Cliente Baja Rechazada',
        description: 'Módem no debería aceptar baja',
        town: 'IGUALA'
      }
    })
  }, adminCookie);
  assert.strictEqual(modemLowRes.status, 400, 'Backend must reject detalle_modem_red with prioridad baja');
  const modemLowJson = await modemLowRes.json();
  assert.strictEqual(modemLowJson.errorCode, 'NETWORK_MODEM_PRIORITY_TOO_LOW');

  const modemOkRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-net-modem-mirror-1',
        detailKind: 'network',
        category: 'detalle_modem_red',
        priority: 'media',
        status: 'pendiente',
        clientName: 'Cliente Módem Red',
        description: 'LOS rojo en módem',
        town: 'HUITZUCO'
      }
    })
  }, adminCookie);
  assert.strictEqual(modemOkRes.status, 200, 'detalle_modem_red with prioridad media must succeed');

  const [netListData, physListData, resNewData, resInstData, resDetailsData] = await Promise.all([
    (await callWorker('/api/data?part=operations&detailKind=network&windowed=1&limit=50', {}, adminCookie)).json(),
    (await callWorker('/api/data?part=operations&detailKind=physical&windowed=1&limit=50', {}, adminCookie)).json(),
    (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=new&windowed=1&limit=50', {}, adminCookie)).json(),
    (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=installed&windowed=1&limit=50', {}, adminCookie)).json(),
    (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=details&windowed=1&limit=50', {}, adminCookie)).json()
  ]);
  assert.ok(netListData.workOrders.some(w => w.id === 'wo-net-modem-mirror-1'), 'detalle_modem_red must appear in Detalles de red');
  assert.ok(!physListData.workOrders.some(w => w.id === 'wo-net-modem-mirror-1'), 'detalle_modem_red must NOT leak into Detalles físicos');
  assert.ok(!resNewData.workOrders.some(w => w.id === 'wo-net-modem-mirror-1'), 'detalle_modem_red must NOT appear in Residenciales Nuevas instalaciones');
  assert.ok(!resInstData.workOrders.some(w => w.id === 'wo-net-modem-mirror-1'), 'detalle_modem_red must NOT appear in Residenciales Instalados');
  const mirroredInitial = resDetailsData.workOrders.find(w => w.id === 'wo-net-modem-mirror-1');
  assert.ok(mirroredInitial && mirroredInitial.priority === 'media', 'detalle_modem_red must mirror live inside Residenciales -> Detalles');
  assert.ok((resDetailsData.stats?.detailsTotal || 0) >= 1 && (resDetailsData.stats?.detailsPending || 0) >= 1, 'Residential details stats must include mirrored modem network detail');

  // Update status and priority in network and verify Residenciales -> Detalles stays live in sync
  const modemUpdateRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-net-modem-mirror-1',
        detailKind: 'network',
        category: 'detalle_modem_red',
        priority: 'alta',
        status: 'en_revision',
        assignedUserName: 'Soporte Demo',
        reviewOpenedByName: 'Soporte Demo',
        clientName: 'Cliente Módem Red',
        description: 'LOS rojo en módem (actualizado)',
        town: 'HUITZUCO'
      }
    })
  }, adminCookie);
  assert.strictEqual(modemUpdateRes.status, 200);
  const resDetailsUpdated = await (await callWorker('/api/data?part=operations&detailKind=residential&residentialView=details&windowed=1&limit=50', {}, adminCookie)).json();
  const mirroredUpdated = resDetailsUpdated.workOrders.find(w => w.id === 'wo-net-modem-mirror-1');
  assert.ok(mirroredUpdated && mirroredUpdated.priority === 'alta' && mirroredUpdated.status === 'en_revision', 'Mirrored detail must reflect network priority and status updates live');

  // 19b. Client VM verification: priority floor + read-only mirrored row with only Ir al chat (Red) redirect button
  const bajaOpt = { value: 'baja', disabled: false, hidden: false };
  const prioEl = { value: 'baja', querySelector: (sel) => (sel === 'option[value="baja"]' ? bajaOpt : null) };
  const catEl = { value: 'detalle_modem_red' };
  const prioLbl = { innerHTML: 'Prioridad' };
  const wrapMock = { innerHTML: '' };
  const modemUiSandbox = {
    window: { netopsPageMeta: { operations: { total: 2, offset: 0, limit: 15 } } },
    activeOrderDetailKind: 'residential',
    residentialView: 'details',
    selectedOrderRowId: '',
    orderCurrentPage: 1,
    orderRowsPerPage: 15,
    filterOnlyMyAssignments: false,
    activeOrderFilters: { status: new Set(), type: new Set(), date: new Set(), assignee: new Set(), zone: new Set(), priority: new Set(), category: new Set(), creator: new Set() },
    NETWORK_MODEM_DETAIL_CATEGORY: 'detalle_modem_red',
    state: {
      workOrders: [
        mirroredUpdated,
        {
          id: 'wo-res-native-1',
          detailKind: 'residential',
          category: 'detalle_modem_residencial',
          status: 'pendiente',
          priority: 'baja',
          clientName: 'Cliente Nativo Res',
          description: 'Cambio de ubicación módem',
          town: 'TEPECOACUILCO',
          createdAt: new Date().toISOString()
        }
      ],
      nodes: [],
      equipment: [],
      users: []
    },
    REGS: [],
    document: {
      getElementById: (id) => {
        if (id === 'wo-category') return catEl;
        if (id === 'wo-priority') return prioEl;
        if (id === 'wo-priority-label') return prioLbl;
        if (id === 'wo-detail-kind') return { value: 'network' };
        if (id === 'wo-priority-minutes') return { value: '' };
        if (id === 'wo-sort') return { value: 'priority' };
        if (id === 'orders-table') return wrapMock;
        return null;
      }
    },
    orderEscape: (v) => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])),
    normalizeName: (v) => String(v || '').trim().toLowerCase(),
    userHasRole: (...roles) => roles.includes('administrador') || roles.includes('admin'),
    getCurrentUser: () => ({ id: 'admin-1', role: 'administrador', name: 'Admin' }),
    getOrderTarget: () => ({ zone: 'norte' }),
    getZoneLabel: (z) => z || 'Norte',
    getOrderPlace: (o) => o.town || 'General',
    getOrderFolio: (o) => (o.detailKind === 'network' ? `RED-${o.id.slice(-6)}` : `DET-${o.id.slice(-6)}`),
    getOrderCategory: (o) => o.category,
    getOrderDetailKind: (o) => (o.detailKind || 'physical'),
    orderCategoryLabel: (c) => (c === 'detalle_modem_red' || c === 'detalle_modem_residencial' ? 'Detalle de módem' : c),
    isInformationalNonDetailCategory: () => false,
    isConfirmedUnresolvableOrder: () => false,
    getOrderStatusMeta: (o) => ({ label: o.status === 'en_revision' ? 'En atención' : 'Pendiente', className: 'is-pending' }),
    isNetworkSupportToAttention: () => false,
    getNetworkOrderTurnGroup: () => ({ group: 'my_action', rank: 0, label: 'Pendientes' }),
    getOrderLifecycleRank: () => 0,
    getOrderPriorityRank: (o) => (o.priority === 'alta' ? 1 : o.priority === 'media' ? 2 : 3),
    getOrderPendingUserAction: () => ({ requiresMyAction: true, waitingOther: false, badge: 'Pendiente atención', kind: 'action' }),
    renderSentToPhysicalBadge: () => '',
    renderUserColorChip: (n) => `<span>${n}</span>`,
    isReviewerInTargetArea: () => true,
    orderActionIcon: (t) => `[${t}]`,
    getOrderReportPhotos: () => [],
    canEditOrder: () => true,
    canCompleteResidentialInstallation: () => true,
    isResidentialMissingAdminData: () => false,
    isOpenOrder: (o) => o.status !== 'completada',
    getOrderUnreadMessagesCount: () => 2,
    renderOrderStats: () => {},
    renderOrdersTableHead: () => '<thead><tr><th>Mock</th></tr></thead>',
    renderOrderPagination: () => '',
    pl: (p) => p,
    vl: (v) => v,
    formatOrderDate: () => '29 dic',
    formatOrderTime: () => '10:00',
    updateWOPriorityReminderHint: () => {}
  };
  vm.createContext(modemUiSandbox);
  vm.runInContext([
    extractFn(ordenesSrc, 'isNetworkModemDetailCategory'),
    extractFn(ordenesSrc, 'isMirroredNetworkModemOrder'),
    extractFn(ordenesSrc, 'getOrderDisplayType'),
    extractFn(ordenesSrc, 'syncWOPriorityConstraintsForCategory'),
    extractFn(ordenesSrc, 'filteredOrders'),
    extractFn(residencialesSrc, 'matchesResidentialView'),
    extractFn(ordenesModalsSrc, 'isMirroredModemInResidentialView'),
    extractFn(ordenesModalsSrc, 'renderWOsImpl')
  ].join('\n'), modemUiSandbox);

  modemUiSandbox.syncWOPriorityConstraintsForCategory();
  assert.strictEqual(bajaOpt.disabled, true, 'baja option must be disabled for detalle_modem_red');
  assert.strictEqual(bajaOpt.hidden, true, 'baja option must be hidden for detalle_modem_red');
  assert.strictEqual(prioEl.value, 'media', 'priority bajar must auto-promote to media for detalle_modem_red');
  assert.ok(prioLbl.innerHTML.includes('mínimo Media'), 'Priority label must display minimum media hint');

  catEl.value = 'sin_internet';
  modemUiSandbox.syncWOPriorityConstraintsForCategory();
  assert.strictEqual(bajaOpt.disabled, false, 'baja option must re-enable for other network categories');

  assert.strictEqual(modemUiSandbox.matchesResidentialView(mirroredUpdated, 'details'), true);
  assert.strictEqual(modemUiSandbox.matchesResidentialView(mirroredUpdated, 'new'), false);
  assert.strictEqual(modemUiSandbox.matchesResidentialView(mirroredUpdated, 'installed'), false);

  modemUiSandbox.renderWOsImpl();
  const mirroredRowMatch = wrapMock.innerHTML.match(/<tr[^>]*data-order-id="wo-net-modem-mirror-1"[\s\S]*?<\/tr>/);
  assert.ok(mirroredRowMatch, 'Mirrored modem network order must render inside Residenciales -> Detalles');
  const mirroredRowHtml = mirroredRowMatch[0];
  assert.ok(mirroredRowHtml.includes('openModemNetworkChatRedirect(\'wo-net-modem-mirror-1\')') && mirroredRowHtml.includes('Ir al chat (Red)'), 'Mirrored row must render redirect button to network chat');
  assert.ok(mirroredRowHtml.includes('Desde Red') && mirroredRowHtml.includes('Detalle de red') && mirroredRowHtml.includes('net-unread-chat-dot'), 'Mirrored row must display read-only network markers and unread count');
  for (const forbidden of ['order-edit-action', 'order-complete-action', 'order-delete-action', 'order-reopen-action', 'net-btn-retake', 'net-btn-reassign', 'order-view-report', 'order-action-needed-pill']) {
    assert.ok(!mirroredRowHtml.includes(forbidden), `Mirrored row in Residenciales -> Detalles must NOT expose action control: ${forbidden}`);
  }
  const nativeResRowMatch = wrapMock.innerHTML.match(/<tr[^>]*data-order-id="wo-res-native-1"[\s\S]*?<\/tr>/);
  assert.ok(nativeResRowMatch && nativeResRowMatch[0].includes('order-complete-action') && nativeResRowMatch[0].includes('order-edit-action'), 'Native residential detail row must keep its normal action buttons');

  // 20. Fullscreen map keeps search, Ver nombres de pueblos, filters, and toolbar controls visible
  const mapToolbarCss = fs.readFileSync(path.join(root, 'public/assets/css/map-toolbar-compact.css'), 'utf8');
  const mapRespCss = fs.readFileSync(path.join(root, 'public/assets/css/map-responsive.css'), 'utf8');
  const expandedToolbarMatch = mapToolbarCss.match(/body\.map-page\.map-app-expanded[\s\S]*?#map-card\.map-card\.map-main-card\s+\.map-toolbar\s*\{([^}]*)\}/);
  assert.ok(expandedToolbarMatch && expandedToolbarMatch[1].includes('display:flex!important') && !expandedToolbarMatch[1].includes('display:none'), 'Fullscreen map must keep .map-toolbar visible with search, filters, and Ver nombres de pueblos');
  assert.ok(mapToolbarCss.includes('#map-exit-fullscreen-btn') && mapToolbarCss.includes('.map-expand-button.is-expanded'), 'Fullscreen must style inline toolbar exit button without overlapping corner overlay');
  assert.ok(mapRespCss.includes('#map-activity-filter'), 'map-responsive.css must layout #map-activity-filter cleanly across breakpoints');
  assert.ok(mapaHtml.includes('id="map-search"') && mapaHtml.includes('id="map-show-labels"') && mapaHtml.includes('id="map-zone-filter"') && mapaHtml.includes('id="map-activity-filter"'), 'mapa.html toolbar must keep all controls inside #map-card');

  const expandBtnMock = { classList: { toggle: (c, v) => { expandBtnMock._expanded = Boolean(v); } }, title: '', setAttribute: (k, v) => { expandBtnMock._aria = v; }, innerHTML: '', _expanded: false };
  const fsExitOverlayMock = { hidden: false };
  let invalidatedCount = 0;
  const mapaFsSandbox = {
    document: {
      body: { classList: { toggle: (c, v) => { mapaFsSandbox._bodyExpanded = Boolean(v); } } },
      getElementById: (id) => (id === 'map-card' ? { querySelector: (sel) => (sel === '.map-expand-button' ? expandBtnMock : null) } : (id === 'map-exit-fullscreen-btn' ? fsExitOverlayMock : null))
    },
    mapaView: { invalidateSize: () => { invalidatedCount += 1; } },
    setTimeout: (fn) => fn(),
    _bodyExpanded: false
  };
  vm.createContext(mapaFsSandbox);
  vm.runInContext(extractFn(mapaJs, 'syncMapExpandedUI'), mapaFsSandbox);
  mapaFsSandbox.syncMapExpandedUI(true);
  assert.strictEqual(mapaFsSandbox._bodyExpanded, true);
  assert.strictEqual(expandBtnMock._expanded, true);
  assert.ok(expandBtnMock.innerHTML.includes('Salir') && expandBtnMock.title.includes('Salir de pantalla completa'));
  assert.strictEqual(fsExitOverlayMock.hidden, true, 'Redundant overlapping top-right exit button must stay hidden while toolbar is visible');
  assert.ok(invalidatedCount >= 1, 'Leaflet invalidateSize must run when toggling fullscreen');

  // 21. Planificar Admin/Soporte audit fixes: Vista mapa zoom bounds reject Peru outliers + clean header + plan/stop save integrity
  const planHtmlAll = fs.readFileSync(path.join(root, 'public/planificar.html'), 'utf8');
  const planUiV2Css = fs.readFileSync(path.join(root, 'public/assets/css/plan-ui-v2.css'), 'utf8');
  assert.ok(planHtmlAll.includes(`v=${versionJson.assetTag}`), `planificar.html must load ${versionJson.assetTag} assets`);
  assert.ok(!styleCssAll.includes('#plan-map-fullscreen-mo.plan-map-fullscreen-modal.open.is-true-fullscreen .plan-fullscreen-head > div:first-child {\n  display: none !important;'), 'True fullscreen header must keep route info and Google Maps button accessible');
  assert.ok(planUiV2Css.includes('.plan-board-header-banner') && styleCssAll.includes('.plan-fullscreen-meta-row') && styleCssAll.includes('.plan-fs-close-btn'), 'Planificar and Vista mapa header layout styles must be present');
  assert.ok(planificarSrc.includes('async function saveStopEdits()') && planificarSrc.includes("String(rawTarget).startsWith('gp:')"), 'saveStopEdits must await saveDB and move stops between general plans cleanly');
  assert.ok(planificarSrc.includes('function savePlanStop()') && planificarSrc.includes('function addEquipmentStopFromMap(') && planificarSrc.includes('Promise.resolve(saveDB()).then('), 'Stop mutation functions must verify saveDB completion and save offline snapshot');
  assert.ok(!planificarSrc.includes("'Solo un administrador puede"), 'Support/Admin permission messages must include Soporte alongside Administrador');

  let fittedBoundsPts = [];
  let setViewArgs = null;
  const planZoomEls = {
    'plan-fullscreen-activity-filter': { value: 'none' },
    'plan-fullscreen-catalog-info': { textContent: '', insertAdjacentHTML: () => {} },
    'plan-fullscreen-route-info': { textContent: '', insertAdjacentHTML: () => {} },
    'plan-fullscreen-icons-btn': { textContent: '', classList: { toggle: () => {} } },
    'plan-fullscreen-names-btn': { textContent: '', classList: { toggle: () => {} } },
    'plan-fullscreen-stop-names-btn': { textContent: '', classList: { toggle: () => {} } },
    'plan-fullscreen-map': { classList: { toggle: () => {}, add: () => {}, remove: () => {} } }
  };
  const planZoomLayer = () => ({ clearLayers: () => {}, addTo: () => {}, bringToFront: () => {} });
  const planZoomSandbox = {
    SHARED_PLAN_ID: '__shared__',
    selectedTechId: '__shared__',
    selectedGeneralPlanId: 'gp-zoom-1',
    planFullscreenRouteRenderId: 0,
    planFullscreenIconsMode: false,
    planFullscreenNamesVisible: false,
    planFullscreenStopNamesVisible: true,
    planFullscreenEntityMarkers: [],
    planFullscreenRouteLayer: planZoomLayer(),
    planFullscreenLinkLayer: planZoomLayer(),
    planFullscreenMarkerLayer: planZoomLayer(),
    planFullscreenLayerGroup: planZoomLayer(),
    planFullscreenDirectRouteLayer: null,
    planMapExpanded: false,
    state: {
      equipment: [
        { id: 'eq-guerrero', name: 'Torre Chilpancingo', lat: 17.55, lng: -99.50 },
        { id: 'eq-peru-outlier', name: 'Antena Mala Peru', lat: -12.0464, lng: -77.0428 }
      ],
      nodes: [
        { id: 'nd-balsamar', nodeCode: 'R20', town: 'BALSAMAR', zone: 'centro', lat: 17.65, lng: -99.65 },
        { id: 'nd-peru-outlier', nodeCode: 'R99', town: 'LIMA BAD', zone: 'centro', lat: -12.05, lng: -77.04 }
      ],
      workOrders: [],
      weekPlan: {
        __shared__: {
          _generalPlans: [{
            id: 'gp-zoom-1',
            name: 'Ruta Guerrero',
            stops: [{ id: 'st-1', nodeId: 'nd-balsamar', name: 'R20 BALSAMAR', lat: 17.65, lng: -99.65 }]
          }]
        }
      }
    },
    L: {
      latLngBounds: () => ({ _pts: [], extend(p) { this._pts.push(p); }, isValid() { return this._pts.length > 0; } }),
      divIcon: o => o,
      marker: () => { const m = { addTo() { return m; }, bindPopup() { return m; }, getElement() { return null; } }; return m; },
      polyline: () => ({ addTo() { return this; }, bindPopup() { return this; } })
    },
    planFullscreenMap: {
      _netopsHasFit: false,
      getSize: () => ({ x: 1280, y: 800 }),
      fitBounds: (b) => { fittedBoundsPts = (b._pts || []).slice(); },
      setView: (...args) => { setViewArgs = args; },
      removeLayer: () => {},
      getPane: () => ({ style: {} }),
      createPane: () => ({ style: {} })
    },
    document: {
      getElementById: (id) => planZoomEls[id] || null,
      querySelectorAll: () => []
    },
    safeFloat: (v) => (v === null || v === undefined || v === '' ? NaN : parseFloat(v)),
    escapeHtml: s => String(s ?? ''),
    escapeAttr: s => String(s ?? ''),
    getZoneLabel: z => z || '',
    getNodeLabel: n => `${n.nodeCode} ${n.town}`,
    formatPlanNodeMapLabel: n => `${n.nodeCode} ${n.town}`,
    getPlanMapStops: () => planZoomSandbox.state.weekPlan.__shared__._generalPlans[0].stops,
    getStopCurrentPosition: s => ({ lat: s.lat, lng: s.lng }),
    getDrivingDirectionsUrl: () => '',
    getPlanMapStopDisplayName: s => s.name,
    getPlanningMapStatus: () => ({ color: '#22c55e', label: 'Despejado' }),
    getPlanFullscreenResidentialEntityIds: () => ({ equipment: new Set(), node: new Set() }),
    getPlanFullscreenActivityPendingCounts: () => ({ equipment: new Map(), node: new Map() }),
    getEquipmentLinkedNodeIds: () => [],
    renderMapEntityDetailStats: () => '',
    canManagePlanStops: () => true,
    ensurePlanFullscreenPanes: () => {},
    updatePlanFullscreenIconsButton: () => {},
    ensureRoutePointsStartAtWiFiMex: pts => pts,
    drawFullscreenOrderedRoute: async () => null,
    renderPlanFullscreenConnections: () => {},
    makePlanFullscreenFastEntityIcon: () => ({}),
    makePlanFullscreenFastStopIcon: () => ({}),
    applyPlanFullscreenNamesVisibility: () => {},
    setTimeout: (fn) => 1
  };
  vm.createContext(planZoomSandbox);
  vm.runInContext([
    extractFn(planificarSrc, 'isPlausibleRegionalCoord'),
    'async ' + extractFn(planificarSrc, 'renderPlanFullscreenMap')
  ].join('\n'), planZoomSandbox);
  await planZoomSandbox.renderPlanFullscreenMap(true);
  assert.ok(fittedBoundsPts.length > 0 && fittedBoundsPts.every(([lat, lng]) => lat > 14 && lng < -86), 'Vista mapa with active stops must fit ONLY active route stops and NEVER stretch to Peru outlier');
  assert.strictEqual(planZoomSandbox.isPlausibleRegionalCoord(-12.0464, -77.0428), false, 'Peru coordinates must be rejected as out-of-region outliers');
  assert.strictEqual(planZoomSandbox.isPlausibleRegionalCoord(17.65, -99.65), true, 'Guerrero coordinates must pass regional bounds check');

  // Empty plan fallback must also ignore Peru outlier in catalog
  fittedBoundsPts = [];
  planZoomSandbox.state.weekPlan.__shared__._generalPlans[0].stops = [];
  await planZoomSandbox.renderPlanFullscreenMap(true);
  assert.ok(fittedBoundsPts.length === 2 && fittedBoundsPts.every(([lat]) => lat > 14), 'Vista mapa without stops must fit regional catalog points and still ignore Peru outlier');

  // 22. Audit completeness fixes: coord validation, detalle_modem_red in antenas/nodos, rutas->mapa handoff,
  //     Dashboard residential installed view, 409 conflict detection, D1 rate limiting, Web Push, Admin backup & R2 check
  const antenasSrc = fs.readFileSync(path.join(root, 'public/assets/js/antenas.js'), 'utf8');
  const nodosSrc = fs.readFileSync(path.join(root, 'public/assets/js/nodos.js'), 'utf8');
  const rutasSrc = fs.readFileSync(path.join(root, 'public/assets/js/rutas.js'), 'utf8');
  const dashHtml = fs.readFileSync(path.join(root, 'public/dashboard.html'), 'utf8');
  const dashSrc = fs.readFileSync(path.join(root, 'public/assets/js/dashboard.js'), 'utf8');

  // 22a. Coordinate validator + outlier filter in Antenas/Pueblos + mapa.js fitAllMap outlier guard
  const coordSandbox = { window: {} };
  vm.createContext(coordSandbox);
  vm.runInContext([
    extractFn(commonSrc, 'isPlausibleRegionalCoord'),
    extractFn(commonSrc, 'validateRegionalCoordinates')
  ].join('\n'), coordSandbox);
  assert.strictEqual(coordSandbox.validateRegionalCoordinates(17.65, -99.65).valid, true);
  assert.strictEqual(coordSandbox.validateRegionalCoordinates(-12.0464, -77.0428).reason, 'out_of_region');
  assert.strictEqual(coordSandbox.validateRegionalCoordinates(-99.65, 17.65).reason, 'swapped');
  assert.strictEqual(coordSandbox.validateRegionalCoordinates(17.65, 99.65).reason, 'positive_lng');
  assert.ok(antenasSrc.includes('validateRegionalCoordinates') && antenasSrc.includes('filterOutOfRegionAntennas'));
  assert.ok(nodosSrc.includes('validateRegionalCoordinates') && nodosSrc.includes('filterOutOfRegionNodes'));
  assert.ok(mapaJs.includes('loadAndRenderSelectedRoute') && mapaJs.includes('isPlausibleRegionalCoord(pt.lat, pt.lng)'));

  const peruNodeRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'nodes',
      record: { id: 'nd-peru-outlier', nodeCode: 'R999', town: 'OUTLIER LIMA', lat: -12.0464, lng: -77.0428, zone: 'zona_1', status: 'activo' }
    })
  }, adminCookie);
  assert.strictEqual(peruNodeRes.status, 200);
  const outNodesRes = await callWorker('/api/data?part=nodes&windowed=1&priority=fuera_region', {}, adminCookie);
  const outNodesData = await outNodesRes.json();
  assert.ok((outNodesData.nodes || []).some(n => n.id === 'nd-peru-outlier'), 'D1 priority=fuera_region must isolate out-of-region coordinates');
  assert.ok(Number(outNodesData.stats?.outOfRegion) >= 1, 'D1 stats.outOfRegion must count outlier nodes');

  // 22b. detalle_modem_red parity in Antenas/Pueblos + common.js
  assert.ok(commonSrc.includes("['detalle_modem_red', 'Detalle de módem']") && commonSrc.includes('function syncModemDetailPriorityConstraint'));
  assert.ok(antenasSrc.includes('syncModemDetailPriorityConstraint') && antenasSrc.includes("category).toLowerCase() === 'detalle_modem_red'"));
  assert.ok(nodosSrc.includes('syncModemDetailPriorityConstraint') && nodosSrc.includes("category).toLowerCase() === 'detalle_modem_red'"));

  // 22c. rutas -> mapa route handoff & selectedRouteId banner
  assert.ok(rutasSrc.includes('mapa.html?routeId=') && !rutasSrc.includes('// Se puede llamar desde mapa.js'));
  assert.ok(mapaHtml.includes('id="map-selected-route-bar"') && mapaJs.includes('centerSelectedMapRoute') && mapaJs.includes('clearSelectedMapRoute'));

  // 22d. Dashboard Residenciales instalados view/filters (keeping Soporte pending closure forbidden)
  assert.ok(dashHtml.includes('id="dashboard-residential-installed-panel"') && dashHtml.includes('id="dash-res-cost"') && dashHtml.includes('id="dash-res-cutoff"'));
  assert.ok(dashSrc.includes('exportResidentialInstalledCsv') && dashSrc.includes('renderDashboardResidentialInstalledPanel'));
  assert.ok(residencialesSrc.includes('function canCompleteResidentialInstallation(order)') && residencialesSrc.includes("userHasRole('administrador', 'admin', 'tecnico')") && !residencialesSrc.match(/canCompleteResidentialInstallation\([^)]*\)\s*\{\s*return\s+true/));
  const resInstSeed = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-res-dash-1',
        detailKind: 'residential',
        category: 'instalacion_residencial',
        status: 'completada',
        clientName: 'Cliente Dashboard Res',
        clientPhone: '7331112233',
        town: 'CHILAPA',
        region: 'zona_1',
        completedAt: '2026-12-20T18:00:00.000Z',
        updatedAt: '2026-12-20T18:00:00.000Z',
        technicianReport: {
          result: 'terminado',
          completedByName: 'Tec Test',
          completedAt: '2026-12-20T18:00:00.000Z',
          residentialInstallation: {
            customerName: 'Cliente Dashboard Res',
            ip: '10.240.99.55',
            serialNumber: 'ZTEG99887766',
            installationCost: '1500',
            equipmentCount: '2',
            cutoff: '15 AL 20',
            serviceType: 'CONTRATO',
            installationDate: '2026-12-20'
          }
        }
      }
    })
  }, adminCookie);
  assert.strictEqual(resInstSeed.status, 200);
  const dashLiteRes = await callWorker('/api/data?part=operations&detailKind=residential&dashboardLite=1&windowed=1&scoped=1', {}, adminCookie);
  const dashLiteData = await dashLiteRes.json();
  const resLiteRow = (dashLiteData.workOrders || []).find(w => w.id === 'wo-res-dash-1');
  assert.ok(resLiteRow?.technicianReport?.residentialInstallation?.serialNumber === 'ZTEG99887766', 'dashboardLite must return lightweight residentialInstallation fields');
  assert.strictEqual(resLiteRow.technicianReport.residentialInstallation.installationCost, '1500');

  // 22e. Optimistic concurrency conflict detection (HTTP 409 CONFLICT_STALE_RECORD)
  const conflictCreate = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-conflict-test',
        detailKind: 'physical',
        category: 'alineacion_antena',
        title: 'Antena Base V1',
        priority: 'media',
        status: 'pendiente',
        updatedAt: '2026-12-29T10:00:00.000Z'
      }
    })
  }, adminCookie);
  assert.strictEqual(conflictCreate.status, 200);
  const conflictFreshUpdate = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-conflict-test',
        detailKind: 'physical',
        category: 'alineacion_antena',
        title: 'Antena Actualizada Por Soporte V2',
        priority: 'alta',
        status: 'pendiente',
        _baseUpdatedAt: '2026-12-29T10:00:00.000Z',
        updatedAt: '2026-12-29T10:05:00.000Z'
      }
    })
  }, soporteCookie);
  assert.strictEqual(conflictFreshUpdate.status, 200);
  const staleOverwrite = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: {
        id: 'wo-conflict-test',
        detailKind: 'physical',
        category: 'alineacion_antena',
        title: 'Edicion Vieja Que Sobrescribiria V2',
        priority: 'baja',
        status: 'pendiente',
        _baseUpdatedAt: '2026-12-29T10:00:00.000Z',
        updatedAt: '2026-12-29T10:06:00.000Z'
      }
    })
  }, adminCookie);
  assert.strictEqual(staleOverwrite.status, 409, 'Stale _baseUpdatedAt write must return HTTP 409');
  const staleBody = await staleOverwrite.json();
  assert.strictEqual(staleBody.errorCode, 'CONFLICT_STALE_RECORD');
  assert.strictEqual(staleBody.latestRecord?.title, 'Antena Actualizada Por Soporte V2');
  assert.ok(apiSrc.includes('attachOptimisticBaseTimestamp') && apiSrc.includes('applyConflictLatestRecord'));

  // 22f. Persistent D1 login_rate_limits (429 after 15 bad attempts + reset on valid login)
  for (let i = 0; i < 15; i += 1) {
    const badRes = await callWorker('/api/login', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.77' },
      body: JSON.stringify({ username: 'brayan', password: 'WrongPassword!' })
    });
    assert.strictEqual(badRes.status, 401);
  }
  const rateBlocked = await callWorker('/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '203.0.113.77' },
    body: JSON.stringify({ username: 'brayan', password: 'WrongPassword!' })
  });
  assert.strictEqual(rateBlocked.status, 429, '16th failed login must trigger D1 persistent 429 rate limit');
  const rlRow = sqlite.prepare("SELECT attempts FROM login_rate_limits WHERE rate_key = 'login:203.0.113.77'").get();
  assert.strictEqual(Number(rlRow?.attempts), 15);
  const clearIpOk = await callWorker('/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '203.0.113.78' },
    body: JSON.stringify({ username: 'brayan', password: 'Brayan@123' })
  });
  assert.strictEqual(clearIpOk.status, 200);

  // 22g. Web Push VAPID encryption & /api/push/* D1 lifecycle
  const webPushMod = await import(pathToFileURL(path.join(root, 'web-push-crypto.js')).href);
  const kpPush = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pubPush = webPushMod.encodeBase64UrlBytes(new Uint8Array(await crypto.subtle.exportKey('raw', kpPush.publicKey)));
  const authSecret = webPushMod.encodeBase64UrlBytes(crypto.getRandomValues(new Uint8Array(16)));
  const encryptedBytes = await webPushMod.encryptWebPushPayload({ title: 'Test Push', orderId: 'wo-1' }, pubPush, authSecret);
  assert.ok(encryptedBytes instanceof Uint8Array && encryptedBytes.length > 86, 'RFC 8291 aes128gcm ciphertext + header must be generated cleanly');
  const vapidKeys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const vapidJwk = await crypto.subtle.exportKey('jwk', vapidKeys.privateKey);
  const rawVapidPub = webPushMod.encodeBase64UrlBytes(new Uint8Array(await crypto.subtle.exportKey('raw', vapidKeys.publicKey)));
  const hdrs = await webPushMod.buildVapidHeaders('https://fcm.googleapis.com/fcm/send/abc', {
    publicKey: rawVapidPub,
    privateKey: vapidJwk.d
  });
  assert.ok(hdrs.Authorization.startsWith('vapid t=') && hdrs.Authorization.includes(`k=${rawVapidPub}`));

  const pushKeyRes = await callWorker('/api/push/public-key', {}, adminCookie);
  const pushKeyData = await pushKeyRes.json();
  assert.strictEqual(pushKeyData.ok, true);
  assert.strictEqual(pushKeyData.enabled, false, 'Without VAPID keys env, enabled must safely report false');

  const subRes = await callWorker('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      subscription: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-1',
        keys: { p256dh: pubPush, auth: authSecret }
      }
    })
  }, adminCookie);
  assert.strictEqual(subRes.status, 200);
  const pushCountAfterSub = sqlite.prepare('SELECT COUNT(*) AS c FROM push_subscriptions').get().c;
  assert.strictEqual(Number(pushCountAfterSub), 1);
  const unsubRes = await callWorker('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-1' })
  }, adminCookie);
  assert.strictEqual(unsubRes.status, 200);
  assert.strictEqual(Number(sqlite.prepare('SELECT COUNT(*) AS c FROM push_subscriptions').get().c), 0);

  // 22h. Admin full D1 JSON backup export (redacted passwords) + R2 readiness guard
  const backupSoporteRes = await callWorker('/api/admin/export-backup', {}, soporteCookie);
  assert.strictEqual(backupSoporteRes.status, 403, 'Soporte must not export full DB backup');
  const backupAdminRes = await callWorker('/api/admin/export-backup', {}, adminCookie);
  assert.strictEqual(backupAdminRes.status, 200, 'Admin must download full JSON backup');
  assert.ok(String(backupAdminRes.headers.get('Content-Disposition') || '').includes('wifimex-respaldo-'));
  const backupPayload = await backupAdminRes.json();
  assert.strictEqual(backupPayload.schemaVersion, 'v4');
  assert.ok(Array.isArray(backupPayload.data?.users) && backupPayload.data.users.length > 0);
  for (const u of backupPayload.data.users) {
    assert.ok(!('password' in u) && !('passwordHash' in u) && !('passwordLegacy' in u), 'Exported backup users must strictly strip passwords');
  }
  const r2CheckRes = await callWorker('/api/admin/migrate-evidence-r2', { method: 'POST', body: '{}' }, adminCookie);
  assert.strictEqual(r2CheckRes.status, 400);
  assert.strictEqual((await r2CheckRes.json()).errorCode, 'R2_BUCKET_NOT_CONFIGURED');

  // 23. Subtract non-counting detail categories automatically from all pending counters
  const planPlansAll = fs.readFileSync(path.join(root, 'public/assets/js/planificar-plans.js'), 'utf8');
  const planUiAll = fs.readFileSync(path.join(root, 'public/assets/js/planificar.js'), 'utf8');
  const planModalsAll = fs.readFileSync(path.join(root, 'public/assets/js/planificar-maps-modals.js'), 'utf8');

  // 23a. Antenas buildAntennaPriorityIndex excludes non-real and network/residential orders from Detalles pendientes
  const antCountSandbox = {
    state: {
      equipment: [{ id: 'eq-cnt', name: 'R-CNT', linkedNodeIds: [] }],
      workOrders: [
        { id: 'wo-c1', equipmentId: 'eq-cnt', category: 'alineacion_antena', priority: 'media', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c2', equipmentId: 'eq-cnt', category: 'antena_inalambrica_proposito', priority: 'muy_alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c3', equipmentId: 'eq-cnt', category: 'otro', priority: 'alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c4', equipmentId: 'eq-cnt', category: 'reubicacion_antena', priority: 'alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c5', equipmentId: 'eq-cnt', category: 'resurtir_antena', priority: 'alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c6', equipmentId: 'eq-cnt', category: 'solicitud_respaldo', priority: 'alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c7', equipmentId: 'eq-cnt', category: 'instalacion', priority: 'alta', status: 'pendiente', detailKind: 'physical' },
        { id: 'wo-c8', equipmentId: 'eq-cnt', category: 'sin_internet', priority: 'muy_alta', status: 'pendiente', detailKind: 'network' }
      ]
    },
    isOpenOrder: o => Boolean(o && !o.deletedAt && o.status !== 'completada' && o.status !== 'done')
  };
  vm.createContext(antCountSandbox);
  vm.runInContext([
    extractFn(apiSrc, 'isNonRealDetailCategory'),
    extractFn(apiSrc, 'getPriorityStatusFromDetails'),
    extractFn(antenasSrc, 'buildAntennaPriorityIndex')
  ].join('\n'), antCountSandbox);
  const antIdx = antCountSandbox.buildAntennaPriorityIndex();
  assert.strictEqual(antIdx.detailsByEquipment.get('eq-cnt').length, 1, 'Antena Detalles pendientes must subtract non-real and network details automatically');
  assert.strictEqual(antCountSandbox.isNonRealDetailCategory('Inalámbrica a propósito'), true);
  assert.strictEqual(antCountSandbox.isNonRealDetailCategory('Solicitud de respaldo'), true);

  // 23b. Planificar & tecnico stop pending counters + daily progress summary exclude non-real details
  assert.ok(planPlansAll.includes('const countablePendingCount = Number.isFinite(Number(progress?.pending))') && planPlansAll.includes('data-pending-count="${countablePendingCount}"'));
  assert.ok(planPlansAll.includes('totalDetails += prog.total;') && planPlansAll.includes('completedDetails += prog.done;'));
  assert.ok(planUiAll.includes('Pendientes (${countablePendingCount})') && planUiAll.includes('Completados (${countableCompletedCount})'));
  assert.ok(planModalsAll.includes('Array.from(detailsById.values()).filter(item => typeof isNonRealDetailCategory !== \'function\' || !isNonRealDetailCategory(item?.category))'));
  assert.ok(planModalsAll.includes('Array.from(detailsMap.values()).filter(d => typeof isNonRealDetailCategory !== \'function\' || !isNonRealDetailCategory(d?.category))'));

  // 23c. Dashboard matches legacy uncategorized ('') physical rows while subtracting all excluded categories
  const dashKindCtx = {
    dashboardSelectedDetailKind: 'physical',
    DASHBOARD_PHYSICAL_EXCLUDED_CATEGORIES: new Set(['instalacion','nueva_instalacion','instalacion_nueva','antena_inalambrica_proposito','reubicacion_antena','reubicacion','resurtir_antena','surtir_antena','solicitud_respaldo','solicitud_de_respaldo','otro'])
  };
  vm.createContext(dashKindCtx);
  vm.runInContext([
    extractFn(apiSrc, 'isNonRealDetailCategory'),
    extractFn(dashSrc, 'dashboardMatchesDetailKind')
  ].join('\n'), dashKindCtx);
  assert.strictEqual(dashKindCtx.dashboardMatchesDetailKind({ detailKind: 'physical', category: '' }), true, 'Uncategorized legacy physical detail must count');
  assert.strictEqual(dashKindCtx.dashboardMatchesDetailKind({ detailKind: 'physical', category: 'otro' }), false);
  assert.strictEqual(dashKindCtx.dashboardMatchesDetailKind({ detailKind: 'physical', category: 'Inalámbrica a propósito' }), false);

  // 23d. Worker D1 SQL stats subtract registered non-real physical details cleanly (including label variants) and expose excludedPending
  const baseOpsRes = await callWorker('/api/data?part=operations&detailKind=physical&windowed=1&limit=10&offset=0', {}, adminCookie);
  const baseOpsStats = (await baseOpsRes.json()).stats;
  const seedRealRes = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-cnt-real-23', detailKind: 'physical', category: 'alineacion_antena', title: 'Alineación real 23', priority: 'media', status: 'pendiente' }
    })
  }, adminCookie);
  assert.strictEqual(seedRealRes.status, 200);
  const seedNonRealRes1 = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-cnt-prop-23', detailKind: 'physical', category: 'antena_inalambrica_proposito', title: 'A propósito 23', priority: 'muy_alta', status: 'pendiente' }
    })
  }, adminCookie);
  assert.strictEqual(seedNonRealRes1.status, 200);
  const seedNonRealRes2 = await callWorker('/api/record', {
    method: 'POST',
    body: JSON.stringify({
      listKey: 'workOrders',
      record: { id: 'wo-cnt-label-23', detailKind: 'physical', category: 'Solicitud de respaldo', title: 'Respaldo label 23', priority: 'alta', status: 'pendiente' }
    })
  }, adminCookie);
  assert.strictEqual(seedNonRealRes2.status, 200);
  const afterOpsRes = await callWorker('/api/data?part=operations&detailKind=physical&windowed=1&limit=10&offset=0', {}, adminCookie);
  const afterOpsStats = (await afterOpsRes.json()).stats;
  assert.strictEqual(afterOpsStats.pending, baseOpsStats.pending + 1, 'D1 physical stats.pending must increment ONLY for real countable details and subtract non-real details automatically');
  assert.strictEqual(afterOpsStats.excludedPending, (baseOpsStats.excludedPending || 0) + 2, 'D1 stats.excludedPending must track excluded non-real pending records');

  // 24. Fix D1 100-variable overflow on Detalles físicos + offline-only notice + remove Pruebas locales UI badge
  const relStoreSrc = fs.readFileSync(path.join(root, 'relational-store.js'), 'utf8');
  assert.ok(!relStoreSrc.includes('[...excludedStatsCategories, ...excludedStatsCategories'), 'Physical stats SQL must NOT bind >100 variables for Cloudflare D1');
  assert.ok(relStoreSrc.includes('WITH phys AS') && relStoreSrc.includes('`, excludedStatsCategories))'), 'Physical stats SQL must bind excludedStatsCategories only once in WITH phys CTE (23 <= 90 D1 variables)');
  // Test query in D1-like sqlite wrapper enforcing Cloudflare D1 <= 90 bound parameter cap
  const relStore = await import(pathToFileURL(path.join(root, 'relational-store.js')).href);
  const cappedDb = new DatabaseSync(':memory:');
  cappedDb.exec(fs.readFileSync(path.join(root, 'schema-relational-v3.sql'), 'utf8'));
  const cappedStmt = (sql, params = []) => {
    assert.ok(params.length <= 90, `D1 query parameter cap exceeded (${params.length} > 90): ${sql.slice(0, 120)}`);
    return {
      bind: (...values) => cappedStmt(sql, values),
      all: async () => ({ results: cappedDb.prepare(sql).all(...params) }),
      first: async () => cappedDb.prepare(sql).get(...params) || null,
      run: async () => ({ success: true, meta: cappedDb.prepare(sql).run(...params) })
    };
  };
  const cappedEnv = { DB: { prepare: sql => cappedStmt(sql), batch: stmts => Promise.all(stmts.map(s => s.run())) } };
  await relStore.ensureRelationalSchema(cappedEnv);
  await relStore.upsertRecord(cappedEnv, 'workOrders', { id: 'wo-d1-cap-1', detailKind: 'physical', category: 'alineacion_antena', priority: 'alta', status: 'pendiente', title: 'Test cap' });
  const cappedRes = await relStore.loadStatePart(cappedEnv, 'operations', { detailKind: 'physical', windowed: '1', limit: '15', offset: '0' });
  assert.strictEqual(cappedRes.stats.pending, 1);

  const offlineSandbox = { navigator: { onLine: true } };
  vm.createContext(offlineSandbox);
  vm.runInContext(extractFn(apiSrc, 'isOfflineOrNetworkFailure'), offlineSandbox);
  const server500Err = Object.assign(new Error('HTTP 500'), { httpStatus: 500, syncType: 'SERVIDOR' });
  assert.strictEqual(offlineSandbox.isOfflineOrNetworkFailure(server500Err), false, 'HTTP 500 must NOT be misclassified as offline');
  assert.strictEqual(offlineSandbox.isOfflineOrNetworkFailure(new TypeError("Cannot read properties of undefined (reading 'id')")), false, 'Generic JS TypeError must NOT be misclassified as offline');
  assert.strictEqual(offlineSandbox.isOfflineOrNetworkFailure(new TypeError('Failed to fetch')), true, 'Fetch TypeError must be recognized as offline/network error');
  assert.strictEqual(offlineSandbox.isOfflineOrNetworkFailure(Object.assign(new Error('Aborted'), { name: 'AbortError' })), true, 'AbortError must be recognized as offline/timeout');

  assert.ok(ordenesSrc.includes('if (isOfflineError && restoredFromCache)'), 'ordenes.js must only show offline notice when error is actually an offline/network failure');
  assert.ok(dashSrc.includes('isOfflineErr && restored'), 'dashboard.js must only show offline notice when error is actually an offline/network failure');
  assert.ok(!residencialesSrc.includes('Pruebas locales') && !residencialesSrc.includes('residential-test-badge'), 'residenciales.js must not show Pruebas locales badge');
  assert.ok(!resCss.includes('residential-test-badge'), 'residenciales.css must not keep residential-test-badge styles');

  // 25. WhatsApp image detail card (replacing Imprimir ficha) & Red pendientes counter without /total
  assert.ok(!ordenesModalsSrc.includes('Imprimir ficha') && !ordenesModalsSrc.includes('printOrderDetailSheet'), 'ordenes-modals.js must replace Imprimir ficha with Enviar por WhatsApp image share');
  assert.ok(ordenesModalsSrc.includes('Enviar por WhatsApp') && ordenesModalsSrc.includes('createOrderDetailSheetImage'), 'ordenes-modals.js must render Enviar por WhatsApp button with sheet image generator');
  assert.ok(ordenesHtml.includes('<div class="label">Red pendientes</div><strong id="wo-network-ref">0</strong>'), 'ordenes.html must explicitly label Red pendientes');
  assert.ok(ordenesSrc.includes('networkRefEl.textContent = String(netPending);') && !ordenesSrc.includes('/${netTotal}'), 'ordenes.js must display only pending network count without /total');

  const sheetSandbox = {
    getOrderFolio: () => 'DET-000123',
    getOrderStatusMeta: () => ({ label: 'Pendiente' }),
    getZoneLabel: () => 'IGUALA',
    getOrderPlace: () => 'Iguala Centro',
    getOrderCategory: o => o?.category || 'alineacion_antena',
    orderCategoryLabel: () => 'Alineación de antena',
    getWorkOrderRequestedText: () => 'Revisar señal',
    pl: () => 'Alta',
    formatOrderDate: () => '30 ago 2026',
    formatOrderTime: () => '10:30 a. m.',
    getOrderReportPhotos: () => ['https://example.com/p1.jpg'],
    isConfirmedUnresolvableOrder: () => false
  };
  vm.createContext(sheetSandbox);
  vm.runInContext(extractFn(ordenesModalsSrc, 'buildOrderDetailSheetData'), sheetSandbox);
  const sheetData = sheetSandbox.buildOrderDetailSheetData({
    id: 'wo-sheet-1',
    detailKind: 'physical',
    equipmentName: 'R10 · IGUALA',
    clientName: 'Juan Pérez',
    clientPhone: '7331234567',
    assignedUserName: 'Técnico Uno',
    createdByName: 'Admin',
    createdAt: '2026-08-30T16:30:00.000Z',
    completedAt: '2026-08-31T16:30:00.000Z',
    priority: 'alta',
    status: 'pendiente',
    technicianReport: { comment: 'Antena desalineada', materialItems: [{ name: 'Cable UTP', quantity: 10, unit: 'm' }] },
    followUps: [{ byName: 'Soporte', at: '2026-12-30T10:00:00.000Z', note: 'Revisando' }]
  });
  assert.strictEqual(sheetData.folio, 'DET-000123');
  assert.ok(sheetData.rows.some(([k, v]) => k === 'Zona' && v === 'IGUALA') && sheetData.rows.some(([k, v]) => k === 'Diagnóstico / Comentario técnico' && v === 'Antena desalineada'));
  assert.ok(sheetData.rows.some(([k, v]) => k === 'Fecha de registro' && v === '30 ago 2026 · 10:30 a. m.'), 'Fecha de registro must include time');
  assert.ok(sheetData.rows.some(([k, v]) => k === 'Fecha de conclusión' && v === '30 ago 2026 · 10:30 a. m.'), 'Fecha de conclusión must include time');
  assert.deepStrictEqual(sheetData.materials, ['Cable UTP — 10 m']);
  assert.strictEqual(sheetData.followUps.length, 1);

  // Also verify createOrderDetailSheetImage runs cleanly with a mock 2D canvas context
  const canvasCalls = [];
  const makeMockCtx = () => ({
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textBaseline: '', textAlign: 'left',
    measureText: s => ({ width: String(s || '').length * 9 }),
    fillRect: (...a) => canvasCalls.push(['fillRect', ...a]),
    strokeRect: (...a) => canvasCalls.push(['strokeRect', ...a]),
    fillText: (t, ...a) => canvasCalls.push(['fillText', t, ...a]),
    drawImage: () => {},
    beginPath: () => {},
    rect: () => {},
    fill: () => {}
  });
  Object.assign(sheetSandbox, {
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => makeMockCtx() }) },
    getOrderReportPhotos: () => []
  });
  vm.runInContext([
    extractFn(ordenesModalsSrc, 'wrapOrderSheetCanvasLines'),
    'async ' + extractFn(ordenesModalsSrc, 'loadOrderSheetImage'),
    'async ' + extractFn(ordenesModalsSrc, 'createOrderDetailSheetImage')
  ].join('\n'), sheetSandbox);
  const renderedSheet = await sheetSandbox.createOrderDetailSheetImage({
    id: 'wo-sheet-1',
    detailKind: 'physical',
    equipmentName: 'R10 · IGUALA',
    clientName: 'Juan Pérez',
    priority: 'alta',
    status: 'pendiente'
  });
  assert.strictEqual(renderedSheet.folio, 'DET-000123');
  assert.ok(canvasCalls.some(c => c[0] === 'fillText' && String(c[1]).includes('WiFi-MEX · Ficha de Servicio')));

  // 26. Auto-heal missing D1 tables & columns automatically on deploy even when SKIP_RUNTIME_DDL=1
  const missingFolioDb = new DatabaseSync(':memory:');
  missingFolioDb.exec(fs.readFileSync(path.join(root, 'schema-relational-v3.sql'), 'utf8'));
  missingFolioDb.exec('DROP TABLE residential_folios; DROP TABLE user_notifications; DROP TABLE login_rate_limits; DROP TABLE push_subscriptions;');
  missingFolioDb.exec("INSERT INTO roles(id,code,name) VALUES (1,'administrador','Administrador')");
  missingFolioDb.exec("INSERT INTO users(id,name,username,role_id,status,active) VALUES ('u-heal-1','Heal User','healuser',1,'activo',1)");
  missingFolioDb.exec("INSERT INTO work_orders(id,title,category,detail_kind,priority,status,created_at) VALUES ('wo-res-heal-1','Inst','instalacion_residencial','residential','media','pendiente','2026-12-30T10:00:00.000Z')");
  const missingFolioStmt = (sql, params = []) => ({
    bind: (...values) => missingFolioStmt(sql, values),
    all: async () => ({ results: missingFolioDb.prepare(sql).all(...params) }),
    first: async () => missingFolioDb.prepare(sql).get(...params) || null,
    run: async () => ({ success: true, meta: missingFolioDb.prepare(sql).run(...params) })
  });
  const missingFolioEnv = { SKIP_RUNTIME_DDL: '1', DB: { prepare: sql => missingFolioStmt(sql), batch: s => Promise.all(s.map(x => x.run())) } };
  const healedOps = await relStore.loadStatePart(missingFolioEnv, 'operations', { detailKind: 'residential', residentialView: 'new', windowed: '1', limit: '15' });
  assert.strictEqual(healedOps.workOrders[0]?.folio, 'NEWR-001', 'Must self-heal missing residential_folios table automatically even with SKIP_RUNTIME_DDL=1');
  const healedNotifs = await relStore.saveUserNotifications(missingFolioEnv, 'u-heal-1', [{ id: 'ntf-h1', title: 'Aviso', message: 'Probando auto-heal' }]);
  assert.strictEqual(healedNotifs.length, 1, 'Must self-heal missing user_notifications on write');
  assert.strictEqual(await relStore.recordPersistentRateLimitAttempt(missingFolioEnv, 'login:1.2.3.4'), true, 'Must self-heal missing login_rate_limits');
  const pushSave = await relStore.savePushSubscription(missingFolioEnv, 'u-heal-1', { endpoint: 'https://push.example/ep1', keys: { p256dh: 'key1', auth: 'auth1' } });
  assert.strictEqual(pushSave.ok, true, 'Must self-heal missing push_subscriptions');

  console.log('ALL V2026.12.28 AUDIT & USER FIX VERIFICATIONS (STATIC + VM + SQLITE WORKER E2E) PASSED!');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
