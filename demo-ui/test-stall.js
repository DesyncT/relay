// Watchdog decisions with a fake clock. node demo-ui/test-stall.js
const assert = require('assert'), W = require('./watchdog.js'), M = 6e4, T = 1e9;
const ev = (o, s = {}, now = T) => W.evaluate(s, { held: false, working: [], deliveries: [], waits: [], flows: [], limits: [], ...o }, now);
assert.deepStrictEqual(ev({ held: true, working: [{ sid: 'a', last: 0 }] }), [], 'hold: nothing');
assert.deepStrictEqual(ev({ working: [{ sid: 'a', last: T - 5 * M }] }), [], 'working and recent: fine');
let s = {}; assert.strictEqual(ev({ working: [{ sid: 'a', last: T - 30 * M }] }, s)[0].act, 'unstick'); assert.strictEqual(ev({ working: [{ sid: 'a', last: T - 30 * M }] }, s)[0].act, 'unstick'); const g = ev({ working: [{ sid: 'a', last: T - 30 * M }] }, s); assert(g.length === 1 && g[0].act === 'boss', 'after 2 retries the boss decides'); assert.deepStrictEqual(ev({ working: [{ sid: 'a', last: T - 30 * M }] }, s), [], 'the boss is told once');
s = {}; assert.strictEqual(ev({ deliveries: [{ key: 'k', from: 'a', to: 'b', sentAt: T - M, started: false }] }, s).length, 0, 'not lost yet');
assert.strictEqual(ev({ deliveries: [{ key: 'k', from: 'a', to: 'b', sentAt: T - 3 * M, started: false }] }, s)[0].act, 'redeliver', 'lost handoff is sent again');
assert.strictEqual(ev({ deliveries: [{ key: 'k', from: 'a', to: 'b', sentAt: T - 3 * M, started: true }] }, {}).length, 0, 'started: fine');
s = {}; assert.strictEqual(ev({ deliveries: [{ key: 'f', from: 'a', to: 'b', sentAt: T, failed: true }] }, s)[0].status, 'Retrying the handoff…');
assert.strictEqual(ev({ waits: [{ key: 'w1', due: T - 1 }, { key: 'w2', due: T + 5 }] })[0].act, 'rearm', 'a wait that came due while the app was closed fires');
s = {}; assert.strictEqual(ev({ flows: [{ gid: 'g', idleSince: T - 6 * M, pending: false }] }, s)[0].act, 'finish'); assert.deepStrictEqual(ev({ flows: [{ gid: 'g', idleSince: T - 6 * M, pending: false }] }, s), [], 'once');
assert.deepStrictEqual(ev({ flows: [{ gid: 'g', idleSince: T - 6 * M, pending: true }] }), [], 'pending work: not finished-late');
s = {}; const l = ev({ limits: [{ key: 'lim1', sid: 'a', text: 'Paused after 12 steps.' }] }, s); assert(l[0].act === 'boss' && /Decide/.test(l[0].text)); assert.deepStrictEqual(ev({ limits: [{ key: 'lim1', sid: 'a', text: 'x' }] }, s), []);
assert(W.isLimit('Reached maximum turns') && W.isLimit('step limit hit') && !W.isLimit('network error'));
// the tick runs actions through the host, in order, and a throwing action does not stop the rest
(async () => {
  global.window = {}; const calls = [], logs = []; global.setInterval = () => 1; global.clearInterval = () => {};
  const st = {}, host = { state: () => st, now: () => T, save() {}, log: (m) => logs.push(m), status: (sid, t) => calls.push(['status', sid, t]),
    observe: () => ({ held: false, working: [{ sid: 'a', last: T - 30 * M }], deliveries: [{ key: 'k', from: 'x', to: 'y', sentAt: T - 5 * M, started: false }], waits: [], flows: [], limits: [] }),
    stop: async (sid) => calls.push(['stop', sid]), retry: async (sid) => { calls.push(['retry', sid]); throw Error('boom'); }, redeliver: async (k) => calls.push(['redeliver', k]), rearm() {}, finish() {}, boss: async () => true, on() {} };
  W.init(host); await W.tick();
  assert.deepStrictEqual(calls.map((c) => c[0]), ['status', 'stop', 'retry', 'redeliver'], 'order, and one failure does not block the next'); assert(logs.some((m) => /boom/.test(m)));
  console.log('stall ok'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
