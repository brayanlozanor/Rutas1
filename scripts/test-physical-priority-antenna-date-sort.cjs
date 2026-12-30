const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');

async function main() {
  const source = ["ordenes.js","ordenes-modals.js"].map(part => fs.readFileSync(('public/assets/js/ordenes.js').replace(/ordenes\.js$/, part), 'utf8')).join('\n');
  const ctx = vm.createContext({ orderEscape: value => String(value), formatOrderDate: value => String(value).slice(0, 10) });
  for (const name of ['getOrderPriorityRank', 'comparePhysicalOrders', 'renderPhysicalOrderDates']) {
    const start = source.indexOf(`function ${name}(`);
    vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), ctx);
  }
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
  await store.upsertRecord(env, 'equipment', { id: 'antenna-a', name: 'Alpha' });
  await store.upsertRecord(env, 'equipment', { id: 'antenna-b', name: 'Beta' });
  await store.upsertRecord(env, 'nodes', { id: 'town', nodeCode: 'R1', town: 'Pueblo' });
  const base = { category: 'otro', detailKind: 'physical', status: 'pendiente', priority: 'alta', createdAt: '2026-01-01T12:00:00.000Z' };
  const fixtures = [
    { id: 'low-resent', priority: 'baja', equipmentId: 'antenna-a', equipmentName: 'Alpha', createdAt: '2026-12-01T12:00:00.000Z', lastResentAt: '2026-12-15T12:00:00.000Z' },
    { id: 'high-town', nodeId: 'town', nodeName: 'Pueblo', createdAt: '2026-11-01T12:00:00.000Z' },
    { id: 'high-b', equipmentId: 'antenna-b', equipmentName: 'Beta', createdAt: '2026-10-01T12:00:00.000Z' },
    { id: 'high-a-old', equipmentId: 'antenna-a', equipmentName: 'Alpha', createdAt: '2026-02-01T12:00:00.000Z', status: 'en_revision' },
    { id: 'high-a-new', equipmentId: 'antenna-a', equipmentName: 'Alpha', createdAt: '2026-03-01T12:00:00.000Z', status: 'completada', completedAt: '2026-12-16T12:00:00.000Z' },
    { id: 'critical-town', priority: 'muy_alta', nodeId: 'town', nodeName: 'Pueblo' },
    { id: 'medium-town', priority: 'media', nodeId: 'town', nodeName: 'Pueblo' },
    { id: 'medium-antenna', priority: 'media', equipmentId: 'antenna-b', equipmentName: 'Beta' },
    { id: 'high-legacy', equipmentName: 'Gamma' }
  ].map(record => ({ ...base, ...record }));
  for (const record of fixtures) await store.upsertRecord(env, 'workOrders', record);
  const expectedPriority = ['critical-town', 'high-a-new', 'high-a-old', 'high-b', 'high-legacy', 'high-town', 'medium-antenna', 'medium-town', 'low-resent'];
  assert.deepEqual(fixtures.slice().sort((a, b) => ctx.comparePhysicalOrders(a, b)).map(row => row.id), expectedPriority);
  for (const sort of ['', 'priority', 'newest', 'oldest']) {
    const full = await store.loadStatePart(env, 'operations', { detailKind: 'physical', sort, windowed: '1', limit: '100' });
    const expected = fixtures.slice().sort((a, b) => ctx.comparePhysicalOrders(a, b, sort || 'priority')).map(row => row.id);
    assert.deepEqual(full.workOrders.map(row => row.id), expected, `SQL and browser ordering agree for ${sort || 'default'}`);
    const pages = [];
    for (let offset = 0; offset < fixtures.length; offset += 3) {
      const page = await store.loadStatePart(env, 'operations', { detailKind: 'physical', sort, windowed: '1', limit: '3', offset: String(offset) });
      assert.equal(page.total, fixtures.length);
      assert.deepEqual(page.workOrders.slice().sort((a, b) => ctx.comparePhysicalOrders(a, b, sort || 'priority')).map(row => row.id), page.workOrders.map(row => row.id));
      pages.push(...page.workOrders.map(row => row.id));
    }
    assert.deepEqual(pages, expected, 'Ordering is applied before pagination');
    if (!sort || sort === 'priority') assert.deepEqual(pages, expectedPriority);
    if (sort === 'newest') assert.equal(pages[0], 'low-resent', 'Date order takes precedence over status and priority when selected');
  }
  const dates = ctx.renderPhysicalOrderDates({ ...fixtures[4], updatedAt: '2026-03-02T12:00:00.000Z' });
  for (const text of ['Registro:', '2026-03-01', 'Edición:', '2026-03-02', 'Solución:', '2026-12-16']) assert.ok(dates.includes(text));
  assert.ok(!ctx.renderPhysicalOrderDates(fixtures[0]).includes('Solución:'));
  db.close();
  console.log('Physical details: priority, antenna grouping, visible dates, newest/oldest and SQL pagination: OK');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
