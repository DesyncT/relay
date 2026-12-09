// Error handler (off by default): classify an error, spend a small hourly budget, take ONE cheap action, log everything.
// Pure core (classify, budget, decide) is Node-testable; init(host) wires events, the log and the chat calls.
const RelayErrors = (() => {
  const REASKS = 2, HOUR = 36e5, FALLBACK = 15 * 60e3, PER_CHAT = 3, TOTAL = 20, KEEP = 200;
  const RULES = [['usage-cap', /usage limit|rate limit|quota|too many requests|\b429\b|resets? (at|in)/i], ['auth', /not logged in|unauthori[sz]ed|\b401\b|\b403\b|api key|please run .*login|authentication/i],
    ['install', /ENOENT|not recognized as|command not found|not installed|cannot find (the )?(cli|command)/i], ['proxy', /proxy|ECONNREFUSED.*(proxy|127\.0\.0\.1)|tunnel|certificate|self.signed/i],
    ['crash', /ECONNRESET|ETIMEDOUT|EPIPE|socket hang up|network|connection (error|lost|closed)|exited with code|crash|terminated|overloaded|\b5\d\d\b/i]];
  const classify = (text, kind) => kind === 'route-missing' ? 'route-missing' : (RULES.find(([, re]) => re.test(String(text || ''))) || ['other'])[0];
  // reset time from "resets at 14:30" / "in 2h 5m" / epoch ms; null when unknown
  function resetAt(text, now) { const t = String(text || ''), m = t.match(/in\s+(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?/i); if (m && (m[1] || m[2])) return now + ((+m[1] || 0) * 60 + (+m[2] || 0)) * 6e4; const a = t.match(/at\s+(\d{1,2}):(\d{2})/i); if (!a) return null; const d = new Date(now); d.setHours(+a[1], +a[2], 0, 0); return d.getTime() > now ? d.getTime() : d.getTime() + 864e5; }
  function budget(perChat = PER_CHAT) {
    const log = []; let lifted = false; // [sid, time]; lifted = autopilot is running
    const live = (now) => { while (log.length && now - log[0][1] >= HOUR) log.shift(); };
    return { lift: (v) => { lifted = !!v; }, perChat: () => (lifted ? Math.max(perChat, 10) : perChat), setPerChat: (n) => { perChat = Math.min(10, Math.max(0, Math.round(+n) || 0)); },
      allow(sid, now) { live(now); return log.length < (lifted ? TOTAL * 5 : TOTAL) && log.filter((x) => x[0] === sid).length < (lifted ? Math.max(perChat, 10) : perChat); },
      spend(sid, now) { live(now); log.push([sid, now]); }, used: (now, sid) => { live(now); return sid ? log.filter((x) => x[0] === sid).length : log.length; } };
  }
  // ev {sid, at, text, kind, hold, stopped, self, retried}; ctx {budget, done:Set, now}. -> {act, why?, when?}
  function decide(ev, ctx) {
    const type = classify(ev.text, ev.kind), key = ev.sid + ':' + ev.at + ':' + type;
    if (ev.self) return { type, act: 'skip', why: 'own chat' };
    if (ev.stopped) return { type, act: 'skip', why: 'stopped by you' };
    if (ev.hold) return { type, act: 'skip', why: 'held', retryable: true };
    if (type === 'auth' || type === 'install' || type === 'proxy') return { type, act: 'log' };
    if (ctx.done.has(key)) return { type, act: 'skip', why: 'already handled' };
    if (type !== 'route-missing' && !ctx.budget.allow(ev.sid, ctx.now)) return { type, act: 'skip', why: 'budget', retryable: true };
    ctx.done.add(key); ctx.budget.spend(ev.sid, ctx.now);
    if (ev.retried || type === 'other') return { type, act: 'handler' }; // a retry we started failed again: escalate
    if (type === 'route-missing') { const asks = (ctx.asks ||= new Map()), n = asks.get(ev.sid) || 0; asks.set(ev.sid, n + 1); return { type, act: n < REASKS ? 'reask' : 'boss' }; } // re-ask the chat up to twice, then the boss decides
    if (type === 'usage-cap') return { type, act: 'retry-at', when: resetAt(ev.text, ctx.now) || ctx.now + FALLBACK };
    return { type, act: 'retry' };
  }
  const reaskText = (flows) => 'Your last answer had no valid arrow decision. Reply with ONLY the @route line(s), no other text. Choices: ' + flows.map((f) => `${f.id}${f.condition ? ' (' + f.condition + ')' : ''}`).join('; ') + '; or @route none.';
  const bossText = (sid, name, flows) => 'Chat ' + sid + (name ? ' (' + name + ')' : '') + ' finished but gave no valid arrow decision after two re-asks. Decide for it. Reply with ONLY this line: @route-for ' + sid + ' <arrow id or none>. Choices: ' + flows.map((f) => `${f.id}${f.condition ? ' (' + f.condition + ')' : ''}`).join('; ') + '; or none.';
  // ---- host wiring ----
  let host, timers = new Map(); const B = budget(), asks = new Map(), done = new Set(), retried = new Set(), errAt = new Map();
  function push(gid, e) { const L = (host.log(gid) || []); L.push({ ...e, t: host.now() }); while (L.length > KEEP) L.shift(); host.setLog(gid, L); host.changed?.(gid); }
  async function handle(gid, ev, manual) {
    if (!host.enabled() && !manual && ev.kind !== 'route-missing') return; // a missing route stalls the flow, so its repair runs even with the handler off
    errAt.set(ev.sid, host.now());
    const ctx = { budget: B, done, asks, now: host.now() }, d = decide({ ...ev, self: ev.sid === host.handlerSid(gid), hold: host.held(gid) && !manual, stopped: host.stopped(ev.sid), retried: retried.has(ev.sid) }, manual ? { ...ctx, done: new Set() } : ctx);
    try {
      push(gid, { sid: ev.sid, at: ev.at, kind: ev.kind, type: d.type, act: d.act, why: d.why, text: String(ev.text || '').slice(0, 300), retryable: d.retryable });
      if (d.act === 'retry') { retried.add(ev.sid); await host.retry(ev.sid); }
      else if (d.act === 'retry-at') { clearTimeout(timers.get(ev.sid)); retried.add(ev.sid); timers.set(ev.sid, setTimeout(() => { timers.delete(ev.sid); if (!host.enabled() || host.stopped(ev.sid) || host.held(gid)) return; host.retry(ev.sid).catch(() => {}); }, Math.max(0, d.when - host.now()))); }
      else if (d.act === 'reask') { host.stall?.({ sid: ev.sid, kind: 'route', action: 'retry', tries: asks.get(ev.sid) }); await host.send(ev.sid, reaskText(host.flowsFrom(gid, ev.sid))); }
      else if (d.act === 'boss') { const b = host.boss?.(gid) || host.handlerSid(gid); if (b) { host.stall?.({ sid: ev.sid, kind: 'route', action: 'boss' }); await host.send(b, bossText(ev.sid, host.name?.(ev.sid), host.flowsFrom(gid, ev.sid))); push(gid, { sid: ev.sid, at: ev.at, kind: ev.kind, type: d.type, act: 'boss-asked', text: 'Asked the boss to pick the route' }); } else { host.stall?.({ sid: ev.sid, kind: 'route', action: 'auto-none', raw: 'No boss to decide the route' }); push(gid, { sid: ev.sid, at: ev.at, type: d.type, act: 'failed', text: 'No boss to decide the route' }); } }
      else if (d.act === 'handler') { const h = host.handlerSid(gid); if (h) await host.send(h, `Chat ${ev.sid} failed (${d.type}). Diagnose and suggest one fix:
\n${String(ev.text || '').slice(0, 1500)}`); }
    } catch (e) { try { push(gid, { sid: ev.sid, at: ev.at, type: d.type, act: 'failed', text: e.message }); } catch {} }
  }
  const cancel = (sid) => { clearTimeout(timers.get(sid)); timers.delete(sid); retried.delete(sid); }; // a new user message cancels a scheduled retry
  // ---- error log card (PANEL.errlog): log, Retry now, per-chat stepper, Send to handler for renderer errors ----
  const mk = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  function fillCard(c, body) {
    const gid = c.G.id, paint = () => {
      body.replaceChildren(); body.classList.add('errlog');
      const bar = mk('div', 'el-bar'), dn = mk('button', '', '−'), up = mk('button', '', '+'), val = mk('b', '', String(B.perChat()));
      dn.setAttribute('aria-label', 'Fewer automatic actions per chat per hour'); up.setAttribute('aria-label', 'More automatic actions per chat per hour');
      dn.onclick = () => { B.setPerChat(B.perChat() - 1); paint(); }; up.onclick = () => { B.setPerChat(B.perChat() + 1); paint(); };
      bar.append(mk('span', '', host.enabled() ? 'Actions per chat per hour' : 'Handler is off (Settings, Error handler)'), dn, val, up); body.append(bar);
      const L = (host.log(gid) || []).slice().reverse(); if (!L.length) body.append(mk('p', 'el-empty', 'No errors logged.'));
      for (const e of L.slice(0, 60)) {
        const row = mk('div', 'el-row el-' + e.act), t = new Date(e.t || 0).toTimeString().slice(0, 8);
        row.append(mk('span', 'el-t', t), mk('b', '', e.type + ' → ' + e.act + (e.why ? ' (' + e.why + ')' : '')), mk('span', 'el-x', e.text || ''));
        if (e.retryable) { const b = mk('button', '', 'Retry now'); b.onclick = () => handle(gid, { sid: e.sid, at: e.at, kind: e.kind, text: e.text }, true); row.append(b); }
        if (e.type === 'renderer') { const b = mk('button', '', 'Send to handler'); b.onclick = async () => { const h = host.handlerSid(gid); if (!h) return host.toast?.('Add an error handler chat first'); await host.send(h, 'A renderer error was logged. Diagnose and suggest one fix:\n' + e.text); push(gid, { type: 'renderer', act: 'sent', text: e.text }); }; row.append(b); }
        body.append(row);
      }
    };
    paint(); host.on('errlog-changed', (d) => { if (d.gid === gid && c.root?.isConnected) paint(); });
  }
  function rendererErrors() { // D3: renderer JS errors are only logged; sending them to the handler is a click
    const log = (text) => { if (!host.enabled()) return; const gid = window.RelayExt?.group?.()?.id; if (gid) { try { push(gid, { type: 'renderer', act: 'log', text: String(text).slice(0, 300) }); } catch {} } };
    addEventListener('error', (e) => log(e.message)); addEventListener('unhandledrejection', (e) => log(e.reason?.message || e.reason));
  }
  function init(h) { host = h; if (typeof document !== 'undefined') { window.RelayExt?.panel('errlog', 'Errors', 380, 360, fillCard, 'What the error handler saw and did: each failure, the one action it took or why it skipped, a Retry now button for held ones, and the hourly limit per chat.'); rendererErrors(); } h.on('route-missing', (d) => handle(d.gid, { sid: d.sid, at: d.at, kind: 'route-missing' })); h.on('chat-error', (d) => handle(d.gid, d)); h.on('user-message', (d) => cancel(d.sid)); h.on('route-ok', (d) => asks.delete(d.sid)); h.on('turn-done', (d) => { if (host.now() - (errAt.get(d.sid) || 0) > 3000) retried.delete(d.sid); }); } // turn-done fires for every turn; one that follows an error within 3s is the failed turn itself
  return { lift: (v) => B.lift(v), classify, budget, decide, resetAt, reaskText, bossText, init, handle, B, KEEP };
})();
if (typeof module !== 'undefined') module.exports = RelayErrors;
if (typeof window !== 'undefined') window.RelayErrors = RelayErrors;
