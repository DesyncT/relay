// Route repair over a fake host (no AI calls): re-ask twice, then the boss decides with @route-for, then the arrow fires. node demo-ui/check-route-recovery.js
const assert = require('assert'), E = require('./errors.js'), Flow = require('./flow.js');
global.window = {}; let now = 1e9; const bus = {}, calls = [], logs = {}, flows = [{ id: 'f1', from: 'c', to: 'n', condition: 'passed' }, { id: 'f2', from: 'c', to: 'm', condition: 'failed' }];
E.init({ on: (n, f) => (bus[n] ||= []).push(f), enabled: () => false, now: () => now, held: () => false, stopped: () => false, handlerSid: () => 'H', boss: () => 'B', name: () => 'Dev', flowsFrom: () => flows,
  log: (g) => logs[g] || [], setLog: (g, l) => { logs[g] = l; }, retry: async () => {}, send: async (s, t) => { calls.push([s, t]); } });
const emit = (n, d) => Promise.all((bus[n] || []).map((f) => f(d)));
(async () => {
  // handler is OFF: the repair still runs
  await emit('route-missing', { gid: 'g', sid: 'c', at: 1 }); assert.strictEqual(calls.pop()[0], 'c', 're-ask 1 goes to the chat');
  await emit('route-missing', { gid: 'g', sid: 'c', at: 2 }); assert.strictEqual(calls.pop()[0], 'c', 're-ask 2 goes to the chat');
  await emit('route-missing', { gid: 'g', sid: 'c', at: 3 }); const [to, text] = calls.pop(); assert.strictEqual(to, 'B', 'then the boss decides'); assert(text.includes('@route-for c <arrow id or none>') && text.includes('f1 (passed)'));
  assert(logs.g.some((e) => e.act === 'boss-asked'), 'error handler log has the entry');
  // a valid decision resets the count
  await emit('route-ok', { sid: 'c' }); await emit('route-missing', { gid: 'g', sid: 'c', at: 4 }); assert.strictEqual(calls.pop()[0], 'c', 'counter reset after a good route');
  // the boss's reply picks the arrow; the shown label text is enough
  assert.deepStrictEqual(Flow.directives('@route-for c f2', 'route-for'), [{ sid: 'c', value: 'f2' }]);
  const out = Flow.onDone({ fwd: {}, pend: {} }, flows, 'c', 9, 'review text\n@route f2', () => 'Dev', () => false, 'g'); assert.deepStrictEqual(out.map((o) => o.to), ['m']);
  assert(Flow.decided('@route: passed', flows, 'c') && !Flow.decided('Reviewed, looks fine', flows, 'c'), 'label counts as a decision, prose does not');
  console.log('ok route recovery'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
