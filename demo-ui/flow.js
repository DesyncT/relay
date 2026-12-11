// Pure flow logic (no DOM, no IPC) so it can be unit-tested: node demo-ui/test-flow.js
// flows = [{id, from, to}]; st = {fwd:{}, pend:{}} (persisted by the caller).
const Flow = (() => {
  const srcs = (flows, to) => [...new Set(flows.filter((f) => f.to === to).map((f) => f.from))];
  // would an arrow from -> to close a loop (is `from` reachable from `to`)?
  const cycles = (flows, from, to) => {
    const seen = new Set(), st = [to];
    while (st.length) { const n = st.pop(); if (n === from) return true; if (seen.has(n)) continue; seen.add(n); for (const f of flows) if (f.from === n) st.push(f.to); }
    return false;
  };
  const roots = (flows, ids) => ids.filter((id) => !flows.some((f) => f.to === id));
  // Tolerant reading: "@route: id", "**@route** `id`", "@route a, b", or an arrow's label/condition. `flows` (the source's arrows) lets labels resolve to ids.
  const plain = s => String(s).replace(/^[\s*_`"'>\-]+|[\s*_`"'.:]+$/g, '');
  const toIds = (rest, flows) => {
    const whole = plain(rest), hit = t => flows?.find(f => String(f.id) === t || [f.label, f.condition, f.toName].some(x => x && String(x).trim().toLowerCase() === t.toLowerCase()));
    if (!whole) return [];
    if (hit(whole)) return [String(hit(whole).id)];
    return whole.split(/[\s,;]+/).map(plain).filter(Boolean).map(t => String(hit(t)?.id ?? t));
  };
  // Stable arrow id from its endpoints, so re-applying a management batch never renames an arrow.
  const stableId = (from, to) => { let h = 5381; for (const c of from + '>' + to) h = (h * 33 + c.charCodeAt(0)) >>> 0; return 'a' + h.toString(36); };
  // `@route-for <chat id> <arrow id|none>` / `@answer-for <chat id> <text>`: the boss deciding for another chat.
  const directives = (text, kind) => {
    const out = []; let fence = null;
    for (const line of String(text || '').split(/\r?\n/)) {
      const edge = line.match(/^\s*(`{3,}|~{3,})/); if (edge) { fence = fence ? null : edge[1]; continue; }
      const m = !fence && line.match(new RegExp('^[ \\t>*_`-]*@' + kind + '[ \\t:=]+(\\S+)[ \\t]+(.+?)[ \\t*_`]*$')); if (m) out.push({ sid: plain(m[1]), value: m[2].trim() });
    }
    return out;
  };
  // Only standalone markers outside code fences are routing decisions.
  const markers = (text, strip = false, flows) => {
    let fence = null; const selected = [], lines = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const edge = line.match(/^\s*(`{3,}|~{3,})/);
      if (edge && !fence && new RegExp(edge[1] + '\\s*$').test(line.slice(line.indexOf(edge[1]) + edge[1].length))) { lines.push(line); continue; } // one-line fence (```steps {...}```) opens and closes itself
      if (edge) { if (!fence) fence = edge[1]; else if (edge[1][0] === fence[0] && edge[1].length >= fence.length) fence = null; lines.push(line); continue; }
      const raw = !fence && line.match(/^[ \t>*_`-]*@route(?![\w-])[ \t:=]*(.*)$/i), ids = raw ? toIds(raw[1], flows) : [], match = ids.length > 0;
      if (match) selected.push(...ids);
      if (!strip || !match) lines.push(line);
    }
    return strip ? lines.join('\n').trim() : selected;
  };
  const clean = text => markers(text, true);
  // Conditional ancestors and return paths make a join optional: an unselected source may never run.
  const waitsForAll = (flows, to) => {
    const seen = new Set(), pending = [to];
    while (pending.length) {
      const node = pending.pop(); if (seen.has(node)) continue; seen.add(node);
      for (const f of flows.filter(f => f.to === node)) {
        if (f.condition?.trim() || cycles(flows, f.from, f.to)) return false;
        pending.push(f.from);
      }
    }
    return true;
  };
  const instructions = (flows, src) => {
    const rules = flows.filter(f => f.from === src && f.condition?.trim());
    return rules.length ? '\n\nRelay arrow conditions (evaluate after completing this task):\n' + rules.map(f => `- ${JSON.stringify(f.condition)}: if true, append exactly "@route ${f.id}" on its own line at the end of your FINAL answer.`).join('\n') + '\nEmit all matching routes; if none match, append "@route none". These markers are routing decisions, not examples. Do not emit them in progress updates.' : '';
  };
  // A turn of `src` finished with final answer `text` (message time `at`). Returns [{to, text, sink?, src}] to deliver.
  // Chat targets get "Input from <name>:" prefixed text; with several incoming arrows they wait for all sources and get one combined message.
  // Sinks (outputs cards) take every answer immediately, raw.
  function onDone(st, flows, src, at, text, name, isSink, scope = '', pid = '') {
    const key = (scope ? scope + ':' : '') + src + ':' + at; if (st.fwd[key]) return []; st.fwd[key] = 1;
    const selected = new Set(markers(text, false, flows.filter(f => f.from === src)));
    const all = flows; flows = flows.filter(f => !f.off); // arrows that are off deliver nothing and are never waited for (gate bookkeeping below still sees `all`)
    let outgoing = flows.filter(f => f.from === src && (!f.condition?.trim() || selected.has(String(f.id))));
    // Generated factories require both reviews of the current revision, including after retries.
    const factories = new Set(all.filter(f => f.from === src && f.gate).map(f => f.gate.factory));
    for (const factory of factories) {
      const stateKey = scope + ':' + factory, state = (st.reviews ||= {});
      const edges = all.filter(f => f.from === src && f.gate?.factory === factory);
      const stages = outgoing.filter(f => f.gate?.factory === factory).map(f => f.gate.stage);
      let permitted = true;
      if (edges.some(f => f.gate.stage === 'dev')) state[stateKey] = 'first';
      else if (edges.some(f => f.gate.stage.startsWith('first-'))) {
        permitted = state[stateKey] === 'first' && stages.length === 1;
        state[stateKey] = permitted && stages[0] === 'first-pass' ? 'second' : 'retry';
      } else {
        permitted = state[stateKey] === 'second' && stages.length === 1;
        state[stateKey] = permitted && stages[0] === 'second-pass' ? 'finished' : 'retry';
      }
      if (!permitted) outgoing = outgoing.filter(f => f.gate?.factory !== factory);
    }
    text = clean(text);
    const out = [], capped = [], count = (st.count ||= {});
    // Optional per-arrow fields: max (1-100 sends), delay (0-3600 s, passed along), wait:'each' (join runs per source). Absent = old behaviour.
    const maxOf = a => { const n = Math.floor(Number(a.max)); return n >= 1 ? Math.min(n, 100) : 0; };
    const delayOf = a => { const n = Number(a.delay); return n > 0 ? Math.min(n, 3600) : 0; };
    const emit = (arrow, item) => { const d = delayOf(arrow); if (d) item.delay = d; if (arrow.id != null) count[arrow.id] = (count[arrow.id] || 0) + 1; out.push(item); };
    for (const to of new Set(outgoing.map((f) => f.to))) {
      const arrow = outgoing.find(f => f.to === to), body = arrow.prompt?.trim() ? arrow.prompt.trim() + '\n\n' + `Input from ${name(src)}:\n${text}` : `Input from ${name(src)}:\n${text}`;
      const cap = maxOf(arrow); if (cap && (count[arrow.id] || 0) >= cap) { capped.push(arrow.id); continue; }
      if (isSink(to)) { emit(arrow, { to, text: arrow.prompt?.trim() ? body : text, sink: true, src }); continue; }
      const ins = srcs(flows, to);
      if (ins.length < 2 || arrow.wait === 'each' || !waitsForAll(flows, to)) { emit(arrow, { to, text: body, src }); continue; }
      const p = (st.pend[to] ||= {}); p[src] = body;
      if (ins.every((s) => s in p)) { emit(arrow, { to, text: ins.map((s) => p[s]).join('\n\n'), src }); delete st.pend[to]; }
    }
    Object.defineProperty(out, 'capped', { value: capped, enumerable: false });
    if (pid && st.heldProjects?.[pid]) { (st.queue ||= []).push(...out.map(o => ({ ...o, pid }))); const q = []; Object.defineProperty(q, 'capped', { value: capped, enumerable: false }); return q; }
    return out;
  }
  // Pause per project: onDone(..., pid) queues that project's messages instead of returning them. release(st, pid) returns only that project's queue, in order.
  const hold = (st, pid) => { (st.heldProjects ||= {})[pid] = true; st.queue ||= []; };
  const release = (st, pid) => { const all = st.queue || [], q = all.filter(o => o.pid === pid); st.queue = all.filter(o => o.pid !== pid); delete (st.heldProjects ||= {})[pid]; return q; };
  const resetCounts = st => { st.count = {}; };
  // connected components of the arrows (undirected), each a list of node ids, in order of first appearance
  const components = (flows) => {
    const par = {}, find = (x) => (par[x] === x ? x : (par[x] = find(par[x])));
    for (const f of flows) { par[f.from] ??= f.from; par[f.to] ??= f.to; par[find(f.from)] = find(f.to); }
    const out = new Map(); for (const n of Object.keys(par)) { const r = find(n); if (!out.has(r)) out.set(r, []); out.get(r).push(n); }
    return [...out.values()];
  };
  // Did `text` carry a usable decision for src's arrows? Same reader as onDone, so the check and the routing never disagree.
  const decided = (text, flows, src) => { const mine = flows.filter(f => f.from === src); return markers(text, false, mine).some(id => id === 'none' || mine.some(f => String(f.id) === id)); };
  // readRoute(text, arrows) -> { ids, via: 'id'|'name'|'none'|'missing', raw? }. Reads the visible answer; an arrow may be named by id, label/condition or target name (f.toName).
  const readRoute = (text, arrows = []) => {
    const named = arrows, found = markers(text, false, named), raw = String(text || '').split(/\r?\n/).filter(l => /^[ \t>*_`-]*@route(?![\w-])/i.test(l)).pop();
    const ids = found.filter(id => id === 'none' || arrows.some(f => String(f.id) === id));
    if (!ids.length) return { ids: [], via: 'missing', ...(raw ? { raw } : {}) };
    const real = ids.filter(id => id !== 'none');
    return { ids: real, via: !real.length ? 'none' : (raw || '').split(/[\s:=,;`*"'.]+/).some(t => real.includes(t)) ? 'id' : 'name', ...(raw ? { raw } : {}) };
  };
  return { readRoute, stableId, directives, decided, srcs, cycles, roots, onDone, components, clean, instructions, markers, waitsForAll, hold, release, resetCounts };
})();
if (typeof module !== 'undefined') module.exports = Flow;
