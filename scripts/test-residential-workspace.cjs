const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');

async function main() {
  let role = 'administrador';
  const context = vm.createContext({
    location: { search: '' }, URLSearchParams,
    userHasRole: (...roles) => roles.includes(role)
  });
  vm.runInContext(fs.readFileSync('public/assets/js/residenciales.js', 'utf8'), context);
  const order = { id: 'new-a', title: 'Instalación de prueba', detailKind: 'residential', category: 'instalacion_residencial', status: 'pendiente' };
  const completed = { ...order, id: 'installed-a', status: 'completada' };
  const detail = { ...order, id: 'detail-a', category: 'detalle_modem_residencial' };
  for (const [view, expected] of [['new', order], ['installed', completed], ['details', detail]]) {
    assert.deepEqual([order, completed, detail].filter(item => context.matchesResidentialView(item, view)), [expected]);
    assert.equal(context.matchesResidentialView({ ...expected, deletedAt: 'deleted' }, view), false);
    assert.equal(context.matchesResidentialView({ ...expected, detailKind: 'physical' }, view), false);
  }
  for (role of ['administrador', 'admin', 'tecnico']) assert.equal(context.canCompleteResidentialInstallation(order), true);
  role = 'soporte';
  assert.equal(context.canCompleteResidentialInstallation(order), false);
  role = 'tecnico';
  assert.equal(context.canCompleteResidentialInstallation(completed), false);
  const data = { number: 'NEWR-001', zone: 'ZONA 1', town: 'Pueblo', customerName: 'Cliente', ip: '192.168.1.20', serialNumber: '22570PS006217', serviceType: 'PAGO', cutoff: '1 AL 5', phone: '5551234567', location: 'Dirección', password: 'Clave', technician: 'Técnico de prueba', installationDate: '2026-12-18', equipmentCount: '2', installationCost: '1500' };
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const photos = { serial: [photo], contract: [photo], installation: [photo, photo] };
  assert.equal(context.validateResidentialCompletion(data, photos), '');
  for (const field of Object.keys(data)) {
    if (field === 'ip' || field === 'serialNumber') {
      assert.equal(context.validateResidentialCompletion({ ...data, [field]: '' }, photos), '');
    } else {
      assert.notEqual(context.validateResidentialCompletion({ ...data, [field]: '' }, photos), '');
    }
  }
  assert.notEqual(context.validateResidentialCompletion(data, { ...photos, serial: [] }), '');
  assert.notEqual(context.validateResidentialCompletion(data, { ...photos, contract: [] }), '');
  assert.notEqual(context.validateResidentialCompletion(data, { ...photos, contract: [photo, photo] }), '');
  assert.notEqual(context.validateResidentialCompletion(data, { ...photos, installation: [photo] }), '');
  for (const invalid of [{ installationCost: '-1' }, { installationCost: 'efectivo' }, { equipmentCount: '0' }, { equipmentCount: '1.5' }, { installationDate: 'fecha' }]) {
    assert.notEqual(context.validateResidentialCompletion({ ...data, ...invalid }, photos), '');
  }
  assert.equal(context.validateResidentialCompletion({ ...data, installationCost: 'N/A', equipmentCount: '4' }, photos), '');
  assert.equal(context.validateResidentialCompletion({ ...data, installationCost: '0', equipmentCount: '3' }, photos), '');

  // Exercise the actual form, photo upload rules and save as an administrator.
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { id, value: data[id.replace('residential-', '')] || '', innerHTML: '', addEventListener() {} });
    return elements.get(id);
  };
  context.document = { getElementById: element };
  context.state = { workOrders: [order], auditLog: [] };
  context.orderEscape = value => String(value);
  context.OM = () => {};
  context.CM = () => {};
  context.notify = () => {};
  context.API = '';
  context.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  context.compressWOEvidenceImage = async () => photo;
  context.getCurrentUser = () => ({ id: 'admin', name: 'Administrador' });
  context.appendOrderFollowUp = () => {};
  context.setUpdatedAudit = () => {};
  let savedOrder;
  context.saveRecordWithAudit = async (_, record) => { savedOrder = record; return true; };
  vm.runInContext('selectResidentialView = async () => {}', context);
  role = 'tecnico';
  context.openResidentialCompletion(order.id);
  const techMarkup = element('residential-completion-mo').innerHTML;
  assert.match(techMarkup, /id="residential-ip"[^>]*readonly/);
  role = 'administrador';
  context.openResidentialCompletion(order.id);
  const markup = element('residential-completion-mo').innerHTML;
  for (const field of Object.keys(data)) assert.ok(markup.includes(`id="residential-${field}"`));
  assert.ok(!markup.includes('id="residential-megas"'), 'megas field must remain removed');
  assert.equal((markup.match(/type="file"/g) || []).length, 3);
  assert.equal((markup.match(/accept="image\/\*" multiple/g) || []).length, 1);
  assert.ok(!markup.includes('Forma de pago'));
  for (const field of ['zone', 'serviceType', 'cutoff', 'technician']) assert.ok(markup.includes(`<select class="input" id="residential-${field}"`));
  for (const field of ['equipmentCount', 'installationCost']) assert.ok(markup.includes(`<input class="input" id="residential-${field}"`));
  assert.match(markup, /id="residential-number"[^>]*readonly/);
  await context.addResidentialCompletionPhotos('serial', { files: [{ type: 'image/png' }, { type: 'image/png' }], value: '' });
  assert.equal(vm.runInContext('residentialPhotos.serial.length', context), 1);
  await context.addResidentialCompletionPhotos('contract', { files: [{ type: 'image/png' }, { type: 'image/png' }], value: '' });
  assert.equal(vm.runInContext('residentialPhotos.contract.length', context), 1);
  await context.addResidentialCompletionPhotos('installation', { files: Array.from({ length: 4 }, () => ({ type: 'image/png' })), value: '' });
  assert.equal(vm.runInContext('residentialPhotos.installation.length', context), 4);
  context.removeResidentialCompletionPhoto('installation', 0);
  assert.equal(vm.runInContext('residentialPhotos.installation.length', context), 3);
  await context.saveResidentialCompletion();
  assert.equal(savedOrder.status, 'completada');
  assert.equal(savedOrder.technicianReport.residentialInstallation.installationCost, 1500);
  assert.equal(savedOrder.technicianReport.residentialInstallation.serialPhoto, photo);
  assert.equal(savedOrder.technicianReport.residentialInstallation.contractPhotos.length, 1);
  assert.equal(savedOrder.technicianReport.residentialInstallation.installationPhotos.length, 3);
  for (const [key, value] of Object.entries(data)) {
    assert.equal(savedOrder.technicianReport.residentialInstallation[key], ['installationCost', 'equipmentCount'].includes(key) ? Number(value) : value);
  }
  const ordersSource = ["ordenes.js","ordenes-modals.js"].map(part => fs.readFileSync(('public/assets/js/ordenes.js').replace(/ordenes\.js$/, part), 'utf8')).join('\n');
  const gallerySource = ordersSource.slice(ordersSource.indexOf('function getOrderReportPhotos('), ordersSource.indexOf('\n}', ordersSource.indexOf('function getOrderReportPhotos(')) + 2);
  vm.runInContext(gallerySource, context);
  assert.deepEqual(Array.from(context.getOrderReportPhotos({ technicianReport: { residentialInstallation: { contractPhotos: ['contract-1', 'contract-2', 'contract-3'], installationPhotos: ['installation-1'] } } })), ['contract-1', 'contract-2', 'contract-3', 'installation-1']);

  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync('schema-relational-v3.sql', 'utf8'));
  const statement = (sql, params = []) => ({
    bind: (...values) => statement(sql, values),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    first: async () => db.prepare(sql).get(...params) || null,
    run: async () => ({ success: true, meta: db.prepare(sql).run(...params) })
  });
  const env = { DB: { prepare: sql => statement(sql), batch: statements => Promise.all(statements.map(item => item.run())) } };
  const store = await import('../relational-store.js');
  await store.ensureRelationalSchema(env);
  for (const item of [order, completed, detail, { ...order, id: 'physical', detailKind: 'physical' }, { ...order, id: 'deleted', deletedAt: '2026-12-08' }]) {
    await store.upsertRecord(env, 'workOrders', item);
  }
  const query = view => store.loadStatePart(env, 'operations', { paged: '1', windowed: '1', detailKind: 'residential', residentialView: view, limit: '1', offset: '0' });
  for (const [view, id] of [['new', order.id], ['installed', completed.id], ['details', detail.id]]) {
    const result = await query(view);
    assert.equal(result.total, 1, `${view}: total uses server filtering before pagination`);
    assert.equal(result.workOrders[0]?.id, id);
  }
  const report = savedOrder.technicianReport;
  await store.upsertRecord(env, 'workOrders', { ...order, status: 'completada', completedAt: new Date().toISOString(), technicianReport: report });
  assert.equal((await query('new')).total, 0);
  assert.equal((await query('installed')).total, 2);
  const reloaded = await store.loadStatePart(env, 'operations', { detailKind: 'residential', id: order.id });
  const expectedRes = JSON.parse(JSON.stringify(report.residentialInstallation));
  const actualRes = reloaded.workOrders[0].technicianReport.residentialInstallation;
  for (const key of Object.keys(data).concat(['zoneId'])) assert.equal(actualRes[key], expectedRes[key]);
  assert.match(actualRes.serialPhoto, /^\/api\/evidence\/we-/);
  assert.match(actualRes.modemPhoto, /^\/api\/evidence\/we-/);
  assert.equal(actualRes.contractPhotos.length, 1);
  assert.match(actualRes.contractPhotos[0], /^\/api\/evidence\/we-/);
  assert.equal(actualRes.installationPhotos.length, 3);
  actualRes.installationPhotos.forEach(p => assert.match(p, /^\/api\/evidence\/we-/));
  const folio = 'NEWR-001';
  assert.equal(reloaded.workOrders[0].folio, folio);
  const search = await store.loadStatePart(env, 'operations', { detailKind: 'residential', residentialView: 'installed', q: folio, windowed: '1', limit: '15' });
  assert.equal(search.workOrders[0]?.id, order.id, 'Residential folio search resolves the correct installation');
  assert.equal((await store.loadStatePart(env, 'operations', { detailKind: 'residential', id: completed.id })).workOrders[0].folio, 'NEWR-002');
  const next = { ...order, id: 'new-next', folio: 'NEWR-001' };
  await store.upsertRecord(env, 'workOrders', next);
  assert.equal(next.folio, 'NEWR-004', 'Server assigns the next number, including the deleted fixture, and ignores supplied folios');
  await store.upsertRecord(env, 'workOrders', { ...next, deletedAt: '2026-12-18' });
  const afterDeleted = { ...order, id: 'new-after-deleted' };
  await store.upsertRecord(env, 'workOrders', afterDeleted);
  assert.equal(afterDeleted.folio, 'NEWR-005', 'Saving again and deleting do not reuse or skip numbers');
  const notApplicable = { ...order, id: 'new-na', technicianReport: { residentialInstallation: { ...data, ip: '192.168.1.21', serialNumber: '22570PS006999', installationCost: 'N/A', contractPhotos: [photo], installationPhotos: [photo] } } };
  await store.upsertRecord(env, 'workOrders', notApplicable);
  const reloadedNA = await store.loadStatePart(env, 'operations', { detailKind: 'residential', id: notApplicable.id });
  assert.equal(reloadedNA.workOrders[0].technicianReport.residentialInstallation.installationCost, 'N/A');
  assert.equal(reloadedNA.workOrders[0].technicianReport.residentialInstallation.number, 'NEWR-006');

  // Verify networkStats is returned when querying physical details, without mixing network orders into table rows
  await store.upsertRecord(env, 'workOrders', { id: 'net-ref-open', title: 'Falla de red abierta', detailKind: 'network', category: 'sin_internet', status: 'pendiente' });
  await store.upsertRecord(env, 'workOrders', { id: 'net-ref-done', title: 'Falla de red cerrada', detailKind: 'network', category: 'sin_internet', status: 'completada' });
  const physResult = await store.loadStatePart(env, 'operations', { paged: '1', windowed: '1', detailKind: 'physical', limit: '15', offset: '0' });
  assert.equal(physResult.networkStats?.pending, 1, 'Physical summary must include pending network counter');
  assert.equal(physResult.networkStats?.total, 2, 'Physical summary must include total network counter');
  assert.equal(physResult.workOrders.some(w => w.detailKind === 'network'), false, 'Network orders must NOT be mixed into physical table');

  // Verify Admin & Soporte can directly register a completed installation in Instalados with all technician fields + chosen technician
  context.state = {
    workOrders: [],
    auditLog: [],
    nodes: [{ id: 'nd-p', nodeCode: 'R10', town: 'Pueblo', zone: 'ZONA 1' }],
    users: [{ id: 'u-tech-sel', name: 'Técnico Elegido', username: 'tecelegido', role: 'tecnico', active: true }],
    technicians: [{ id: 't-tech-sel', userId: 'u-tech-sel', nombre: 'Técnico Elegido', estado: 'activo' }]
  };
  context.normalizeName = v => String(v || '').trim().toLowerCase();
  context.normalizeRole = r => String(r || '').trim().toLowerCase();
  context.getNodeLabel = n => `${n.nodeCode} · ${n.town}`;
  for (role of ['administrador', 'soporte']) {
    assert.equal(context.canRegisterDirectResidentialInstalled(), true);
    context.openDirectResidentialInstalledModal();
    const directMarkup = element('residential-completion-mo').innerHTML;
    assert.ok(directMarkup.includes('TÉCNICO QUE INSTALÓ') && directMarkup.includes('Técnico Elegido'), 'Must render active technician selector');
    element('residential-technician').value = 'Técnico Elegido';
    element('residential-phone').value = 'No tiene número';
    element('residential-ip').value = '';
    element('residential-installationDate').value = '2026-12-20';
    element('residential-cutoff').value = '15 AL 20';
    element('residential-installationCost').value = '2500';
    element('residential-equipmentCount').value = '4';
    element('residential-town').value = 'Pueblo';
    element('residential-zone').value = 'ZONA 1';
    element('residential-customerName').value = 'Cliente Directo';
    element('residential-serviceType').value = 'CONTRATO';
    element('residential-location').value = '17.5000, -99.4000';
    element('residential-password').value = 'Wifi2026';
    element('residential-paymentMethod').value = 'efectivo';
    element('residential-notes').value = 'Nota admin con técnico elegido';
    await context.addResidentialCompletionPhotos('serial', { files: [{ type: 'image/png' }], value: '' });
    await context.addResidentialCompletionPhotos('contract', { files: [{ type: 'image/png' }], value: '' });
    await context.addResidentialCompletionPhotos('installation', { files: [{ type: 'image/png' }, { type: 'image/png' }], value: '' });
    await context.saveResidentialCompletion();
    assert.equal(element('residential-completion-error').hidden, true, element('residential-completion-error').textContent);
    assert.equal(savedOrder.status, 'completada');
    assert.equal(savedOrder.detailKind, 'residential');
    assert.equal(savedOrder.technicianId, 't-tech-sel');
    assert.equal(savedOrder.technicianReport.completedBy, 'u-tech-sel');
    assert.equal(savedOrder.technicianReport.completedByName, 'Técnico Elegido');
    assert.equal(savedOrder.technicianReport.residentialInstallation.technician, 'Técnico Elegido');
    assert.equal(savedOrder.technicianReport.residentialInstallation.equipmentCount, 4);
    assert.equal(savedOrder.technicianReport.residentialInstallation.paymentMethod, 'efectivo');
    assert.equal(savedOrder.technicianReport.observations, 'Nota admin con técnico elegido');
  }
  role = 'tecnico';
  assert.equal(context.canRegisterDirectResidentialInstalled(), false);

  db.close();
  console.log('Residenciales: roles, validación, vistas, paginación SQL, reportes, evidencias y búsqueda por folio: OK');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
