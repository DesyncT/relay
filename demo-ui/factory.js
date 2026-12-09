// Factory builder: templates -> a relayFlow clip -> pasteFlow (one undo step, idle chats only, never starts a run).
// Pure core (RelayFactory.roles/build/roleClip/fromClip) is Node-testable; init(host) wires the dialog and the canvas drop.
const RelayFactory = (() => {
  const AGENTS = ['claude', 'codex', 'antigravity'], EFFORTS = ['low', 'medium', 'high'];
  const TEMPLATES = [['full', 'Full factory'], ['dev2rev', 'Dev + 2 reviewers'], ['pbr', 'Plan → build → review']];
  const REVIEW = 'Review the current implementation independently. Verify requirements, correctness, edge cases, regressions and meaningful test evidence. On failure, list concrete defects with locations, reproduction and required fixes. Pass only with evidence.';
  const RESEARCH = 'Research first: before you decide, look at how comparable professional apps solve this, only cite sources you actually opened, and compare them in a short table.'; // also added to the designer's saved instructions
  const J = {
    boss: 'You are the boss. Split the request into work for the developers, send it on, and report when the reviewers have approved. Do not implement it yourself.',
    dev: 'You are a senior developer. Inspect the project, preserve user work, implement the request with the smallest coherent change, and run meaningful checks. Fix every actionable reviewer defect and resubmit.',
    r1: 'You are the first senior code reviewer. ' + REVIEW + ' A pass goes to the second reviewer; a failure returns actionable feedback to the developers.',
    r2: 'You are the second independent senior reviewer. ' + REVIEW + ' Review only after the first reviewer passed this revision. A pass publishes the finished result; a failure returns to the developers.',
    plan: 'You are the planner. ' + RESEARCH + ' Read the project and write a short, ordered implementation plan with the files to touch and the checks to run. Do not implement it.',
    rev: 'You are the senior reviewer. ' + REVIEW + ' A pass publishes the finished result; a failure returns actionable feedback to the builders.',
  };
  // standalone role: add it from the palette or drag the chip; the error handler (errors.js) sends failures to this chat
  const ERROR_ROLE = { key: 'errors', title: 'error handler', agent: 'codex', effort: 'low', kind: 'chat', job: 'You are the error handler. When a chat fails, read the error, find the cause in the project, and suggest ONE minimal fix. Do not retry runs yourself or start other chats.' };
  const clampN = (n) => Math.min(3, Math.max(1, Math.round(+n) || 1));
  const withBrief = (job, brief) => (brief ? job + '\nFactory brief: ' + brief : job);
  // Default roles for a template: [{key, title, agent, effort, job, kind}] (kind: chat | output)
  function roles(tpl, devs = 1, brief = '', agent = 'codex', effort = 'low') {
    const n = clampN(devs), mk = (key, title, job) => ({ key, title, agent, effort, job: withBrief(job, brief), kind: 'chat' });
    const ds = Array.from({ length: n }, (_, i) => mk('dev' + (i + 1), n > 1 ? 'developer' + (i + 1) : 'developer', tpl === 'pbr' ? J.dev.replace('developer', 'builder') : J.dev));
    const out = { key: 'out', title: 'finished', kind: 'output' };
    if (tpl === 'pbr') return [mk('plan', 'planner', J.plan), ...ds.map((d) => ({ ...d, title: d.title.replace('developer', 'builder') })), mk('rev', 'reviewer', J.rev), out];
    if (tpl === 'dev2rev') return [...ds, mk('r1', 'reviewer1', J.r1), mk('r2', 'reviewer2', J.r2)];
    return [mk('boss', 'boss', J.boss), ...ds, mk('r1', 'reviewer1', J.r1), mk('r2', 'reviewer2', J.r2), out];
  }
  // Arrow list as [from, to, condition, prompt, stage] over role keys; the gate stage names match Management's factory.
  function edges(tpl, rs) {
    const has = (k) => rs.some((r) => r.key === k), ds = rs.filter((r) => /^dev\d$/.test(r.key)).map((r) => r.key), e = [];
    const fix = 'Fix the actionable review findings below. Run checks and resubmit.';
    if (tpl === 'pbr') {
      for (const d of ds) e.push(['plan', d, '', 'Build this plan.', 'plan'], [d, 'rev', '', 'Review this revision and its verification evidence.', 'dev'], ['rev', d, 'The review failed or could not verify the implementation.', fix, 'fail']);
      if (has('out')) e.push(['rev', 'out', 'The review passed with no outstanding required fixes.', 'Finished output: the reviewer approved this revision.', 'pass']);
      return e;
    }
    if (has('boss')) for (const d of ds) e.push(['boss', d, '', 'Implement your part of the request.', 'boss']);
    for (const d of ds) e.push([d, 'r1', '', 'Review this revision and its verification evidence.', 'dev'], ['r1', d, 'The first review failed or could not verify the implementation.', fix, 'first-fail'], ['r2', d, 'The second review failed or could not verify the implementation.', fix, 'second-fail']);
    e.push(['r1', 'r2', 'The first review passed with no outstanding required fixes.', 'Perform the second independent review of this same revision.', 'first-pass']);
    if (has('out')) e.push(['r2', 'out', 'The second review passed with no outstanding required fixes.', 'Finished output: both reviewers approved this revision.', 'second-pass']);
    return e;
  }
  // roles -> relayFlow clip (pasteFlow input). Gated loops share one factory key that pasteFlow remaps.
  function build(tpl, rs) {
    const chats = [], cards = [], W = 520, H = 480, G = 60, id = (k) => 'f-' + k, boss = rs.find((r) => r.key === 'boss');
    // columns: boss/planner | developers (stacked) | reviewer1 | reviewer2 | output
    const COL = { boss: 0, plan: 0, r1: 2, rev: 2, r2: 3, out: tpl === 'full' ? 4 : tpl === 'pbr' ? 3 : 4 }, rows = {};
    for (const r of rs) { const c = COL[r.key] ?? 1, y = (rows[c] = rows[c] || 0, rows[c]++) * (H + G), x = c * (W + G + 80), rect = { x, y, w: r.kind === 'output' ? 340 : W, h: r.kind === 'output' ? 380 : H };
      if (r.kind === 'output') cards.push({ id: id(r.key), c: { type: 'outputs', name: r.title }, r: rect });
      else chats.push({ id: id(r.key), title: r.title, bio: r.job, lead: r.agent, chatEffort: r.effort, r: rect }); }
    const fac = 'tpl-' + tpl, flows = edges(tpl, rs).map(([f, t, condition, prompt, stage], i) => ({ id: 'e' + i, from: id(f), to: id(t), ...(condition ? { condition } : {}), prompt, gate: { factory: fac, stage } }));
    return { relayFlow: 1, chats, cards, frames: [], flows, owners: [], skills: [], boss: boss ? id('boss') : undefined };
  }
  const roleClip = (r) => ({ relayFlow: 1, chats: [{ id: 'f-role', title: r.title, bio: r.job, lead: r.agent || 'codex', chatEffort: r.effort || 'low', r: { x: 0, y: 0, w: 520, h: 480 } }], cards: [], frames: [], flows: [], owners: [], skills: [] });
  // a saved template stores the copied-selection clip as is, with a name
  const fromClip = (name, text) => { let c; try { c = JSON.parse(text); } catch { return null; } return c?.relayFlow === 1 && (c.chats?.length || c.cards?.length) ? { id: 't' + Date.now().toString(36), name: String(name || 'Template').slice(0, 40), clip: c } : null; };

  // ---- UI ----
  let host, dlg;
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  const sel = (opts, val, on) => { const s = el('select'); for (const [v, n] of opts) { const o = el('option', '', n); o.value = v; s.append(o); } s.value = val; s.onchange = () => on(s.value); return s; };
  function open() {
    if (!host || !host.ready()) return host?.toast?.('Open a group first');
    dlg?.remove(); dlg = el('dialog', 'fb'); dlg.setAttribute('aria-label', 'Build a factory');
    const st = { tpl: 'full', saved: null, devs: 1, brief: '', rs: [] }, body = el('div', 'fb-body'), chips = el('div', 'fb-chips');
    const regen = () => { st.rs = st.saved ? [] : roles(st.tpl, st.devs, st.brief); paint(); };
    const paint = () => {
      body.replaceChildren(); chips.replaceChildren();
      const saved = host.templates();
      const tsel = sel([...TEMPLATES, ...saved.map((t) => ['s:' + t.id, t.name + ' (saved)'])], st.saved ? 's:' + st.saved : st.tpl, (v) => { v.startsWith('s:') ? (st.saved = v.slice(2)) : ((st.saved = null), (st.tpl = v)); regen(); });
      const dsel = sel([[1, '1 developer'], [2, '2 developers'], [3, '3 developers']], st.devs, (v) => { st.devs = +v; regen(); }); dsel.disabled = !!st.saved;
      const brief = el('textarea'); brief.placeholder = 'Brief: what should this factory do?'; brief.value = st.brief; brief.rows = 2; brief.disabled = !!st.saved; brief.onchange = () => { st.brief = brief.value.trim(); regen(); };
      body.append(el('label', '', 'Template'), tsel, el('label', '', 'Developers'), dsel, el('label', '', 'Brief'), brief);
      for (const r of [...st.rs.filter((x) => x.kind === 'chat'), ...(st.saved ? [] : [ERROR_ROLE])]) {
        const row = el('fieldset', 'fb-role'), lg = el('legend', '', r.title), t = el('textarea'); t.value = r.job; t.rows = 3; t.onchange = () => { r.job = t.value; };
        row.append(lg, sel(AGENTS.map((a) => [a, a]), r.agent, (v) => { r.agent = v; }), sel(EFFORTS.map((a) => [a, a]), r.effort, (v) => { r.effort = v; }), t); body.append(row);
        const c = el('button', 'fb-chip', r.title); c.type = 'button'; c.draggable = true; c.title = 'Drag onto the canvas to add this chat';
        c.ondragstart = (e) => { e.dataTransfer.setData('application/x-relay-role', JSON.stringify(r)); e.dataTransfer.effectAllowed = 'copy'; }; chips.append(c);
      }
    };
    const actions = el('div', 'fb-actions'), cancel = el('button', '', 'Cancel'), go = el('button', 'primary', 'Build'), keep = el('button', '', 'Save selection as template');
    cancel.type = go.type = keep.type = 'button'; cancel.onclick = () => dlg.close(); keep.onclick = () => host.saveSelection(() => { paint(); });
    go.onclick = async () => { go.disabled = true; try { await buildNow(st); dlg.close(); } finally { go.disabled = false; } };
    actions.append(keep, cancel, go); dlg.append(el('h2', '', 'Build a factory'), body, el('div', 'fb-chiphead', 'Roles (drag onto the canvas)'), chips, actions);
    dlg.onclose = () => dlg.remove(); document.body.append(dlg); regen(); dlg.showModal();
  }
  async function buildNow(st) {
    const saved = st.saved && host.templates().find((t) => t.id === st.saved), clip = saved ? saved.clip : build(st.tpl, st.rs);
    const r = await host.pasteFlow(JSON.stringify(clip), host.center()), ids = r?.ids || {};
    if (clip.boss && ids[clip.boss]) host.setBoss(ids[clip.boss]);
    host.emit('factory-built', { boss: clip.boss ? ids[clip.boss] : undefined, sids: Object.values(ids) });
  }
  function init(h) {
    host = h; const cv = h.canvas;
    cv.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('application/x-relay-role')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    cv.addEventListener('drop', (e) => { const t = e.dataTransfer?.getData('application/x-relay-role'); if (!t || !host.ready()) return; e.preventDefault(); let r; try { r = JSON.parse(t); } catch { return; } host.pasteFlow(JSON.stringify(roleClip(r)), host.toWorld(e.clientX, e.clientY)); });
  }
  const addErrorHandler = async () => { if (!host?.ready()) return; const r = await host.pasteFlow(JSON.stringify(roleClip(ERROR_ROLE)), host.center()), sid = r?.ids?.['f-role']; if (sid) host.setErrorHandler?.(sid); return sid; }; // host marks it as G.errorHandler
  return { RESEARCH, ERROR_ROLE, addErrorHandler, TEMPLATES, roles, edges, build, roleClip, fromClip, clampN, init, open };
})();
if (typeof module !== 'undefined') module.exports = RelayFactory;
