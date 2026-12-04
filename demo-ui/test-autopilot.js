// Autopilot core + lifecycle with a stubbed host and fake clock. No AI calls. node demo-ui/test-autopilot.js
const assert = require('assert'), A = require('./autopilot.js');
const T0 = new Date(2026, 0, 1, 22, 0).getTime(), m = (n) => n * 6e4;
assert.strictEqual(new Date(A.nextAt('07:00', T0)).getHours(), 7); assert(A.nextAt('07:00', T0) - T0 === 9 * 36e5, 'next 07:00 is tomorrow');
const st = (o = {}) => ({ on: true, turns: 0, max: 150, stopAt: T0 + 9 * 36e5, fails: 0, idle: 10, lastActive: T0, nudged: {}, pcap: {}, ...o });
const d = (s, o, t) => A.decide(s, { held: false, working: false, route: [], providers: ['claude', 'codex'], ...o }, t).act;
assert.strictEqual(d(st(), { held: true }, T0 + m(99)), 'wait', 'hold overrides'); assert.strictEqual(d(st({ turns: 150 }), { held: true }, T0), 'wait');
assert.strictEqual(d(st({ turns: 150 }), {}, T0), 'stop'); assert.strictEqual(d(st(), {}, T0 + 9 * 36e5), 'stop'); assert.strictEqual(d(st({ fails: 3 }), {}, T0), 'stop');
assert.strictEqual(d(st({ pcap: { claude: T0 + 10 * 36e5, codex: T0 + 10 * 36e5 } }), {}, T0), 'stop', 'all capped past stop');
assert.strictEqual(d(st({ pcap: { claude: T0 + 10 * 36e5 } }), {}, T0), 'wait', 'one provider still works');
assert.strictEqual(d(st(), { working: true }, T0 + m(30)), 'wait'); assert.strictEqual(d(st(), {}, T0 + m(5)), 'wait', 'not idle long enough');
assert.strictEqual(d(st(), { route: ['a'] }, T0 + m(11)), 'nudge', 'nudge first'); assert.strictEqual(d(st({ nudged: { a: 1 } }), { route: ['a'] }, T0 + m(11)), 'continue', 'once per chat');
assert.strictEqual(d(st({ on: false }), {}, T0 + m(11)), 'wait');
const s = { goal: 'G', backlog: ['one', 'two'] }; assert(A.prompt(s).includes('one') && s.backlog.length === 1); A.prompt(s); assert(A.prompt(s).includes('backlog is empty'));
assert.deepStrictEqual(A.dueCaps({ a: { when: 5 }, b: { when: 50 } }, 10), ['a']);
// lifecycle with a stubbed host: start, caps retry once, idle -> snapshot + boss continue, turn cap stops and writes the summary
(async () => {
  let now = T0, held = false, working = [], boss = 'B'; const calls = [], bus = {}, store = {}, intervals = []; let outputs = 0, lifted = [];
  global.window = {}; global.setInterval = (f) => (intervals.push(f), 1); global.clearInterval = () => {}; global.document = { querySelector: () => null };
  const host = { on: (n, f) => (bus[n] ||= []).push(f), store, save() {}, now: () => now, call: async (...a) => { calls.push(a); return a[0] === 'project:snapshot' ? { ok: true } : a[0] === 'sessions:working' ? working : undefined; }, toast() {},
    errors: { lift: (v) => lifted.push(v) }, addOutputs: () => outputs++, held: () => held, working: async () => working, boss: () => boss, gid: () => 'G', handlerOn: () => false, projectId: () => 'P', inGroup: () => true, providers: () => ['claude', 'codex'], provider: async () => 'claude', nudge: async (g, sid) => calls.push(['nudge', sid]) };
  A.init(host); const emit = (n, x) => Promise.all((bus[n] || []).map((f) => f(x))), tick = intervals.length ? intervals[0] : null; assert.strictEqual(tick, null, 'nothing runs before Start');
  store.autopilot.goal = 'ship'; store.autopilot.backlog = ['x']; store.autopilot.max = 2; store.autopilot.stop = '07:00';
  boss = null; await A.start(); assert.strictEqual(store.autopilot.on, false, 'Start needs a boss'); boss = 'B';
  await A.start(); assert.strictEqual(store.autopilot.on, true); assert(calls.some((c) => c[0] === 'autopilot:awake' && c[1] === true)); assert.deepStrictEqual(lifted, [false], 'limits are not lifted unless opted in');
  const run = intervals.pop(); now += m(11); await run(); assert(calls.some((c) => c[0] === 'project:snapshot') && calls.some((c) => c[0] === 'chat:send' && c[1] === 'B' && c[2].includes('x')), 'idle -> snapshot, then boss continue');
  assert.strictEqual(calls.filter((c) => c[0] === 'project:snapshot').length, 1); now += m(11); calls.length = 0; await run(); assert.strictEqual(calls.filter((c) => c[0] === 'project:snapshot').length, 0, 'one snapshot per hour, not per idle tick'); boss = null; now += m(11); await run(); boss = 'B'; assert(calls.some((c) => c[0] === 'chat:send' && c[1] === 'B'), 'runs with the starting boss even when another canvas is on screen');
  calls.length = 0; held = true; now += m(11); await run(); assert.strictEqual(calls.length, 0, 'hold: nothing sent'); held = false;
  // usage cap is saved and retried once after the reset; a user message cancels it
  global.window.RelayErrors = require('./errors.js'); await emit('chat-error', { sid: 'U', at: 1, text: 'usage limit, resets in 30m' }); assert(store.autopilot.caps.U, 'cap wait saved in the store');
  now += m(31); calls.length = 0; await run(); assert.strictEqual(calls.filter((c) => c[0] === 'chat:retry' && c[1] === 'U').length, 1); await run(); assert.strictEqual(calls.filter((c) => c[0] === 'chat:retry').length, 1, 'retried once');
  await emit('chat-error', { sid: 'V', at: 2, text: 'usage limit, resets in 30m' }); await emit('user-message', { sid: 'V' }); assert(!store.autopilot.caps.V, 'new message cancels');
  await emit('turn-done', { sid: 'B' }); await emit('turn-done', { sid: 'B' }); now += m(11); await run();
  assert.strictEqual(store.autopilot.on, false, 'turn cap stops'); assert.strictEqual(outputs, 0, 'no empty card'); assert(store.autopilot.summary.includes('turn cap'), 'summary kept in the store'); assert(calls.some((c) => c[0] === 'autopilot:awake' && c[1] === false)); assert.strictEqual(lifted.at(-1), false);
  console.log('autopilot ok'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
