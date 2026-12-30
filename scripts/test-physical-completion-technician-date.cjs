const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');

async function main() {
  const source = fs.readFileSync('public/assets/js/common.js', 'utf8');
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '', hidden: false, dataset: {}, classList: { toggle() {} }, focus() {}, textContent: '', innerHTML: '' });
    return elements.get(id);
  };
  let closes = 0;
  let warning = '';
  const context = vm.createContext({
    state: { users: [{ id: 'tech-1', role: 'tecnico', name: 'Técnico Uno' }, { id: 'inactive', role: 'tecnico', name: 'Inactivo', active: false }], technicians: [{ id: 'mirror', userId: 'tech-1', nombre: 'Técnico Uno' }], workOrders: [], auditLog: [] },
    normalizeRole: role => role,
    document: { getElementById: element, querySelector: () => element('button') },
    escapeHtml: value => String(value), OM() {}, CM() { closes++; },
    notify: message => { warning = message; }, setTimeout: callback => callback(),
    getCurrentUser: () => ({ id: 'admin-1', name: 'Administrador' }),
    renderAdminDetailCompletionPhotos() {}, userHasRole: () => true,
    setUpdatedAudit() {}, renderNodeDetailList() {}, renderNodos() {}, renderAntennaDetailList() {}, renderAntenas() {}
  });
  vm.runInContext(source.slice(source.indexOf('let adminDetailCompletionContext'), source.indexOf('/* Optimizador único')), context);
  vm.runInContext(source.slice(source.indexOf('async function finishAdminDetailCompletion('), source.indexOf('\nlet evidenceGallery =')), context);
  assert.equal(context.adminCompletionTechnicians().length, 1, 'Mirrors are deduplicated and inactive users excluded');

  const original = { id: 'physical', detailKind: 'physical', technicianReport: { solution: 'Solución previa', evidencePhotos: ['photo'] } };
  let completed;
  context.openAdminDetailCompletion(original, result => { completed = result; });
  assert.equal(element('admin-completion-resolution').hidden, false);
  element('admin-completion-technician').value = '';
  await context.finishAdminDetailCompletion(false);
  assert.equal(completed, undefined);
  assert.match(warning, /técnico/);
  element('admin-completion-technician').value = 'tech-1';
  element('admin-completion-date').value = '2026-02-30';
  await context.finishAdminDetailCompletion(false);
  assert.equal(completed, undefined);
  assert.match(warning, /fecha/);
  element('admin-completion-date').value = '2026-12-10';
  await context.finishAdminDetailCompletion(false);
  assert.equal(completed.withInformation, false);
  assert.equal(completed.technicianReport.completedBy, 'tech-1');
  assert.equal(completed.technicianReport.completedByName, 'Técnico Uno');
  assert.equal(completed.technicianReport.recordedBy, 'admin-1');
  assert.equal(completed.technicianReport.resolutionDate, '2026-12-10');
  assert.equal(context.adminCompletionDateValue(completed.completedAt), '2026-12-10');
  assert.equal(completed.technicianReport.solution, 'Solución previa');
  assert.deepEqual(Array.from(completed.technicianReport.evidencePhotos), ['photo']);

  context.openAdminDetailCompletion(original, result => { completed = result; });
  element('admin-completion-technician').value = 'tech-1';
  element('admin-completion-date').value = '2026-12-11';
  element('admin-completion-solution').value = 'Equipo reparado';
  await context.finishAdminDetailCompletion(true);
  assert.equal(completed.withInformation, true);
  assert.equal(completed.technicianReport.solution, 'Equipo reparado');
  assert.equal(completed.technicianReport.resolutionDate, '2026-12-11');

  const beforeFailure = closes;
  context.openAdminDetailCompletion(original, () => false);
  element('admin-completion-technician').value = 'tech-1';
  await context.finishAdminDetailCompletion(false);
  assert.equal(closes, beforeFailure, 'Failed saves leave the form open');

  context.openAdminDetailCompletion({ id: 'network', detailKind: 'network' }, result => { completed = result; });
  assert.equal(element('admin-completion-resolution').hidden, true);
  element('admin-completion-technician').value = '';
  element('admin-completion-date').value = '';
  await context.finishAdminDetailCompletion(true);
  assert.equal(completed.technicianReport.completedBy, 'admin-1', 'Network completion retains its existing actor behavior');

  // Towns and antennas load infrastructure only; their local people arrays start empty.
  context.state.users = [];
  context.state.technicians = [];
  let directoryCalls = 0;
  context.fetchDataPage = async (part, params) => {
    assert.equal(part, 'people');
    assert.equal(params.role, 'tecnico');
    directoryCalls++;
    return {
      users: params.offset === 0
        ? Array.from({ length: 100 }, (_, i) => ({ id: `cloud-${i}`, name: `Técnico ${i}`, role: 'tecnico' }))
        : [{ id: 'cloud-100', name: 'Técnico final', role: 'tecnico' }],
      technicians: [{ id: 'legacy-tech', nombre: 'Técnico del catálogo' }], total: 101
    };
  };
  context.openAdminDetailCompletion(original, result => { completed = result; });
  assert.equal(element('admin-completion-technician').disabled, true);
  await vm.runInContext('adminDetailCompletionContext.directoryPromise', context);
  assert.equal(directoryCalls, 2, 'All pages of the people directory are loaded');
  assert.equal(element('admin-completion-technician').disabled, false);
  assert.ok(element('admin-completion-technician').innerHTML.includes('Técnico final'));
  assert.ok(element('admin-completion-technician').innerHTML.includes('Técnico del catálogo'));
  assert.equal(context.state.users.length, 0, 'Loading the selector does not replace the page state');
  element('admin-completion-technician').value = 'cloud-100';
  element('admin-completion-date').value = '2026-12-12';
  await context.finishAdminDetailCompletion(false);
  assert.equal(completed.technicianReport.completedBy, 'cloud-100');

  context.fetchDataPage = async () => { throw new Error('Network failure'); };
  context.openAdminDetailCompletion(original, () => {});
  await vm.runInContext('adminDetailCompletionContext.directoryPromise', context);
  assert.equal(element('admin-completion-technician-retry').hidden, false);
  assert.equal(element('admin-completion-technician').disabled, false);
  context.fetchDataPage = async () => ({ users: [{ id: 'tech-1', role: 'tecnico', name: 'Técnico Uno' }], technicians: [], total: 1 });
  await context.loadAdminCompletionTechnicians();
  assert.equal(element('admin-completion-technician-retry').hidden, true);
  assert.ok(element('admin-completion-technician').innerHTML.includes('Técnico Uno'));

  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync('schema-relational-v3.sql', 'utf8'));
  const statement = (sql, values = []) => ({
    bind: (...args) => statement(sql, args),
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    first: async () => db.prepare(sql).get(...values) || null,
    run: async () => ({ success: true, meta: db.prepare(sql).run(...values) })
  });
  const env = { DB: { prepare: sql => statement(sql), batch: statements => Promise.all(statements.map(item => item.run())) } };
  const store = await import('../relational-store.js');
  await store.ensureRelationalSchema(env);
  await store.upsertRecord(env, 'users', { id: 'tech-1', username: 'tecnico', name: 'Técnico Uno', role: 'tecnico', password: 'SoloPruebas2026!' });
  context.fetchDataPage = (part, params) => store.loadStatePart(env, part, { ...params, paged: '1' });
  context.saveRecordWithAudit = async (_, record) => { await store.upsertRecord(env, 'workOrders', record); return true; };
  for (const [file, name] of [['nodos', 'markNodeDetailDone'], ['antenas', 'markAntennaDetailDone']]) {
    const code = fs.readFileSync(`public/assets/js/${file}.js`, 'utf8');
    const start = code.indexOf(`async function ${name}(`);
    vm.runInContext(code.slice(start, code.indexOf('\n}', start) + 2), context);
    const order = { id: file, status: 'pendiente', detailKind: 'physical', clientName: 'Cliente existente', category: 'otro' };
    context.state.workOrders = [order];
    await context[name](order.id);
    await vm.runInContext('adminDetailCompletionContext.directoryPromise', context);
    element('admin-completion-technician').value = 'tech-1';
    element('admin-completion-date').value = '2026-12-12';
    await context.finishAdminDetailCompletion(false);
    assert.equal(order.clientName, 'Cliente existente', 'Quick completion preserves existing customer data');
    const saved = await store.loadStatePart(env, 'operations', { id: order.id, detailKind: 'physical' });
    const reloaded = saved.workOrders[0];
    assert.equal(reloaded.status, 'completada');
    assert.equal(reloaded.technicianReport.completedBy, 'tech-1');
    assert.equal(reloaded.technicianReport.completedByName, 'Técnico Uno');
    assert.equal(reloaded.technicianReport.recordedBy, 'admin-1');
    assert.equal(reloaded.technicianReport.resolutionDate, '2026-12-12');
    assert.equal(context.adminCompletionDateValue(reloaded.completedAt), '2026-12-12');
  }
  db.close();
  console.log('Physical completion: technician, date, both completion modes, validation, network isolation and SQLite persistence for towns/antennas: OK');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
