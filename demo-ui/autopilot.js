// Autopilot (opt-in): keeps a marked boss chat working through a backlog until a turn cap, a stop time, repeated failures or provider caps.
// Pure core (nextAt, decide, prompt, dueCaps) is Node-testable; init(host) wires the rail button, panel, timer and events. State lives in store.autopilot.
const RelayAutopilot = (() => {
  const SNAP_EVERY = 36e5, DEF = { max: 150, stop: '07:00', idle: 10 }, TICK = 3e4, FAILS = 3;
  const nextAt = (hhmm, now) => { const [h, m] = String(hhmm).split(':').map(Number), d = new Date(now); d.setHours(h || 0, m || 0, 0, 0); return d.getTime() > now ? d.getTime() : d.getTime() + 864e5; };
  const prompt = (s) => { const item = (s.backlog || []).shift(); return `Autopilot: continue working toward the goal: ${s.goal || '(none set)'}.\n` + (item ? `Next backlog item: ${item}` : 'The backlog is empty: choose the next most valuable improvement within the goal, do it, verify it, and report.'); };
  // s: state {on, turns, max, stopAt, fails, lastActive, idle, nudged:{}, pcap:{provider:resetAt}}; o: {held, working, route:[sid], providers:[...]}
  function decide(s, o, now) {
    if (!s.on || o.held) return { act: 'wait' }; // Hold overrides everything
    if (s.turns >= s.max) return { act: 'stop', why: 'turn cap reached' };
    if (now >= s.stopAt) return { act: 'stop', why: 'stop time reached' };
    if (s.fails >= FAILS) return { act: 'stop', why: FAILS + ' failures in a row' };
    if (o.providers?.length && o.providers.every((p) => (s.pcap?.[p] || 0) > s.stopAt)) return { act: 'stop', why: 'every provider is capped past the stop time' };
    if (o.working) { s.lastActive = now; return { act: 'wait' }; }
    if (now - s.lastActive < s.idle * 6e4) return { act: 'wait' };
    const sid = (o.route || []).find((x) => !s.nudged?.[x]); if (sid) return { act: 'nudge', sid };
    return { act: 'continue' };
  }
  const dueCaps = (caps, now) => Object.entries(caps || {}).filter(([, c]) => c.when <= now).map(([sid]) => sid);

  // ---- host wiring ----
  let host, dlg, timer, busy = false;
  const S = () => (host.store.autopilot ||= { on: false, goal: '', backlog: [], turns: 0, max: DEF.max, stop: DEF.stop, idle: DEF.idle, fails: 0, caps: {}, pcap: {}, nudged: {}, log: [] });
  const note = (s, t) => { (s.log ||= []).push({ t: host.now(), x: t }); if (s.log.length > 100) s.log.shift(); };
  async function stop(why) {
    const s = S(); if (!s.on) return; s.on = false; note(s, 'Stopped: ' + why); clearInterval(timer); timer = null; host.errors?.lift(false); await host.call('autopilot:awake', false).catch(() => {});
    s.summary = `Autopilot summary: ${s.turns} turns, stopped because ${why}. ` + (s.log || []).slice(-6).map((e) => e.x).join('; '); host.save(); host.toast?.('Autopilot stopped: ' + why); paint();
  }
  async function start() {
    const s = S(); if (s.on || !host.boss()) return; Object.assign(s, { gid: host.gid(), bossSid: host.boss(), pid: host.projectId(), lastSnap: 0, on: true, turns: 0, fails: 0, caps: {}, pcap: {}, nudged: {}, startedAt: host.now(), lastActive: host.now(), stopAt: nextAt(s.stop, host.now()) });
    note(s, 'Started'); host.errors?.lift(!!s.lift); await host.call('autopilot:awake', true).catch(() => {}); host.save(); timer = setInterval(tick, TICK); paint();
  }
  async function tick() {
    const s = S(); if (!s.on || busy) return; busy = true;
    try {
      const now = host.now(), held = host.held(s.gid), working = await host.working(s.gid);
      if (!held) for (const sid of dueCaps(s.caps, now)) { delete s.caps[sid]; note(s, 'Retrying ' + sid + ' after the usage reset'); await host.call('chat:retry', sid).catch(() => {}); }
      const d = decide(s, { held, working: working.length > 0, route: host.handlerOn() ? [] : Object.keys(s.route || {}), // the error handler owns the re-ask when it is on: one paid turn per event
         providers: host.providers() }, now);
      if (d.act === 'stop') await stop(d.why);
      else if (d.act === 'nudge') { (s.nudged ||= {})[d.sid] = now; delete s.route[d.sid]; note(s, 'Nudged ' + d.sid + ' for its route line'); await host.nudge(s.gid, d.sid); }
      else if (d.act === 'continue') {
        if (now - (s.lastSnap || 0) >= SNAP_EVERY) { s.lastSnap = now; const snap = await host.call('project:snapshot', s.pid).catch(() => null); note(s, snap?.ok ? 'Snapshot taken' : 'Snapshot failed: ' + (snap?.error || 'unknown')); } // at most one per hour, not per idle tick
        s.lastActive = now; s.nudged = {}; await host.call('chat:send', s.bossSid, prompt(s), [], { queue: true }); note(s, 'Sent the boss a continue prompt');
      }
      host.save(); paint();
    } catch (e) { note(s, 'Error: ' + e.message); } finally { busy = false; }
  }
  const mk = (t, c, x) => Object.assign(document.createElement(t), { className: c || '', textContent: x ?? '' });
  function paint() {
    if (!dlg?.open) return; const s = S(), b = dlg.querySelector('.ap-body'); b.replaceChildren();
    const field = (label, el) => { const l = mk('label', '', label); l.append(el); b.append(l); return el; }, num = (k, min) => { const i = mk('input'); i.type = 'number'; i.min = min; i.value = s[k]; i.disabled = s.on; i.onchange = () => { s[k] = Math.max(min, +i.value || DEF[k === 'max' ? 'max' : 'idle']); host.save(); }; return i; };
    const goal = mk('textarea'); goal.rows = 2; goal.value = s.goal; goal.disabled = s.on; goal.onchange = () => { s.goal = goal.value; host.save(); }; field('Goal', goal);
    const bl = mk('textarea'); bl.rows = 4; bl.placeholder = 'One item per line'; bl.value = (s.backlog || []).join('\n'); bl.disabled = s.on; bl.onchange = () => { s.backlog = bl.value.split('\n').map((x) => x.trim()).filter(Boolean); host.save(); }; field('Backlog', bl);
    field('Turn cap', num('max', 1)); field('Idle minutes before a nudge', num('idle', 1));
    const st = mk('input'); st.type = 'time'; st.value = s.stop; st.disabled = s.on; st.onchange = () => { s.stop = st.value || DEF.stop; host.save(); }; field('Stop at', st);
    if (s.summary && !s.on) b.append(mk('p', 'ap-summary', s.summary));
    const lift = mk('input'); lift.type = 'checkbox'; lift.checked = !!s.lift; lift.disabled = s.on; lift.onchange = () => { s.lift = lift.checked; host.save(); }; const ll = mk('label', 'ap-lift', 'Raise the error handler limits to 10 per chat and 100 per hour while running (more paid retries)'); ll.prepend(lift); b.append(ll);
    b.append(mk('p', 'ap-status', s.on ? `Running: ${s.turns} of ${s.max} turns` : host.boss() ? 'Stopped' : 'Mark a boss chat first (Factory builder or chat menu).'));
    const go = mk('button', 'primary', s.on ? 'Stop' : 'Start'); go.type = 'button'; go.disabled = !s.on && !host.boss(); go.onclick = () => (s.on ? stop('stopped by you') : start()); b.append(go);
    const L = mk('div', 'ap-log'); for (const e of (s.log || []).slice(-8).reverse()) L.append(mk('div', '', new Date(e.t).toTimeString().slice(0, 5) + '  ' + e.x)); b.append(L);
  }
  function open() { dlg?.remove(); dlg = mk('dialog', 'ap'); dlg.setAttribute('aria-label', 'Autopilot'); const close = mk('button', '', 'Close'); close.type = 'button'; close.onclick = () => dlg.close(); dlg.append(mk('h2', '', 'Autopilot'), mk('div', 'ap-body'), close); dlg.onclose = () => dlg.remove(); document.body.append(dlg); dlg.showModal(); paint(); }
  function init(h) {
    host = h; const s = S();
    h.on('turn-done', (d) => { if (!s.on || !h.inGroup(s.gid, d.sid)) return; s.turns++; if (h.now() - (s.errAt?.[d.sid] || 0) > 3000) s.fails = 0; h.save(); });
    h.on('route-missing', (d) => { if (s.on) ((s.route ||= {})[d.sid] = d.at); });
    h.on('chat-error', async (d) => { if (!s.on || !h.inGroup(s.gid, d.sid)) return; s.fails++; (s.errAt ||= {})[d.sid] = h.now(); const R = window.RelayErrors; if (R && R.classify(d.text) === 'usage-cap') { const when = R.resetAt(d.text, h.now()) || h.now() + 9e5, prov = await h.provider(d.sid); s.caps[d.sid] = { when, prov }; s.pcap[prov] = when; note(s, 'Usage cap: will retry ' + d.sid + ' after the reset'); } h.save(); });
    h.on('user-message', (d) => { delete s.caps[d.sid]; });
    if (s.on) { timer = setInterval(tick, TICK); h.errors?.lift(!!s.lift); } // survives a reload: caps and state are in the store
    if (!document.createElement) return; // Node tests
    const b = mk('button', 'ico sm autopilot-btn', 'Auto'); b.type = 'button'; b.title = b.ariaLabel = 'Autopilot'; b.onclick = open; document.querySelector('#rail')?.append(b);
  }
  return { DEF, nextAt, prompt, decide, dueCaps, init, open, start, stop, tick };
})();
if (typeof module !== 'undefined') module.exports = RelayAutopilot;
if (typeof window !== 'undefined') window.RelayAutopilot = RelayAutopilot;
