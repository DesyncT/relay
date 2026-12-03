// node test-discord-presence.js : fake pipe, fake timers, fake clock. Never touches real Discord.
const assert = require('assert'), D = require('./discord-presence.js');
const tick = () => new Promise((r) => setImmediate(r));

// ---- framing
const f1 = D.encode(1, { a: 1 }), f2 = D.encode(3, { b: 'é' });
assert.deepStrictEqual(D.decode(f1), { messages: [{ op: 1, data: { a: 1 } }], rest: Buffer.alloc(0), bad: false });
let r = D.decode(Buffer.concat([f1, f2])); assert.deepStrictEqual(r.messages.map((m) => m.op), [1, 3], 'merged frames'); assert.strictEqual(r.messages[1].data.b, 'é');
const all = Buffer.concat([f1, f2]); let carry = Buffer.alloc(0), got = [];
for (let i = 0; i < all.length; i += 3) { r = D.decode(Buffer.concat([carry, all.subarray(i, i + 3)])); carry = Buffer.from(r.rest); got.push(...r.messages); }
assert.deepStrictEqual(got.map((m) => m.op), [1, 3], 'split frames'); assert.strictEqual(carry.length, 0);
const evil = Buffer.alloc(8); evil.writeInt32LE(1, 0); evil.writeInt32LE(0x7fffffff, 4); assert.strictEqual(D.decode(evil).bad, true, 'absurd length rejected');
assert.strictEqual(D.decode(D.encode(1, 'not json{')).messages[0].data, null, 'bad json tolerated');

// ---- pipe paths
assert.strictEqual(D.pipePath(3, 'win32'), '\\\\?\\pipe\\discord-ipc-3');
assert.strictEqual(D.pipePath(0, 'linux', { XDG_RUNTIME_DIR: '/run/user/1/' }), '/run/user/1/discord-ipc-0');
assert.strictEqual(D.pipePath(1, 'darwin', {}), '/tmp/discord-ipc-1');

// ---- buildActivity
const snap = { project: 'Secret Project', tokens: 12345, working: 2, total: 5, status: 'thinking', startedAt: 1700000000000 };
let a = D.buildActivity(snap, {});
assert.strictEqual(a.details, 'Working on Secret Project'); assert.strictEqual(a.state, '2 of 5 agents working \u00b7 12k tokens'); assert.deepStrictEqual(a.timestamps, { start: 1700000000000 }); assert.ok(!a.buttons);
a = D.buildActivity(snap, { discordHideProject: true }); assert.ok(!JSON.stringify(a).includes('Secret'), 'project name hidden'); assert.strictEqual(a.details, 'Working on a project');
a = D.buildActivity(snap, { discordTokens: false }); assert.ok(!/tokens/.test(a.state));
a = D.buildActivity(snap, { discordAgents: false }); assert.ok(!/agents/.test(a.state));
a = D.buildActivity(snap, { discordActivity: false }); assert.ok(!/thinking/.test(a.state)); assert.strictEqual(a.details,'Project: Secret Project');
a = D.buildActivity(snap, { discordElapsed: false }); assert.ok(!a.timestamps);
a = D.buildActivity(snap, { discordTokens: false, discordAgents: false, discordActivity: false }); assert.ok(!('state' in a), 'no empty/short state line');
a = D.buildActivity({ project: 'x'.repeat(500), status: 'y'.repeat(500), working: 0, total: 1, tokens: 5 }, {}); for (const k of ['details', 'state']) { const n = [...a[k]].length; assert(n >= 2 && n <= 128, k + ' length ' + n); }
a = D.buildActivity({ project: 'a\nb\u0000c' }, {}); assert.ok(!/[\u0000-\u001f]/.test(a.details));
a = D.buildActivity({ project: 'p' }, {}); assert.ok([...a.details].length >= 2);
for (const bad of ['http://github.com/o/r', 'https://evil.com/o/r', 'javascript:alert(1)', '', 'nope', 'https://github.com.evil.com/x', undefined]) assert.ok(!D.buildActivity(snap, { githubUrl: bad }).buttons, 'no button for ' + bad);
a = D.buildActivity(snap, { githubUrl: 'https://github.com/o/r' }); assert.deepStrictEqual(a.buttons, [{ label: 'View Relay on GitHub', url: 'https://github.com/o/r' }]);
assert.strictEqual(D.buildActivity({}, {}).details, 'Ready in Relay', 'empty snapshot is fine');
assert.strictEqual(D.buildActivity({project:'jarvis',working:0,total:8,tokens:0,status:'Idle'},{}).details, 'In jarvis');
assert.strictEqual(D.buildActivity({working:0,total:8,tokens:0,status:'Idle'},{}).state, '8 agents ready');
assert.strictEqual(D.buildActivity({working:1,total:8,status:'Working'},{}).state, '1 of 8 agents working');
assert.match(D.buildActivity({},{}).assets.large_image,/^https:\/\//, 'Relay artwork is present');
assert.match(D.buildActivity({},{}).assets.large_text,/Relay/, 'artwork tooltip');

// ---- fake pipe rig
function sockFake() { const h = {}, s = { written: [], ended: false, destroyed: false, on(e, fn) { (h[e] ||= []).push(fn); return s; }, emit(e, ...x) { (h[e] || []).forEach((fn) => fn(...x)); }, write(b) { if (s.failWrite) throw new Error('EPIPE'); s.written.push(b); return true; }, end() { s.ended = true; }, destroy() { s.destroyed = true; } }; return s; }
function rig(open = [3], extra = {}) {
  const R = { t: 1000, tried: [], socks: [], timers: [], logs: [], id: 0 };
  R.connect = async (p) => { R.tried.push(+/(\d+)$/.exec(p)[1]); if (!open.includes(R.tried[R.tried.length - 1])) throw new Error('ENOENT'); const s = sockFake(); R.socks.push(s); return s; };
  R.p = D.createPresence({ connect: R.connect, clientId: '123456789012345678', now: () => R.t, setTimer: (fn, ms) => { const t = { id: ++R.id, fn, at: R.t + ms }; R.timers.push(t); return t.id; }, clearTimer: (id) => { R.timers = R.timers.filter((x) => x.id !== id); }, log: (...a) => R.logs.push(a), pid: 42, ...extra });
  R.advance = async (ms) => { R.t += ms; for (;;) { const due = R.timers.filter((x) => x.at <= R.t).sort((x, y) => x.at - y.at)[0]; if (!due) break; R.timers = R.timers.filter((x) => x !== due); due.fn(); await tick(); } };
  R.frames = (s) => D.decode(Buffer.concat(s.written)).messages;
  R.ready = (s) => s.emit('data', D.encode(1, { cmd: 'DISPATCH', evt: 'READY', data: {} }));
  return R;
}
const sent = (R, s) => R.frames(s).filter((m) => m.op === 1 && m.data.cmd === 'SET_ACTIVITY');

(async () => {
  // scans pipes 0..N, handshakes, waits for READY before sending anything
  let R = rig([3]); R.p.start(); await tick();
  assert.deepStrictEqual(R.tried, [0, 1, 2, 3]); const s = R.socks[0];
  assert.deepStrictEqual(R.frames(s), [{ op: 0, data: { v: 1, client_id: '123456789012345678' } }]);
  R.p.update(snap, {}); assert.strictEqual(sent(R, s).length, 0, 'nothing before READY'); assert.strictEqual(R.p.status().pending, true);
  // READY split across chunks
  const ready = D.encode(1, { cmd: 'DISPATCH', evt: 'READY' }); s.emit('data', ready.subarray(0, 5)); assert.strictEqual(R.p.status().ready, false); s.emit('data', ready.subarray(5));
  assert.strictEqual(R.p.status().ready, true); let ups = sent(R, s); assert.strictEqual(ups.length, 1, 'pending update sent on READY');
  assert.strictEqual(ups[0].data.args.pid, 42); assert.strictEqual(ups[0].data.args.activity.details, 'Working on Secret Project'); assert.ok(ups[0].data.nonce);
  assert.ok(ups[0].data.args.activity.timestamps.start >= 1700000000000, 'explicit startedAt kept');

  // rate limit: one per 15s, always the latest
  R.p.update({ ...snap, project: 'B' }, {}); R.p.update({ ...snap, project: 'C' }, {}); R.p.update({ ...snap, project: 'D' }, {});
  assert.strictEqual(sent(R, s).length, 1, 'coalesced while rate limited');
  await R.advance(14000); assert.strictEqual(sent(R, s).length, 1); await R.advance(1000);
  ups = sent(R, s); assert.strictEqual(ups.length, 2); assert.strictEqual(ups[1].data.args.activity.details, 'Working on D', 'latest wins');
  R.p.update({ ...snap, project: 'E' }, {}); await R.advance(15000); assert.strictEqual(sent(R, s).length, 3);

  // elapsed start defaults to when presence started
  R = rig([0]); R.p.start(); await tick(); R.ready(R.socks[0]); R.p.update({ project: 'p', working: 0, total: 1 }, {});
  assert.strictEqual(sent(R, R.socks[0])[0].data.args.activity.timestamps.start, 1000);

  // ping -> pong echo
  R.socks[0].emit('data', D.encode(3, { n: 7 })); assert.deepStrictEqual(R.frames(R.socks[0]).filter((m) => m.op === 4), [{ op: 4, data: { n: 7 } }]);

  // stop clears the status first, then closes; nothing later
  await R.p.stop(); const fr = R.frames(R.socks[0]); const last = fr[fr.length - 1];
  assert.strictEqual(last.data.cmd, 'SET_ACTIVITY'); assert.strictEqual(last.data.args.activity, null, 'cleared'); assert.strictEqual(R.socks[0].ended, true);
  assert.strictEqual(R.timers.length, 0, 'no timers left'); R.p.update(snap, {}); assert.strictEqual(R.frames(R.socks[0]).length, fr.length, 'update after stop is ignored');

  // Discord not running: quiet 15s retries, no throw, no logs
  R = rig([]); R.p.start(); await tick(); assert.deepStrictEqual(R.tried, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.strictEqual(R.timers.length, 1); assert.strictEqual(R.timers[0].at - R.t, 15000);
  R.p.update(snap, {}); await R.advance(15000); assert.strictEqual(R.tried.length, 20, 'retried after 15s'); await R.advance(15000); assert.strictEqual(R.tried.length, 30);
  assert.strictEqual(R.logs.length, 0, 'retries are silent'); await R.p.stop(); assert.strictEqual(R.timers.length, 0);

  // Discord appears later; pending update goes out once ready
  let up = false; R = rig([]); R.connect = (async (orig) => async (p) => (up ? orig(p) : Promise.reject(new Error('x'))))(R.connect);
  R.p = D.createPresence({ connect: R.connect, clientId: '1', now: () => R.t, setTimer: (fn, ms) => { const t = { id: ++R.id, fn, at: R.t + ms }; R.timers.push(t); return t.id; }, clearTimer: (id) => { R.timers = R.timers.filter((x) => x.id !== id); }, pid: 1 });
  R.tried = []; const base = R.connect; R.p.start(); await tick(); R.p.update(snap, {}); up = true; R.connect = base;
  const R2 = rig([5]); R2.p.start(); await tick(); R2.p.update(snap, {}); R2.ready(R2.socks[0]); assert.strictEqual(sent(R2, R2.socks[0]).length, 1);

  // connection drop -> reconnect after 15s, resend pending
  R = rig([2]); R.p.start(); await tick(); R.ready(R.socks[0]); R.p.update(snap, {}); R.socks[0].emit('close'); assert.strictEqual(R.p.status().ready, false);
  assert.strictEqual(R.socks[0].destroyed, true); R.p.update({ ...snap, project: 'after' }, {}); await R.advance(15000); assert.strictEqual(R.socks.length, 2, 'reconnected');
  R.ready(R.socks[1]); assert.strictEqual(sent(R, R.socks[1])[0].data.args.activity.details, 'Working on after');
  // discord closes us (op 2) and garbage frames
  R.socks[1].emit('data', D.encode(2, { code: 4000 })); assert.strictEqual(R.p.status().ready, false);
  R = rig([0]); R.p.start(); await tick(); const bad = Buffer.alloc(8); bad.writeInt32LE(1, 0); bad.writeInt32LE(-5, 4); R.socks[0].emit('data', bad); assert.strictEqual(R.socks[0].destroyed, true, 'corrupt stream drops the socket');

  // handshake never answered -> timeout, retry
  R = rig([0]); R.p.start(); await tick(); await R.advance(15000); assert.strictEqual(R.socks[0].destroyed, true); await R.advance(15000); assert.strictEqual(R.socks.length, 2);

  // never throws: failing connect, failing writes, failing logger, throwing timers
  R = rig([0], { connect: async () => { throw new Error('boom'); }, log: () => { throw new Error('log'); } }); R.p.start(); await tick(); R.p.update(snap, {}); await R.p.stop();
  R = rig([0], { log: () => { throw new Error('log'); } }); R.p.start(); await tick(); R.socks[0].failWrite = true; R.ready(R.socks[0]); R.p.update(snap, {}); await R.p.stop();
  const quiet = D.createPresence({}); quiet.start(); quiet.update(null, null); await quiet.stop(); // no connect function at all
  R = rig([0]); R.p.start(); R.p.start(); await tick(); assert.strictEqual(R.socks.length, 1, 'start twice connects once');

  console.log('ok discord presence: framing, pipes, activity card, handshake, rate limit, retry, stop-clears, never throws');
})().catch((e) => { console.error(e); process.exit(1); });
