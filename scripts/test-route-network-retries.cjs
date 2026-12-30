const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync('public/assets/js/api.js', 'utf8');
const start = source.indexOf('async function fetchRemoteState(');
const code = source.slice(start, source.indexOf('\n}', start) + 2);

function setup(fetchImpl, cache = null) {
  const signals = [];
  const timers = new Set();
  const context = {
    API: 'https://example.test',
    location: { pathname: '/planificar.html' },
    window: {},
    localStorage: { getItem: () => '{"id":"tech1"}' },
    URLSearchParams, AbortController,
    getPageDataParts: () => ['planning'],
    safeParse: value => Array.isArray(value) ? value : [],
    normalizeWorkOrderLocationList: () => {},
    createApiError: response => Object.assign(new Error('HTTP error'), { httpStatus: response.status }),
    isOfflineOrNetworkFailure: error => error.name === 'AbortError' || error.httpStatus === 503,
    buildOfflineCacheUrlKey: () => 'planning-cache',
    readOfflineGetCache: async () => cache,
    saveOfflineGetCache: () => {},
    setTimeout: (callback, delay) => {
      if (delay < 5000) { queueMicrotask(callback); return 0; }
      const timer = { callback, delay };
      timers.add(timer);
      return timer;
    },
    clearTimeout: timer => timers.delete(timer),
    fetch: async (url, options) => {
      signals.push(options.signal);
      assert.equal(options.signal.aborted, false, 'Each attempt starts with a live signal');
      return fetchImpl({ url, signal: options.signal, timers, attempt: signals.length });
    }
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return { context, signals, timers };
}

(async () => {
  // A download can time out while reading its body. It must be retried,
  // rather than accepted as an empty successful response.
  const test = setup(({ signal, timers, attempt }) => ({
    ok: true,
    json: async () => {
      if (attempt === 1) {
        [...timers][0].callback();
        assert.equal(signal.aborted, true);
        throw Object.assign(new Error('Download interrupted'), { name: 'AbortError' });
      }
      return { weekPlan: { tech1: { monday: [{ id: 'stop1' }] } } };
    }
  }));
  const result = await test.context.fetchRemoteState(30000);
  assert.equal(result.weekPlan.tech1.monday[0].id, 'stop1');
  assert.equal(test.signals.length, 2);
  assert.notEqual(test.signals[0], test.signals[1]);
  assert.equal(test.timers.size, 0, 'Attempt timers are cleaned up');
  assert.equal(result.__fromOfflineCache, false);

  const offline = setup(() => {
    throw Object.assign(new Error('Timeout'), { name: 'AbortError' });
  }, { data: { weekPlan: { tech1: {} } }, savedAt: 'cached' });
  const cached = await offline.context.fetchRemoteState(30000);
  assert.equal(cached.__fromOfflineCache, true, 'Cached routes are not treated as cloud-confirmed');
  assert.equal(offline.signals.length, 4);
  assert.equal(new Set(offline.signals).size, 4);
  assert.equal(offline.timers.size, 0);

  const unavailable = setup(({ attempt }) => ({
    ok: attempt > 1, status: attempt > 1 ? 200 : 503,
    json: async () => ({ weekPlan: {} })
  }));
  await unavailable.context.fetchRemoteState(30000);
  assert.equal(unavailable.signals.length, 2);
  assert.equal(unavailable.timers.size, 0);
  console.log('Route downloads: interrupted bodies, fresh retry timers, 503 recovery and offline cache: OK');
})().catch(error => { console.error(error); process.exitCode = 1; });
