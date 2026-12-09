// Stall watchdog: keeps unattended flows moving. Pure core (evaluate) is Node-testable; init(host) polls every 30s.
// Catches: a chat stuck on "working", a lost handoff (delivered but never started), a failed delivery (retried), waits lost on reload
// (re-armed from store.flow.waits), a finish that never comes, and step/arrow limits (handed to the boss). Held factory: does nothing.
const RelayWatchdog = (() => {
  const CFG = { stuck: 20 * 6e4, lost: 2 * 6e4, finish: 5 * 6e4, tries: 2, tick: 3e4 };
  const LIMIT = /max(imum)? turns?|turn limit|step limit|too many (steps|turns)|context (length|limit)/i;
  // s: persisted {tries:{key:n}, reported:{key:1}}; o: {held, working:[{sid,last}], deliveries:[{key,from,to,sentAt,started,failed}],
  // waits:[{key,due}], flows:[{gid,idleSince,pending}], limits:[{key,sid,text}]} -> [{act, ...}]
  function evaluate(s, o, now, cfg = CFG) {
    const out = []; if (o.held) return out;
    s.tries ||= {}; s.reported ||= {};
    const again = (key, act, detail) => { const n = s.tries[key] || 0; if (n >= cfg.tries) { if (!s.reported[key]) { s.reported[key] = 1; out.push({ act: 'boss', key, text: detail.giveUp }); } return; } s.tries[key] = n + 1; out.push({ act, key, ...detail.act, status: detail.status }); };
    for (const w of o.working || []) if (now - w.last > cfg.stuck) again('stuck:' + w.sid + ':' + w.last, 'unstick', { act: { sid: w.sid }, status: 'This chat looks stuck. Stopping it and retrying.', giveUp: `Chat ${w.sid} has been working with no progress for ${Math.round((now - w.last) / 6e4)} minutes and did not recover after ${cfg.tries} retries. Decide what happens next.` });
    for (const d of o.deliveries || []) {
      if (d.failed) again('fail:' + d.key, 'redeliver', { act: { key: d.key }, status: 'Retrying the handoff…', giveUp: `A handoff from ${d.from} to ${d.to} failed ${cfg.tries} times. Decide what happens next.` });
      else if (!d.started && now - d.sentAt > cfg.lost) again('lost:' + d.key, 'redeliver', { act: { key: d.key }, status: 'The handoff did not arrive. Sending it again…', giveUp: `The handoff from ${d.from} to ${d.to} was sent but ${d.to} never started. Decide what happens next.` });
    }
    for (const w of o.waits || []) if (w.due <= now) out.push({ act: 'rearm', key: w.key });
    for (const f of o.flows || []) if (!f.pending && f.idleSince && now - f.idleSince > cfg.finish) { const k = 'finish:' + f.gid + ':' + f.idleSince; if (!s.reported[k]) { s.reported[k] = 1; out.push({ act: 'finish', gid: f.gid, key: k }); } }
    for (const l of o.limits || []) if (!s.reported[l.key]) { s.reported[l.key] = 1; out.push({ act: 'boss', key: l.key, sid: l.sid, text: `A step limit was reached: ${l.text} Decide whether to continue, and send the next instruction.` }); }
    return out;
  }
  const isLimit = (text) => LIMIT.test(String(text || ''));
  // ---- host wiring ----
  let host, timer;
  async function tick() {
    const o = host.observe(), s = host.state(), acts = evaluate(s, o, host.now());
    for (const a of acts) {
      try {
        if (a.status && a.sid) host.status(a.sid, a.status); else if (a.status && a.key) host.statusFor?.(a.key, a.status);
        if (a.act === 'unstick') { await host.stop(a.sid); await host.retry(a.sid); }
        else if (a.act === 'redeliver') await host.redeliver(a.key);
        else if (a.act === 'rearm') await host.rearm(a.key);
        else if (a.act === 'finish') await host.finish(a.gid);
        else if (a.act === 'boss') { const sent = await host.boss(a.sid, a.text); host.log?.(sent ? 'Rerouted by boss' : 'No boss to ask: ' + a.text); }
      } catch (e) { host.log?.('Watchdog error: ' + e.message); }
    }
    host.save?.(); return acts;
  }
  function init(h) { host = h; h.rearmAll?.(); clearInterval(timer); timer = setInterval(tick, CFG.tick); h.on?.('chat-error', (d) => { if (isLimit(d.text)) h.limit?.(d); }); }
  return { CFG, evaluate, isLimit, init, tick };
})();
if (typeof module !== 'undefined') module.exports = RelayWatchdog;
if (typeof window !== 'undefined') window.RelayWatchdog = RelayWatchdog;
