// Discord Rich Presence over the local IPC pipe. No dependencies, no DOM, never throws.
// createPresence({connect, clientId, ...}) -> { start(), update(snapshot, cfg), stop(), status() }
//   connect(path) -> Promise<socket-like {on('data'|'error'|'close'), write, end, destroy}>; use netConnect for the real pipe.
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 }, INTERVAL = 15000, MAX_FRAME = 1 << 20;

const pipePath = (i, platform = process.platform, env = process.env) => platform === 'win32'
  ? `\\\\?\\pipe\\discord-ipc-${i}`
  : `${(env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || '/tmp').replace(/\/+$/, '')}/discord-ipc-${i}`;

// frame = int32LE opcode, int32LE byte length, utf8 JSON
const encode = (op, data) => {
  const body = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data), 'utf8'), head = Buffer.alloc(8);
  head.writeInt32LE(op, 0); head.writeInt32LE(body.length, 4); return Buffer.concat([head, body]);
};
// decode(buffer) -> {messages:[{op,data}], rest, bad}. Keep `rest` and prepend it to the next chunk (split or merged frames).
const decode = (buf) => {
  const messages = []; let o = 0;
  while (buf.length - o >= 8) {
    const op = buf.readInt32LE(o), len = buf.readInt32LE(o + 4);
    if (len < 0 || len > MAX_FRAME) return { messages, rest: Buffer.alloc(0), bad: true };
    if (buf.length - o - 8 < len) break;
    let data = null; try { data = JSON.parse(buf.toString('utf8', o + 8, o + 8 + len)); } catch { /* keep null */ }
    messages.push({ op, data }); o += 8 + len;
  }
  return { messages, rest: buf.subarray(o), bad: false };
};

const clean = (s, max = 128) => { s = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim(); const c = [...s]; return c.length > max ? c.slice(0, max - 1).join('') + '…' : s; };
const line = (s) => { s = clean(s); return [...s].length >= 2 ? s : undefined; }; // Discord rejects lines shorter than 2 characters
const kfmt = (n) => n < 1e3 ? String(Math.round(n)) : n < 1e6 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '') + 'k' : (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
const repoOk = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' && /^(www\.)?github\.com$/.test(x.hostname) && String(u).length <= 512 ? x.href : null; } catch { return null; } };

// snap: {project, tokens, working, total, status, startedAt(ms)}; cfg: the saved settings (discordHideProject, discordTokens,
// discordAgents, discordElapsed, discordActivity, githubUrl). Show switches default on, hide defaults off.
// Discord accepts raster artwork; render the public Relay SVG as a crisp PNG.
const RELAY_ART = 'https://images.weserv.nl/?url=raw.githubusercontent.com%2FDesyncT%2Frelay%2Fmain%2Fassets%2Frelay.svg&output=png&w=512&h=512';
function buildActivity(snap = {}, cfg = {}) {
  const on = (k) => cfg[k] !== false, name = clean(snap.project, 60), parts = [];
  const w = Number(snap.working), t = Number(snap.total), tok = Number(snap.tokens), busy = w > 0 || snap.status === 'Working';
  const project = cfg.discordHideProject === true ? 'a project' : name;
  const details = on('discordActivity')
    ? project ? `${busy ? 'Working on' : 'In'} ${project}` : busy ? 'Building with Relay' : 'Ready in Relay'
    : project ? `Project: ${project}` : 'AI agents working together';
  const a = { details: line(details), assets: { large_image: RELAY_ART, large_text: 'Relay \u00b7 AI agents working together' } };
  if (on('discordAgents') && Number.isFinite(t) && t > 0) {
    const total = Math.floor(t), count = Math.min(total, Math.max(0, Math.floor(w) || 0));
    parts.push(count ? `${count} of ${total} agents working` : `${total} ${total === 1 ? 'agent' : 'agents'} ready`);
  } else if (on('discordActivity')) parts.push(busy ? 'Building' : 'Ready to build');
  if (on('discordTokens') && Number.isFinite(tok) && tok > 0) parts.push(`${kfmt(tok)} tokens`);
  a.state = line(parts.join(' \u00b7 '));
  if (on('discordElapsed') && Number.isFinite(snap.startedAt) && snap.startedAt > 0) a.timestamps = { start: Math.floor(snap.startedAt) };
  const repo = repoOk(cfg.githubUrl); if (repo) a.buttons = [{ label: 'View Relay on GitHub', url: repo }];
  for (const k of Object.keys(a)) if (a[k] === undefined) delete a[k];
  return a;
}

function netConnect(path) {
  return new Promise((resolve, reject) => {
    const s = require('net').createConnection(path);
    s.once('error', reject); s.once('connect', () => { s.removeListener('error', reject); s.on('error', () => {}); resolve(s); });
  });
}

function createPresence({ connect, clientId, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, log = () => {}, pid = process.pid } = {}) {
  let running = false, gen = 0, sock = null, ready = false, buf = Buffer.alloc(0), pending = null, lastSent = -Infinity, flushT = null, retryT = null, hsT = null, nonce = 0, startedAt = null;
  const say = (...a) => { try { log(...a); } catch { /* logging must not break presence */ } };
  const stopTimer = (t) => { if (t != null) try { clearTimer(t); } catch { /* ignore */ } };
  const send = (op, data) => { try { sock.write(encode(op, data)); return true; } catch (e) { say('discord write failed', e && e.message); return false; } };
  const setActivity = (activity) => send(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid, activity }, nonce: String(++nonce) });
  const drop = () => { stopTimer(hsT); hsT = null; const s = sock; sock = null; ready = false; buf = Buffer.alloc(0); if (s) try { s.destroy(); } catch { /* ignore */ } };
  const schedule = () => { if (running && retryT == null) retryT = setTimer(() => { retryT = null; open(); }, INTERVAL); }; // quiet retry: Discord may simply not be running
  const ended = (s, why) => { if (sock !== s) return; say('discord connection ended', why && why.message || ''); drop(); schedule(); };
  // At most one update per INTERVAL, always the newest.
  const flush = () => {
    if (!ready || !pending || flushT != null) return;
    const wait = lastSent + INTERVAL - now();
    if (wait > 0) { flushT = setTimer(() => { flushT = null; flush(); }, wait); return; }
    const a = pending; pending = null; lastSent = now();
    if (!setActivity(a)) { pending ||= a; ended(sock); }
  };
  const onData = (s, chunk) => {
    if (sock !== s) return;
    buf = Buffer.concat([buf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    const r = decode(buf); buf = Buffer.from(r.rest);
    if (r.bad) return ended(s, new Error('bad frame'));
    for (const m of r.messages) {
      if (m.op === OP.PING) send(OP.PONG, m.data ?? {});
      else if (m.op === OP.CLOSE) return ended(s, new Error('closed by discord'));
      else if (m.op === OP.FRAME && m.data) {
        if (m.data.evt === 'READY' && !ready) { ready = true; stopTimer(hsT); hsT = null; flush(); }
        else if (m.data.evt === 'ERROR') say('discord error', m.data.data && m.data.data.message);
      }
    }
  };
  async function open() {
    if (!running || sock) return;
    const g = ++gen;
    try {
      let s = null;
      for (let i = 0; i < 10 && !s; i++) {
        try { s = await connect(pipePath(i)); } catch { s = null; }
        if (g !== gen || !running) { if (s) try { s.destroy(); } catch { /* ignore */ } return; }
      }
      if (!s) return schedule();
      sock = s; buf = Buffer.alloc(0);
      s.on('data', (c) => onData(s, c)); s.on('error', (e) => ended(s, e)); s.on('close', () => ended(s));
      if (!send(OP.HANDSHAKE, { v: 1, client_id: String(clientId) })) return ended(s);
      hsT = setTimer(() => { hsT = null; ended(s, new Error('handshake timeout')); }, INTERVAL);
    } catch (e) { say('discord open failed', e && e.message); schedule(); }
  }
  return {
    start() { try { if (running) return; running = true; startedAt = now(); open(); } catch (e) { say('discord start failed', e && e.message); } },
    update(snapshot, cfg) { try { if (!running) return; pending = buildActivity({ ...snapshot, startedAt: snapshot?.startedAt ?? startedAt }, cfg); flush(); } catch (e) { say('discord update failed', e && e.message); } },
    // Clears the status first, then closes. Resolves immediately; the write is flushed by end().
    stop() {
      try {
        running = false; ++gen; stopTimer(retryT); retryT = null; stopTimer(flushT); flushT = null; pending = null;
        if (ready && sock) { setActivity(null); const s = sock; sock = null; ready = false; stopTimer(hsT); hsT = null; try { s.end(); } catch { /* ignore */ } } else drop();
      } catch (e) { say('discord stop failed', e && e.message); }
      return Promise.resolve();
    },
    status: () => ({ running, ready, pending: !!pending }),
  };
}

module.exports = { buildActivity, createPresence, encode, decode, pipePath, netConnect };
