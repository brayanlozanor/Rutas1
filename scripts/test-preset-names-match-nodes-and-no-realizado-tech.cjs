const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { DatabaseSync } = require('node:sqlite');

console.log('--- TEST 1: Preset routes stop names match nodes.town exactly ---');
const dbPath = path.join(__dirname, '..', '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject', '009a7fc67a701a4f29d4a14ba1c39515cabc0fc7772a46f7de078e80c7f07606.sqlite');
const db = new DatabaseSync(dbPath, { readOnly: true });
const allNodes = db.prepare('SELECT id, town, node_code, lat, lng FROM nodes WHERE deleted_at IS NULL').all();
const allEq = db.prepare('SELECT id, name, lat, lng FROM equipment WHERE deleted_at IS NULL').all();

const presetRoutesCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'js', 'preset-routes.js'), 'utf8');

const ctx = {
  window: {
    state: {
      nodes: allNodes,
      equipment: allEq,
      workOrders: []
    }
  },
  console: console,
  document: { addEventListener: () => {} }
};
vm.createContext(ctx);
vm.runInContext(presetRoutesCode, ctx);

// Test exact matching priority in findSystemLocationMatch
const ameyaltepecMatch = ctx.window.findSystemLocationMatch('Ameyaltepec');
assert.strictEqual(ameyaltepecMatch.town, 'AMEYALTEPEC', 'Ameyaltepec must match AMEYALTEPEC, not ALTEPEC');
console.log('✓ Ameyaltepec matches AMEYALTEPEC correctly');

const altepecMatch = ctx.window.findSystemLocationMatch('Altepec');
assert.strictEqual(altepecMatch.town, 'ALTEPEC', 'Altepec must match ALTEPEC');
console.log('✓ Altepec matches ALTEPEC correctly');

// Check all preset routes
const routes = ctx.window.getAllPresetRoutes();
let totalStops = 0;
let matchedTownStops = 0;
routes.forEach(r => {
  r.stops.forEach(s => {
    totalStops++;
    const m = ctx.window.findSystemLocationMatch(s);
    if (m && m.type === 'node') {
      matchedTownStops++;
      assert.strictEqual(s, m.town, `Stop "${s}" must match registered node town "${m.town}"`);
    }
  });
});
console.log(`✓ All ${matchedTownStops} town stops in preset routes match registered node.town exactly!`);

console.log('\n--- TEST 2 & 3: planificar.js isPendingPlanDetail & no_realizado visibility ---');
const planificarCode = ["planificar.js","planificar-plans.js","planificar-maps-modals.js"].map(part => fs.readFileSync((path.join(__dirname, '..', 'public', 'assets', 'js', 'planificar.js')).replace(/planificar\.js$/, part), 'utf8')).join('\n');

const ctxPlan = {
  window: { location: { search: '' }, addEventListener: () => {} },
  document: {
    body: { classList: { contains: () => false, add: () => {}, remove: () => {} }, dataset: {} },
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener: () => {}
  },
  console: console,
  state: {
    nodes: allNodes,
    equipment: allEq,
    workOrders: [
      { id: 'order_not_done', status: 'no_realizado', nodeId: 'ndmqwlxfto8s5', title: 'Falla', technicianReport: { reason: 'Cliente no se encontraba' } },
      { id: 'order_done', status: 'completada', nodeId: 'ndmqwlxfto8s5', title: 'Instalación' }
    ]
  }
};
vm.createContext(ctxPlan);
vm.runInContext(planificarCode, ctxPlan);

assert.ok(planificarCode.includes("function isPendingPlanDetail(detail) {\n    return detail && !detail.deletedAt && !['completada', 'eliminada'].includes(detail.status || '');\n}"), 'isPendingPlanDetail must not exclude no_realizado');
assert.strictEqual(ctxPlan.isPendingPlanDetail(ctxPlan.state.workOrders[0]), true, 'no_realizado must remain pending/visible in stop');
assert.strictEqual(ctxPlan.isPendingPlanDetail(ctxPlan.state.workOrders[1]), false, 'completada is no longer pending');
console.log('✓ isPendingPlanDetail in planificar.js includes no_realizado as pending');

console.log('\nALL TESTS PASSED!');
