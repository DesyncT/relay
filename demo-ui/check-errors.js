// Error handler end to end over a fake host: events in, one action out, chat:send / chat:retry stubbed (no AI calls). node demo-ui/check-errors.js
const assert = require('assert'), E = require('./errors.js');
let now = 1e9, on = true, held = false, stopped = new Set(); const bus = {}, calls = [], logs = {}, flows = [{ id: 'f1', condition: 'passed' }];
global.window = {}; const host = { on: (n, f) => (bus[n] ||= []).push(f), enabled: () => on, now: () => now, held: () => held, stopped: (s) => stopped.has(s), handlerSid: () => 'H', flowsFrom: () => flows,
  log: (g) => logs[g] || [], setLog: (g, l) => { logs[g] = l; }, retry: async (s) => { calls.push(['retry', s]); }, send: async (s, t) => { calls.push(['send', s, t]); } };
const emit = (n, d) => Promise.all((bus[n] || []).map((f) => f(d))), tick = () => new Promise((r) => setImmediate(r));
E.init(host);
(async () => {
  await emit('chat-error', { gid: 'g', sid: 'a', at: 1, text: 'ECONNRESET' }); await tick(); assert.deepStrictEqual(calls.pop(), ['retry', 'a'], 'crash -> one retry');
  await emit('chat-error', { gid: 'g', sid: 'a', at: 1, text: 'ECONNRESET' }); assert.strictEqual(calls.length, 0, 'same sid:at acts once');
  await emit('chat-error', { gid: 'g', sid: 'a', at: 2, text: 'ECONNRESET' }); assert.strictEqual(calls.pop()[0], 'send', 'failed retry escalates...'); assert.strictEqual(calls[0], undefined);
  now += 5000; await emit('turn-done', { sid: 'b' }); await emit('chat-error', { gid: 'g', sid: 'b', at: 1, text: 'ECONNRESET' }); calls.pop(); now += 5000; await emit('turn-done', { sid: 'b' });
  await emit('chat-error', { gid: 'g', sid: 'b', at: 2, text: 'ECONNRESET' }); assert.deepStrictEqual(calls.pop(), ['retry', 'b'], 'a good turn clears the retry flag (no arrow needed)');
  await emit('route-missing', { gid: 'g', sid: 'c', at: 1 }); const r = calls.pop(); assert(r[0] === 'send' && r[1] === 'c' && r[2].includes('f1 (passed)'), 're-ask lists arrows');
  await emit('chat-error', { gid: 'g', sid: 'd', at: 1, text: '401 Unauthorized' }); assert.strictEqual(calls.length, 0, 'auth is log only'); assert(logs.g.at(-1).act === 'log');
  held = true; await emit('chat-error', { gid: 'g', sid: 'e', at: 1, text: 'crash' }); assert.strictEqual(calls.length, 0); assert(logs.g.at(-1).retryable, 'held -> Retry now'); held = false;
  held = true; await emit('route-missing', { gid: 'g', sid: 'k', at: 1 }); held = false; const he = logs.g.at(-1); assert(he.kind === 'route-missing' && he.retryable, 'held route-missing keeps its kind');
  await E.handle('g', { sid: 'k', at: he.at, kind: he.kind, text: he.text }, true); assert.strictEqual(calls.pop()[0], 'send', 'Retry now re-asks the route, not the handler');
  await emit('chat-error', { gid: 'g', sid: 'H', at: 1, text: 'crash' }); assert.strictEqual(calls.length, 0, 'never its own chat');
  stopped.add('s'); await emit('chat-error', { gid: 'g', sid: 's', at: 1, text: 'crash' }); assert.strictEqual(calls.length, 0, 'stopped chats skipped');
  on = false; await emit('chat-error', { gid: 'g', sid: 'o', at: 1, text: 'crash' }); assert.strictEqual(calls.length, 0, 'off by default does nothing'); on = true;
  await emit('chat-error', { gid: 'g', sid: 'u', at: 1, text: 'usage limit, resets in 1h' }); assert.strictEqual(calls.length, 0, 'usage cap waits'); await emit('user-message', { sid: 'u' });
  // a scheduled retry re-checks the switches when it fires
  const real = global.setTimeout, q = []; global.setTimeout = (f) => (q.push(f), 0);
  await emit('chat-error', { gid: 'g', sid: 'w', at: 1, text: 'usage limit, resets in 1h' }); on = false; q.pop()(); assert.strictEqual(calls.length, 0, 'handler switched off before the timer: no retry'); on = true;
  await emit('chat-error', { gid: 'g', sid: 'w2', at: 2, text: 'usage limit, resets in 1h' }); q.pop()(); await tick(); assert.deepStrictEqual(calls.pop(), ['retry', 'w2'], 'still enabled: retries'); global.setTimeout = real;
  for (let i = 0; i < 210; i++) { now += 1; await emit('chat-error', { gid: 'g', sid: 'l' + i, at: 1, text: 'weird' }); }
  assert(logs.g.length <= E.KEEP, 'log capped at 200'); console.log('ok errors'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
