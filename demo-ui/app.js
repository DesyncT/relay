// Alternative Relay renderer: vanilla JS over the real preload bridge (window.api.call / window.api.on).
const bridge = window.api, $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let call = async (ch, ...a) => {
  if (ch === 'chat:send') {
    try {
      const relayContext = inputInstructions(a[0]) + skillInstructions(a[0]) + chatStatus(a[0]) + Flow.instructions(store.groups.flatMap(g => g.flows), a[0]);
      const s=sess(a[0]); if (!s) throw Error('Requesting chat is missing');
      a[3]={...(a[3]||{}),relayCanvas:canvasInventory(s.projectId),relayContext};
    }
    catch (e) { notice(a[0], 'Could not prepare chat context: ' + e.message + '. Try sending again.'); return null; }
  }
  return bridge.call(ch, ...a).catch((e) => { console.error(ch, e); return null; });
};
const PROV = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity', user: 'You' };
const disp = (f) => PROV[f] || f;
// Icons: Lucide-style 24px strokes, same family as the React app's sidebar icons (src/components/Sidebar.jsx).
const IC = {
  plus: '<path d="M5 12h14M12 5v14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', caret: '<path d="m6 9 6 6 6-6"/>', more: '<circle cx="12" cy="12" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  folderplus: '<path d="M12 10v6M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>', panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  up: '<path d="m5 12 7-7 7 7M12 19V5"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', back: '<path d="m12 19-7-7 7-7M19 12H5"/>', fwd: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  reload: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5"/>', globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  branch: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>', chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  statusWorking: '<circle cx="12" cy="12" r="5"/>', statusWaiting: '<circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.3 2.3 0 1 1 4.1 1.4c-.9 1.1-1.9 1.3-1.9 2.6M12 17h.01"/>',
  statusError: '<path d="M12 3 2.7 19a1.4 1.4 0 0 0 1.2 2h16.2a1.4 1.4 0 0 0 1.2-2L12 3Z"/><path d="M12 9v4M12 17h.01"/>', statusIdle: '<circle cx="12" cy="12" r="8"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>',
  chatplus: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6M9 10h6"/>',
  zin: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>', zout: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M8 11h6"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>', redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
  fit: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="8" width="10" height="8" rx="1"/>',
  min: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  full: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
  vault: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  bubbles: '<circle cx="7.5" cy="7.5" r="4.5"/><circle cx="17" cy="14" r="5"/><circle cx="7" cy="17.5" r="2.5"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>', check: '<path d="M20 6 9 17l-5-5"/>', note: '<path d="M15 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h6M8 13h8M8 17h5"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>', bookmark: '<path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
};
const ic = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = IC[n]; return s; };
const icb = (cls, n, label, fn) => { const b = el('button', cls); b.append(ic(n)); b.title = label; b.setAttribute('aria-label', label); if (fn) b.onclick = fn; return b; };
// ---------- "?" help on every canvas item: one shared popover, one text map ----------
const ABOUT = {
  chat: ['Chat', 'One conversation with an AI agent. Type below and press Enter to send. Drag the header to move it, drag the edges to resize. Drag from its right-hand handle onto another chat to draw an arrow: when this chat finishes, its final answer is forwarded along the arrow to the next one.'],
  outputs: ['Outputs card', 'Collects the final answers of the chats arrowed into it, one row per answer. Keep the ones you want and filter the list; it is a place to review results, and it does not forward anything by itself.'],
  input: ['Input card', 'Collects missing data requested by agents on this canvas. Fill in every answer and choose Send answers to resume the chat that asked. Questions pause the flow; finished work continues along its existing arrows. Answers are saved locally as you type.'],
  skill: ['Skill card', 'Instructions an agent must follow. Name it, optionally pick an installed skill, and write the steps. Drag from its right-hand handle onto any chats: every message those chats get from then on includes the skill as a required instruction. Right-click a dashed skill line to remove it.'],
  pick: ['Pick card', 'A human checkpoint. Answers arriving from upstream chats appear as options (numbered or bulleted lists are split into one option each). Choose one and only that option moves on to the chats after the card; they wait until you do.'],
  frame: ['Frame', 'A tinted box for grouping. Dragging its title moves every chat and card inside it. Drag the corner to resize; right-click the title or use the ... menu to rename, recolour, fit the view to it, or delete it.'],
  term: ['Terminal', 'A shell running in the project folder. Type commands as usual; Restart starts a fresh shell.'],
  changes: ['Changes', 'The files changed in the project so far, so you can review what the agents edited.'],
  files: ['Files', 'The project folder tree. Open a file to see it as a card on the canvas.'],
  artifact: ['Artifact', 'A file or page an agent produced, shown on the canvas with an arrow from the chat that made it. Open it in a viewer, save it to the vault, or delete it from here.'],
};
let aboutFor = null; const aboutEl = (() => { const d = el('div'); d.id = 'ihelp'; d.hidden = true; d.setAttribute('role', 'dialog'); d.append(el('h3'), el('p')); document.body.append(d); return d; })();
function aboutClose() { if (aboutEl.hidden) return; aboutEl.hidden = true; aboutFor?.focus({ preventScroll: true }); aboutFor = null; }
function helpBtn(kind) {
  const b = icb('ico sm helpq', 'help', 'About ' + ABOUT[kind][0].toLowerCase() + 's'); b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
  b.onpointerdown = (e) => e.stopPropagation();
  b.onclick = (e) => {
    e.stopPropagation(); const was = aboutFor === b; aboutClose(); if (was) return;
    aboutFor = b; aboutEl.children[0].textContent = ABOUT[kind][0]; aboutEl.children[1].textContent = ABOUT[kind][1]; aboutEl.hidden = false; aboutEl.setAttribute('aria-label', 'About ' + ABOUT[kind][0].toLowerCase());
    const r = b.getBoundingClientRect(); aboutEl.style.left = Math.max(8, Math.min(r.left, innerWidth - aboutEl.offsetWidth - 8)) + 'px'; aboutEl.style.top = Math.min(r.bottom + 6, innerHeight - aboutEl.offsetHeight - 8) + 'px';
  };
  return b;
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#ihelp,.helpq')) aboutClose(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') aboutClose(); }, true);
document.querySelectorAll('[data-i]').forEach((e) => e.prepend(ic(e.dataset.i)));
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dur = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m}m ${s % 60}s` : `${s}s`; };
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd'; };
const uid = () => Math.random().toString(36).slice(2, 9);
const base = (p) => String(p).split(/[\\/]/).pop() || p;

let tree = { projects: [], sessions: [] }, working = new Set(), unread = new Set(), focus = null, quota = null, lim = null, renaming = false;
const store = (() => { try { return JSON.parse(localStorage.getItem('relay.ui.v2')) || {}; } catch { return {}; } })();
store.outRows ||= {}; store.flow ||= { fwd: {}, pend: {} }; if (store.flow.held) { delete store.flow.held; store.flow.queue = []; } // old global pause: cleared (its queued messages are dropped)
 store.groups ||= []; store.tabs ||= []; store.known ||= []; store.collapsed ||= {}; store.spawned ||= {}; store.active ??= null;
const save = () => { try { localStorage.setItem('relay.ui.v2', JSON.stringify(store)); } catch {} };
const old = (() => { try { return JSON.parse(localStorage.getItem('relay.ui.v1')) || {}; } catch { return {}; } })(); // v1 flat canvas -> migrated into "Main" groups
const panes = new Map(); // sid -> pane object (only the mounted group's panes)
let mg = null; // mounted group
let sel = null, fsId = null; // selected item id (pane sid or card id), full-screen item id
const msel = new Set(); // multi-selection: pane sids, card ids and 'fr:' + frame id (Ctrl/Shift+click, drag a box, Ctrl+A)
const wstart = new Map(); // sid -> when this renderer saw it start working
const sessionStateEvidence = new Map(); // transient per-turn state; history hydrates it when a pane opens
const sess = (sid) => tree.sessions.find((s) => s.id === sid);
const proj = (id) => tree.projects.find((p) => p.id === id);
const grp = (id) => store.groups.find((g) => g.id === id);

// ---------- text: small markdown renderer, DOM nodes only (message text never reaches innerHTML) ----------
const INL = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))|(\*[^*\s][^*\n]*\*)|(https?:\/\/[^\s<>()]+)/g;
function mdLink(p, href, label) { const a = el('a', '', label); a.href = href; a.title = href; a.onclick = (e) => { e.preventDefault(); window.open(href); }; p.append(a); } // main.js setWindowOpenHandler opens http(s) externally
// File-path chips (agent messages only, never inside fenced code): mdSid is set while an agent message renders.
let mdSid = null;
const PATHRE = /(?:[A-Za-z]:[\\/][^\s<>"'`|*?]+|(?:\.{1,2}[\\/]|~[\\/])?[\w.@-]+(?:[\\/][\w.@-]+)*[\\/][\w.@-]+\.[A-Za-z0-9]{1,8})(?::\d+(?::\d+)?)?/g, PATHWHOLE = new RegExp('^(?:' + PATHRE.source + ')$');
function pathChip(p, raw) {
  const path = raw.replace(/:\d+(?::\d+)?$/, ''), chip = el('span', 'pchip'), sid = mdSid;
  chip.append(el('code', '', raw));
  for (const [label, fn] of [['Open', () => call('panel:file:open', sid, path).then((r) => r !== true && call('art:open', sid, path))], ['Show in folder', () => call('panel:file:reveal', sid, path)], ['Copy', () => navigator.clipboard?.writeText(path)]]) { const b = el('button', 'pchip-b', label); b.type = 'button'; b.onclick = (e) => { e.preventDefault(); fn(); if (label === 'Copy') { b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1200); } }; chip.append(b); }
  p.append(chip);
}
function pathText(p, s) { // plain text with any file paths turned into chips
  if (!mdSid) return p.append(s);
  let last = 0, m; const re = new RegExp(PATHRE);
  while ((m = re.exec(s))) { const t = m[0].replace(/[.,;:!?)\]]+$/, ''); if (m.index > 0 && /[\w/]/.test(s[m.index - 1])) continue; if (m.index > last) p.append(s.slice(last, m.index)); pathChip(p, t); last = m.index + t.length; re.lastIndex = last; }
  if (last < s.length) p.append(s.slice(last));
}
function inl(p, s) {
  let last = 0, m; const re = new RegExp(INL); // own lastIndex: inl recurses
  while ((m = re.exec(s))) {
    if (m.index > last) pathText(p, s.slice(last, m.index));
    const t = m[0];
    if (m[1]) { const c = t.slice(1, -1); if (mdSid && PATHWHOLE.test(c)) pathChip(p, c); else p.append(el('code', '', c)); }
    else if (m[2]) inl(p.appendChild(el('b')), t.slice(2, -2));
    else if (m[3]) { const k = t.indexOf(']('); mdLink(p, t.slice(k + 2, -1), t.slice(1, k)); }
    else if (m[4]) inl(p.appendChild(el('i')), t.slice(1, -1));
    else { const u = t.replace(/[.,;:!?]+$/, ''); mdLink(p, u, u); p.append(t.slice(u.length)); }
    last = re.lastIndex;
  }
  if (last < s.length) pathText(p, s.slice(last));
  return p;
}
const copyBtn = (get) => { const b = el('button', 'cb-copy', 'Copy'); b.onclick = () => navigator.clipboard?.writeText(get()).then(() => { b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1200); }); return b; };
function codeBlock(parent, lang, code) {
  const box = el('div', 'cb'), head = el('div', 'cbh'), pre = el('pre', 'code');
  head.append(el('span', '', lang || 'text'), copyBtn(() => code)); hlInto(pre, code, lang); box.append(head, pre); parent.append(box);
}
const TROW = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/, cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const LI = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, HR = /^\s*([-*_])(\s*\1){2,}\s*$/, FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)/;
const startsBlock = (l, n) => FENCE.test(l) || /^\s{0,3}#{1,4}\s/.test(l) || HR.test(l) || /^\s*>/.test(l) || LI.test(l) || (l.includes('|') && n != null && TROW.test(n));
function md(parent, text) {
  const L = String(text || '').replace(/\r/g, '').split('\n');
  for (let i = 0; i < L.length;) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(FENCE))) { const buf = []; for (i++; i < L.length && !L[i].trim().startsWith(m[1]); i++) buf.push(L[i]); i++; codeBlock(parent, m[2].toLowerCase(), buf.join('\n')); continue; }
    if ((m = l.match(/^\s{0,3}(#{1,4})\s+(.*?)\s*#*\s*$/))) { parent.append(inl(el('h' + m[1].length), m[2])); i++; continue; }
    if (HR.test(l)) { parent.append(el('hr')); i++; continue; }
    if (l.includes('|') && i + 1 < L.length && TROW.test(L[i + 1])) {
      const t = el('table'), hr = el('tr'), body = el('tbody'), al = cells(L[i + 1]).map((c) => (c.startsWith(':') ? (c.endsWith(':') ? 'center' : 'left') : c.endsWith(':') ? 'right' : ''));
      cells(l).forEach((c, k) => { const th = inl(el('th'), c); if (al[k]) th.style.textAlign = al[k]; hr.append(th); }); t.appendChild(el('thead')).append(hr);
      for (i += 2; i < L.length && L[i].trim() && L[i].includes('|'); i++) { const tr = el('tr'); cells(L[i]).forEach((c, k) => { const td = inl(el('td'), c); if (al[k]) td.style.textAlign = al[k]; tr.append(td); }); body.append(tr); }
      t.append(body); const w = el('div', 'tw'); w.append(t); parent.append(w); continue;
    }
    if (/^\s*>/.test(l)) { const buf = []; for (; i < L.length && /^\s*>/.test(L[i]); i++) buf.push(L[i].replace(/^\s*> ?/, '')); md(parent.appendChild(el('blockquote')), buf.join('\n')); continue; }
    if (LI.test(l)) { // nesting by indent: stack of [indent, list element]; a deeper item opens a sub-list inside the previous <li>
      const st = [];
      for (; i < L.length; i++) {
        if (!L[i].trim()) { if (i + 1 < L.length && LI.test(L[i + 1])) continue; break; }
        const x = L[i].match(LI);
        if (!x) { if (!/^\s+\S/.test(L[i]) || startsBlock(L[i])) break; const li = st.at(-1)?.[1].lastChild; li.append(' ' + L[i].trim()); continue; } // wrapped continuation line
        const ind = x[1].replace(/\t/g, '    ').length, ord = /\d/.test(x[2]);
        while (st.length > 1 && ind < st.at(-1)[0]) st.pop();
        if (!st.length || ind > st.at(-1)[0]) { const ul = el(ord ? 'ol' : 'ul'); if (ord && parseInt(x[2], 10) > 1) ul.start = parseInt(x[2], 10); // numbered lists keep counting after a paragraph or code block
        if (st.length) st.at(-1)[1].lastChild.append(ul); else parent.append(ul); st.push([ind, ul]); }
        st.at(-1)[1].append(inl(el('li'), x[3]));
      }
      continue;
    }
    const buf = [l]; for (i++; i < L.length && L[i].trim() && !startsBlock(L[i], L[i + 1]); i++) buf.push(L[i]);
    parent.append(inl(el('p'), buf.join('\n')));
  }
}
function rich(parent, text, inline) { // inline: user bubbles keep their literal line breaks
  if (inline) return inl(parent, String(text || ''));
  md(parent, text); return parent;
}

// ---------- agent-driven spawn: a line "@spawn <name>: <task>" in an agent's final message creates a child chat ----------
const parseSpawns = (t) => [...String(t || '').matchAll(/^@spawn\s+([^:]{1,60}):\s*(.+)$/gm)].map((x) => [x[1].trim(), x[2].trim(), x[0].trim()]);
const stripSpawns = (t) => String(t || '').replace(/^\s*\[(?:done|escalate)\]\s*$/gim, '').replace(/^@(?:spawn|vault|note)\s+[^:]{1,60}:\s*.+$\r?\n?/gm, '').trim();
const SPAWN_MAX = 5, SPAWN_DEPTH = 4, SPAWN_DEF = { lead: 'codex', model: 'gpt-6.1-sol', effort: 'low' };
const awaiting = new Set(), userStop = new Set(), repBuf = new Map(); // subagents not yet reported / stopped by the user / answers waiting for their siblings (parent -> [{c,name,text}])
const spawnKey = (sid, m, line) => sid + ':' + m.at + ':' + line;
const depthOf = (G, sid) => { let d = 0; for (let cur = sid, l; d < 20 && (l = G.ownerLinks.find((x) => x[1] === cur)); d++) cur = l[0]; return d; };
const rectsHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function slotNext(G, o) { // column right of the owner (60px gap), first free row going down from the owner's top
  const rects = G.sessionIds.map((k) => G.layout[k]).concat(G.cards.map((c) => G.layout[artId(c)])).filter(Boolean), x = o.x + o.w + 60;
  for (let y = o.y; ; y += o.h + 24) if (!rects.some((r) => rectsHit({ x, y, w: o.w, h: o.h }, r))) return { x, y, w: o.w, h: o.h };
}
async function spawnFrom(sid, m) {
  if (m.from === 'user' || m.from === 'system' || m.progress) return; // only final agent answers (progress messages stream earlier)
  const found = parseSpawns(m.text), s = sess(sid), G = store.groups.find((g) => g.sessionIds.includes(sid)); if (!found.length || !s || !G) return;
  let n = 0; const taken = new Set();
  for (const [name, task, line] of found) {
    const key = spawnKey(sid, m, line); if (store.spawned[key]) continue;
    if (n >= SPAWN_MAX || depthOf(G, sid) + 1 > SPAWN_DEPTH) { notice(sid, n >= SPAWN_MAX ? `Spawn limit reached (max ${SPAWN_MAX} per message): "${name}" not started.` : `Spawn depth limit (${SPAWN_DEPTH}) reached: "${name}" not started.`); store.spawned[key] = '-'; save(); continue; }
    store.spawned[key] = '-'; save(); n++; // claim before awaiting so a repeat event can't double-spawn
    const ag = (/\b(claude|codex|antigravity)\b/i.exec(name) || [])[1]?.toLowerCase(), nm = name.replace(/\s*[\[(](claude|codex|antigravity)[\])]\s*/i, ' ').trim() || name;
    const c = await call('sessions:create', s.projectId, nm.slice(0, 40)); if (!c) { delete store.spawned[key]; continue; }
    const D = { ...SPAWN_DEF, ...store.spawnDef }, lead = ag || D.lead, patch = { lead, chatEffort: D.effort }; // "@spawn reviewer [codex]: ..." overrides the agent; the Subagents setting fills in the rest
    if (lead === D.lead && D.model) patch.chatModels = { [lead]: D.model };
    await call('sessions:update', c.id, patch);
    store.spawned[key] = c.id; H(G); assign(c.id, G); G.ownerLinks.push([sid, c.id]); awaiting.add(c.id); G.layout[c.id] = slotNext(G, G.layout[sid] || { x: 24, y: 24, w: 520, h: 480 }); save();
    await refreshTree(); clearOverlaps(); linksSoon(); call('chat:send', c.id, task, [], {});
  }
}
// "@vault <bubble>: <path>" / "@note <bubble>: <text>" in an agent's final answer saves to this project's vault
async function vaultFrom(sid, m) {
  if (m.from === 'user' || m.from === 'system' || m.progress) return;
  const found = [...String(m.text || '').matchAll(/^@(vault|note)\s+([^:]{1,60}):\s*(.+)$/gm)], s = sess(sid); if (!found.length || !s) return;
  for (const [line, kind, bname, val] of found) {
    const key = 'v:' + spawnKey(sid, m, line); if (store.spawned[key]) continue; store.spawned[key] = 1; save();
    const v = await call('vault:get', s.projectId), name = bname.trim();
    const b = v?.bubbles?.find((x) => x.name.toLowerCase() === name.toLowerCase()) || await call('vault:bubble:create', s.projectId, name); if (!b) continue;
    const ok = kind === 'note' ? await call('vault:note:add', s.projectId, b.id, val.trim()) : (await call('vault:add', s.projectId, b.id, [val.trim().replace(/^["'`]|["'`]$/g, '')]))?.added;
    notice(sid, ok ? `Saved to vault → ${b.name}` : `Couldn't save to vault: ${val.trim()}`);
  }
}
const cleanIds = (t) => String(t ?? '').replace(/\bmx[0-9a-z]{11}\b/g, (id) => sess(id)?.title || 'a chat');
function sysNote(text) { const t = cleanIds(text), n = el('div', 'sys', t.length > 160 ? t.slice(0, 157).trimEnd() + '…' : t); if (t.length > 160) n.title = t; return n; }
function notice(sid, text) { const p = panes.get(sid); if (p) { p.log.append(sysNote(text)); p.log.scrollTop = p.log.scrollHeight; } }

// Management uses the same session API as the manual job editor. Serialize within each project.
const managementQueues = new Map(), managementTurns = new Map();
function managementNotice(sid, text) { (store.managementNotices ||= {})[sid]=text;save();notice(sid,text); }
function canvasInventory(projectId) {
  return store.groups.filter(g=>g.projectId===projectId).map(g=>({id:g.id,name:g.name,sessionIds:g.sessionIds,outputs:g.cards.filter(c=>c.type==='outputs').map(c=>({id:artId(c),name:c.name||'Outputs'})),conveyors:g.flows}));
}
async function managementInventory(sid) {
  const s = sess(sid); if (!s) throw Error('Requesting chat is missing');
  const sessions = await bridge.call('sessions:list', s.projectId);
  const chats = await Promise.all(sessions.map(async c => {
    const info = await bridge.call('chat:info', c.id);
    if (!info) throw Error('Cannot read chat ' + c.id);
    return {...c, bio:info.bio || '', canvases:store.groups.filter(g=>g.projectId===s.projectId&&g.sessionIds.includes(c.id)).map(g=>({id:g.id,name:g.name}))};
  }));
  return {projectId:s.projectId, requestingChat:sid, chats, canvases:canvasInventory(s.projectId)};
}
async function managementContext(sid) { return Management.instructions(await managementInventory(sid)); }
function managementFrom(sid, m) {
  let commands;
  try { commands = Management.parse(m); } catch(e) { managementNotice(sid, e.message); return Promise.resolve(); }
  if (!commands.length) return Promise.resolve();
  const s=sess(sid); if(!s)return Promise.resolve();
  const task=(managementQueues.get(s.projectId)||Promise.resolve()).catch(()=>{}).then(async()=>{
    const batch=commands[0], G=store.groups.find(g=>g.projectId===s.projectId&&g.sessionIds.includes(sid));
    try {
      if(!G)throw Error('Requesting chat has no project canvas');
      const inventory=await managementInventory(sid);
      const ledger=(store.management ||= {}), key=s.projectId+':'+sid+':'+batch?.id;
      if(ledger[key]) { managementNotice(sid,'Management '+batch.id+': '+ledger[key].status+' (already handled; no replay). '+ledger[key].applied.join('; ')+(ledger[key].error?' '+ledger[key].error:''));return; }
      const plan=Management.plan(batch,inventory.chats,G.flows,G.cards,s.projectId);
      for (const r of plan.removes) {
        if (!(r.kind==='chat'?G.sessionIds.includes(r.target):G.cards.some(c=>artId(c)===r.target))) throw Error('Removal target is not on this canvas: '+r.target);
        if (r.kind==='chat' && working.has(r.target) && r.target!==sid) throw Error('Stop the working chat before archiving it: '+r.target);
      }
      for (const f of plan.conveyors) for (const id of [f.from,f.to]) {
        if (inventory.chats.some(c=>c.id===id) && !G.sessionIds.includes(id)) throw Error('Conveyor target '+id+' is on another canvas. Move it to '+G.name+' before connecting it.');
      }
      const persist=()=>localStorage.setItem('relay.ui.v2',JSON.stringify(store)); // fail closed if replay protection cannot be saved
      const result=await Management.execute(plan,ledger,key,{
        save:persist,
        create:async machine=>{
          const c=await bridge.call('sessions:create',s.projectId,machine.name);
          if(!c?.id)throw Error('Could not create '+machine.name);
          assign(c.id,G);G.layout[c.id]=slotNext(G,G.layout[sid]||{x:24,y:24,w:520,h:480});persist();
          await refreshTree();return c;
        },
        update:async(id,patch)=>{
          await bridge.call('sessions:update',id,patch);
          const p=panes.get(id);if(p)p.info={...(p.info||{}),...patch};
          await refreshTree();
        },
        archive:async r=>{
          const output = G.cards.find(c=>artId(c)===r.target);
          const result=await bridge.call('vault:archive',s.projectId,{name:r.kind==='chat'?nameOf(r.target):output?.name||'Factory output',chats:r.kind==='chat'?[r.target]:[],outputs:output?[{...output,rows:store.outRows[r.target]||[]}]:[],conveyors:G.flows.filter(f=>f.from===r.target||f.to===r.target)});
          if(!result?.path)throw Error('Vault archive was not confirmed for '+r.target);
        },
        run:async request=>{
          await refreshTree();
          const result=await call('chat:send',request.target,request.prompt,[],{queue:true});
          if(result===null||result===false)throw Error('Start was not confirmed. Inspect the target chat before trying again.');
        },
        commit:async(plan,created)=>{
          H(G);
          const removed=new Set(plan.removes.map(r=>r.target));
          G.sessionIds=G.sessionIds.filter(id=>!removed.has(id));
          G.cards=G.cards.filter(c=>!removed.has(artId(c)));
          G.ownerLinks=G.ownerLinks.filter(pair=>!pair.some(id=>removed.has(id)));
          G.flows=G.flows.filter(f=>!removed.has(f.from)&&!removed.has(f.to));
          for(const id of removed)delete G.layout[id];
          const ids={...created};
          for(const o of plan.outputs){const id=uid();ids[o.name]='o:'+id;G.cards.push({id,type:'outputs',name:o.name});G.layout[ids[o.name]]=slotNext(G,G.layout[sid]||{x:24,y:24,w:340,h:380});}
          const next=G.flows.slice();
          for(const f of plan.conveyors){const flow={...f,id:f.id||Flow.stableId(ids[f.from]||f.from,ids[f.to]||f.to),from:ids[f.from]||f.from,to:ids[f.to]||f.to};if(f.gate&&!f.id)flow.gate={...f.gate,factory:key};const i=next.findIndex(x=>x.id===flow.id);if(i<0)next.push(flow);else next[i]=flow;}
          G.flows=next;store.flow.pend={};persist();if(mg===G)reconcile();renderSide();linksSoon();
        }
      });
      managementNotice(sid,'Applied '+batch.id+': '+result.applied.join('; ')+`. ${plan.run?'Requested work started.':'New machines are idle.'} Bio changes apply next turn.`);
    } catch(e) { managementNotice(sid,'Management failed: '+e.message); }
    finally { await refreshTree();if(mg===G)reconcile();linksSoon(); }
  });
  managementQueues.set(s.projectId,task);
  managementTurns.set(sid+':'+m.at,task);return task;
}

// ---------- groups ----------
const mkGroup = (projectId, name) => { const g = { id: uid(), projectId, name, sessionIds: [], cards: [], layout: {}, ownerLinks: [], flows: [], frames: [], view: { x: 0, y: 0, z: 1 } }; store.groups.push(g); return g; };
function syncGroups() { // every project has >=1 group; chats never seen before land in the project's first group
  store.groups = store.groups.filter((g) => proj(g.projectId)); // project removed -> its canvases go too
  for (const g of store.groups) {
    g.sessionIds = g.sessionIds.filter((sid) => sess(sid));
    g.cards = (g.cards || []).filter(c => !c.sid || sess(c.sid));
    g.view ||= { x: 0, y: 0, z: 1 };
    g.ownerLinks = (g.ownerLinks || []).filter(([a,b]) => g.sessionIds.includes(a) && g.sessionIds.includes(b));
    const endpoints = new Set([...g.sessionIds, ...g.cards.map(artId)]);
    g.flows = (g.flows || []).filter(f => endpoints.has(f.from) && endpoints.has(f.to));
  }
  for (const p of tree.projects) {
    if (!store.groups.some((g) => g.projectId === p.id && g.auto)) mkGroup(p.id, 'All artifacts').auto = true;
    store.groups.forEach((g) => { if (g.auto && g.name === 'Artifacts') g.name = 'All artifacts'; });
    const gs = store.groups.filter((g) => g.projectId === p.id && !g.auto), mine = tree.sessions.filter((s) => s.projectId === p.id);
    const fresh = mine.filter((s) => !store.known.includes(s.id)).map((s) => s.id);
    if (!gs.length) {
      const g = mkGroup(p.id, 'Main'); g.sessionIds = mine.map((s) => s.id);
      for (const sid of g.sessionIds) if (old.panes?.[sid]) g.layout[sid] = old.panes[sid];
      g.ownerLinks = (old.links || []).filter(([a, b]) => g.sessionIds.includes(a) && g.sessionIds.includes(b));
    } else gs[0].sessionIds.push(...fresh.filter((sid) => !gs.some((g) => g.sessionIds.includes(sid))));
    store.known.push(...fresh);
  }
  save();
}
function assign(sid, g) { for (const o of store.groups) if (o !== g && o.projectId === g.projectId) o.sessionIds = o.sessionIds.filter((x) => x !== sid); if (!g.sessionIds.includes(sid)) g.sessionIds.push(sid); if (!store.known.includes(sid)) store.known.push(sid); }
function newGroup(pid) {
  const n = store.groups.filter((g) => g.projectId === pid && !g.auto).length + 1, g = mkGroup(pid, `Group ${n}`);
  save(); openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id }); return g;
}
// Deleting a group moves its chats, cards, arrows and frames to the project's home group. Artifacts (file/preview cards) stay unless alsoArts is set.
function deleteGroup(g, alsoArts = false) {
  const home = store.groups.find((x) => x !== g && x.projectId === g.projectId && !x.auto) || mkGroup(g.projectId, 'Main'), isArt = (c) => c.type === 'file' || c.type === 'preview';
  const have = new Set([...home.sessionIds, ...home.cards.map(artId)]), mv = [...g.sessionIds];
  for (const c of g.cards) if (alsoArts && isArt(c)) deleteArtifact(c, g.projectId); else if (!have.has(artId(c))) { home.cards.push(c); mv.push(artId(c)); }
  const rs = mv.map((k) => g.layout[k]).filter(Boolean), hr = [...have].map((k) => home.layout[k]).filter(Boolean);
  const dx = hr.length && rs.length ? Math.max(...hr.map((r) => r.x + r.w)) + 60 - Math.min(...rs.map((r) => r.x)) : 0;
  for (const k of mv) if (g.layout[k] && !home.layout[k]) home.layout[k] = { ...g.layout[k], x: g.layout[k].x + dx };
  for (const sid of g.sessionIds) assign(sid, home);
  const ends = new Set([...home.sessionIds, ...home.cards.map(artId)]), same = (a, b) => a.from === b.from && a.to === b.to;
  for (const f of g.flows || []) if (ends.has(f.from) && ends.has(f.to) && !home.flows.some((h) => same(h, f))) home.flows.push(f);
  for (const l of g.ownerLinks || []) if (ends.has(l[0]) && ends.has(l[1]) && !home.ownerLinks.some((h) => h[0] === l[0] && h[1] === l[1])) home.ownerLinks.push(l);
  if (g.skillLinks?.length) home.skillLinks = [...(home.skillLinks || []), ...g.skillLinks.filter((l) => ends.has(l.to) && ends.has(l.from))];
  for (const fr of g.frames || []) (home.frames ||= []).push(typeof fr.x === 'number' ? { ...fr, x: fr.x + dx } : fr);
  store.groups = store.groups.filter((x) => x !== g);
  for (const k of g.cards) if (k.type === 'term') { const sd = panelSid(g); if (sd && !termUsed(sd)) call('panel:term:stop', sd); }
  closeTab('g:' + g.id); save(); renderSide();
}

// ---------- artifacts (derived from chat history) ----------
const URL_RE = /https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/[^\s)<>"'`\]]*)?/gi;
const arts = new Map(), artLoaded = new Set(); // sid -> Map(key -> artifact)
function scanMsg(sid, m) {
  let a = arts.get(sid); if (!a) arts.set(sid, (a = new Map()));
  for (const u of String(m.text || '').match(URL_RE) || []) { const url = u.replace(/[.,;:!?]+$/, ''); a.set('p:' + url, { type: 'preview', url, sid, at: m.at || 0 }); }
  for (const x of m.activity || []) if (x.file && (x.kind === 'create' || x.kind === 'edit')) { const file = x.abs || x.file; a.set('f:' + file, { type: 'file', path: file, sid, at: m.at || 0 }); }
  if (m.from !== 'user') for (const f of msgFiles(m)) a.set('f:' + f, { type: 'file', path: f, sid, at: m.at || 0 });
}
// absolute paths an agent printed in its answer (Windows or POSIX) that end in a viewable extension
const PATH_RE = /(?<![\w:/.])(?:[A-Za-z]:[\\/]|\/)[^\s"'`<>|*?]+\.(?:png|jpe?g|gif|webp|svg|pdf|html?|md|txt|json|csv|py|[cm]?jsx?|tsx?|css|vue|svelte|ya?ml|sh)\b/g;
const msgFiles = (m) => [...new Set([...(m.files || []), ...(String(m.text || '').match(PATH_RE) || [])])];
async function loadArts() {
  const todo = [...tree.sessions].sort((a, b) => b.updated - a.updated).filter((s) => !artLoaded.has(s.id)).slice(0, 40); // ponytail: newest 40 chats; add paging if projects get huge
  for (const s of todo) artLoaded.add(s.id);
  await Promise.all(todo.map(async (s) => { for (const m of (await call('chat:history', s.id)) || []) scanMsg(s.id, m); }));
  if (todo.length) renderSide();
}
function projArts(pid) {
  const out = new Map();
  for (const s of tree.sessions) if (s.projectId === pid) for (const [k, a] of arts.get(s.id) || []) { const o = out.get(k); if (!o || a.at > o.at) out.set(k, a); }
  return [...out.values()].filter((a) => !artDeleted(a, pid)).sort((a, b) => b.at - a.at);
}
// Project-wide tombstones: history is immutable and may mention the same file in several chats.
function artifactKey(a, pid = sess(a.sid)?.projectId) {
  if (!pid || !['file', 'preview'].includes(a.type)) return null;
  let value = a.type === 'preview' ? a.url : String(a.path || '').replace(/\\/g, '/');
  if (a.type === 'file') {
    if (!/^(?:[a-z]:\/|\/)/i.test(value)) value = (proj(pid)?.path || '').replace(/\\/g, '/') + '/' + value;
    const parts = []; for (const part of value.split('/')) { if (part === '..') parts.pop(); else if (part !== '.') parts.push(part); }
    value = parts.join('/'); if (/^[a-z]:/i.test(value)) value = value.toLowerCase();
  }
  return JSON.stringify([pid, a.type, value]);
}
const artDeleted = (a, pid) => !!store.deletedArts?.[artifactKey(a, pid)];
function pruneDeletedArtifacts(g) {
  const removed = new Set((g.cards || []).filter(a => artDeleted(a, g.projectId)).map(artId));
  // Auto boards have layout entries but no persisted cards.
  for (const id of Object.keys(g.layout || {})) {
    const a = id.startsWith('f:') ? { type: 'file', path: id.slice(2) } : id.startsWith('p:') ? { type: 'preview', url: id.slice(2) } : null;
    if (a && artDeleted(a, g.projectId)) removed.add(id);
  }
  g.cards = (g.cards || []).filter(a => !artDeleted(a, g.projectId));
  for (const id of removed) delete g.layout[id];
  g.flows = (g.flows || []).filter(f => !removed.has(f.from) && !removed.has(f.to));
}
function deleteArtifact(a, pid = sess(a.sid)?.projectId) {
  const key = artifactKey(a, pid); if (!key) return;
  store.deletedArts ||= {}; store.deletedArts[key] = 1;
  // Persist before changing the view; never report success if storage is unavailable.
  try { localStorage.setItem('relay.ui.v2', JSON.stringify(store)); }
  catch { delete store.deletedArts[key]; toastMsg('Could not delete artifact. Local storage is unavailable.'); return; }
  for (const g of store.groups) pruneDeletedArtifacts(g);
  for (const t of store.tabs) if (t.dock && artDeleted({ type: 'preview', url: t.dock.url }, tabProject(t)?.id)) delete t.dock;
  for (const t of [...store.tabs]) if (artDeleted({ type: t.kind, path: t.path, url: t.url, sid: t.sid })) closeTab(t.id);
  if (fsId && cards.get(fsId) && artDeleted(cards.get(fsId).a, mg?.projectId)) exitFull();
  sel = null; save(); reconcile(); renderSide(); renderDock();
  const next = [...cards.values()].find(c => c.root.querySelector('.artifact-delete'));
  (next?.root.querySelector('.artifact-delete') || $('#canvas')).focus({ preventScroll: true });
  toastMsg('Artifact deleted from Relay. Original file kept on disk.');
}
const artId = (a) => (a.type === 'outputs' ? 'o:' + a.id : a.type === 'pick' ? 'pk:' + a.id : a.type === 'skill' ? 'sk:' + a.id : a.type === 'input' ? 'in:' + a.id : PANEL[a.type] ? 'k:' + a.id : a.type === 'preview' ? 'p:' + a.url : 'f:' + a.path);
const openArt = (a) => openTab(a.type === 'preview' ? { id: 'p:' + a.url, kind: 'preview', url: a.url, sid: a.sid } : { id: `f:${a.sid}:${a.path}`, kind: 'file', path: a.path, sid: a.sid });

// ---------- sidebar ----------
function inlineRename(row, cur, apply) {
  renaming = true; const t = row.querySelector('.t'), i = el('input', 'ren'); i.value = cur; i.setAttribute('aria-label', 'Name'); t.replaceWith(i); i.focus(); i.select();
  const done = (ok) => { if (!renaming) return; renaming = false; const v = i.value.trim().slice(0, 60); if (ok && v && v !== cur) apply(v); renderSide(); renderTabs(); };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); };
  i.onblur = () => done(true); i.onclick = (e) => e.stopPropagation();
}
function confirmRow(row, text, label, fn, opt) { // inline confirm that replaces the row (no prompt()/confirm())
  renaming = true; const c = el('div', 'confirm' + (/^(Delete|Remove project)/.test(label) ? ' perm' : '')); c.setAttribute('role', 'alertdialog'); c.setAttribute('aria-label', text);
  const y = el('button', 'btn sm danger', label), n = el('button', 'btn sm', 'Cancel'), end = () => { renaming = false; renderSide(); };
  const acts = el('div', 'acts'); acts.append(n, y); c.append(el('span', '', text));
  let ck = null; if (opt) { const lb = el('label', 'confirmopt'); lb.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:12px;color:var(--text-2);margin-top:6px'; ck = el('input'); ck.type = 'checkbox'; lb.append(ck, el('span', '', opt)); c.append(lb); } // opt: unticked extra choice, passed to fn
  c.append(acts);
  y.onclick = () => { renaming = false; fn(ck?.checked); }; n.onclick = end; c.onkeydown = (e) => e.key === 'Escape' && end();
  row.replaceWith(c); n.focus();
}
const row = (cls, main, ...acts) => { const r = el('div', 'row ' + cls), b = el('button', 'main'); b.append(...main); r.append(b, ...acts); return [r, b]; };
async function newChat(pid, G) {
  const pre = G && mg === G ? snap(G) : null, s = await call('sessions:create', pid); if (!s) return;
  await refreshTree(); if (G && mg === G) { H(G, pre); assign(s.id, G); save(); openPane(s.id); } else openSession(s.id);
  relayEmit('chat-created', { sid: s.id });
}
async function addProject() { const p = await call('projects:pick'); if (!p) return; store.collapsed[p.id] = false; await refreshTree(); const c = tree.sessions.find((s) => s.projectId === p.id); if (c) openSession(c.id); else newChat(p.id); }
async function delSession(s) { await call('sessions:delete', s.id); await refreshTree(); }
async function delProject(p) { await call('projects:remove', p.id); await refreshTree(); }
const moreOpen = new Set();
// One rebuild per animation frame, however many events ask for it while chats write.
let sideRaf = 0, tabsRaf = 0;
function sideSoon() { if (!sideRaf) sideRaf = requestAnimationFrame(() => { sideRaf = 0; renderSide(); }); }
function tabsSoon() { if (!tabsRaf) tabsRaf = requestAnimationFrame(() => { tabsRaf = 0; renderTabs(); }); }
// Update one group row's status dot in place (no rebuild); state: 'working' | 'done' | ''.
// One state per group for dots: error > waiting > working > done (unread) > ''.
function groupState(g) {
  const st = g.sessionIds.map((k) => sessionPresentation(k).state);
  return ['error', 'waiting', 'working'].find((x) => st.includes(x)) || (g.sessionIds.some((k) => unread.has(k)) ? 'done' : '');
}
function stateDot(st) { const d = el('span', 'wdot'); d.dataset.state = st; return d; }
function sideDot(sid, state) {
  const g = store.groups.find((x) => !x.auto && x.sessionIds.includes(sid)); if (!g) return;
  const cb = document.querySelector(`#nav [data-side-group="${CSS.escape(g.id)}"] .t`)?.parentElement; if (!cb) return;
  const st = groupState(g); let d = cb.querySelector('.wdot'); if (!st) return d?.remove();
  if (!d) { d = stateDot(st); cb.querySelector('small.kind') ? cb.insertBefore(d, cb.querySelector('small.kind')) : cb.append(d); }
  d.dataset.state = st;
}
function renderSide() {
  if (renaming) return;
  const nav = $('#nav'), act = store.tabs.find((t) => t.id === store.active), folded = store.sideSectionFolded ||= {}; nav.replaceChildren();
  const makeSection = (label, key) => {
    const section = el('section', 'side-section'), head = el('button', 'side-section-head'), body = el('div', 'side-section-body');
    head.type = 'button'; head.dataset.section = key; head.setAttribute('aria-expanded', String(!folded[key])); head.append(ic('caret'), el('span', '', label));
    head.onclick = () => { folded[key] = !folded[key]; save(); renderSide(); };
    body.hidden = !!folded[key]; section.append(head, body); nav.append(section); return body;
  };
  const pins = [...new Set(store.sidePins || [])].map((id) => store.groups.find((g) => g.id === id)).filter((g) => g && !g.auto);
  if (pins.length) {
    const favorites = makeSection('Favorites', 'favorites');
    for (const g of pins) {
      const [c, cb] = row('grp' + (act?.id === 'g:' + g.id ? ' sel' : ''), [ic('grid'), el('span', 't', g.name)]);
      c.dataset.sideItem = ''; c.dataset.sideGroup = g.id; c.title = g.name; cb.onclick = () => openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id }); favorites.append(c);
    }
  }
  const projects = makeSection('Projects', 'projects');
  if (!tree.projects.length) { const e = el('div', 'nil'); e.append(el('b', '', 'No projects yet'), el('span', '', 'Open a folder and Relay starts a chat in it.')); projects.append(e); }
  for (const p of tree.projects) {
    const closed = !!store.collapsed[p.id];
    const [r, rb] = row('proj' + (closed ? ' collapsed' : ''), [ic('caret'), el('span', 't', p.name)]);
    if (holdOn(p.id)) rb.append(el('span', 'paused-pill', 'Paused')); r.dataset.sideItem = ''; rb.classList.add('chev'); rb.setAttribute('aria-expanded', !closed); r.title = p.path;
    rb.onclick = () => { store.collapsed[p.id] = !closed; save(); renderSide(); };
    r.append(icb('ico sm', 'plus', 'New chat in ' + p.name, () => newChat(p.id)), icb('ico sm', 'more', 'Project actions', (e) => menu(e, [[holdOn(p.id) ? 'Resume project' : 'Pause project', () => { const g = store.groups.find((x) => x.projectId === p.id && !x.auto) || store.groups.find((x) => x.projectId === p.id); if (g) { setHold(g, !holdOn(p.id)); renderSide(); } }], ['Rename', () => inlineRename(r, p.name, (v) => call('projects:rename', p.id, v).then(refreshTree))], ['Remove project from Relay…', () => confirmRow(r, `Remove project "${p.name}" from Relay? Its ${tree.sessions.filter((s) => s.projectId === p.id).length} chat(s) and their whole histories are permanently deleted and cannot be restored. Your files on disk are not touched.`, 'Remove project', () => delProject(p))]])));
    r.oncontextmenu = (e) => { e.preventDefault(); r.querySelector('.ico:last-child').click(); };
    projects.append(r);
    if (closed) continue;
    // ponytail: chats live only on their group's canvas; the sidebar lists groups, never chats
    const k = el('div', 'kids');
    const gs = store.groups.filter((x) => x.projectId === p.id).sort((a, b) => !!a.auto - !!b.auto);
    const vaultRow = () => { const [c, cb] = row('grp' + (act?.id === 'vault:' + p.id ? ' sel' : ''), [ic('vault'), el('span', 't', 'Vault')]); c.dataset.sideItem = ''; cb.onclick = () => openVault(p.id); k.append(c); };
    gs.forEach((g, i) => {
      if (i === 1 || (i === 0 && g.auto)) vaultRow(); // order: Main, Vault, extra groups, Artifacts
      const n = g.auto ? projArts(p.id).length : g.sessionIds.length;
      const [c, cb] = row('grp' + (act?.id === 'g:' + g.id ? ' sel' : ''), [ic(g.auto ? 'box' : 'grid'), el('span', 't', g.auto ? 'Artifacts' : g.name)]); c.dataset.sideItem = ''; c.dataset.sideGroup = g.id;
      if (!g.auto && groupState(g)) cb.append(stateDot(groupState(g)));
      if (n) cb.append(el('small', 'kind', String(n)));
      cb.onclick = () => { for (const sid of g.sessionIds) unread.delete(sid); openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id }); if (!g.fitted) { g.fitted = true; requestAnimationFrame(() => smooth(fit)); } }; // fit only the first time; after that keep the saved zoom and position
      if (!g.auto) { const pinned = (store.sidePins || []).includes(g.id), pin = icb('ico sm', pinned ? 'check' : 'plus', pinned ? 'Remove from Favorites' : 'Pin to Favorites'); pin.onclick = (e) => { e.stopPropagation(); const ids = store.sidePins ||= []; store.sidePins = ids.includes(g.id) ? ids.filter((id) => id !== g.id) : [...ids, g.id]; save(); renderSide(); }; c.append(pin); }
      if (!g.auto) { c.append(icb('ico sm', 'more', 'Group actions', (e) => menu(e, [['Rename', () => inlineRename(c, g.name, (v) => { g.name = v; save(); })], ['New group', () => newGroup(p.id)], ['Delete group', () => confirmRow(c, `Delete group "${g.name}"? Its chats, cards and arrows move to another group (a new group called Main if this is the project's only one). Nothing else is deleted.`, 'Delete group', (also) => deleteGroup(g, !!also), 'Also delete its artifacts (files and previews)')]]))); }
      k.append(c);
    });
    if (gs.length < 2) vaultRow();
    projects.append(k);
  }
  const items = [...nav.querySelectorAll('[data-side-item]')];
  items.forEach((item, i) => { if (!store.sideExpanded && i >= 5) { item.hidden = true; if (item.classList.contains('proj') && item.nextElementSibling?.classList.contains('kids')) item.nextElementSibling.hidden = true; } });
  if (items.length > 5) { const more = el('button', 'side-more', store.sideExpanded ? 'Show fewer' : `Show ${items.length - 5} more`); more.type = 'button'; more.onclick = () => { store.sideExpanded = !store.sideExpanded; save(); renderSide(); }; nav.append(more); }
  if (store.sideMode === 'files') buildFiles();
  $('#count').textContent = tree.projects.length ? `${tree.projects.length} project${tree.projects.length > 1 ? 's' : ''}, ${tree.sessions.length} chat${tree.sessions.length === 1 ? '' : 's'}` : '';
}
// Files mode: the active project's tree via the same IPC the React Files panel uses (panel:files:list sid, rel -> [{name, dir}]).
let filesKey = '';
const filesCtx = () => { const t = store.tabs.find((x) => x.id === store.active), p = (t && tabProject(t)) || tree.projects[0]; return { p, s: p && tree.sessions.find((x) => x.projectId === p.id) }; };
async function buildFiles(force) {
  const box = $('#files'), { p, s } = filesCtx(), key = (p?.id || '') + '|' + (s?.id || ''); if (!force && key === filesKey) return; filesKey = key; box.replaceChildren();
  if (!p) return box.append(el('div', 'more', 'Open a project to browse its files'));
  if (!s) return box.append(el('div', 'more', 'Start a chat in this project to browse its files'));
  box.append(el('div', 'lab', p.name)); await fileKids(s.id, '', 0, box);
}
async function fileKids(sid, rel, depth, into) {
  const list = await call('panel:files:list', sid, rel); if (!Array.isArray(list)) return into.append(el('div', 'more', list?.error || "Can't read folder"));
  for (const e of list) {
    const path = rel ? rel + '/' + e.name : e.name, [r, b] = row('fnode' + (e.dir ? ' dir collapsed' : ''), [el('span', 't', e.dir ? e.name + '/' : e.name)]); b.style.paddingLeft = 8 + depth * 12 + 'px'; r.title = path; into.append(r);
    if (!e.dir) { b.onclick = () => openTab({ id: `f:${sid}:${path}`, kind: 'file', path, sid }); continue; }
    const kids = el('div'); into.append(kids); let open = false; b.setAttribute('aria-expanded', false);
    b.onclick = async () => { open = !open; r.classList.toggle('collapsed', !open); b.setAttribute('aria-expanded', open); kids.replaceChildren(); if (open) await fileKids(sid, path, depth + 1, kids); };
  }
}
function renderMode() {
  const f = store.sideMode === 'files';
  for (const [id, on] of [['#m-proj', !f], ['#m-files', f]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-selected', on); }
  $('#nav').hidden = f; $('#addproj').hidden = f; $('#files').hidden = !f; if (f) buildFiles(true);
}
$('#m-proj').onclick = () => { store.sideMode = 'projects'; save(); renderMode(); };
$('#m-files').onclick = () => { store.sideMode = 'files'; save(); renderMode(); };
const chatMenu = (s, r) => [['Rename', () => inlineRename(r, s.title, (v) => call('sessions:rename', s.id, v).then(refreshTree))], ['Delete chat…', () => confirmRow(r, `Permanently delete the chat "${s.title}"? Its whole message history is erased and cannot be restored.`, 'Delete chat', () => delSession(s))]];
const winLabel = (w) => w.minutes ? (w.minutes % 1440 === 0 ? w.minutes / 1440 + 'd' : w.minutes % 60 === 0 ? w.minutes / 60 + 'h' : w.minutes + 'm') : (w.label || w.name || '');
function renderLimits() {
  const box = $('#lim'); box.replaceChildren(); let any = false, top1 = null;
  for (const [prov, q] of Object.entries(quota || {})) for (const w of q?.windows || []) {
    if (!Number.isFinite(w.used)) { if (w.tokens > 0) { any = true; box.append(el('div', 'meter', `${disp(prov)} ${winLabel(w)} · ${(w.tokens / 1e6).toFixed(1)}M tokens`)); } continue; }
    any = true;
    const { used, reset, assumed } = limitWindow(prov, w, q?.at); if (!top1 || used > top1.used) top1 = { used, name: `${disp(prov)} ${winLabel(w)}`.trim() };
    const m = el('div', 'meter' + (w.stale && !assumed ? ' dim' : '')), top = el('div'); top.append(el('span', '', `${disp(prov)} ${winLabel(w)}`.trim()), el('span', '', Math.round(used) + '%'));
    const bar = el('div', 'bar'), i = el('i', used > 85 ? 'hi' : ''); i.style.width = Math.min(100, used) + '%'; bar.append(i); m.append(top, bar);
    if (reset) { m.append(el('small', 'lreset', (assumed ? 'Assumed reset · next in ' : 'Resets in ') + (reset - Date.now() >= 172800000 ? `${Math.floor((reset - Date.now()) / 86400000)}d ${Math.floor((reset - Date.now()) % 86400000 / 3600000)}h` : leftStr(reset - Date.now())))); m.title = (assumed ? 'Window passed its reset time, so usage is assumed back at 0% until fresh data arrives. Next reset ' : 'Resets ') + new Date(reset).toLocaleString(); }
    box.append(m);
  }
  for (const [p, until] of Object.entries(lim?.down || {})) if (until > Date.now()) { any = true; box.append(el('div', 'meter dim', `${disp(p)} paused until ${clock(until)}`)); }
  $('#limits').hidden = !any;
  const sum = $('#limsum'); sum.replaceChildren(); if (top1) { const b = el('span', 'bar'), i = el('i', top1.used > 85 ? 'hi' : ''); i.style.width = Math.min(100, top1.used) + '%'; b.append(i); sum.append(b, el('span', 'pct', Math.round(top1.used) + '%')); sum.title = 'Highest: ' + top1.name; }
}
function setLimOpen(open) { $('#limits').classList.toggle('open', open); $('#limtog').setAttribute('aria-expanded', open); $('#limwrap').inert = !open; try { localStorage.setItem('relay.limOpen', open ? '1' : '0'); } catch {} }
$('#limtog').onclick = () => setLimOpen(!$('#limits').classList.contains('open'));
setLimOpen((() => { try { return localStorage.getItem('relay.limOpen') === '1'; } catch { return false; } })());
let treeRefreshVersion = 0;
async function refreshTree() {
  const version = ++treeRefreshVersion;
  const t = await call('sessions:tree'); if (!t || version !== treeRefreshVersion) return;
  tree = t; syncGroups();
  store.tabs = store.tabs.filter((x) => (x.kind === 'usage' || x.kind === 'settings' || ((x.kind === 'vault' || x.iid) && proj(x.pid)) || (x.kind === 'group' ? grp(x.gid) : sess(x.sid))));
  if (store.active && !store.tabs.some((x) => x.id === store.active)) activate(store.tabs[0]?.id ?? null);
  sideSoon(); tabsSoon();
  for (const p of panes.values()) updateHead(p);
  reconcile(); loadArts();
}
// Remember each window's reset time. Once it passes with no newer data, assume the window reset (0% used)
// and roll the expected reset forward by one window; real usage data replaces the guess as soon as it arrives.
function limitWindow(prov, w, qAt) {
  const k = prov + '|' + (w.minutes || winLabel(w)), r = (store.limReset ||= {}), now = Date.now(), seen = w.at ?? qAt ?? 0, span = (w.minutes || 0) * 60000;
  if (w.reset && r[k] !== w.reset) { r[k] = w.reset; saveSoon(); } // the latest real reset time always wins
  let next = r[k] || null, passed = 0; if (!next) return { used: w.used, reset: null, assumed: false };
  if (span) while (next <= now) { passed = next; next += span; } else if (next <= now) { passed = next; next = null; }
  const assumed = !!passed && seen < passed; // data is older than a reset that has since passed
  return { used: assumed ? 0 : w.used, reset: next, assumed };
}
let limJob = null; // one refresh at a time; the button spins until the shared refresh finishes
function refreshLimits(btn) {
  btn?.classList?.add('spin');
  limJob ||= Promise.all([call('usage:quota'), call('limits:get')]).then(([q, l]) => { quota = q; lim = l; renderLimits(); }).finally(() => { limJob = null; });
  return limJob.finally(() => btn?.classList?.remove('spin'));
}

// ---------- tabs ----------
function tabTitle(t) {
  if (t.kind === 'group') return grp(t.gid)?.name || 'Group';
  if (t.kind === 'usage') return 'Usage';
  if (t.kind === 'settings') return 'Settings';
  if (t.kind === 'vault') return tree.projects.length > 1 ? 'Vault · ' + (proj(t.pid)?.name || 'Project') : 'Vault';
  if (t.kind === 'file') return t.title || base(t.path);
  return t.title || t.url.replace(/^https?:\/\//, '');
}
const tabProject = (t) => proj(t.kind === 'group' ? grp(t.gid)?.projectId : t.pid || sess(t.sid)?.projectId);
const KIND_IC = { group: 'grid', preview: 'globe', file: 'file' };
function renderTabs() {
  const box = $('#tabs'); box.replaceChildren();
  for (const t of store.tabs) {
    const b = el('div', 'tab' + (t.id === store.active ? ' on' : '')); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t.id === store.active); b.tabIndex = 0;
    const x = icb('x', 'x', 'Close tab');
    const tg = t.kind === 'group' && store.groups.find((g) => g.id === t.gid), ts = tg && groupState(tg);
    b.append(el('span', 't', tabTitle(t)), ...(ts ? [stateDot(ts)] : []), x); b.title = tabTitle(t);
    b.onclick = () => activate(t.id); b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(t.id); } };
    b.onauxclick = (e) => e.button === 1 && closeTab(t.id);
    x.onclick = (e) => { e.stopPropagation(); closeTab(t.id); };
    box.append(b);
  }
  const t = store.tabs.find((x) => x.id === store.active), p = t && tabProject(t), c = $('#crumb'); c.replaceChildren();
  if (t) { if (p) c.append(el('span', '', p.name), el('span', 'sep', '/')); c.append(el('b', '', tabTitle(t))); } else c.append(el('b', '', 'Home'));
}
function openTab(t) { if (!store.tabs.some((x) => x.id === t.id)) store.tabs.push(t); activate(t.id); }
function closeTab(id) {
  const i = store.tabs.findIndex((t) => t.id === id); if (i < 0) return;
  store.tabs.splice(i, 1); views.get(id)?.remove(); views.delete(id);
  if (store.active === id) store.active = (store.tabs[i] || store.tabs[i - 1])?.id ?? null;
  activate(store.active);
}
const views = new Map(); // tabId -> element (preview/file), kept alive while the tab is open
function activate(id) {
  if (!store.tabs.some((t) => t.id === id)) id = null;
  store.active = id; save();
  const t = store.tabs.find((x) => x.id === id);
  if (t && t.kind !== 'group' && !views.has(id)) { const v = t.kind === 'preview' ? buildPreview(t) : t.kind === 'usage' ? buildUsage() : t.kind === 'settings' ? buildSettings() : t.kind === 'vault' ? buildVault(t) : buildFile(t); views.set(id, v); $('#views').append(v); }
  for (const [k, v] of views) v.hidden = k !== id;
  const isG = !t || t.kind === 'group'; $('#canvas').hidden = !isG; if (!isG) $('#empty').hidden = true; else showEmpty();
  $('#app').classList.toggle('canvas-active', !!t && t.kind === 'group' && !grp(t.gid)?.auto);
  mount(t?.kind === 'group' ? grp(t.gid) : null);
  $('#usagerow').classList.toggle('sel', t?.kind === 'usage');
  $('#settingsrow').classList.toggle('sel', t?.kind === 'settings');
  renderTabs(); renderSide(); renderDock();
}

// ---------- preview / file views ----------
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i;
function buildPreview(t) {
  const v = el('section', 'view'), bar = el('div', 'ubar'), back = icb('ico', 'back', 'Back'), fwd = icb('ico', 'fwd', 'Forward'), rl = icb('ico', 'reload', 'Reload'), url = el('input', 'url');
  url.setAttribute('aria-label', 'Address'); url.value = t.url; url.spellcheck = false;
  const wv = document.createElement('webview'); wv.setAttribute('src', t.url);
  bar.append(back, fwd, rl, url); v.append(bar, wv);
  back.onclick = () => wv.canGoBack() && wv.goBack(); fwd.onclick = () => wv.canGoForward() && wv.goForward(); rl.onclick = () => wv.reload();
  url.onkeydown = (e) => {
    if (e.key !== 'Enter') return; let u = url.value.trim(); if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
    url.classList.toggle('bad', !LOCAL.test(u)); if (LOCAL.test(u)) wv.loadURL(u); // localhost / 127.0.0.1 only
  };
  const nav = (e) => { if (e.isMainFrame === false) return; url.value = e.url; t.url = e.url; save(); };
  wv.addEventListener('did-navigate', nav); wv.addEventListener('did-navigate-in-page', nav);
  wv.addEventListener('page-title-updated', (e) => { t.title = e.title; renderTabs(); });
  wv.addEventListener('did-fail-load', (e) => { if (e.errorCode !== -3 && e.isMainFrame) url.classList.add('bad'); });
  wv.addEventListener('did-finish-load', () => url.classList.remove('bad'));
  return v;
}
const MIME = { svg: 'image/svg+xml', jpg: 'image/jpeg' };
function buildFile(t) {
  const v = el('section', 'view content-view'), bar = el('div', 'ubar'), body = el('div', 'fbody content-body');
  const identity = el('div', 'content-identity'), name = el('b', '', t.title || base(t.path)), path = el('span', 'fpath', t.path || 'Vault note'); path.title = t.path || '';
  identity.append(name, path);
  const ob = el('button', 'btn sm', 'Open'), rb = el('button', 'btn sm', 'Reload'), back = el('button', 'btn sm', 'Close viewer'), controls = el('div', 'content-controls');
  bar.append(identity, controls, ob, rb, back); v.append(bar, body); body.tabIndex = 0; body.setAttribute('aria-label', 'Full item content');
  back.onclick = () => closeTab(t.id);
  ob.onclick = async () => { let r = t.iid ? await call('vault:open', t.pid, t.iid) : await call('panel:file:open', t.sid, t.path); if (!t.iid && r !== true) r = await call('art:open', t.sid, t.path); if (r !== true) toastMsg(r?.error || (typeof r === 'string' ? r : 'Unable to open this file. It may have been moved or deleted.')); };
  let version = 0;
  const load = async () => {
    const current = ++version; controls.replaceChildren(); body.classList.remove('image-stage'); body.replaceChildren(el('p', 'dim pad', 'Loading full content…')); ob.disabled = true;
    let r = t.iid ? await call('vault:read', t.pid, t.iid) : await call('panel:file:content', t.sid, t.path);
    if (!t.iid && (!r || r.error)) r = await call('art:read', t.sid, t.path);
    if (current !== version) return;
    if (!r || r.error) { const msg = el('div', 'content-message'); msg.setAttribute('role', 'status'); msg.append(el('h2', '', 'File unavailable'), el('p', '', r?.error || 'This file could not be read. It may have been moved or deleted.'), el('p', '', 'Restore the file, then choose Reload.')); body.replaceChildren(msg); return; }
    ob.hidden = !!t.iid && !r.path; ob.disabled = false;
    if (r.kind === 'text') {
      const pre = el('pre', 'code content-text');
      // Large files stay complete without making syntax highlighting block the UI.
      if (r.text.length < 200000) hlInto(pre, r.text, r.ext || extOf(t.path), Infinity); else pre.textContent = r.text;
      body.replaceChildren(pre);
      const wrap = el('button', 'btn sm', 'Wrap lines'); wrap.setAttribute('aria-pressed', 'false'); wrap.onclick = () => { const on = pre.classList.toggle('wrapped'); wrap.setAttribute('aria-pressed', String(on)); }; controls.append(wrap);
    } else if (r.kind === 'image' && r.b64) {
      body.classList.add('image-stage'); const img = el('img', 'content-image'); img.alt = t.title || r.name || base(t.path); img.draggable = false;
      const minus = el('button', 'btn sm', '−'), plus = el('button', 'btn sm', '+'), fit = el('button', 'btn sm', 'Fit'), actual = el('button', 'btn sm', '100%'), label = el('span', 'content-zoom');
      minus.setAttribute('aria-label', 'Zoom out'); plus.setAttribute('aria-label', 'Zoom in'); label.setAttribute('aria-live', 'polite');
      controls.append(minus, label, plus, fit, actual); let scale = 1;
      const zoom = (z) => { scale = Math.max(.05, Math.min(8, z)); img.style.width = Math.round(img.naturalWidth * scale) + 'px'; img.style.height = Math.round(img.naturalHeight * scale) + 'px'; label.textContent = Math.round(scale * 100) + '%'; };
      const fitImage = () => zoom(Math.min(1, (body.clientWidth - 48) / img.naturalWidth, (body.clientHeight - 48) / img.naturalHeight));
      minus.onclick = () => zoom(scale / 1.25); plus.onclick = () => zoom(scale * 1.25); fit.onclick = fitImage; actual.onclick = () => zoom(1);
      img.onclick = () => scale === 1 ? fitImage() : zoom(1); img.onload = fitImage; img.onerror = () => body.replaceChildren(el('p', 'pad', 'This image could not be decoded. Use Open to view it in another app.'));
      body.onwheel = e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(scale * Math.exp(-e.deltaY * .002)); } };
      img.src = 'data:' + (MIME[r.ext] || 'image/' + r.ext) + ';base64,' + r.b64; body.replaceChildren(img);
    } else { body.replaceChildren(el('div', 'content-message', r.reason || 'Preview is unavailable for this file type. Use Open to view the full file in its default app.')); }
  };
  rb.onclick = load; load(); return v;
}

// ---------- syntax highlighting (tokens from highlight.js; text only, never innerHTML) ----------
function hlInto(pre, text, ext, maxLines = 5000) {
  const lines = String(text).split('\n'), cut = lines.length > maxLines, src = cut ? lines.slice(0, maxLines).join('\n') : text;
  // highlight.js skips input >20k chars, so feed it line-aligned chunks (ponytail: a block comment spanning a chunk edge loses color)
  for (let i = 0; i < src.length;) {
    let j = Math.min(src.length, i + 15000); if (j < src.length) { const nl = src.lastIndexOf('\n', j); if (nl > i) j = nl + 1; }
    for (const { c, s } of window.hl.highlight(src.slice(i, j), ext)) pre.append(c ? el('span', c, s) : document.createTextNode(s));
    i = j;
  }
  if (cut) pre.append(document.createTextNode(`\n… ${lines.length - maxLines} more lines not shown`));
}

// ---------- usage tab (same IPC as src/screens/Usage.jsx: usage:scan, usage:quota) ----------
const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ftok = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
const UCOL = { claude: '#D97757', codex: '#6FC79A', antigravity: '#8FB0DA' };
const ukey = (k) => (/antigravity/i.test(k) ? 'antigravity' : /codex/i.test(k) ? 'codex' : /claude/i.test(k) ? 'claude' : 'x');
const ucol = (k) => UCOL[ukey(k)] || '#85858b';
const dayLab = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const leftStr = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const UINFO = 'API-price estimate from retained local transcripts, not a subscription bill. Account-only tokens have no cost records; the lifetime line prices them at your average local Codex rate. Unknown prices and missing costs are excluded; chat CLI-reported cost can use a different calculation.';
function usageCapacity(box, snap) {
  box.replaceChildren();
  for (const [p, name] of [['codex', 'Codex'], ['claude', 'Claude'], ['antigravity', 'Antigravity']]) {
    const s = snap?.[p], w = s?.windows?.find((x) => x.minutes === 300), r = el('div', 'r');
    r.append(el('span', '', name));
    if (!w) { r.classList.add('na'); r.append(el('small', '', '5h not reported')); }
    else if (s?.estimated || w.budget || !Number.isFinite(w.remaining)) { r.classList.add('na'); r.append(el('small', '', `${ftok(w.tokens || 0)} local tokens in 5h · quota unavailable`)); }
    else {
      const left = Math.max(0, Math.round(100 - w.used)), bar = el('div', 'ucb'), i = el('i'); i.style.width = left + '%'; bar.append(i);
      r.append(bar, el('b', '', `${w.stale || s?.cached ? 'last reported ' : ''}${left}% left${w.tokens != null ? ` (${ftok(w.tokens)} tok)` : ''}`), el('small', '', w.reset ? (w.reset - Date.now() > 0 ? `resets in ${leftStr(w.reset - Date.now())}` : 'reset due') : 'window reset'));
    }
    box.append(r);
  }
}
function niceStep(max) { const raw = Math.max(Number.MIN_VALUE, max / 4), p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw); }
function usageSeries(all, days, tools, mode) {
  const day = (d) => Object.fromEntries(tools.map((k) => [k, (days[d] || {})[k] || 0]));
  if (mode === 'daily') return all.map((d, i) => ({ i, d, v: day(d) }));
  if (mode === 'cumulative') { const run = Object.fromEntries(tools.map((k) => [k, 0])); return all.map((d, i) => { const v = day(d); tools.forEach((k) => (run[k] += v[k])); return { i, d, v: { ...run } }; }); }
  const out = []; // weeks, Monday start
  all.forEach((d, i) => { let p = out.at(-1); if (!p || new Date(d).getUTCDay() === 1) out.push((p = { i, d, v: Object.fromEntries(tools.map((k) => [k, 0])) })); const v = day(d); tools.forEach((k) => (p.v[k] += v[k])); });
  return out;
}
function usageChart(box, s, tools) {
  const days = s.chartDays || s.days || {}, st = { mode: 'daily', span: 'all' }, NS = 'http://www.w3.org/2000/svg';
  const draw = () => {
    box.replaceChildren();
    const now = new Date(), start = new Date(now.getFullYear(), st.span === 'year' ? 0 : now.getMonth(), st.span === 'year' || st.span === 'month' ? 1 : now.getDate());
    if (st.span === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    const dk = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    const keys = Object.keys(days).filter((d) => st.span === 'all' || (d >= dk(start) && d <= dk(now))).sort();
    const total = keys.reduce((n, d) => n + tools.reduce((v, k) => v + (days[d]?.[k] || 0), 0), 0);
    const head = el('div', 'uch'), sel = el('select'), seg = el('div', 'seg2'); sel.setAttribute('aria-label', 'Time span');
    for (const [v, n] of [['week', 'This week'], ['month', 'This month'], ['year', 'This year'], ['all', 'All time']]) { const o = el('option', '', n); o.value = v; sel.append(o); } sel.value = st.span;
    sel.onchange = () => { st.span = sel.value; draw(); };
    for (const m of ['daily', 'weekly', 'cumulative']) { const b = el('button', st.mode === m ? 'on' : '', m[0].toUpperCase() + m.slice(1)); b.onclick = () => { st.mode = m; draw(); }; seg.append(b); }
    head.append(el('h3', '', `Estimated ${st.mode} API cost`), el('span', 'tot', `${usd(total)} in selected period`), sel, seg); box.append(head);
    if (!keys.length) { box.append(el('p', 'dim pad', 'No usage in this time span.')); return; }
    const all = []; for (let t = Date.parse(keys[0]); t <= Date.parse(keys.at(-1)); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
    const pts = usageSeries(all, days, tools, st.mode), peak = Math.max(1, ...pts.map((p) => Math.max(0, ...Object.values(p.v)))), step = niceStep(peak), max = step * 4;
    const W = 900, H = 280, L = 70, R = 10, T = 8, B = 28, pw = W - L - R, ph = H - T - B, x = (i) => L + (all.length < 2 ? pw / 2 : i / (all.length - 1) * pw), y = (v) => T + ph - v / max * ph;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'ch'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `${st.mode} estimated cost by provider`);
    const add = (tag, a, txt) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.append(e); return e; };
    for (let t = 0; t <= 4; t++) { add('line', { x1: L, x2: W - R, y1: y(step * t), y2: y(step * t), stroke: '#2A2A2E' }); add('text', { x: L - 8, y: y(step * t) + 4, 'text-anchor': 'end' }, t ? usd(step * t) : '0'); }
    for (const k of tools) {
      const c = ucol(k);
      if (pts.length === 1) add('circle', { cx: x(pts[0].i), cy: y(pts[0].v[k]), r: 3, fill: c });
      else add('path', { d: pts.map((p, j) => `${j ? 'L' : 'M'}${x(p.i)},${y(p.v[k])}`).join(''), fill: 'none', stroke: c, 'stroke-width': 1.6, 'stroke-linejoin': 'round', class: 'line' });
    }
    [0, Math.floor(pts.length / 2), pts.length - 1].filter((k, j, a) => a.indexOf(k) === j).forEach((k) => add('text', { x: x(pts[k].i), y: H - 8, 'text-anchor': k === 0 ? 'start' : k === pts.length - 1 && pts.length > 1 ? 'end' : 'middle' }, dayLab(pts[k].d).toUpperCase()));
    const guide = add('line', { y1: T, y2: T + ph, stroke: '#8A8A93', visibility: 'hidden' }), dots = tools.map((k) => add('circle', { r: 4, fill: ucol(k), stroke: '#1A1A1E', 'stroke-width': 2, visibility: 'hidden' }));
    const tip = el('div', 'utip'); tip.hidden = true;
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(), di = ((e.clientX - r.left) * W / r.width - L) / pw * (all.length - 1) || 0, p = pts.reduce((b, q) => (Math.abs(q.i - di) < Math.abs(b.i - di) ? q : b), pts[0]);
      guide.setAttribute('x1', x(p.i)); guide.setAttribute('x2', x(p.i)); guide.setAttribute('visibility', 'visible'); tools.forEach((k, j) => { dots[j].setAttribute('cx', x(p.i)); dots[j].setAttribute('cy', y(p.v[k])); dots[j].setAttribute('visibility', 'visible'); });
      tip.replaceChildren(el('div', 'mute', st.mode === 'weekly' ? `Week of ${dayLab(p.d)}` : st.mode === 'cumulative' ? `Total through ${dayLab(p.d)}` : dayLab(p.d)));
      for (const k of tools) { const d = el('div'), dot = el('span', 'd'); dot.style.background = ucol(k); d.append(dot, `${k} `, el('b', '', usd(p.v[k]))); tip.append(d); }
      tip.hidden = false; const left = x(p.i) * r.width / W + 12; tip.style.left = (left + tip.offsetWidth > r.width ? left - tip.offsetWidth - 24 : left) + 'px';
    });
    svg.addEventListener('mouseleave', () => { tip.hidden = true; guide.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); });
    box.append(svg, tip);
    const leg = el('div', 'uleg'); for (const k of tools) { const sp = el('span'), d = el('span', 'd'); d.style.background = ucol(k); sp.append(d, k); leg.append(sp); } box.append(leg);
  };
  draw();
}
function buildUsage() {
  const v = el('section', 'view'), body = el('div', 'ubody'), cap = el('div', 'ucap'), main = el('div'); v.append(body); v.id = 'usageview';
  const head = el('header', 'uhead'), tt = el('div'), rb = el('button', 'btn sm', 'Refresh history'); tt.append(el('h2', '', 'Usage'), el('p', '', 'Activity, capacity and API cost estimates.')); head.append(tt, rb); body.append(head, cap, main);
  const quotaNow = async () => { const q = await call('usage:quota'); if (v.isConnected) usageCapacity(cap, q); };
  const load = async (fresh) => {
    main.replaceChildren(el('p', 'dim pad', 'Loading usage history…'));
    const s = await call('usage:scan', fresh === true);
    if (!s?.total) { main.replaceChildren(el('p', 'dim pad', 'Usage history could not be loaded.')); return; }
    main.replaceChildren(); const t = s.total, tm = s.tools || {}, tools = Object.keys(tm).sort((a, b) => (tm[b]?.cost || 0) - (tm[a]?.cost || 0)), life = t.lifetimeCostEstimate ?? t.cost;
    const top = el('div', 'utop'), left = el('div'), chart = el('div', 'uchart'); top.append(left, chart); main.append(top);
    const info = el('p', 'usub', `${t.sessions} local sessions · API estimate`); info.title = UINFO;
    left.append(el('p', 'ulab', 'Lifetime API estimate'), el('p', 'ubig', usd(life)), info);
    for (const k of tools) {
      const o = tm[k], cost = o.lifetimeCostEstimate ?? o.cost, r = el('div', 'utool'), r1 = el('div', 'r1'), sh = el('div', 'share'), i = el('i');
      i.style.width = Math.min(100, cost / (life || 1) * 100) + '%'; i.style.background = ucol(k); sh.append(i);
      r1.append(logo(ukey(k) === 'x' ? 'claude' : ukey(k)), el('span', '', k), el('small', '', `${o.sessions} sessions`), el('span', 'c', usd(cost)));
      r.append(r1, sh, el('small', '', `${ftok(o.tokens || 0)} tokens`)); left.append(r);
    }
    if (t.accountCostEstimate > 0) left.append(el('p', 'usub', `Lifetime incl. account-only tokens ≈ ${usd(t.lifetimeCostEstimate)} (+${usd(t.accountCostEstimate)} estimated from tokens only your Codex account reports, priced at your average local Codex rate).`));
    if (t.unpriced?.length) left.append(el('p', 'usub', `${t.unpriced.length} unpriced model${t.unpriced.length === 1 ? '' : 's'}: tokens are included; their estimated cost is unavailable.`));
    usageChart(chart, s, tools);
    main.append(el('p', 'ufoot', UINFO), el('p', 'ufoot', 'All retained local CLI history, including archives and sessions outside Relay. Imported history stays saved locally.'));
  };
  rb.onclick = () => load(true); quotaNow(); load();
  const iv = setInterval(() => (v.isConnected ? quotaNow() : clearInterval(iv)), 10000); bridge.on('usage:quota-update', quotaNow);
  return v;
}
$('#usagerow').onclick = () => openTab({ id: 'usage', kind: 'usage' });
$('#settingsrow').onclick = () => openSettings();

// ---------- vault tab: Obsidian-style graph on the dotted canvas (project node -> bubbles -> item dots; light force layout; layout in store.vault, content in vault.json) ----------
const openVault = (pid) => openTab({ id: 'vault:' + pid, kind: 'vault', pid });
const openVaultItem = (pid, it) => openTab({ id: 'vf:' + pid + ':' + it.id, kind: 'file', pid, iid: it.id, path: it.path || '', title: it.name });
const thumbs = new Map(); // item id -> data URL (images stay in the vault, so ids are stable)
const thumbImg = (it, pid) => { const im = el('img', 'vthumb'); im.alt = ''; im.draggable = false; const set = (u) => u && (im.src = u); if (thumbs.has(it.id)) set(thumbs.get(it.id)); else call('vault:thumb', pid, it.id).then((u) => { thumbs.set(it.id, u); set(u); }); return im; };
const itemIcon = (it) => { const d = el('span', 'vico'); d.append(ic(it.kind === 'folder' ? 'folder' : it.kind === 'note' ? 'chat' : 'file')); return d; };
const vaultRefresh = new Map(); // projectId -> re-render of that project's open vault tab
bridge.on('vault:changed', (d) => { vaultRefresh.get(d?.projectId)?.(); relayEmit('vault-changed', d || {}); });
const EXT_TINT = { code: '#B4A0E0', data: '#E0A070', doc: '#8FB0DA' }, EXT_GROUP = { js: 'code', jsx: 'code', ts: 'code', tsx: 'code', py: 'code', go: 'code', rs: 'code', json: 'data', css: 'data', html: 'data', yml: 'data', yaml: 'data', csv: 'data', md: 'doc', txt: 'doc', pdf: 'doc', doc: 'doc', docx: 'doc' };
const extTint = (n) => EXT_TINT[EXT_GROUP[(String(n).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase()]] || '#9A9AA4'; // file icon tint by extension
function buildVault(t) {
  const pid = t.pid, v = el('section', 'view vaultview'); v.dataset.pid = pid;
  const vs = ((store.vault ||= {})[pid] ||= { pos: {} }), pos = vs.pos, view = (vs.view ||= { x: 0, y: 0, z: 1, auto: true });
  const c = el('div', 'vcv'), w = el('div', 'vworld'), svg = svgEl('svg', { class: 'vlinks', 'aria-hidden': 'true' }), rail = el('div', 'vrail'), zl = el('div', 'vzoom', '100%'), empty = el('p', 'vempty', 'Drop files or right-click to add a bubble');
  rail.setAttribute('role', 'toolbar'); rail.setAttribute('aria-label', 'Vault canvas controls'); w.append(svg); c.append(w, empty, rail); v.append(c);
  // plain-language guide: what the vault is and how to fill it (collapsible, remembered)
  const gh = () => store.vaultGuideHidden !== false, guide = el('div', 'vguide'), gx = el('button', 'vg-x', gh() ? 'What is this?' : 'Hide');
  const gb = el('div', 'vg-b');
  gb.append(el('b', '', 'Vault: what agents in this project remember'),
    el('p', '', 'Everything here is summarised into every agent prompt in this project, so they know your files, images and notes without you re-explaining.'),
    el('p', '', 'Bubbles are topics (Brand, Research...). Drop files on a bubble, click a bubble to write notes, or use "Save to vault" on any artifact. Agents can save here too.'));
  const lg = el('div', 'vg-l'); for (const [k, t2] of [['bubble', 'Bubble (topic)'], ['folder', 'Folder'], ['file', 'File'], ['note', 'Note']]) { const i = el('span', 'vg-i ' + k); i.append(ic(k === 'bubble' ? 'bubbles' : k)); lg.append(i, el('span', '', t2)); }
  gb.append(lg); gb.hidden = !!gh();
  gx.onclick = () => { store.vaultGuideHidden = !gh(); gb.hidden = gh(); gx.textContent = gh() ? 'What is this?' : 'Hide'; save(); };
  guide.append(gb, gx); c.append(guide);
  let data = { bubbles: [] }, open = null, hintB = null, hintN = null;
  const gn = new Map(), edges = new Map(), sim = { alpha: 0, raf: 0 }; // gn: node id -> {x,y,vx,vy,r,m,pinned,...}; edges: "a|b" -> {a,b,len,line}
  const bub = (id) => data.bubbles.find((b) => b.id === id);
  const ap = () => { xform(c, w, view); zl.textContent = Math.round(view.z * 100) + '%'; };
  // ----- physics: pairwise repel + springs along edges + faint gravity; cools down and stops by itself
  function step() {
    const ns = [...gn.values()], a = sim.alpha;
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const p = ns[i], q = ns[j]; let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.1; if (d > 500) continue; d = Math.max(d, 18);
      const f = 6 * p.m * q.m / d / d * a; dx /= d; dy /= d; p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f;
    }
    for (const e of edges.values()) { const p = gn.get(e.a), q = gn.get(e.b); if (!p || !q) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.1, f = (d - e.len) * 0.06 * a, fx = dx / d * f, fy = dy / d * f; p.vx += fx; p.vy += fy; q.vx -= fx; q.vy -= fy; }
    for (const n of ns) { n.vx -= n.x * 0.0025 * a; n.vy -= n.y * 0.0025 * a; if (n.pinned || n.drag) { n.vx = n.vy = 0; continue; } n.vx *= 0.78; n.vy *= 0.78; n.x += Math.max(-24, Math.min(24, n.vx)); n.y += Math.max(-24, Math.min(24, n.vy)); }
    sim.alpha *= 0.975;
  }
  function paint() {
    for (const n of gn.values()) n.root.style.transform = `translate(${n.x}px,${n.y}px)`;
    for (const e of edges.values()) { const p = gn.get(e.a), q = gn.get(e.b); if (p && q) { e.line.setAttribute('x1', p.x); e.line.setAttribute('y1', p.y); e.line.setAttribute('x2', q.x); e.line.setAttribute('y2', q.y); } }
  }
  const persist = () => { for (const [id, n] of gn) pos[id] = { x: Math.round(n.x), y: Math.round(n.y), p: n.pinned ? 1 : 0 }; saveSoon(); };
  function tick() { sim.raf = 0; step(); paint(); if (sim.alpha > 0.02) sim.raf = requestAnimationFrame(tick); else { sim.alpha = 0; persist(); } }
  const heat = (a = 0.5) => { sim.alpha = Math.max(sim.alpha, a); if (!sim.raf) sim.raf = requestAnimationFrame(tick); };
  v.settle = () => { cancelAnimationFrame(sim.raf); sim.raf = 0; while (sim.alpha > 0.02) step(); sim.alpha = 0; paint(); persist(); }; // synchronous, for tests / arrange
  // ----- hover: node + neighbours stay lit, the rest dims
  function light(id) {
    w.classList.toggle('dim', !!id); const nb = new Set();
    for (const e of edges.values()) { const on = !!id && (e.a === id || e.b === id); e.line.classList.toggle('on', on); if (on) nb.add(e.a === id ? e.b : e.a); }
    for (const n of gn.values()) { n.root.classList.toggle('hl', n.id === id); n.root.classList.toggle('nb', nb.has(n.id)); }
  }
  // ----- nodes + edges (diffed: created once, then only synced)
  function mkNode(id, kind, bid, it) {
    const root = el('div', 'gn ' + kind), dot = el('div', 'dot'), lab = el('span', 'lab'), img = it?.kind === 'image', r = kind === 'proj' ? 22 : kind === 'bubble' ? 17 : img ? 11 : 10;
    root.dataset.id = id; root.dataset.kind = kind; root.dataset.bid = bid || ''; if (it) { root.classList.add(it.kind); dot.title = it.kind === 'note' ? it.text : it.path || it.name; }
    Object.assign(dot.style, { width: 2 * r + 'px', height: 2 * r + 'px', left: -r + 'px', top: -r + 'px' }); lab.style.top = r + 4 + 'px'; if (img) dot.append(thumbImg(it, pid)); else if (kind === 'proj') dot.append(el('b', 'pinit', (proj(pid)?.name || '?').trim()[0].toUpperCase())); else { dot.append(ic(kind === 'bubble' ? 'bubbles' : it.kind === 'folder' ? 'folder' : it.kind === 'note' ? 'note' : 'file')); if (it?.kind === 'file') dot.style.color = extTint(it.name); }
    root.append(dot, lab); const n = { id, kind, bid, root, dot, lab, r, m: kind === 'proj' ? 30 : kind === 'bubble' ? 22 : 10, x: 0, y: 0, vx: 0, vy: 0 };
    root.addEventListener('pointerdown', () => (root.style.zIndex = ++z)); dot.addEventListener('mouseenter', () => light(id)); dot.addEventListener('mouseleave', () => light(null));
    let s0 = { x: 0, y: 0 }, moved = false;
    dragBy(dot, { ok: (e) => !e.button, z: () => view.z, down: () => { s0 = { x: n.x, y: n.y }; moved = false; }, start: () => { moved = true; n.drag = true; }, move: (dx, dy) => { n.x = s0.x + dx; n.y = s0.y + dy; paint(); heat(0.3); }, end: () => { n.drag = false; if (moved) { n.pinned = true; persist(); } } });
    dot.addEventListener('click', () => { if (!moved && kind === 'bubble') openPanel(id); else if (!moved && it) openVaultItem(pid, it); });
    if (it) { dot.tabIndex = 0; dot.setAttribute('role', 'button'); dot.setAttribute('aria-label', 'Open ' + it.name); dot.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVaultItem(pid, it); } }; }
    gn.set(id, n); w.append(root); return n;
  }
  function spawn(n, parent, hint) { // saved spot, else the hint (user chose it: pinned), else just outside the parent
    const s = pos[n.id]; if (s) { n.x = s.x; n.y = s.y; n.pinned = !!s.p; return false; }
    if (hint) { n.x = hint.x; n.y = hint.y; n.pinned = true; return true; }
    const k = [...gn.values()].filter((o) => o.kind === n.kind).length, ang = n.kind === 'bubble' ? k * 2.4 : Math.random() * 6.28, rad = n.kind === 'bubble' ? 150 : 50;
    n.x = (parent?.x || 0) + Math.cos(ang) * rad; n.y = (parent?.y || 0) + Math.sin(ang) * rad; return true;
  }
  function sync() {
    let fresh = false, p = gn.get('proj'); if (!p) { p = mkNode('proj', 'proj'); fresh = spawn(p, null, null) || fresh; if (!pos.proj) { p.x = 0; p.y = 0; } }
    p.lab.textContent = proj(pid)?.name || 'Project'; const want = new Set(['proj']), ek = new Set();
    for (const b of data.bubbles) {
      want.add(b.id); let n = gn.get(b.id); if (!n) { n = mkNode(b.id, 'bubble', b.id); fresh = spawn(n, p, hintB) || fresh; if (hintB) hintB = null; }
      n.lab.textContent = b.name; ek.add('proj|' + b.id);
      if (!edges.has('proj|' + b.id)) edges.set('proj|' + b.id, { a: 'proj', b: b.id, len: 170, line: svg.appendChild(svgEl('line', {})) });
      for (const it of b.items) {
        want.add(it.id); let m = gn.get(it.id); if (!m) { m = mkNode(it.id, 'item', b.id, it); const h = hintN && hintN.bid === b.id && it.kind === 'note' ? hintN : null; if (h) hintN = null; fresh = spawn(m, n, h) || fresh; }
        m.lab.textContent = it.name; ek.add(b.id + '|' + it.id);
        if (!edges.has(b.id + '|' + it.id)) edges.set(b.id + '|' + it.id, { a: b.id, b: it.id, len: 84, line: svg.appendChild(svgEl('line', {})) });
      }
    }
    for (const [id, n] of [...gn]) if (!want.has(id)) { n.root.remove(); gn.delete(id); delete pos[id]; }
    for (const [k, e] of [...edges]) if (!ek.has(k)) { e.line.remove(); edges.delete(k); }
    for (const n of gn.values()) n.root.classList.toggle('sel', n.id === open);
    empty.hidden = !!data.bubbles.length; paint(); if (fresh) heat(0.5);
  }
  // ----- side panel: notes + items of the open bubble
  const panel = el('aside', 'vpanel'), ph = el('div', 'ph'), pname = el('span', 'tt vname'), pcnt = el('small', 'vcount'), ta = el('textarea', 'vnotes'), list = el('div', 'vitems'), addr = el('div', 'vadd'), ni = el('input'), nb = el('button', 'btn sm', 'Add note');
  panel.hidden = true; ni.placeholder = 'Quick note'; ni.setAttribute('aria-label', 'Quick note'); ta.setAttribute('aria-label', 'Notes'); ta.placeholder = 'Notes the agents should remember…'; addr.append(ni, nb);
  const pmore = icb('ico sm', 'more', 'Bubble actions', (e) => { e.stopPropagation(); menu(e, [['Rename', () => rename()], ['Delete bubble…', () => confirmDel()]]); }), pclose = icb('ico sm', 'x', 'Close panel', () => openPanel(null));
  ph.append(pname, el('span', 'sp'), pcnt, pmore, pclose); panel.append(ph, ta, addr, list); c.append(panel);
  let tm = 0, editing = false; ta.oninput = () => { clearTimeout(tm); const id = open; tm = setTimeout(() => call('vault:notes:set', pid, id, ta.value), 500); };
  ta.onblur = () => { clearTimeout(tm); if (open && bub(open) && ta.value !== (bub(open).notes || '')) call('vault:notes:set', pid, open, ta.value); };
  const addNote = async () => { if (open && ni.value.trim()) { const t2 = ni.value; ni.value = ''; await call('vault:note:add', pid, open, t2); } }; nb.onclick = addNote; ni.onkeydown = (e) => e.key === 'Enter' && addNote();
  function openPanel(id) { open = id && bub(id) ? id : null; if (!open) ta.blur(); syncPanel(); for (const n of gn.values()) n.root.classList.toggle('sel', n.id === open); }
  function syncPanel() {
    const b = bub(open); if (open && !b) open = null; panel.hidden = !open; if (!b) return; panel.querySelector('.confirm')?.remove();
    if (!editing) pname.textContent = b.name; pcnt.textContent = `${b.items.length} item${b.items.length === 1 ? '' : 's'}`; ta.setAttribute('aria-label', 'Notes for ' + b.name);
    if (document.activeElement !== ta && ta.value !== (b.notes || '')) ta.value = b.notes || '';
    list.replaceChildren(); if (!b.items.length) list.append(el('p', 'vhint', 'Nothing here yet. Drop files, folders or images, or add a note.'));
    for (const it of b.items) { const r = el('div', 'vitem'), info = el('div', 'vinfo'), opener = el('button', 'vitem-open'); info.append(el('b', '', it.name), el('small', '', it.kind === 'note' ? 'Read note' : it.kind === 'image' ? 'View image' : 'View file')); r.dataset.id = it.id; opener.title = it.name + (it.path ? '\n' + it.path : ''); opener.setAttribute('aria-label', 'Open ' + it.name); opener.append(it.kind === 'image' ? thumbImg(it, pid) : itemIcon(it), info); opener.onclick = () => openVaultItem(pid, it); r.append(opener, icb('ico sm', 'x', 'Remove ' + it.name, () => call('vault:remove', pid, open, it.id))); list.append(r); }
  }
  function rename() { // resolve the live name element at action time: a re-sync may have replaced it since the menu opened
    const b = bub(open); if (!b || editing) return; editing = true; const i = el('input', 'ren'); i.value = b.name; i.setAttribute('aria-label', 'Bubble name'); pname.replaceWith(i); i.focus(); i.select(); let done = false, bid = b.id;
    const end = (ok) => { if (done) return; done = true; editing = false; const val = i.value.trim(); i.replaceWith(pname); if (ok && val && val !== bub(bid)?.name) { pname.textContent = val; call('vault:bubble:rename', pid, bid, val); } else pname.textContent = bub(bid)?.name ?? ''; };
    i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true);
  }
  function confirmDel() {
    const b = bub(open); if (!b) return; panel.querySelector('.confirm')?.remove(); const bid = b.id;
    const cf = el('div', 'confirm over'), y = el('button', 'btn sm danger', 'Delete bubble'), no = el('button', 'btn sm', 'Cancel'), acts = el('div', 'acts'); cf.setAttribute('role', 'alertdialog'); cf.setAttribute('aria-label', 'Delete bubble'); acts.append(no, y);
    cf.append(el('span', '', `Delete the bubble "${b.name}" and its ${b.items.length} item${b.items.length === 1 ? '' : 's'} from the Vault? Copies stored in Relay are removed for good; the original folders and files on disk are not touched.`), acts);
    y.onclick = () => call('vault:bubble:delete', pid, bid); no.onclick = () => cf.remove(); panel.append(cf); no.focus();
  }
  async function render() {
    data = (await call('vault:get', pid)) || data; sync(); syncPanel();
  }
  const rects = () => [...gn.values()].map((n) => ({ x: n.x - n.r - 24, y: n.y - n.r - 8, w: 2 * n.r + 48, h: 2 * n.r + 36 }));
  const fitSmooth = () => smooth(() => { fitView(c, view, rects()); ap(); saveSoon(); }, c);
  async function newBubble(p) { hintB = p; const b = await call('vault:bubble:create', pid, 'New bubble'); if (!b) { hintB = null; return; } await render(); hintB = null; openPanel(b.id); rename(); }
  function askNote(p, bid) { // small input at the click point; Enter adds the note there
    const i = el('input', 'vnewnote'); i.placeholder = 'Note…'; i.setAttribute('aria-label', 'New note'); i.style.left = p.x + 'px'; i.style.top = p.y + 'px'; w.append(i); i.focus(); let done = false;
    const end = async (ok) => { if (done) return; done = true; const txt = i.value.trim(); i.remove(); if (ok && txt && bub(bid)) { hintN = { bid, x: p.x, y: p.y }; await call('vault:note:add', pid, bid, txt); hintN = null; } };
    i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); i.onpointerdown = (e) => e.stopPropagation();
  }
  async function newNote(e, p) {
    if (!data.bubbles.length) { hintB = p; const b = await call('vault:bubble:create', pid, 'Notes'); if (!b) { hintB = null; return; } await render(); hintB = null; return askNote(p, b.id); }
    const d = (b) => { const n = gn.get(b.id); return n ? Math.hypot(n.x - p.x, n.y - p.y) : 1e9; }, list2 = [...data.bubbles].sort((a, b) => d(a) - d(b)).slice(0, 8);
    if (list2.length === 1) return askNote(p, list2[0].id);
    menu(e, [['Add note to…', null], ...list2.map((b) => [b.name, () => askNote(p, b.id)])]);
  }
  function arrange() { // project in the middle, bubbles on a ring, each bubble's items on a small ring around it; pins cleared
    const bs = data.bubbles, R = 130 + bs.length * 22; for (const k of Object.keys(pos)) delete pos[k]; const p = gn.get('proj'); Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, pinned: false });
    bs.forEach((b, i) => { const n = gn.get(b.id), a = i * 2 * Math.PI / bs.length; if (!n) return; Object.assign(n, { x: Math.cos(a) * R, y: Math.sin(a) * R, vx: 0, vy: 0, pinned: false });
      b.items.forEach((it, j) => { const m = gn.get(it.id); if (m) Object.assign(m, { x: n.x + Math.cos(a + j * 2.4) * (50 + j * 3), y: n.y + Math.sin(a + j * 2.4) * (50 + j * 3), vx: 0, vy: 0, pinned: false }); }); });
    sim.alpha = 1; v.settle(); fitSmooth();
  }
  const center = () => { const r = c.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2, c, view); };
  const zoomBy = (f) => smooth(() => { zoomView(c, view, f); ap(); saveSoon(); }, c);
  for (const [k, icn, tip, fn] of [['new', 'plus', 'New bubble', () => newBubble(center())], ['in', 'zin', 'Zoom in', () => zoomBy(1.25)], ['out', 'zout', 'Zoom out', () => zoomBy(0.8)], ['fit', 'fit', 'Fit to content', fitSmooth], ['arrange', 'grid', 'Auto-arrange', arrange]]) { const b = icb('', icn, tip, fn); b.dataset.act = k; b.dataset.tip = tip; b.title = tip; rail.append(b); }
  rail.append(zl);
  // pan (drag empty space), wheel pans, ctrl+wheel zooms: same gestures as the chat canvas
  c.addEventListener('pointerdown', (e) => {
    c.classList.remove('anim'); if (e.button !== 0 || (e.target !== c && e.target !== w)) return;
    const x0 = e.clientX - view.x, y0 = e.clientY - view.y; c.classList.add('pan');
    const mv = (ev) => { view.x = ev.clientX - x0; view.y = ev.clientY - y0; ap(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); c.classList.remove('pan'); save(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
  c.addEventListener('wheel', (e) => {
    c.classList.remove('anim'); if (e.target.closest('.vrail')) return;
    if (e.ctrlKey) { e.preventDefault(); zoomView(c, view, Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); ap(); return saveSoon(); }
    if (e.target.closest('textarea,.vitems')) return; e.preventDefault(); view.x -= e.deltaX; view.y -= e.deltaY; ap(); saveSoon();
  }, { passive: false });
  c.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.vrail,.vpanel')) return; e.preventDefault(); const nd = e.target.closest('.gn'), p = toWorld(e.clientX, e.clientY, c, view), n = nd && gn.get(nd.dataset.id);
    if (n?.kind === 'bubble') return menu(e, [['Rename', () => { openPanel(n.id); rename(); }], ['Delete bubble…', () => { openPanel(n.id); confirmDel(); }]]);
    if (n?.kind === 'item') return menu(e, [['Remove from bubble', () => { const m = gn.get(n.id); if (m) call('vault:remove', pid, m.bid, m.id); }]]);
    menu(e, [['New bubble here', () => newBubble(p)], ['New note here', () => newNote(e, p)], ['Auto-arrange', arrange]]);
  });
  // OS drops: onto a bubble (or its item cluster) -> that bubble; onto empty canvas -> a new "Dropped items" bubble at the drop point
  const isFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const target = (e) => {
    const h = e.target.closest?.('.gn'), hn = h && gn.get(h.dataset.id); if (hn && hn.kind !== 'proj') return hn.bid || hn.id; const p = toWorld(e.clientX, e.clientY, c, view); let best = null, bd = 1e9;
    for (const b of data.bubbles) { const ns = [b.id, ...b.items.map((i) => i.id)].map((k) => gn.get(k)).filter(Boolean), pad = 40; if (ns.length && p.x >= Math.min(...ns.map((q) => q.x)) - pad && p.x <= Math.max(...ns.map((q) => q.x)) + pad && p.y >= Math.min(...ns.map((q) => q.y)) - pad && p.y <= Math.max(...ns.map((q) => q.y)) + pad) { const d = Math.hypot(ns[0].x - p.x, ns[0].y - p.y); if (d < bd) { bd = d; best = b.id; } } }
    return best;
  };
  const mark = (bid) => { for (const n of gn.values()) n.root.classList.toggle('over', n.id === bid); };
  let dn = 0; v.addEventListener('dragenter', (e) => { if (isFiles(e)) { e.preventDefault(); dn++; v.classList.add('dropf'); } });
  v.addEventListener('dragover', (e) => { if (isFiles(e)) { e.preventDefault(); mark(target(e)); } });
  v.addEventListener('dragleave', () => { if (--dn <= 0) { dn = 0; v.classList.remove('dropf'); mark(null); } });
  v.addEventListener('drop', async (e) => {
    if (!isFiles(e)) return; e.preventDefault(); dn = 0; v.classList.remove('dropf'); mark(null);
    const paths = [...e.dataTransfer.files].map((f) => bridge.pathOf(f)).filter(Boolean); if (!paths.length) return; let bid = target(e);
    if (!bid) { hintB = toWorld(e.clientX, e.clientY, c, view); const b = await call('vault:bubble:create', pid, 'Dropped items'); if (!b) { hintB = null; return; } bid = b.id; }
    await call('vault:add', pid, bid, paths); hintB = null;
  });
  new ResizeObserver(() => { if (c.clientWidth && view.auto) { delete view.auto; view.x = c.clientWidth / 2; view.y = c.clientHeight / 2; ap(); } }).observe(c);
  vaultRefresh.set(pid, () => v.isConnected && render()); ap(); render(); return v;
}

// ---------- artifact cards ----------
const cards = new Map(); // cardId -> {id, G, root, a}
const LANG = { jsx: 'JSX', tsx: 'TSX', vue: 'Vue', svelte: 'Svelte', js: 'JS', ts: 'TS', css: 'CSS', json: 'JSON', py: 'Python', md: 'Markdown', html: 'HTML', htm: 'HTML' };
const extOf = (p) => (String(p).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
function addCard(g, a) { if (artDeleted(a, g.projectId)) return; if (!g.cards.some((c) => artId(c) === artId(a))) H(g), g.cards.push({ type: a.type, url: a.url, path: a.path, sid: a.sid, at: a.at }); save(); if (mg === g) reconcile(); renderSide(); }
function reconcileCards() {
  if (mg) pruneDeletedArtifacts(mg);
  if (!mg) return; const want = new Map((mg.auto ? projArts(mg.projectId) : mg.cards).map((a) => [artId(a), a]));
  for (const [id, c] of [...cards]) if (!want.has(id)) { c.root.remove(); cards.delete(id); c.dispose?.(); }
  for (const [id, a] of want) if (!cards.has(id)) { mg.layout[id] ||= findSpot(mg, 380, 300); buildCard(id, a); }
}
function buildCard(id, a) {
  const G = mg, root = el('section', 'pane card' + (a.type === 'skill' ? ' skillcard' : '')), c = { id, G, root, a }, isI = a.type === 'input', isO = a.type === 'outputs', isPk = a.type === 'pick' || a.type === 'skill', isSk = a.type === 'skill', isK = !!PANEL[a.type], isP = a.type === 'preview', ext = isI || isP || isO || isK ? '' : extOf(a.path);
  const head = el('div', 'ph'), tt = el('span', 'tt', isI ? 'Input' : isO ? 'Outputs' : isSk ? 'Skill' : isPk ? 'Pick' : isK ? PANEL[a.type][0] : isP ? a.url.replace(/^https?:\/\//, '') : base(a.path)), body = el('div', 'cbody'), foot = el('div', 'cfoot');
  head.append(tt, el('span', 'sp'), helpBtn(isI ? 'input' : isO ? 'outputs' : isSk ? 'skill' : isPk ? 'pick' : isK ? a.type : 'artifact'));
  head.append(icb('ico sm card-full fsbtn', 'full', 'Toggle full screen (Esc to exit)', (e) => { e.stopPropagation(); toggleFull(id); }));
  const btn = (t, fn) => { const b = el('button', 'cbtn', t); b.onclick = (e) => { e.stopPropagation(); fn(); }; head.append(b); return b; };
  if (a.type === 'term') btn('Restart', () => { const sd = panelSid(G); if (sd) { termAdd(sd, '^C\n'); call('panel:term:restart', sd); } });
  if (isI || isO || isK || isPk) {} else if (isP) { btn('Open in panel', () => dock(a.url)); }
  else { const sv = el('button', 'cbtn', 'Save to vault'); sv.onclick = (e) => { e.stopPropagation(); saveArtToVault(e, a); }; head.append(sv); btn('Open', () => openArt(a)); }
  if (a.type === 'file' || isP) {
    const label = isP ? a.url : base(a.path), del = btn('Delete', () => deleteArtifact(a, G.projectId));
    del.classList.add('artifact-delete'); del.setAttribute('aria-label', `Delete ${label} from Relay`); del.title = 'Delete from Relay; keep the original file on disk';
    del.addEventListener('keydown', e => { if (e.code === 'Space') e.stopPropagation(); }); // keep canvas panning from swallowing button activation
    head.addEventListener('contextmenu', e => { if (selMenu(e, id)) return; e.preventDefault(); e.stopPropagation(); menu(e, [['Open', () => openArt(a)], ['Delete from Relay', () => deleteArtifact(a, G.projectId)], ...(G.auto ? [] : [['Remove from canvas', () => rmCard()]])]); });
  }
  const rmCard = () => { H(G); if (a.type === 'file' || a.type === 'preview') { store.hiddenArts ||= {}; store.hiddenArts[a.sid + '|' + id] = 1; } G.cards = G.cards.filter((x) => artId(x) !== id); G.flows = G.flows.filter((f) => f.to !== id && f.from !== id); G.skillLinks = (G.skillLinks || []).filter((l) => l.from !== id); delete G.layout[id]; save(); c.root.remove(); cards.delete(id); c.dispose?.(); reconcile(); renderSide(); };
  c.rm = rmCard;
  if (!G.auto) { btn('Remove', rmCard).classList.add('cx'); if (!(a.type === 'file' || isP)) head.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); menu(e, [['Remove from canvas', rmCard]]); }); }
  if (!G.auto) head.querySelector('.cx').title = 'Remove from canvas';
  const s = sess(a.sid);
  if (!isI && !isO && !isK && !isPk) { foot.append(el('span', 't', s?.title || 'chat'), el('small', '', ago(a.at))); foot.title = 'Focus this chat'; foot.onclick = () => s && openSession(a.sid); }
  root.append(head, body); if (!isI && !isO && !isK && !isPk) root.append(foot); root.dataset.id = id; cards.set(id, c); $('#world').append(root); applyGeom(c); movable(c, head, id, () => cards.get(id) === c);
  root.addEventListener('pointerdown', () => { for (const o of cards.values()) o.root.classList.toggle('live', o === c); root.style.zIndex = ++z; sel = id; updRail(); });
  if (isPk) { // output handle: a pick card is also a flow source
    const fhs = el('div', 'fhs'), fh = el('div', 'fh r'); fh.title = isSk ? 'Drag onto chats that must use this skill' : 'Drag onto a chat or card to forward the picked option there'; fh.onpointerdown = (e) => flowDrag(e, id, 'r'); fhs.append(fh); c.fhs = fhs; $('#world').append(fhs); applyGeom(c);
    root.addEventListener('pointerenter', () => { for (const n of document.querySelectorAll('.fhs.near')) if (n !== fhs) n.classList.remove('near'); fhs.classList.add('near'); });
    const rm = root.remove.bind(root); root.remove = () => { fhs.remove(); rm(); }; isSk ? fillSkill(c, body) : fillPick(c, body);
  } else if (isI) fillInput(c, body);
  else if (isO) fillOutputs(c, body);
  else if (isK) FILL[a.type](c, body);
  else if (isP) { const wv = document.createElement('webview'); wv.setAttribute('src', a.url); body.append(wv); body.classList.add('scaled'); }
  else { fillFileCard(c, body, ext); body.addEventListener('click', e => { if (!e.target.closest('button,a,input') && !getSelection()?.toString()) openArt(a); }); body.title = 'Open full content'; }
}
async function fillFileCard(c, body, ext) {
  const a = c.a, lang = LANG[ext]; body.append(el('p', 'dim pad', 'Loading'));
  let r = await call('panel:file:read', a.sid, a.path), out = null;
  if (!r || r.error) { out = await call('art:read', a.sid, a.path); if (out && !out.error) r = out; } // outside the project but printed by this chat
  if (cards.get(c.id) !== c) return;
  if (!r || r.error || r.kind === 'other') return body.replaceChildren(el('p', 'dim pad', r?.error ? "File not found or not readable" : 'Binary or large file'));
  if (r.kind === 'image') { const b = out || await call('panel:file:b64', a.sid, a.path); const i = el('img', 'fimg'); i.src = `data:${MIME[r.ext] || 'image/' + r.ext};base64,${b?.b64 || ''}`; return body.replaceChildren(i); }
  if (ext === 'html' || ext === 'htm') { // static render: sandboxed srcdoc, no scripts
    const f = document.createElement('iframe'); f.setAttribute('sandbox', ''); f.srcdoc = `<base href="${new URL('.', 'file:///' + a.path.replace(/\\/g, '/')).href}">` + r.text; // base: relative images/css resolve next to the file body.replaceChildren(f); body.classList.add('scaled'); return;
  }
  const b = el('span', 'lang', lang || ext.toUpperCase() || 'TEXT'), pre = el('pre', 'code'); hlInto(pre, r.text.split('\n').slice(0, 20).join('\n'), ext);
  body.replaceChildren(b, pre);
}

// ---------- panel cards: terminal / changes / files for the group's project (panel:* channels take a chat id, which only picks the project folder) ----------
const PANEL = { term: ['Terminal', 520, 340], changes: ['Changes', 420, 400], files: ['Files', 300, 400] };
const panelSid = (G) => G.sessionIds.find(sess) || tree.sessions.find((s) => s.projectId === G.projectId)?.id;
function addPanel(G, type, x, y) { H(G); const c = { type, id: uid() }; G.cards.push(c); G.layout['k:' + c.id] = { x, y, w: PANEL[type][1], h: PANEL[type][2] }; save(); if (mg === G) reconcile(); renderSide(); }
const noSess = (body) => body.append(el('p', 'dim pad', 'Start a chat in this project first.'));
const termBuf = new Map(); // sid -> scrollback, kept while the card is unmounted
function termAdd(sid, t) { termBuf.set(sid, ((termBuf.get(sid) || '') + t).slice(-60000)); for (const c of cards.values()) c.paint && c.sid === sid && c.paint(); }
const termUsed = (sid) => store.groups.some((g) => g.cards.some((k) => k.type === 'term') && panelSid(g) === sid);
function fillTerm(c, body) {
  const sid = c.sid = panelSid(c.G); if (!sid) return noSess(body);
  const out = el('pre', 'tout pnl'), inp = el('input', 'tin'); inp.placeholder = 'Run a command'; inp.setAttribute('aria-label', 'Terminal input'); inp.spellcheck = false; inp.autocomplete = 'off'; body.classList.add('pn'); body.append(out, inp);
  c.paint = () => { out.textContent = termBuf.get(sid) || ''; out.scrollTop = out.scrollHeight; }; c.paint();
  c.dispose = () => { if (!termUsed(sid)) call('panel:term:stop', sid); };
  call('panel:term:start', sid).then((r) => r?.error && termAdd(sid, r.error + '\n'));
  out.onclick = () => !getSelection().toString() && inp.focus();
  inp.onkeydown = async (e) => {
    if (e.key === 'Enter') { const v = inp.value; inp.value = ''; termAdd(sid, '> ' + v + '\n'); await call('panel:term:start', sid); call('panel:term:write', sid, v); }
    else if (e.ctrlKey && e.key === 'c' && inp.selectionStart === inp.selectionEnd) { e.preventDefault(); termAdd(sid, '^C\n'); call('panel:term:restart', sid); }
  };
}
function fillChanges(c, body) {
  const sid = panelSid(c.G); if (!sid) return noSess(body);
  const bar = el('div', 'ofil'), list = el('div', 'chl pnl'), dif = el('pre', 'code chd pnl'), sub = el('small'), rf = el('button', 'seg', 'Refresh'); dif.hidden = true; body.classList.add('pn'); bar.append(sub, el('span', 'sp'), rf); body.append(bar, list, dif);
  let pick = null;
  const show = (f) => { pick = f.file; dif.hidden = !f.diff; dif.replaceChildren(); for (const l of String(f.diff || '').split('\n')) dif.append(el('span', l[0] === '+' ? 'da' : l[0] === '-' ? 'dd' : l[0] === '@' ? 'dh' : '', l + '\n')); for (const b of list.children) b.classList.toggle('on', b.dataset.f === f.file); };
  const load = c.load = async () => {
    const r = await call('panel:changes', sid); if (cards.get(c.id) !== c) return; list.replaceChildren(); dif.hidden = true;
    if (!r || r.error) return list.append(el('div', 'dim pad', r?.error || 'Changes unavailable')); sub.textContent = r.mode === 'git' ? 'git' : 'since first run';
    if (!r.files.length) list.append(el('div', 'dim pad', r.fresh ? 'Tracking changes from now' : 'No changes'));
    for (const f of r.files) { const b = el('button', 'chf'); b.dataset.f = f.file; b.append(el('b', 'st ' + f.status, f.status), el('span', 't', f.file), el('small', '', `+${f.add} -${f.del}`)); b.title = f.file; b.onclick = () => show(f); list.append(b); if (f.file === pick) show(f); }
  };
  rf.onclick = load; load();
}
function fillFiles(c, body) {
  const sid = panelSid(c.G); if (!sid) return noSess(body); const box = el('div', 'fl pnl'); body.classList.add('pn'); body.append(box);
  const kids = async (rel, depth, into) => {
    const list = await call('panel:files:list', sid, rel); if (!Array.isArray(list)) return into.append(el('div', 'dim pad', list?.error || "Can't read folder"));
    for (const e of list) {
      const path = rel ? rel + '/' + e.name : e.name, b = el('button', 'fn' + (e.dir ? ' dir' : ''), e.dir ? e.name + '/' : e.name); b.style.paddingLeft = 10 + depth * 12 + 'px'; b.title = path; into.append(b);
      if (!e.dir) { b.onclick = () => openTab({ id: `f:${sid}:${path}`, kind: 'file', path, sid }); continue; }
      const sub = el('div'); into.append(sub); let open = false; b.onclick = async () => { open = !open; sub.replaceChildren(); if (open) await kids(path, depth + 1, sub); };
    }
  };
  kids('', 0, box);
}
const FILL = { term: fillTerm, changes: fillChanges, files: fillFiles };
// ---------- extension hooks for game.js / memory.js / factory.js (Phase 0). Events: document 'relay:<name>' CustomEvents with detail. ----------
// Emitted: chat-created {sid}, flow-added {from,to}, turn-done {sid}, vault-changed {projectId}, vault-saved {}, factory-built {boss,sids} (sent by factory.js), canvas-action {id}.
const relayEmit = (name, detail = {}) => { try { document.dispatchEvent(new CustomEvent('relay:' + name, { detail })); } catch {} };
const paneBars = []; // fn(pane, barElement): add controls to a chat's model bar (existing and future chats)
window.RelayExt = {
  emit: relayEmit, on: (name, fn) => document.addEventListener('relay:' + name, (e) => fn(e.detail)),
  panel(type, title, w, h, fill, about) { PANEL[type] = [title, w, h]; FILL[type] = fill; ABOUT[type] ||= [title + ' card', about || title + ' card.']; }, // a new canvas card type; fill(c, body) like fillTerm
  addPanel: (type, x, y) => mg && !mg.auto && addPanel(mg, type, x, y), palette: [], // palette: push () => [{label, kind, run}] providers
  pasteFlow: (text, at) => pasteFlow(text, at || (mg ? toWorld(innerWidth / 2, innerHeight / 2) : { x: 0, y: 0 })),
  call: (...a) => call(...a), toast: (m) => toastMsg(m), sess, group: () => mg, sessions: () => tree.sessions, projectId: () => mg?.projectId || tree.projects[0]?.id,
  paneBar(fn) { paneBars.push(fn); for (const p of panes.values()) try { fn(p, p.model); } catch {} },
  addOutputs: (name, x = 40, y = 40) => { if (!mg || mg.auto) return; const k = addOutputs(mg, x, y), c = mg.cards.find((c) => artId(c) === k); if (c) c.name = name; save(); reconcile(); return k; },
  editJob: (sid) => { const p = panes.get(sid); p ? editChatJob(p) : toastMsg('Select a chat first'); },
  store, save, openVault: (pid) => openVault(pid), selectedChat: () => (sel && sess(sel) ? sel : null), refresh: () => refreshTree(),
  game: { on: () => !!store.game, set(v) { if (v) store.game = true; else delete store.game; save(); relayEmit('game-toggled', { on: !!v }); } }, // the only place the game flag lives; false = nothing added, nothing written
};
bridge.on('panel:term:data', (d) => d && termAdd(d.sid, d.data));
bridge.on('panel:term:exit', (d) => d && termAdd(d.sid, `[shell exited${d.code != null ? ' ' + d.code : ''}]\n`));
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.card')) for (const o of cards.values()) o.root.classList.remove('live'); });

// ---------- dock (right-side preview panel, per tab) ----------
function dock(url) { const t = store.tabs.find((x) => x.id === store.active); if (!t) return; t.dock = { url }; save(); renderDock(); }
function setDockWidth(width) {
  const max = Math.max(260, innerWidth - 400), n = Math.round(Math.max(260, Math.min(max, width))), d = $('#dock'), grip = $('#dgrip');
  store.dockW = n; d.style.width = n + 'px'; grip.setAttribute('aria-valuemax', max); grip.setAttribute('aria-valuenow', n);
}
function renderDock() {
  const t = store.tabs.find((x) => x.id === store.active), d = $('#dock'), b = $('#dbody'); b.replaceChildren(); d.hidden = !t?.dock;
  if (!t?.dock) return; setDockWidth(store.dockW || 420);
  const v = buildPreview(t.dock), x = icb('ico', 'x', 'Close panel'); x.onclick = () => { delete t.dock; save(); renderDock(); };
  v.querySelector('.ubar').append(x); b.append(v);
}
$('#dgrip').addEventListener('pointerdown', (e) => {
  const grip = e.currentTarget, d = $('#dock'), x0 = e.clientX, w0 = d.offsetWidth; grip.setPointerCapture(e.pointerId);
  const mv = (ev) => setDockWidth(w0 + x0 - ev.clientX);
  const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); save(); };
  grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
});
$('#dgrip').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
    e.preventDefault(); const max = Math.max(260, innerWidth - 400); setDockWidth(e.key === 'Home' ? 260 : e.key === 'End' ? max : (store.dockW || 420) + (e.key === 'ArrowLeft' ? 16 : -16)); save();
  }
});

// ---------- panes ----------
function findSpot(g, W = 520, H = 480) { // first free grid cell (row-major) that overlaps no pane of this group
  const per = Math.max(1, Math.floor(($('#canvas').clientWidth - 24) / (W + 24))), rects = [...panes.keys(), ...cards.keys()].map((k) => g.layout[k]).filter(Boolean);
  for (let i = 0; ; i++) {
    const x = 24 + (i % per) * (W + 24), y = 24 + Math.floor(i / per) * (H + 24);
    if (!rects.some((r) => x < r.x + r.w && x + W > r.x && y < r.y + r.h && y + H > r.y)) return { x, y, w: W, h: H };
  }
}
// Keep the edited item fixed; only move neighbours whose rectangles actually overlap.
function clearOverlaps(activeId) {
  if (!mg || (mg.mode && mg.mode !== 'canvas') || fsId) return;
  const entries = [...panes, ...cards];
  if (activeId) entries.sort(([a], [b]) => (b === activeId) - (a === activeId));
  const placed = [], hit = rectsHit;
  let changed = false;
  for (const [id, item] of entries) {
    const r = mg.layout[id]; if (!r) continue;
    if (placed.some((q) => hit(r, q))) {
      // ponytail: scan edge candidates for small canvases; use a spatial index if hundreds of cards become common.
      const candidates = placed.flatMap((q) => [
        { ...r, x: q.x + q.w + 24 }, { ...r, x: q.x - r.w - 24 },
        { ...r, y: q.y + q.h + 24 }, { ...r, y: q.y - r.h - 24 }
      ]).sort((a, b) => Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y));
      const free = candidates.find((c) => !placed.some((q) => hit(c, q)));
      const f = free || { x: r.x, y: Math.max(...placed.map((q) => q.y + q.h)) + 24 }; // no free edge: drop below everything
      Object.assign(r, { x: f.x, y: f.y }); applyGeom(item); changed = true;
    }
    placed.push(r);
  }
  if (changed) saveSoon();
}
function mount(g) {
  if (mg === g) { reconcile(); return; }
  for (const p of panes.values()) p.root.remove();
  for (const c of cards.values()) c.root.remove();
  exitFull(); cv.classList.remove('fm', 'tile'); panes.clear(); cards.clear(); msel.clear(); mg = g; focus = null; reconcile(); applyView(); applyMode();
}
function reconcile() { // panes on screen == mounted group's sessions
  if (mg) {
    for (const sid of [...panes.keys()]) if (!mg.sessionIds.includes(sid)) dropPane(sid);
    for (const sid of mg.sessionIds) if (sess(sid) && !panes.has(sid)) { mg.layout[sid] ||= findSpot(mg); buildPane(sid); }
  }
  reconcileCards();
  if (fsId && !panes.has(fsId) && !cards.has(fsId)) exitFull();
  else if (fsId) stripFs();
  clearOverlaps(); reconcileFrames(); paintSel();
  if (mg?.mode && mg.mode !== 'canvas') applyMode();
  showEmpty();
  linksSoon(); updRail();
}
function showEmpty() {
  const e = $('#empty'), none = !tree.projects.length; e.hidden = $('#canvas').hidden || (!none && panes.size + cards.size > 0); // only the active canvas view shows it, never over Settings, Artifacts, the Vault or a dialog's page
  $('#emptyt').textContent = none ? 'Open a folder to start' : mg ? (mg.auto ? 'No artifacts yet' : 'This canvas is empty') : 'Nothing open';
  $('#emptys').textContent = none ? 'Relay works inside a project folder.' : mg ? (mg.auto ? 'Preview URLs and files edited in chats show up here.' : 'Start a chat, or right-click the canvas to add one.') : 'Pick a canvas or artifact from the sidebar.';
  $('#emptyb').hidden = !none;
  const ea = $('#emptyacts'); ea.hidden = none || !mg || mg.auto; if (!ea.hidden && !ea.children.length) {
    const b = (t, fn) => { const x = el('button', t === 'New chat' ? 'btn go' : 'btn', t); x.onclick = fn; ea.append(x); };
    b('New chat', () => $('#rail [data-act="chat"]').click()); b('New flow', () => { const a = findSpot(mg); newFlowHere(a.x, a.y); });
    b('Paste', () => { const r = cv.getBoundingClientRect(); navigator.clipboard?.readText().then((t) => pasteFlow(t, toWorld(r.left + r.width / 2, r.top + r.height / 2)), () => toastMsg("Couldn't read the clipboard")); });
    b('Build a factory', () => relayEmit('open-factory'));
  }
}
function openPane(sid) { if (!mg || !sess(sid)) return; assign(sid, mg); save(); reconcile(); focusPane(sid); reveal(sid); }
function openSession(sid) {
  const s = sess(sid); if (!s) return;
  const g = store.groups.find((x) => x.sessionIds.includes(sid)) || store.groups.find((x) => x.projectId === s.projectId) || mkGroup(s.projectId, 'Main');
  if (!g.sessionIds.includes(sid)) assign(sid, g);
  openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id }); reconcile(); focusPane(sid); reveal(sid);
}
function dropPane(sid) { const p = panes.get(sid); if (!p) return; p.root.remove(); panes.delete(sid); if (focus === sid) focus = null; }
function closePane(sid) { // remove from the group (chat itself is untouched)
  if (!mg) return; H(mg); mg.flows = mg.flows.filter((f) => f.from !== sid && f.to !== sid); mg.skillLinks = (mg.skillLinks || []).filter((l) => l.to !== sid); mg.sessionIds = mg.sessionIds.filter((x) => x !== sid); delete mg.layout[sid]; mg.ownerLinks = mg.ownerLinks.filter((l) => !l.includes(sid)); save(); dropPane(sid); reconcile(); renderSide();
}
function focusPane(sid) {
  focus = sid; if (unread.delete(sid)) renderSide(); if (mg && sid) { mg.recent = [sid, ...(mg.recent || []).filter((x) => x !== sid)].slice(0, 8); saveSoon(); } sel = sid; updRail(); for (const p of panes.values()) p.root.classList.toggle('focus', p.sid === sid);
  if (sid && panes.has(sid)) { panes.get(sid).root.style.zIndex = ++z; panes.get(sid).ta.focus({ preventScroll: true }); } renderSide();
}
let z = 1;
function dragBy(h, o) { // pointer-drag a handle: o.ok(e) gate, o.z() zoom, o.down() on press, o.start() once past 3px, o.move(dx, dy) in world units, o.end()
  h.addEventListener('pointerdown', (e) => {
    if (!o.ok(e)) return; const z0 = o.z(), sx = e.clientX, sy = e.clientY; let pushed = false; o.down?.(); h.setPointerCapture(e.pointerId);
    const mv = (ev) => { if (!pushed) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 3) return; pushed = true; o.start?.(); } o.move((ev.clientX - sx) / z0, (ev.clientY - sy) / z0); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); o.end?.(); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });
}
let linkRaf = 0; const linksSoon = () => { if (!linkRaf) linkRaf = requestAnimationFrame(() => { linkRaf = 0; drawLinks(); }); }; const linkRO = new ResizeObserver(linksSoon);
function movable(p, head, id, alive) { // drag by header + persist resize, shared by chat panes and artifact cards (world coordinates)
  const G = p.G, root = p.root; let rsT = 0, gx = 0, gy = 0, grp = null;
  linkRO.observe(root); // re-route arrows whenever any box appears or changes size (new cards, growing chats)
  dragBy(head, { ok: (e) => !(e.target.closest('button') || e.button || root.classList.contains('full') || cv.classList.contains('tile') || cv.classList.contains('space')), z: () => V().z, down: () => { ({ x: gx, y: gy } = G.layout[id]); grp = selGroup(G, id); }, start: () => H(G), move: (dx, dy) => { if (pref('snap')) { dx = Math.round((gx + dx) / 22) * 22 - gx; dy = Math.round((gy + dy) / 22) * 22 - gy; } const q = G.layout[id]; q.x = gx + dx; q.y = gy + dy; applyGeom(p); moveGroup(G, grp, dx, dy); if (!grp.it.length) clearOverlaps(id); linksSoon(); }, end: () => { clearOverlaps(id); linksSoon(); save(); } });
  new ResizeObserver(() => {
    const g = G.layout[id]; if (!g || !alive() || root.classList.contains('full') || cv.classList.contains('tile') || cv.classList.contains('fs') || Date.now() < lockUntil) return; const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return;
    if (w !== g.w || h !== g.h) { if (!rsT) H(G); clearTimeout(rsT); rsT = setTimeout(() => (rsT = 0), 500); g.w = w; g.h = h; clearOverlaps(id); save(); linksSoon(); }
  }).observe(root);
}
function applyGeom(p) { const g = p.G.layout[p.sid || p.id]; if (g) for (const n of [p.root, p.fhs]) if (n) Object.assign(n.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' }); }
function buildPane(sid) {
  const G = mg, root = el('section', 'pane'), p = { sid, G, root, items: [], seen: new Set(), info: null, workStart: 0, spawn: false };
  const head = el('div', 'ph'), tt = el('span', 'tt'), chip = el('span', 'chip'), sessionState = el('span', 'session-state'), crown = el('span', 'boss', 'Boss');
  const stateIcon = el('span', 'session-state-icon'), stateLabel = el('span', 'session-state-label', 'Idle'); stateIcon.append(ic('statusIdle')); sessionState.append(stateIcon, stateLabel);
  sessionState.setAttribute('role', 'status'); sessionState.setAttribute('aria-live', 'polite'); sessionState.setAttribute('aria-atomic', 'true');
  crown.hidden = true;
  const mchip = el('span', 'chip mode'), sp = el('span', 'sp'), spawn = icb('ico sm', 'branch', 'Start a child chat owned by this one'), more = icb('ico sm', 'more', 'Chat actions'), x = icb('ico sm pclose', 'x', 'Remove from canvas');
  spawn.setAttribute('aria-pressed', 'false');
  const fsB = icb('ico sm fsbtn', 'full', 'Full screen (Esc to exit, Ctrl+↑/↓ to switch)', () => toggleFull(sid));
  head.append(crown, tt, chip, sessionState, mchip, sp, helpBtn('chat'), fsB, more, x); mchip.hidden = true; // child chats come from @spawn now; no manual toggle
  const log = el('div', 'log'); log.setAttribute('role', 'log');
  const work = el('div', 'work'), wd = el('span', 'wdot'), wt = el('span'); work.append(wd, wt); work.hidden = true;
  const comp = el('div', 'comp'), ta = el('textarea'); ta.rows = 1; ta.setAttribute('aria-label', 'Message'); ta.value = lsGet('draft:' + sid, ''); // unsent text survives tab switches and restarts
  const cb = el('div', 'cbar'), model = el('span'), sp2 = el('span', 'sp'), send = el('button', 'send'); send.append(ic('up')); send.setAttribute('aria-label', 'Send');
  const provB = el('button', 'pick'), modelB = el('button', 'pick'); provB.title = 'Agent'; modelB.title = 'Model'; const effB = el('button', 'pick'); effB.title = 'Effort'; effB.setAttribute('aria-label', 'Effort'); p.effB = effB;
  effB.onclick = (e) => { const cur = p.info?.chatEffort || 'low'; pickMenu(e, [['Higher effort thinks harder but takes longer and uses your limits faster.', null], ...EFFORTS.map(([v, n, k, note]) => { const l = el('span', 'eff'); l.append(bars(k), el('span', '', n)); if (v === 'medium') l.append(el('small', 'rec', 'Recommended')); if (note) l.append(el('small', 'warn', note)); if (v === cur) l.append(ic('check')); return [[l], () => setChat(p, { chatEffort: v })]; })]); };
  provB.onclick = (e) => pickMenu(e, LEADS.filter(([k]) => !(cfg?.disabledProviders || []).includes(k)).map(([k, n]) => [[logo(k), n], () => setChat(p, { lead: k })]));
  modelB.onclick = (e) => { const pv = provOf(p); pickMenu(e, modelOpts(pv).map(([v, n]) => [n, () => setChat(p, { chatModels: { ...(p.info?.chatModels || {}), [pv]: v } })])); };
  model.append(provB, modelB, effB); model.className = 'picks'; p.provB = provB; p.modelB = modelB;
  p.files = []; p.chips = el('div', 'chips'); p.chips.hidden = true;
  cb.append(model, sp2, send); comp.append(p.chips, ta, cb); p.qbox = el('div', 'qbox'); p.qbox.hidden = true; p.qbox.setAttribute('role', 'status'); p.queue = []; root.append(head, log, work, p.qbox, comp);
  Object.assign(p, { tt, chip, mchip, crown, sessionState, stateIcon, stateLabel, log, work, wt, ta, model, send });
  for (const f of paneBars) try { f(p, model); } catch {}
  root.dataset.id = sid;
  // connect dots live outside the pane (it clips its overflow), one per side, in a sibling box that follows the pane
  const fhs = el('div', 'fhs'); p.fhs = fhs;
  for (const side of ['l', 'r']) { const fh = el('div', 'fh ' + side); fh.title = 'Drag onto another chat or an outputs card to send this chat\'s answer there'; fh.onpointerdown = (e) => flowDrag(e, sid, side); fhs.append(fh); }
  root.addEventListener('pointerenter', () => { for (const n of document.querySelectorAll('.fhs.near')) if (n !== fhs) n.classList.remove('near'); fhs.classList.add('near'); }); // only the last-hovered pane's dots take clicks, so neighbours' dots never overlap
  const rm = root.remove.bind(root); root.remove = () => { fhs.remove(); rm(); };
  panes.set(sid, p); $('#world').append(root, p.fhs); applyGeom(p); updateHead(p);

  root.addEventListener('pointerdown', () => focus !== sid && focusPane(sid));
  dropFiles(p);
  movable(p, head, sid, () => panes.get(sid) === p);
  const items = () => { const s = sess(sid); return [['Chat', null], ['Rename chat', () => renamePane(p)], ['Job title and instructions', () => editChatJob(p)], [store.boss === sid ? 'Unmark boss' : 'Mark as boss', () => { store.boss = store.boss === sid ? null : sid; save(); for (const q of panes.values()) updateHead(q); }], ['Permission mode', null], ...PMODES.map(([k, n]) => [(p.info?.mode || 'edits') === k ? [n, ic('check')] : n, () => setMode(p, k)]), ['Canvas', null], ['Export', () => call('chat:export', sid)], ['Remove from canvas', () => closePane(sid)], ['Delete chat…', () => confirmPane(p, `Permanently delete the chat "${s?.title}"? Its whole message history is erased and cannot be restored. To keep the chat, use "Remove from canvas" instead.`, 'Delete chat', () => delSession(s))]]; };
  const arrowItems = () => { const it = items(), del = it.pop(), ar = p.G.flows.filter(f => f.from === sid).map(f => ['Edit arrow to ' + nameOf(f.to), () => editFlow(p.G, f)]); return [...it, ...(ar.length ? [['Arrows', null], ...ar] : []), del]; };
  more.onclick = (e) => menu(e, arrowItems()); head.addEventListener('contextmenu', (e) => { if (selMenu(e, sid)) return; e.preventDefault(); e.stopPropagation(); menu(e, arrowItems()); });
  x.onclick = () => (pref('confirmRemove') ? confirmPane(p, `Remove "${sess(sid)?.title}" from the canvas? The chat is kept.`, 'Remove', () => closePane(sid)) : closePane(sid));
  spawn.onclick = () => { p.spawn = !p.spawn; spawn.classList.toggle('on', p.spawn); spawn.setAttribute('aria-pressed', p.spawn); setPlaceholder(p); ta.focus(); };
  send.onclick = () => (send.classList.contains('stop') ? (userStop.add(sid), call('chat:stop', sid)) : submit(p));
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(p); } });
  ta.addEventListener('input', () => { setDraft(sid, ta.value); ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; syncWork(p); });
  loadPane(p);
}
// Session-backed role settings; message drafts and history are never rewritten.
async function editChatJob(p) {
  const info = await bridge.call('chat:info', p.sid).catch(() => null);
  if (!info) { notice(p.sid, 'Could not load chat settings. Try again.'); return; }
  const d = el('dialog', 'flow-editor job-editor'), form = el('form');
  const heading = el('h3', '', 'Chat job'); heading.id = 'chat-job-heading';
  d.setAttribute('aria-labelledby', heading.id);
  const titleLabel = el('label'), title = el('input'); title.required = true; title.value = info.title || ''; title.setAttribute('aria-label', 'Job title');
  titleLabel.append(el('span', '', 'Job title'), title);
  const bioLabel = el('label'), bio = el('textarea'); bio.rows = 7; bio.value = info.bio || ''; bio.setAttribute('aria-label', 'Bio / instructions');
  bioLabel.append(el('span', '', 'Bio / instructions'), bio);
  const hint = el('small', '', 'Saved for this chat. Applies to new manual messages and conveyor input, including resumed conversations. Clear this field to remove the instructions.'); hint.id = 'chat-job-hint'; bio.setAttribute('aria-describedby', hint.id);
  const error = el('p'); error.setAttribute('role', 'alert'); error.hidden = true;
  const acts = el('div', 'acts'), cancel = el('button', 'btn', 'Cancel'), submit = el('button', 'btn primary', 'Save'); cancel.type = 'button'; submit.type = 'submit';
  cancel.onclick = () => d.close(); acts.append(cancel, submit); form.append(heading, titleLabel, bioLabel, hint, error, acts); d.append(form);
  let saving = false;
  d.addEventListener('cancel', e => { if (saving) e.preventDefault(); });
  form.onsubmit = async e => {
    e.preventDefault(); if (saving) return;
    if (!title.value.trim()) { title.setCustomValidity('Enter a job title.'); title.reportValidity(); return; }
    saving = true; submit.disabled = cancel.disabled = true; error.hidden = true;
    try {
      await bridge.call('sessions:update', p.sid, { title: title.value.trim(), bio: bio.value });
      p.info = { ...(p.info || {}), title: title.value.trim(), bio: bio.value };
      await refreshTree(); d.close();
    } catch { error.textContent = 'Could not save. Your edits are still here; try again.'; error.hidden = false; }
    finally { saving = false; submit.disabled = cancel.disabled = false; }
  };
  title.oninput = () => title.setCustomValidity('');
  const opener = p.root.querySelector('[aria-label="Chat actions"]');
  d.addEventListener('close', () => { d.remove(); if (opener?.isConnected) opener.focus(); });
  document.body.append(d); d.showModal(); title.focus(); title.select();
}
function renamePane(p) {
  const s = sess(p.sid), i = el('input', 'ren'); i.value = s.title; i.setAttribute('aria-label', 'Chat name'); p.tt.replaceWith(i); i.focus(); i.select();
  let over = false; const done = (ok) => { if (over) return; over = true; const v = i.value.trim().slice(0, 60); i.replaceWith(p.tt); if (ok && v && v !== s.title) call('sessions:rename', p.sid, v).then(refreshTree); };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); }; i.onblur = () => done(true);
}
function confirmPane(p, text, label, fn) {
  const c = el('div', 'confirm over' + (/^Delete/.test(label) ? ' perm' : '')), y = el('button', 'btn sm danger', label), n = el('button', 'btn sm', 'Cancel'), acts = el('div', 'acts'); c.setAttribute('role', 'alertdialog'); c.setAttribute('aria-label', text); acts.append(n, y); c.append(el('span', '', text), acts);
  n.onclick = () => c.remove(); y.onclick = () => { c.remove(); fn(); }; c.onkeydown = (e) => e.key === 'Escape' && c.remove(); p.root.append(c); n.focus();
}
function sessionEvidence(sid) {
  let e = sessionStateEvidence.get(sid);
  if (!e) sessionStateEvidence.set(sid, e = { turnAt: 0, error: null, pendingAt: 0, lastAt: 0 });
  return e;
}
function advanceSessionEvidence(e, m) {
  if (!m || m.progress) return;
  const at = Number(m.at) || Date.now();
  if (m.from === 'user') {
    if (at < e.turnAt) return;
    e.turnAt = at; e.error = null; e.pendingAt = 0; e.answeredAt = at;
  } else if (m.from === 'system' && m.failure) {
    if (at < e.turnAt || (e.error && at < e.error.at)) return;
    e.error = { at, turnAt: e.turnAt };
  } else if (m.from !== 'system' && m.askUser) {
    if (at < e.turnAt) return;
    e.error = null; e.pendingAt = at;
  } else if (m.from !== 'system') {
    if (at < e.turnAt) return;
    if (e.error && at >= e.error.at) e.error = null;
    if (e.pendingAt && at > e.pendingAt) e.pendingAt = 0;
  }
  e.lastAt = Math.max(e.lastAt, at);
}
function hydrateSessionEvidence(sid, history) {
  const newest = (history || []).reduce((at, m) => Math.max(at, Number(m.at) || 0), 0), prior = sessionStateEvidence.get(sid);
  if (prior && prior.lastAt > newest) return prior;
  const e = { turnAt: 0, error: null, pendingAt: 0, answeredAt: 0, lastAt: 0 };
  for (const m of history || []) advanceSessionEvidence(e, m);
  const s = sess(sid);
  const treeQuestionAt = Number(s?.updated) || 0, treeWaiting = !!s?.waitingQuestion && !(e.answeredAt && e.answeredAt >= treeQuestionAt);
  if (treeWaiting) e.pendingAt ||= treeQuestionAt || newest || Date.now();
  else if (e.pendingAt && (e.answeredAt >= e.pendingAt || treeQuestionAt > e.pendingAt)) e.pendingAt = 0;
  const started = wstart.get(sid) || 0;
  if (started > e.turnAt) { e.turnAt = started; if (e.error) { if (e.error.at >= started) e.error.turnAt = started; else e.error = null; } }
  if (working.has(sid)) { e.turnAt = Math.max(e.turnAt, Date.now()); e.error = null; }
  sessionStateEvidence.set(sid, e); return e;
}
function sessionPresentation(sid) {
  const e = sessionEvidence(sid), s = sess(sid);
  const treeQuestionAt = Number(s?.updated) || 0, treeWaiting = !!s?.waitingQuestion && !(e.answeredAt && e.answeredAt >= treeQuestionAt);
  if (treeWaiting) e.pendingAt ||= treeQuestionAt || Date.now();
  else if (e.pendingAt && (e.answeredAt >= e.pendingAt || treeQuestionAt > e.pendingAt)) e.pendingAt = 0;
  const pendingCard = store.groups.some(g => g.cards.some(c => c.type === 'input' && c.requests?.some(r => r.sid === sid && r.status === 'pending' && (!e.answeredAt || e.answeredAt < r.at))));
  const turnAt = Math.max(e.turnAt, wstart.get(sid) || 0), error = e.error && e.error.turnAt >= turnAt ? e.error : null;
  const state = working.has(sid) ? 'working' : error ? 'error' : (e.pendingAt || pendingCard || treeWaiting) ? 'waiting' : 'idle';
  const label = ({ working: 'Working', waiting: 'Needs input', error: 'Error', idle: 'Idle' })[state];
  const detail = ({ working: liveStatus.get(sid) || 'This chat is working.', waiting: 'Waiting for your answer.', error: 'The current turn failed. Retry to try again.', idle: 'Ready for a new message.' })[state];
  const at = state === 'error' ? error.at : state === 'waiting' ? e.pendingAt || s?.updated || 0 : turnAt;
  return { state, label, detail, evidenceKey: `${state}:${at}` };
}
function syncSessionState(p) {
  const view = sessionPresentation(p.sid), key = view.evidenceKey;
  p.root.dataset.sessionState = view.state; p.sessionState.dataset.state = view.state; p.sessionState.title = view.detail;
  if (p.sessionStateKey !== key) {
    p.sessionStateKey = key; p.stateLabel.textContent = view.label; sideSoon(); tabsSoon();
    p.sessionState.setAttribute('aria-label', view.label);
    p.stateIcon.replaceChildren(ic(({ working: 'statusWorking', waiting: 'statusWaiting', error: 'statusError', idle: 'statusIdle' })[view.state]));
  }
}
function updateHead(p) {
  const s = sess(p.sid); if (!s) return; const pr = proj(s.projectId);
  p.tt.textContent = s.title; p.chip.textContent = pr ? pr.name : ''; p.chip.hidden = !pr; p.crown.hidden = store.boss !== p.sid;
  syncSessionState(p);
}
// ---------- agent + model pickers (same lists and calls as src/chat/Composer.jsx) ----------
const PMODES = [['edits', 'Full access'], ['auto', 'Auto'], ['super', 'Super Auto']]; // chat:mode; chat:bypass is a no-op in main.js (full access is permanent)
const syncMode = (p) => { const m = PMODES.find(([k]) => k === (p.info?.mode || 'edits')) || PMODES[0]; p.mchip.textContent = m[1]; p.mchip.hidden = false; p.mchip.dataset.mode = m[0]; p.model?.querySelectorAll('button').forEach(b => b.repaint?.()); };
async function setMode(p, mode) { p.info = { ...(p.info || {}), mode }; syncMode(p); await call('chat:mode', p.sid, mode); }
const LEADS = [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']];
const CHAT_MODELS = {
  claude: [['claude-haiku-5-5', 'Haiku 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-opus-5-5', 'Opus 5.5'], ['claude-fable-5-1', 'Fable 5.1']],
  codex: [['gpt-6-luna', 'GPT-6 Luna'], ['gpt-6.1-sol', 'GPT-6.1 Sol'], ['gpt-6-astra', 'GPT-6 Astra']],
  antigravity: [['gemini-3.8-flash-high', 'Gemini 3.8 Flash (High)'], ['gemini-3.8-flash-medium', 'Gemini 3.8 Flash (Medium)'], ['gemini-3.8-flash-low', 'Gemini 3.8 Flash (Low)'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite']],
};
const LOGO = { // simple-icons paths, same as src/chat/composer/logos.js
  claude: 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z',
  codex: 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z',
  antigravity: 'M12 24C12 17.373 6.627 12 0 12C6.627 12 12 6.627 12 0C12 6.627 17.373 12 24 12C17.373 12 12 17.373 12 24Z',
};
const logo = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'logo ' + k); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', LOGO[k] || LOGO.claude); s.append(p); return s; };
let cfg = null, conns = [];
const loadPickCfg = () => Promise.all([call('settings:get').then((s) => { cfg = s; }), call('models:list').then((c) => { conns = c || []; })]).catch(() => {}).then(() => panes.forEach(syncPicks));
const provOf = (p) => { const l = p.info?.lead || cfg?.lead || 'claude'; return l === 'codex' || l === 'antigravity' ? l : 'claude'; };
const modelOpts = (pv) => [...(CHAT_MODELS[pv] || CHAT_MODELS.claude), ...conns.flatMap((c) => (c.models || []).map((m) => ['conn:' + c.id + '/' + m, `${m} (${c.name})`]))];
function syncPicks(p) {
  if (!p.provB) return; const pv = provOf(p), lead = p.info?.lead || cfg?.lead || 'claude';
  const def = cfg?.routes?.[pv]?.coding?.model || (pv === 'codex' ? 'gpt-6.1-sol' : pv === 'antigravity' ? 'gemini-3.8-flash-low' : 'claude-sonnet-5-5');
  const cur = p.info?.chatModels?.[pv] || def;
  p.provB.replaceChildren(logo(pv), (LEADS.find(([k]) => k === lead) || [, disp(lead)])[1]);
  p.modelB.textContent = (modelOpts(pv).find(([v]) => v === cur) || [, cur])[1];
  const ev = EFFORTS.find(([v]) => v === (p.info?.chatEffort || 'low')) || EFFORTS[0]; p.effB.replaceChildren(bars(ev[2]), ev[1]);
}
const EFFORTS = [['low', 'Low', 1], ['medium', 'Medium', 2], ['high', 'High', 3], ['xhigh', 'Extra', 4], ['max', 'Max', 5, '3.5× or more usage']];
const bars = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'bars'); s.setAttribute('aria-hidden', 'true'); const lv = Math.min(3, Math.ceil(n * 3 / 5)); s.innerHTML = [[2, 10, 4], [6.5, 6, 8], [11, 2, 12]].map(([x, y, h], i) => `<rect x="${x}" y="${y}" width="3" height="${h}" rx="0.8" opacity="${i < lv ? 1 : 0.28}"/>`).join(''); return s; };
async function setChat(p, patch) { p.info = { ...(p.info || {}), ...patch }; syncPicks(p); setPlaceholder(p); await call('sessions:update', p.sid, patch); }
function pickMenu(e, items) { const r = e.currentTarget.getBoundingClientRect(); menu({ clientX: r.left, clientY: r.top - 8 - 34 * items.length }, items); }
const setPlaceholder = (p) => { p.ta.placeholder = p.spawn ? 'Prompt for the child chat' : `Message ${disp(p.info?.lead || 'claude')}`; };
function emptyState(p) {
  p.log.querySelector('.es')?.remove(); if (p.items.length) return;
  const e = el('div', 'es'); e.append(el('b', '', `Ask ${disp(p.info?.lead || 'claude')} anything`), el('span', '', 'Type below to start this chat.')); p.log.append(e);
}
function showEarlier(p) {
  p.log.querySelector('.earlier')?.remove(); if (!p.earlier?.length) return;
  const b = el('button', 'earlier btn sm ghost', `Show earlier messages (${p.earlier.length})`);
  b.onclick = () => {
    const batch = p.earlier.splice(-SHOW_LAST), h0 = p.log.scrollHeight, t0 = p.log.scrollTop;
    b.remove(); for (const m of batch) p.seen.delete(msgKey(m));
    for (let i = batch.length - 1; i >= 0; i--) addMsg(p, batch[i], p.log.firstChild); // newest first, each in front of the previous one
    p.log.scrollTop = t0 + p.log.scrollHeight - h0; showEarlier(p);
  };
  p.log.prepend(b);
}
async function loadPane(p) {
  const [hist, info] = await Promise.all([call('chat:history', p.sid), call('chat:info', p.sid)]);
  if (panes.get(p.sid) !== p) return;
  p.info = info; setPlaceholder(p); syncPicks(p); syncMode(p);
  p.log.replaceChildren(); p.items = []; p.seen.clear();
  p.earlier = (hist || []).slice(0, -SHOW_LAST); for (const m of p.earlier) p.seen.add(msgKey(m)); // big chats render only the newest messages; the rest is one click away
  for (const m of (hist || []).slice(-SHOW_LAST)) addMsg(p, m);
  showEarlier(p);
  hydrateSessionEvidence(p.sid, hist);
  const last = p.items.at(-1); if (last) captureInput(p.sid, last.m); if (working.has(p.sid)) p.workStart = last?.m.from === 'user' ? last.m.at : Date.now();
  if (store.flow.paused?.[p.sid]) flowPause(p.sid, store.flow.paused[p.sid]);
  if (store.managementNotices?.[p.sid]) notice(p.sid,store.managementNotices[p.sid]);
  emptyState(p); syncWork(p); p.log.scrollTop = p.log.scrollHeight;
  call('chat:queue', p.sid).then((q) => setQueue(p.sid, q || []));
}
const retryBtn = (p) => { const b = el('button', 'rt', 'Retry'); b.onclick = async () => { try { await bridge.call('chat:retry', p.sid); } catch (e) { notice(p.sid, String(e.message).replace(/^.*Error: /, '')); } }; return b; }; // chat:retry throws while busy; shown only on the last message of an idle chat (CSS)
function workResult(p, m, tx) {
  const box = el('section', 'work-result'); box.setAttribute('aria-label', 'Work result');
  const head = el('div', 'result-head'); head.append(ic('check'), el('strong', '', 'Result'), el('span', '', 'Review agent output'));
  box.append(head, tx);
  const changed = new Map();
  for (const a of m.activity || []) {
    if (!a.file || !['create', 'edit', 'delete'].includes(a.kind)) continue;
    const path = a.abs || a.file, prev = changed.get(path);
    changed.set(path, { path, kind: a.kind === 'edit' && prev?.kind === 'create' ? 'create' : a.kind, add: (prev?.add || 0) + (a.add || 0), del: (prev?.del || 0) + (a.del || 0) });
  }
  const files = [...changed.values()];
  for (const path of msgFiles(m)) if (!changed.has(path) && !files.some((f) => f.path === path)) files.push({ path, kind: 'output' });
  if (files.length) {
    const list = el('div', 'result-files');
    list.append(el('h3', '', `${changed.size === files.length ? 'Changed files' : changed.size ? 'Files' : 'Output files'} (${files.length})`));
    for (const f of files) {
      const row = el('div', 'result-file'), info = el('div', 'result-file-info');
      info.append(el('span', 'result-path', f.path), el('small', '', ({ create: 'Created', edit: 'Edited', delete: 'Deleted', output: 'Referenced output' })[f.kind]));
      row.append(ic('file'), info);
      if (f.add || f.del) { const delta = el('span', 'result-delta'); delta.append(el('span', 'p', `+${f.add || 0}`), ' ', el('span', 'm', `−${f.del || 0}`)); row.append(delta); }
      if (f.kind !== 'delete') { const b = el('button', 'btn sm', 'Open'); b.setAttribute('aria-label', 'Open ' + f.path); b.onclick = () => openArt({ type: 'file', path: f.path, sid: p.sid }); row.append(b); }
      list.append(row);
    }
    box.append(list);
  }
  const actions = el('div', 'result-actions'), follow = el('button', 'btn sm', 'Ask a follow-up');
  follow.onclick = () => { p.ta.focus(); p.ta.scrollIntoView({ block: 'nearest' }); };
  actions.append(follow);
  const url = (String(m.text || '').match(URL_RE) || [])[0]?.replace(/[.,;:!?]+$/, '');
  if (url) { const preview = el('button', 'btn sm', 'Open preview'); preview.onclick = () => openArt({ type: 'preview', url, sid: p.sid }); actions.prepend(preview); }
  box.append(actions); return box;
}
// Old prompts stored generated context alongside user input; hide only known injected suffixes.
const visibleUserText = (text) => String(text || '').split(/\r?\n\r?\nRelay (?:input requests|required skills for this step|chat status|arrow conditions \(evaluate after completing this task\):|chat\/factory management \(current project only\):\r?\nUse one standalone line in your FINAL answer, outside code fences: @manage )/)[0];
const msgKey = (m) => m.from + m.at + (m.text || '').length, SHOW_LAST = 200;
function addMsg(p, m, before) { // before: an existing log node to insert in front of (older history being revealed)
  const key = msgKey(m); if (p.seen.has(key)) return; p.seen.add(key);
  p.log.querySelector('.es')?.remove();
  const node = el('div'); if (before) p.items.unshift({ m }); else p.items.push({ m });
  if (m.from === 'user') { node.className = 'u'; rich(node, typeof m.relayContext === 'string' ? m.text : visibleUserText(m.text), true); }
  else if (m.from === 'system') { node.className = 'sys'; node.textContent = cleanIds(m.text); if (node.textContent.length > 160) { node.title = node.textContent; } if (m.failure) { const mt = el('div', 'meta'); mt.append(retryBtn(p)); node.append(mt); } }
  else {
    node.className = m.progress ? 'a progress' : 'a'; const who = el('div', 'who', disp(m.from) + (m.via ? ` via ${disp(m.via)}` : '') + (m.progress ? ' · Progress' : ''));
    mdSid = p.sid; let tx; try { tx = rich(el('div', 'tx'), Flow.clean(stripSpawns(cleanInputText(m.text)))); } finally { mdSid = null; }
    const isResult = !m.askUser && !m.failure && (Array.isArray(m.activity) || m.files?.length);
    const result = isResult ? workResult(p, m, tx) : null;
    node.append(who, result || tx);
    for (const [name, , line] of parseSpawns(m.text)) { const k = spawnKey(p.sid, m, line), c = el('button', 'chip spawned'); c.append('Spawned ' + name); c.title = 'Focus child chat'; c.onclick = () => { const id = store.spawned[k]; if (sess(id)) openSession(id); }; node.append(c); }
    // Generated outputs live beside their source chat as canvas cards.
    const made = [...new Set([...msgFiles(m), ...(m.activity || []).filter((x) => x.file && x.kind === 'create').map((x) => x.abs || x.file)])].map((path) => ({ type: 'file', path, sid: p.sid }))
      .concat([...new Set((String(m.text || '').match(URL_RE) || []).map((u) => u.replace(/[.,;:!?]+$/, '')))].map((url) => ({ type: 'preview', url, sid: p.sid })));
    store.hiddenArts ||= {};
    for (const a of pref('artifacts') ? made : []) { // Artifacts toggle (rail / settings)
      const k = p.sid + '|' + artId(a); if (store.hiddenArts[k] || artDeleted(a)) continue;
      queueMicrotask(() => {
        const G = p.G, id = artId(a);
        if (G.auto || !G.sessionIds.includes(p.sid) || G.cards.some((c) => artId(c) === id) || store.hiddenArts[k] || artDeleted(a)) return;
        const src = G.layout[p.sid];
        if (src) {
          const pos = { x: src.x + src.w + 56, y: src.y, w: 380, h: 300 };
          while (Object.entries(G.layout).some(([key, r]) => key !== id && pos.x < r.x + r.w && pos.x + pos.w > r.x && pos.y < r.y + r.h && pos.y + pos.h > r.y)) pos.y += 324;
          G.layout[id] = pos;
        }
        addCard(G, { ...a, at: m.at });
      });
    }
    if (m.activity?.length) {
      const d = el('details', 'steps');
      d.append(el('summary', '', `View activity (${m.activity.length} step${m.activity.length > 1 ? 's' : ''})`));
      for (const a of m.activity) { const r = el('div', '', a.kind === 'cmd' ? '$ ' + a.cmd : `${a.kind} ${a.file || ''}`); if (a.add) r.append(el('span', 'p', ' +' + a.add)); if (a.del) r.append(el('span', 'm', ' −' + a.del)); d.append(r); }
      if (result) result.insertBefore(d, result.querySelector('.result-actions')); else node.append(d);
    }
    const meta = el('div', 'meta');
    meta.append(el('span', '', clock(m.at)));
    const cp = el('button', '', 'Copy'); meta.append(retryBtn(p)); cp.onclick = () => navigator.clipboard?.writeText(m.text || '').then(() => { cp.textContent = 'Copied'; setTimeout(() => (cp.textContent = 'Copy'), 1200); }); meta.append(cp); node.append(meta);
  }
  if (m.attachments?.length) {
    const atts = el('div', 'sent-atts');
    for (const a of m.attachments) {
      const b = el('button', 'sent-att'); b.type = 'button'; b.title = 'Open ' + a.name; b.setAttribute('aria-label', b.title);
      b.onclick = () => call('chat:open', a.path);
      if (a.type?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(a.name || '')) {
        const img = el('img'); img.alt = a.name; img.src = a.previewUrl || new URL('file:///' + a.path.replace(/\\/g, '/')).href;
        img.onload = () => { if (stick) p.log.scrollTop = p.log.scrollHeight; };
        img.onerror = () => { img.remove(); b.classList.add('unavailable'); b.append(el('span', '', a.name)); };
        b.append(img);
      } else b.append(ic('file'), el('span', '', a.name));
      atts.append(b);
    }
    node.append(atts);
  }
  if (before) return void p.log.insertBefore(node, before);
  const stick = p.log.scrollHeight - p.log.scrollTop - p.log.clientHeight < 80 || m.from === 'user';
  p.log.append(node); if (stick) p.log.scrollTop = p.log.scrollHeight;
}
// ---------- queued messages (chat:queue push {sid, items:[{id,text,files}]}; same calls as src/chat/composer/Queue.jsx) ----------
function setQueue(sid, items) { const p = panes.get(sid); if (!p) return; p.queue = items || []; if (!p.qedit) renderQueue(p); }
function renderQueue(p) {
  p.qbox.replaceChildren(); p.qbox.hidden = !p.queue.length;
  for (const it of p.queue) {
    const r = el('div', 'qrow'), txt = (it.text || '').trim() || (it.files || []).map((f) => f.name).join(', ') || 'Attachment', t = el('span', 'qt', txt); t.title = txt;
    const go = el('button', 'btn sm ghost', 'Send now'), ed = el('button', 'btn sm ghost', 'Edit'), del = el('button', 'btn sm ghost', 'Delete queued message');
    go.title = 'Interrupt current work, then send this message'; go.onclick = () => call('chat:queue-interrupt-send', p.sid, it.id);
    del.onclick = () => call('chat:queue-delete', p.sid, it.id);
    ed.onclick = () => {
      p.qedit = it.id; const i = el('input', 'qedit'); i.value = it.text || ''; i.setAttribute('aria-label', 'Edit queued message'); t.replaceWith(i); ed.hidden = go.hidden = true; i.focus();
      const end = () => { p.qedit = null; renderQueue(p); };
      i.onkeydown = async (e) => { e.stopPropagation(); if (e.key === 'Escape') end(); else if (e.key === 'Enter') { const ok = i.value.trim() && await call('chat:queue-edit', p.sid, it.id, i.value, it.files || []); if (!ok) notice(p.sid, 'Could not edit the queued message.'); end(); } };
      i.onblur = () => p.qedit && end();
    };
    r.append(t, go, ed, del); p.qbox.append(r);
  }
}
function syncWork(p) {
  const w = working.has(p.sid); p.work.hidden = !w; p.root.classList.toggle('busy', w);
  const stop = w && !p.spawn && !p.ta.value.trim(); p.send.classList.toggle('stop', stop); p.send.replaceChildren(ic(stop ? 'stop' : 'up'));
  p.send.setAttribute('aria-label', stop ? 'Stop' : 'Send'); tick(p); syncSessionState(p);
}
const liveStatus = new Map(), routeHops = new Map(Object.entries(store.flow.hops || {}));
function tick(p) { if (!working.has(p.sid)) return; p.work.hidden = false; p.wt.textContent = `${liveStatus.get(p.sid) || 'Starting agent'} · ${dur(Date.now() - (p.workStart || Date.now()))}`; }
setInterval(() => { panes.forEach(tick); }, 1000);
// drag files/images from the OS onto a chat: same chat:attach upload as src/chat/Composer.jsx (base64, 25 MB cap)
function renderChips(p) {
  p.chips.replaceChildren(); p.chips.hidden = !p.files.length;
  p.files.forEach((f, i) => { const c = el('span', 'chip2'); if (f.previewUrl) { const im = el('img'); im.src = f.previewUrl; im.alt = ''; c.append(im); } c.append(el('span', '', f.name), icb('ico sm', 'x', 'Remove ' + f.name, () => { p.files.splice(i, 1); renderChips(p); })); p.chips.append(c); });
}
function dropFiles(p) {
  const root = p.root, has = (e) => [...(e.dataTransfer?.types || [])].includes('Files'); let n = 0;
  root.addEventListener('dragenter', (e) => { if (has(e)) { e.preventDefault(); n++; root.classList.add('dropf'); } });
  root.addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); });
  root.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; root.classList.remove('dropf'); } });
  root.addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); n = 0; root.classList.remove('dropf'); attachFiles(p, [...e.dataTransfer.files]); });
  // Ctrl+V: pasted images/files attach the same way (screenshots arrive as unnamed "image.png")
  p.ta.addEventListener('paste', (e) => {
    const fs = [...(e.clipboardData?.files || [])]; if (!fs.length) return; e.preventDefault();
    attachFiles(p, fs.map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `pasted-${Date.now()}-${i}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type }))));
  });
}
async function attachFiles(p, list) {
  {
    for (const f of list) {
      if (f.size > 25e6) { notice(p.sid, `${f.name} is over the 25 MB limit`); continue; }
      const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1] || ''); fr.onerror = () => r(''); fr.readAsDataURL(f); });
      const a = b64 && await call('chat:attach', f.name, b64); if (a) p.files.push(a); else notice(p.sid, `Could not attach ${f.name}`);
    }
    renderChips(p);
  }
}
async function submit(p) {
  const text = p.ta.value.trim(); if (!text && !p.files.length) return;
  // A deliberate new message restarts this connected conveyor, including its return paths.
  const component = Flow.components(p.G.flows).find(ids => ids.includes(p.sid)) || [p.sid];
  for (const id of component) { routeHops.delete(id); delete (store.flow.hops ||= {})[id]; delete (store.flow.paused ||= {})[id]; panes.get(id)?.log.querySelectorAll('.flow-pause').forEach(n => n.remove()); }
  store.flow.capped = {}; Flow.resetCounts?.(store.flow); // a new message restarts the arrow caps
  save(); p.ta.value = ''; setDraft(p.sid, ''); p.ta.style.height = 'auto';
  if (p.spawn) { // ponytail: ownership is UI-only (localStorage); backend has no session->session parent
    const s = sess(p.sid), child = await call('sessions:create', s.projectId, text.slice(0, 40));
    if (!child) return; p.spawn = false; setPlaceholder(p);
    const G = p.G, g = G.layout[p.sid]; H(G); assign(child.id, G); G.ownerLinks.push([p.sid, child.id]); awaiting.add(child.id); G.layout[child.id] = slotNext(G, g); save(); setTimeout(clearOverlaps, 0);
    await refreshTree(); if (mg === G) openPane(child.id); call('chat:send', child.id, text, [], {}); return;
  }
  const files = p.files; p.files = []; renderChips(p); relayEmit('user-message', { sid: p.sid }); call('chat:send', p.sid, text, files, { queue: true }); // main queues it (and pushes chat:queue) while the chat is busy
}

// ---------- links ----------
const curve = (x1, y1, x2, y2) => { const dx = Math.max(40, Math.abs(x2 - x1) / 2); return `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`; };
// box-to-box connector: leaves/enters on the facing sides, control points along each side's normal
// Strict routing: every connector is right-angled with rounded corners (no curves). A* over the grid made of box edges, with a bend penalty;
// ports and middle segments are spread into 10px lanes against everything already drawn in this pass (laneCtx, set by drawLinks).
let laneCtx = null; const LANE = 10, BEND = 24;
function claimPort(p, n, box) { // nearest free port on this side, spreading along the side in LANE steps
  const t = { x: -n.y, y: n.x }, lo = n.x ? box.y + 6 : box.x + 6, hi = n.x ? box.y + box.h - 6 : box.x + box.w - 6;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
    const q = { x: p.x + t.x * k * LANE, y: p.y + t.y * k * LANE }, c = n.x ? q.y : q.x; if (c < lo || c > hi) continue;
    if (!laneCtx.ports.some(o => Math.hypot(o.x - q.x, o.y - q.y) < LANE - 1)) { laneCtx.ports.push(q); return q; }
  }
  return p;
}
const segOf = (p, q) => (p.y === q.y ? { h: true, c: p.y, a: Math.min(p.x, q.x), b: Math.max(p.x, q.x) } : { h: false, c: p.x, a: Math.min(p.y, q.y), b: Math.max(p.y, q.y) });
const segClash = (g) => laneCtx.segs.some(o => o.h === g.h && Math.abs(o.c - g.c) < LANE - 1 && Math.min(o.b, g.b) - Math.max(o.a, g.a) > 1);
const segCross = (a, b, r) => { // axis-aligned segment strictly through a rectangle
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  return x1 > r.x && x0 < r.x + r.w && y1 > r.y && y0 < r.y + r.h && (x1 > x0 ? y0 > r.y && y0 < r.y + r.h : x0 > r.x && x0 < r.x + r.w);
};
function link(A, B, f = 0.5, paired = false, obstacles = []) { // f: where along A's facing side the line starts (0..1), so sibling lines fan out
  const ac = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, bc = { x: B.x + B.w / 2, y: B.y + B.h / 2 }, gx = Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w)), gy = Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h));
  let s, e, ns, ne;
  if (gx >= gy) { const r = bc.x >= ac.x; s = { x: r ? A.x + A.w : A.x, y: A.y + A.h * f }; e = { x: r ? B.x : B.x + B.w, y: bc.y }; ns = { x: r ? 1 : -1, y: 0 }; ne = { x: r ? -1 : 1, y: 0 }; }
  else { const d = bc.y >= ac.y; s = { x: A.x + A.w * f, y: d ? A.y + A.h : A.y }; e = { x: bc.x, y: d ? B.y : B.y + B.h }; ns = { x: 0, y: d ? 1 : -1 }; ne = { x: 0, y: d ? -1 : 1 }; }
  // The local tangent flips on the return trip, placing reciprocal arrows on opposite sides.
  const tangent = { x: -ns.y, y: ns.x }, lane = paired ? Math.min(32, (ns.x ? Math.min(A.h, B.h) : Math.min(A.w, B.w)) / 6) : 0;
  s = { x: s.x + tangent.x * lane, y: s.y + tangent.y * lane }; e = { x: e.x + tangent.x * lane, y: e.y + tangent.y * lane };
  if (laneCtx) { s = claimPort(s, ns, A); e = claimPort(e, ne, B); }
  const ee = { x: e.x + ne.x * 6, y: e.y + ne.y * 6 }; // stop short so the head sits on the edge
  const start = { x: s.x + ns.x * 16, y: s.y + ns.y * 16 }, end = { x: ee.x + ne.x * 10, y: ee.y + ne.y * 10 };
  const clearance = paired ? (ns.x + ns.y > 0 ? 8 : 20) : 8, inflate = (r, c) => ({ x: r.x - c, y: r.y - c, w: r.w + 2 * c, h: r.h + 2 * c });
  const inside = (p, r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
  const search = (rects) => { // -> polyline start..end, or null
    const xs = [...new Set([start.x, end.x, ...rects.flatMap(r => [r.x, r.x + r.w])])].sort((a, b) => a - b), ys = [...new Set([start.y, end.y, ...rects.flatMap(r => [r.y, r.y + r.h])])].sort((a, b) => a - b);
    const nx = xs.length, xi = new Map(xs.map((v, i) => [v, i])), yi = new Map(ys.map((v, i) => [v, i])), pos = i => ({ x: xs[i % nx], y: ys[Math.floor(i / nx)] });
    const first = yi.get(start.y) * nx + xi.get(start.x), last = yi.get(end.y) * nx + xi.get(end.x), cost = new Map([[first, 0]]), prev = new Map(), done = new Set(), heap = [[0, first]];
    const hpush = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const hpop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const blocked = (a, b) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; return rects.some(r => mx > r.x && mx < r.x + r.w && my > r.y && my < r.y + r.h); };
    while (heap.length) {
      const at = hpop()[1]; if (done.has(at)) continue; if (at === last) break; done.add(at);
      const a = pos(at), x = at % nx, y = Math.floor(at / nx), pv = prev.has(at) ? pos(prev.get(at)) : null, dir = pv ? { x: Math.sign(a.x - pv.x), y: Math.sign(a.y - pv.y) } : ns;
      for (const next of [x > 0 ? at - 1 : -1, x + 1 < nx ? at + 1 : -1, y > 0 ? at - nx : -1, y + 1 < ys.length ? at + nx : -1]) {
        if (next < 0 || done.has(next)) continue; const b = pos(next); if (blocked(a, b)) continue;
        const nd = { x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) }, c = cost.get(at) + Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + (nd.x === dir.x && nd.y === dir.y ? 0 : BEND);
        if (c >= (cost.get(next) ?? Infinity)) continue; cost.set(next, c); prev.set(next, at); hpush([c + Math.abs(b.x - end.x) + Math.abs(b.y - end.y), next]);
      }
    }
    if (!cost.has(last)) return null; const out = [end]; for (let i = last; i !== first;) { i = prev.get(i); out.unshift(pos(i)); } return out;
  };
  const others = obstacles.map(r => inflate(r, clearance)), ab = [A, B].map(r => inflate(r, 16));
  // Overlapping boxes can cover a port: retry without the obstacles that cover it (they become one merged shape with the boxes), then without the box margins, then a plain Z.
  let path = search([...others, ...ab]) || search([...others.filter(r => !inside(start, r) && !inside(end, r)), ...ab.filter(r => !inside(start, r) && !inside(end, r))]) || search(others.filter(r => !inside(start, r) && !inside(end, r)));
  if (!path) { const hz = !!ns.x, mid = hz ? { x: (s.x + ee.x) / 2 } : { y: (s.y + ee.y) / 2 }; path = hz ? [start, { x: mid.x, y: start.y }, { x: mid.x, y: end.y }, end] : [start, { x: start.x, y: mid.y }, { x: end.x, y: mid.y }, end]; }
  let route = [s, ...path, ee];
  const keep = (rt) => rt.filter((p, i) => !i || i === rt.length - 1 || (p.x - rt[i - 1].x) * (rt[i + 1].y - p.y) !== (p.y - rt[i - 1].y) * (rt[i + 1].x - p.x));
  let bends = keep(route).filter((p, i, a) => !i || p.x !== a[i - 1].x || p.y !== a[i - 1].y);
  if (laneCtx) { // spread middle segments that would draw on top of an earlier arrow
    const hard = [...obstacles, A, B]; // the ports sit on the box edges, so no margin here
    for (let i = 1; i <= bends.length - 3; i++) {
      const p = bends[i], q = bends[i + 1], hz = p.y === q.y; if (!segClash(segOf(p, q))) continue;
      for (const k of [1, -1, 2, -2, 3, -3]) {
        const d = k * LANE, p2 = hz ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y }, q2 = hz ? { x: q.x, y: q.y + d } : { x: q.x + d, y: q.y }, a = bends[i - 1], b = bends[i + 2];
        const keepDir = (u, v, u2, v2) => (hz ? (v.x - u.x) * (v2.x - u2.x) > 0 : (v.y - u.y) * (v2.y - u2.y) > 0); // neighbours keep their direction
        if (!keepDir(a, p, a, p2) && (hz ? a.x !== p.x : a.y !== p.y)) { /* neighbour is perpendicular: its length changes along d */ }
        const nb1 = hz ? (p2.y - a.y) * (p.y - a.y) > 0 : (p2.x - a.x) * (p.x - a.x) > 0, nb2 = hz ? (q2.y - b.y) * (q.y - b.y) > 0 : (q2.x - b.x) * (q.x - b.x) > 0;
        if (!nb1 || !nb2 || segClash(segOf(p2, q2)) || hard.some(r => segCross(a, p2, r) || segCross(p2, q2, r) || segCross(q2, b, r))) continue;
        bends[i] = p2; bends[i + 1] = q2; break;
      }
    }
    for (let i = 1; i < bends.length; i++) laneCtx.segs.push(segOf(bends[i - 1], bends[i]));
  }
  let d = `M${bends[0].x} ${bends[0].y}`;
  for (let i = 1; i < bends.length - 1; i++) {
    const a = bends[i - 1], b = bends[i], c = bends[i + 1], before = Math.hypot(b.x - a.x, b.y - a.y), after = Math.hypot(c.x - b.x, c.y - b.y), radius = Math.min(8, before / 2, after / 2);
    const p = { x: b.x + (a.x - b.x) * radius / before, y: b.y + (a.y - b.y) * radius / before }, q = { x: b.x + (c.x - b.x) * radius / after, y: b.y + (c.y - b.y) * radius / after };
    d += `L${p.x} ${p.y}Q${b.x} ${b.y} ${q.x} ${q.y}`;
  }
  d += `L${bends.at(-1).x} ${bends.at(-1).y}`;
  const segs = bends.slice(1).map((q, i) => [bends[i], q]).sort((m, n) => Math.hypot(n[1].x - n[0].x, n[1].y - n[0].y) - Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y)), lg = segs[0] || [s, ee];
  return { d, s, e, label: { x: (lg[0].x + lg[1].x) / 2, y: (lg[0].y + lg[1].y) / 2 - 9, anchor: 'middle' }, points: bends, longest: lg };
}
const svgEl = (t, at) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at) n.setAttribute(k, at[k]); return n; };
// geometry from the element actually on screen (layout can lag behind a drag/resize); falls back to the saved layout
let boxMemo = null; // one layout read per box per arrow pass: appending SVG between reads would force a reflow each time
const boxOf = (id) => { if (boxMemo?.has(id)) return boxMemo.get(id); const b = boxOf0(id); boxMemo?.set(id, b); return b; };
const boxOf0 = (id) => { const n = (panes.get(id) || cards.get(id))?.root; return n && n.offsetWidth ? { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight } : mg.layout[id]; };
const hitRect = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const pathPoints = (d) => { const p = svgEl('path', { d }), n = p.getTotalLength(), k = Math.max(2, Math.ceil(n / 10)); return Array.from({ length: k + 1 }, (_, i) => p.getPointAtLength(n * i / k)); }; // sampled points of a route, for label placement
function drawLinks() { laneCtx = { ports: [], segs: [] }; boxMemo = new Map(); try { drawLinks0(); } finally { laneCtx = null; boxMemo = null; } }
function drawLinks0() {
  const svg = $('#links'); svg.replaceChildren(); if (!mg) return;
  svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="4" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 1 9 5 0 9 2.2 5z"/></marker></defs>';
  const routeBoxes = [...new Set([...panes.keys(), ...cards.keys()])].map(id => [id, boxOf(id)]).filter(([, b]) => b);
  const obstaclesFor = (from, to) => { // only boxes near the arrow can matter; routing against hundreds of far-away cards made every redraw quadratic
    const A = boxOf(from), B = boxOf(to), M = 400, near = A && B ? { x: Math.min(A.x, B.x) - M, y: Math.min(A.y, B.y) - M, w: Math.abs(A.x - B.x) + Math.max(A.w, B.w) + 2 * M, h: Math.abs(A.y - B.y) + Math.max(A.h, B.h) + 2 * M } : null;
    const mx = A && B ? (A.x + B.x) / 2 : 0, my = A && B ? (A.y + B.y) / 2 : 0, d2 = (b) => (b.x + b.w / 2 - mx) ** 2 + (b.y + b.h / 2 - my) ** 2;
    return routeBoxes.filter(([id, b]) => id !== from && id !== to && (!near || hitRect(near, b))).sort(([, p], [, q]) => d2(p) - d2(q)).slice(0, 12).map(([, b]) => ({ x: b.x - 16, y: b.y - 16, w: b.w + 32, h: b.h + 32 })); };
  for (const [id, c] of cards) {
    if (!['file', 'preview'].includes(c.a.type) || !panes.has(c.a.sid)) continue;
    const A = boxOf(c.a.sid), B = boxOf(id);
    if (A && B) svg.append(svgEl('path', { d: link(A, B, 0.5, false, obstaclesFor(c.a.sid, id)).d, class: 'flow artifact-link', 'marker-end': 'url(#ah)' }));
  }
  for (const [a, b] of mg.ownerLinks) {
    const A = boxOf(a), B = boxOf(b); if (!A || !B || !panes.has(a) || !panes.has(b)) continue;
    const sib = mg.ownerLinks.filter(([o, c]) => o === a && panes.has(c)).map(([, c]) => c).sort((p, q) => (boxOf(p)?.y - boxOf(q)?.y) || (p < q ? -1 : 1)); // children top-to-bottom
    svg.append(svgEl('path', { d: link(A, B, (sib.indexOf(b) + 1) / (sib.length + 1), false, obstaclesFor(a, b)).d, class: working.has(b) ? 'own live' : 'own', 'data-from': a, 'data-to': b })); // live: the child is working on what the owner prompted
  }
  const waits = new Set(), drawn = [];
  for (const f of mg.flows) {
    const A = boxOf(f.from), B = boxOf(f.to); if (!A || !B || !(panes.has(f.from) || cards.has(f.from)) || !(panes.has(f.to) || cards.has(f.to))) continue;
    const paired = mg.flows.some(other => other.from === f.to && other.to === f.from);
    const L = link(A, B, 0.5, paired, obstaclesFor(f.from, f.to)), d = L.d, hit = svgEl('path', { d, class: 'fhit', 'data-id': f.id }), line = svgEl('path', { d, class: 'flow' + (working.has(f.from) && !f.off ? ' busy' : '') + (f.off ? ' link-off' : '') + (store.flow.capped?.[f.id] ? ' link-capped' : ''), 'marker-end': 'url(#ah)' });
    hit.onclick = (e) => { e.stopPropagation(); editFlow(mg, f); };
    hit.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); menu(e, [['Edit condition and prompt', () => editFlow(mg, f)], ['Delete arrow', () => delFlow(f.id)]]); };
    hit.onpointerenter = () => line.classList.add('hot'); hit.onpointerleave = () => line.classList.remove('hot');
    svg.append(line, svgEl('circle', { cx: L.s.x, cy: L.s.y, r: 3, class: 'fdot' }), hit);
    drawn.push({ f, L, hit, pts: pathPoints(d) });
  }
  for (const l of mg.skillLinks || []) {
    const A = boxOf(l.from), B = boxOf(l.to); if (!A || !B || !cards.has(l.from) || !panes.has(l.to)) continue;
    const d = link(A, B, 0.5, false, obstaclesFor(l.from, l.to)).d, hit = svgEl('path', { d, class: 'fhit', 'data-skill': l.id }), t = svgEl('title', {});
    t.textContent = `${mg.cards.find((c) => artId(c) === l.from)?.name || 'Skill'} → ${nameOf(l.to)} (right-click to remove)`; hit.append(t);
    hit.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); menu(e, [['Remove skill from this chat', () => delSkillLink(l.id)]]); };
    svg.append(svgEl('path', { d, class: 'flow skill-link', 'marker-end': 'url(#ah)' }), hit);
  }
  // Labels go after every route exists: first free spot along the arrow, either side, clear of boxes, other labels and lines.
  const boxes = [...panes.keys(), ...cards.keys()].map(boxOf).filter(Boolean), taken = [];
  const free = (r) => !boxes.some(b => hitRect(r, b)) && !taken.some(t => hitRect(r, t)) && !drawn.some(o => o.pts.some(p => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h));
  // width is measured from the rendered text plus the 5px stroke halo; returns null when no spot is free (label is then skipped)
  const place = (node, spots) => { svg.append(node); const w = (node.getBBox().width || node.textContent.length * 7) + 6, at = spots.map(([x, y]) => ({ x: x - w / 2, y: y - 8, w, h: 16 })), r = at.find(free); if (!r) { node.remove(); return null; } taken.push(r); node.setAttribute('x', r.x + w / 2); node.setAttribute('y', r.y + 12); return r; };
  for (const { f, L, hit, pts } of drawn) {
    const caption = f.condition || (f.prompt ? 'Prompt' : 'Always'), text = caption.length > 38 ? caption.slice(0, 35) + '…' : caption;
    const spots = [], lg = L.longest, vert = lg && lg[0].x === lg[1].x; // longest straight segment first: beside it, then along the rest of the arrow
    if (lg) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) { const p = { x: lg[0].x + (lg[1].x - lg[0].x) * t, y: lg[0].y + (lg[1].y - lg[0].y) * t }; if (vert) for (const dx of [50, 90, 130]) spots.push([p.x + dx, p.y], [p.x - dx, p.y]); else for (const dy of [11, 22, 33]) spots.push([p.x, p.y - dy], [p.x, p.y + dy]); }
    for (const dy of [11, 22, 33, 44]) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85]) { const p = pts[Math.round(t * (pts.length - 1))]; spots.push([p.x, p.y - dy], [p.x, p.y + dy]); }
    const label = svgEl('text', { 'text-anchor': 'middle', class: 'flow-label' }); label.textContent = text; label.onclick = hit.onclick;
    const title = svgEl('title', {}); title.textContent = 'Edit arrow: ' + caption; label.append(title); if (!place(label, spots)) { const t2 = svgEl('title', {}); t2.textContent = caption; hit.append(t2); } // no free spot: show the condition as a hover tooltip on the arrow
    if (Flow.srcs(mg.flows, f.to).length > 1 && Flow.waitsForAll(mg.flows, f.to) && panes.has(f.to) && !waits.has(f.to)) {
      waits.add(f.to); const spotsW = [];
      for (const dy of [-12, 12, -26, 26]) for (const dx of [0, -50, 50, -90, 90]) spotsW.push([L.e.x + dx, L.e.y + dy]);
      const t = svgEl('text', { 'text-anchor': 'middle', class: 'wait' }); t.textContent = 'Wait for all'; if (!place(t, spotsW)) { const old = hit.querySelector('title'); if (old) old.textContent += ' · Wait for all'; else { const t2 = svgEl('title', {}); t2.textContent = 'Wait for all'; hit.append(t2); } }
    }
  }
}

// ---------- flows: arrows between chats (and into outputs cards) ----------
const sink = (id) => /^(o|pk):/.test(String(id)); // outputs and pick cards take every answer raw
function addFlow(G, from, to) {
  const card = (id) => sink(id) && G.cards.some((c) => artId(c) === id);
  if (!G || !to || to === from || !(G.sessionIds.includes(from) || (from.startsWith('pk:') && card(from))) || !(G.sessionIds.includes(to) || card(to))) return false;
  if (G.flows.some((f) => f.from === from && f.to === to)) return false;
  H(G); G.flows.push({ id: uid(), from, to }); save(); linksSoon(); relayEmit('flow-added', { from, to }); return true;
}
function addSkillLink(G, from, to) {
  if (!G || !to || !G.sessionIds.includes(to) || !G.cards.some((c) => artId(c) === from)) return false;
  G.skillLinks ||= []; if (G.skillLinks.some((l) => l.from === from && l.to === to)) return false;
  H(G); G.skillLinks.push({ id: uid(), from, to }); save(); linksSoon(); cards.get(from)?.render?.(); return true;
}
function delSkillLink(id) { if (!mg) return; H(mg); const l = (mg.skillLinks || []).find((x) => x.id === id); mg.skillLinks = (mg.skillLinks || []).filter((x) => x.id !== id); save(); linksSoon(); if (l) cards.get(l.from)?.render?.(); }
// Text added to each message a chat receives while skill cards are linked to it (hidden from the chat view by visibleUserText).
function skillInstructions(sid) {
  const list = [];
  for (const G of store.groups) if (G.sessionIds.includes(sid)) for (const l of G.skillLinks || []) if (l.to === sid) { const c = G.cards.find((x) => artId(x) === l.from); if (c && !list.includes(c)) list.push(c); }
  if (!list.length) return '';
  return '\n\nRelay required skills for this step (assigned to this chat on the canvas; apply every one of them in this turn and say which you used):\n' +
    list.map((c) => `- ${c.name?.trim() || 'Skill'}${c.skill ? ` (use the installed skill "${c.skill}")` : ''}${c.text?.trim() ? ':\n' + c.text.trim().replace(/^/gm, '  ') : ''}`).join('\n');
}
// Live working/idle state of the chats this chat's arrows lead to, so it can hand work to someone free.
function chatStatus(sid) {
  const to = [...new Set(store.groups.flatMap((g) => g.flows.filter((f) => f.from === sid && g.sessionIds.includes(f.to)).map((f) => f.to)))].filter((id) => id !== sid && sess(id));
  if (!to.length) return '';
  return '\n\nRelay chat status (live when this message was sent; a working chat queues new input until it finishes):\n' +
    to.map((id) => { const q = panes.get(id)?.queue?.length || 0; return `- ${nameOf(id)} (${id}): ${working.has(id) ? 'WORKING' : 'idle'}${q ? `, ${q} message${q === 1 ? '' : 's'} queued` : ''}`; }).join('\n') +
    '\nPrefer handing new work or fixes to an idle chat; only send to a working chat when no idle chat fits.';
}

// Input cards collect missing data without turning questions into conveyor results.
function inputQuestions(m) {
  if (!m || m.progress || ['user', 'system'].includes(m.from)) return [];
  let fenced = false;
  for (const line of String(m.text || '').split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line.startsWith('@input ')) continue;
    try {
      const data = JSON.parse(line.slice(7));
      if (Array.isArray(data.questions)) {
        const qs = data.questions.slice(0, 20).filter(q => typeof q === 'string' && q.trim()).map(q => ({ label: q.trim().slice(0, 2000), value: '' }));
        if (qs.length) return qs;
      }
    } catch {} // An invalid command stays visible; the normal ask-user fallback still works.
  }
  return m.askUser ? [{ label: cleanInputText(m.text).trim() || 'What information should the agent use?', value: '', options: (m.options || []).filter(o => typeof o === 'string').slice(0, 10) }] : [];
}
function cleanInputText(text) {
  let fenced = false;
  return String(text || '').split(/\r?\n/).filter(line => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return true; }
    if (fenced || !line.startsWith('@input ')) return true;
    try { const q = JSON.parse(line.slice(7)).questions; if (Array.isArray(q) && q.some(x => typeof x === 'string' && x.trim())) return false; } catch {}
    return true;
  }).join('\n').trim();
}
function inputInstructions(sid) {
  if (!store.groups.some(g => !g.auto && g.sessionIds.includes(sid))) return '';
  return RelayAutonomy.inputBlock(); // chats never ask the user: a decision goes to the boss, only credentials reach you (autonomy.js)
}
function addInput(G, x, y) {
  // One shared inbox per canvas keeps agents' requests together.
  const existing = G.cards.find(c => c.type === 'input');
  if (existing) { if (mg === G) reveal(artId(existing)); return artId(existing); }
  H(G); const a = { type: 'input', id: uid(), requests: [] }; G.cards.push(a);
  const id = artId(a); G.layout[id] = { x, y, w: 390, h: 470 }; save();
  if (mg === G) reconcile(); renderSide(); return id;
}
function captureInput(sid, m) {
  if (!m || m.progress || ['user', 'system'].includes(m.from)) return false;
  const questions = inputQuestions(m);
  const G = store.groups.find(g => !g.auto && g.sessionIds.includes(sid)); if (!G) return false;
  let a = G.cards.find(c => c.type === 'input');
  if (!questions.length) {
    // An answer typed directly in chat may already have satisfied the request.
    let changed = false;
    for (const r of a?.requests || []) if (r.sid === sid && r.status === 'pending' && m.at > r.at) { r.status = 'resolved'; changed = true; }
    if (changed) { save(); if (mg === G) cards.get(artId(a))?.render?.(); }
    return false;
  }
  // D24: questions go to the boss; only sign-in or credentials reach the human's Input card. No boss (or the boss itself asking): the card, as before.
  const boss = G.sessionIds.includes(store.boss) && store.boss !== sid ? store.boss : null, secret = questions.some(q => /pass(word|code)|sign.?in|log.?in|credential|api.?key|token|secret|2fa|verification code|otp/i.test(q.label));
  if (boss && !secret) {
    if ((store.flow.asked ||= {})[sid] === m.at) return true; store.flow.asked[sid] = m.at; save();
    recovery({ sid, kind: 'ask' }); call('chat:send', boss, `Question from ${nameOf(sid)} (chat ${sid}). Answer it yourself from the project context. Reply with ONLY: @answer-for ${sid} <your answer>.\n\n` + questions.map(q => '- ' + q.label).join('\n'), [], { queue: true }); return true;
  }
  if (!a) { const r = G.layout[sid]; const pos = r ? slotNext(G, { ...r, w: 390, h: 470 }) : findSpot(G, 390, 470); addInput(G, pos.x, pos.y); a = G.cards.find(c => c.type === 'input'); }
  a.requests ||= [];
  if (a.requests.some(r => r.sid === sid && r.at === m.at)) return true;
  // A newer question from this chat replaces an unanswered older one.
  for (const r of a.requests) if (r.sid === sid && r.status === 'pending') r.status = 'superseded';
  a.requests.push({ id: uid(), sid, at: m.at, questions, status: 'pending' }); save();
  if (mg === G) { cards.get(artId(a))?.render?.(); showEmpty(); }
  return true;
}
const inputSending = new Set();
async function sendInput(c, request) {
  if (request.status !== 'pending' || inputSending.has(request.id) || request.questions.some(q => !q.value.trim())) return;
  if (!c.G.sessionIds.includes(request.sid) || !sess(request.sid)) { request.error = 'The requesting chat is no longer on this canvas.'; c.render(); return; }
  inputSending.add(request.id); delete request.error; c.render();
  const text = 'Here is the missing data you requested:\n\n' + request.questions.map(q => `${q.label}\n${q.value.trim()}`).join('\n\n') + '\n\nContinue your task using these answers.';
  const result = await call('chat:send', request.sid, text, [], { queue: true });
  inputSending.delete(request.id);
  if (result === null || result === false) request.error = 'Could not send answers. Your data is saved. Try again.';
  else { request.status = 'sent'; request.sentAt = Date.now(); }
  save(); if (cards.get(c.id) === c) c.render();
}
function fillInput(c, body) {
  body.classList.add('inputbody');
  c.render = () => {
    body.replaceChildren(); const requests = c.a.requests || [], pending = requests.filter(r => r.status === 'pending');
    const intro = el('p', 'input-intro', pending.length ? `${pending.length} request${pending.length === 1 ? '' : 's'} waiting for your answers` : 'Agents add questions here when they need information. Your answers go back to the chat that asked.');
    body.append(intro);
    for (const r of [...requests].reverse()) {
      const form = el('form', 'input-request'), head = el('div', 'input-head'), who = el('button', 'input-who', nameOf(r.sid)), status = el('span', 'input-state', r.status === 'sent' ? 'Answers sent' : r.status === 'resolved' ? 'Continued in chat' : r.status === 'superseded' ? 'Replaced by a newer request' : 'Needs input');
      who.type = 'button'; who.onclick = () => sess(r.sid) && openSession(r.sid); head.append(who, status); form.append(head);
      if (r.status !== 'pending') {
        const details = el('details'), summary = el('summary', '', `${r.questions.length} answer${r.questions.length === 1 ? '' : 's'}`); details.append(summary);
        for (const q of r.questions) details.append(el('strong', '', q.label), el('p', '', q.value || 'Unanswered'));
        form.append(details); body.append(form); continue;
      }
      const submit = el('button', 'btn primary input-send', inputSending.has(r.id) ? 'Sending answers...' : 'Send answers'); submit.type = 'submit';
      const update = () => { submit.disabled = inputSending.has(r.id) || r.questions.some(q => !q.value.trim()); };
      for (const [i, q] of r.questions.entries()) {
        const label = el('label', 'input-field', q.label), field = el('textarea'); field.id = 'answer-' + r.id + '-' + i; field.value = q.value; field.required = true; field.rows = 3; field.disabled = inputSending.has(r.id); field.placeholder = 'Enter your answer'; label.htmlFor = field.id; label.append(field); form.append(label);
        field.oninput = () => { q.value = field.value; delete r.error; error.textContent = ''; save(); update(); };
        if (q.options?.length) { const options = el('div', 'input-options'); for (const option of q.options) { const b = el('button', 'btn sm input-option', option); b.type = 'button'; b.disabled = inputSending.has(r.id); b.onclick = () => { field.value = q.value = option; save(); update(); field.focus(); }; options.append(b); } form.append(options); }
      }
      const error = el('p', 'input-error', r.error || ''); error.setAttribute('role', 'alert'); form.append(error, submit); update();
      form.onsubmit = e => { e.preventDefault(); sendInput(c, r); }; body.append(form);
    }
  };
  c.render();
}

let skillNames = null; // installed skill names for the skill card picker, loaded once
function addSkill(G, x, y) { H(G); const c = { type: 'skill', id: uid(), name: 'New skill', skill: '', text: '' }; G.cards.push(c); G.layout['sk:' + c.id] = { x, y, w: 340, h: 340 }; save(); if (mg === G) reconcile(); renderSide(); return 'sk:' + c.id; }
function fillSkill(c, body) {
  const a = c.a, G = c.G, name = el('input', 'skname'), pick = el('select', 'skpick'), text = el('textarea', 'sktext'), foot = el('div', 'skuse');
  body.classList.add('skbody'); name.value = a.name || ''; name.placeholder = 'Skill name'; name.setAttribute('aria-label', 'Skill name');
  text.value = a.text || ''; text.placeholder = 'Steps the agent must follow, e.g.\n1. Write a failing test first\n2. Keep the diff minimal'; text.setAttribute('aria-label', 'Skill instructions');
  pick.setAttribute('aria-label', 'Installed skill'); const opt = (v, t) => Object.assign(el('option', '', t), { value: v });
  const fillPick = (names) => { pick.replaceChildren(opt('', 'No installed skill'), ...[...new Set([...(names || []), ...(a.skill ? [a.skill] : [])])].sort().map((n) => opt(n, n))); pick.value = a.skill || ''; };
  fillPick([]); (skillNames ||= call('skills:list', G.sessionIds[0] || tree.sessions[0]?.id).then((n) => n || [])).then(fillPick);
  const edit = (k, v) => { if (a[k] === v) return; a[k] = v; saveSoon(); };
  name.oninput = () => edit('name', name.value); text.oninput = () => edit('text', text.value); pick.onchange = () => { edit('skill', pick.value); if (!name.value.trim() || name.value === 'New skill') { name.value = pick.value || name.value; edit('name', name.value); } };
  for (const n of [name, text, pick]) n.addEventListener('keydown', (e) => e.stopPropagation()); // typing never triggers canvas shortcuts
  c.render = () => { const n = (G.skillLinks || []).filter((l) => l.from === c.id && G.sessionIds.includes(l.to)).length; foot.textContent = n ? `Used by ${n} chat${n === 1 ? '' : 's'}` : 'Drag the right-hand handle onto chats that must use it'; };
  body.append(name, pick, text, foot); c.render();
}
function delFlow(id) { if (!mg) return; H(mg); mg.flows = mg.flows.filter((f) => f.id !== id); save(); linksSoon(); }
function editFlow(G, f) {
  const d = el('dialog', 'flow-editor'), form = el('form'), condition = el('textarea'), prompt = el('textarea'), foot = el('div', 'mfoot');
  d.setAttribute('aria-label', 'Edit arrow'); form.noValidate = true; form.append(el('h3', '', `${nameOf(f.from)} → ${nameOf(f.to)}`));
  const field = (title, input, hint) => { const label = el('label'); label.append(el('span', '', title), input, el('small', '', hint)); form.append(label); };
  condition.rows = 2; condition.value = f.condition || ''; condition.placeholder = 'For example: The review passed'; condition.setAttribute('aria-label', 'Follow this arrow if');
  field('Follow this arrow if', condition, 'Write a condition in plain language. Leave empty to always continue. The source agent evaluates it in its next final answer.');
  prompt.rows = 4; prompt.value = f.prompt || ''; prompt.placeholder = 'For example: Fix the issues listed in this review, then request another review.'; prompt.setAttribute('aria-label', 'Prompt for the next chat');
  field('Prompt for the next chat', prompt, 'The next chat receives this prompt together with the previous answer. Multiple matching arrows can run.');
  const active = el('input'), max = el('input'), join = el('select'), delay = el('input'), err = el('p', 'sterr'); err.setAttribute('role', 'alert');
  active.type = 'checkbox'; active.checked = !f.off; active.setAttribute('aria-label', 'Active');
  const act = el('label', 'flow-active'); act.append(el('span', '', 'Active'), active, el('small', '', 'Turn off to keep the arrow but stop it delivering anything.')); form.append(act);
  max.type = 'number'; max.min = 1; max.max = 100; max.step = 1; max.value = f.max || ''; max.placeholder = '12 (default)'; field('Max repeats', max, 'Blank uses the default: review loops pause after 12 automatic steps. Set 1 to 100 to cap this arrow instead; it pauses and names the arrow when the cap is reached.');
  for (const [v, t] of [['all', 'Wait for all'], ['each', 'Run on each']]) { const o = el('option', '', t); o.value = v; join.append(o); } join.value = f.wait === 'each' ? 'each' : 'all'; field('Join behaviour', join, 'When several arrows lead into one chat: wait until every source has answered, or run once for each source.');
  delay.type = 'number'; delay.min = 0; delay.max = 3600; delay.step = 1; delay.value = f.delay || ''; delay.placeholder = '0'; field('Delay before sending (seconds)', delay, '0 to 3600 seconds. A pending delay is lost if Relay reloads.');
  const cancel = el('button', 'btn', 'Cancel'), ok = el('button', 'btn primary', 'Save arrow'); cancel.type = 'button'; ok.type = 'submit'; cancel.onclick = () => d.close(); form.append(err); foot.append(cancel, ok); form.append(foot); d.append(form); document.body.append(d);
  const whole = (x, lo, hi) => x.value.trim() === '' ? 0 : (/^\d+$/.test(x.value.trim()) && +x.value >= lo && +x.value <= hi ? +x.value : NaN);
  form.onsubmit = e => {
    e.preventDefault(); if (!G.flows.includes(f)) return d.close();
    const m = whole(max, 1, 100), dl = whole(delay, 0, 3600);
    if (Number.isNaN(m)) { err.textContent = 'Max repeats must be a whole number from 1 to 100, or blank.'; return max.focus(); }
    if (Number.isNaN(dl)) { err.textContent = 'Delay must be a whole number of seconds from 0 to 3600.'; return delay.focus(); }
    H(G); f.condition = condition.value.trim(); f.prompt = prompt.value.trim();
    for (const [k, v] of [['off', !active.checked], ['max', m], ['wait', join.value === 'each'], ['delay', dl]]) { if (v) f[k] = k === 'off' ? true : k === 'wait' ? 'each' : v; else delete f[k]; }
    delete (store.flow.capped ||= {})[f.id]; store.flow.pend = {}; save(); linksSoon(); d.close();
  };
  d.onclose = () => d.remove(); d.showModal(); condition.focus();
}
function flowDrag(e, from, side = 'r') {
  if (e.button || !mg) return; e.preventDefault(); e.stopPropagation(); const G = mg, skillFrom = String(from).startsWith('sk:'), A = G.layout[from], tmp = svgEl('path', { class: 'flow tmp', fill: 'none' }); $('#links').append(tmp); let tgt = null;
  const mv = (ev) => {
    const w = toWorld(ev.clientX, ev.clientY); tmp.setAttribute('d', curve(side === 'l' ? A.x - 14 : A.x + A.w + 14, A.y + A.h / 2, w.x, w.y));
    const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.pane'); if (t !== tgt) { tgt?.classList.remove('drop'); tgt = t && t.dataset.id !== from && (panes.has(t.dataset.id) || (!skillFrom && sink(t.dataset.id))) ? t : null; tgt?.classList.add('drop'); }
  };
  const up = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); tmp.remove(); tgt?.classList.remove('drop'); const id = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.pane')?.dataset.id; if (mg === G) skillFrom ? addSkillLink(G, from, id) : addFlow(G, from, id); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
// ---------- flow finished: once every chat in a flow's group is idle and nothing waits, send flow-finished exactly once ----------
const flowTimers = new Map();
function flowTouch(G) { G.flowActive = true; G.flowTouchAt = Date.now(); clearTimeout(flowTimers.get(G.id)); flowTimers.set(G.id, setTimeout(() => flowSettle(G), 2500)); } // a flow chat finished a step; wait for the next hand-off to start
function flowSettle(G) {
  if (!G.flowActive || !store.groups.includes(G)) return;
  if (holdOn(G.projectId) || G.sessionIds.some((s) => working.has(s) || awaiting.has(s)) || Object.keys(store.flow.pend || {}).length) { flowTimers.set(G.id, setTimeout(() => flowSettle(G), 2500)); return; } // still busy, held or waiting for you: try again
  G.flowActive = false; save(); /* the finish event and notification come from FlowWatch (watchTick) only */
}
async function onTurnDone(sid) { relayEmit('turn-done', { sid }); // (chat-done below carries the message) // a chat stopped working: forward its final answer along every arrow out of it, once; a subagent without an arrow reports to its owner
  const G0 = store.groups.find((g) => g.ownerLinks.some((l) => l[1] === sid)), up = G0?.ownerLinks.find((l) => l[1] === sid)?.[0], stopped = userStop.delete(sid);
  if (stopped) { watchStop(sid); if (up) { awaiting.delete(sid); reportFlush(G0, up); } return; } // stopped by the user: nothing is forwarded or reported
  const hasFlow = store.groups.some((g) => g.flows.some((f) => f.from === sid));
  const hist = (await call('chat:history', sid)) || [], m = hist.at(-1);
  if (!m || m.from === 'user' || m.from === 'system' || m.progress || m.at < (wstart.get(sid) || 0) - 2000) { if (up && !hasFlow) { awaiting.delete(sid); reportFlush(G0, up); } return; } // last message must be this turn's agent answer
  if (captureInput(sid, m) || m.askUser) return; // A question waits for its human answer; it is not a finished workstream.
  bossDirectives(sid, m);
  for (const G of store.groups) if (G.flows.some((f) => f.from === sid || f.to === sid)) flowTouch(G);
  if (!hasFlow && !up) return;
  await managementTurns.get(sid+':'+m.at);
  let text = Management.clean(stripSpawns(m.text));
  if (hasFlow && Flow.markers(m.text).length && !Flow.markers(text).length) text += '\n' + Flow.markers(m.text).map((id) => '@route ' + id).join('\n'); // the check reads what the chat showed, not a stripped copy (C3)
  if (hasFlow && !Flow.clean(text) && Flow.markers(text).length) { // a reply that is only @route lines (e.g. an error handler's re-ask): decide with them, forward the earlier answer
    const prev = hist.slice(0, -1).reverse().find((x) => x.from !== 'user' && x.from !== 'system' && !x.progress && !x.askUser && Flow.clean(Management.clean(stripSpawns(x.text))));
    if (prev) text = Flow.clean(Management.clean(stripSpawns(prev.text))) + '\n' + Flow.markers(text).map((id) => '@route ' + id).join('\n');
  }
  if (hasFlow) { for (const G of store.groups) if (G.flows.some((f) => f.from === sid)) { relayEmit('chat-done', { sid, gid: G.id, m }); route(G, sid, m.at, text); } save(); return; } // an outgoing arrow means "pass it on", not "report back"
  if (!awaiting.delete(sid)) return; // only the first answer of a subagent reports (a later follow-up in that chat does not)
  (repBuf.get(up) || repBuf.set(up, []).get(up)).push({ c: sid, name: nameOf(sid), text }); reportFlush(G0, up);
}
function reportFlush(G, up) { // send the owner one combined message once none of its subagents is still unfinished
  const kids = G.ownerLinks.filter((l) => l[0] === up).map((l) => l[1]), buf = repBuf.get(up); if (!buf?.length) return;
  if (kids.some((c) => G.sessionIds.includes(c) && (awaiting.has(c) || working.has(c)))) return;
  repBuf.delete(up); const live = buf.filter((r) => G.sessionIds.includes(r.c)); if (!live.length) return; // deleted subagents are skipped
  let cid = (G.reportCard ||= {})[up]; if (!G.cards.some((c) => artId(c) === cid)) { const o = slotNext(G, { ...(G.layout[up] || { x: 24, y: 24 }), w: 340, h: 380 }); cid = G.reportCard[up] = addOutputs(G, o.x, o.y); }
  for (const r of live) { outAdd(cid, r.name, r.text); store.outRows[cid][0].title = r.name; }
  addFlow(G, up, cid);
  call('chat:send', up, 'Results from subagents:\n\n' + live.map((r) => `### ${r.name}\n${r.text}`).join('\n\n'), [], { queue: true }); // queued by main while the owner is busy
  save();
}
// ---------- arrows: a finished answer moves on along every arrow out of its chat ----------
const nameOf = (id) => (String(id).startsWith('pk:') ? 'Pick' : sess(id)?.title || 'chat');
function flowPause(sid, text) {
  const p = panes.get(sid); if (!p || p.log.querySelector('.flow-pause')) return;
  const n = el('div', 'sys flow-pause', text); n.setAttribute('role', 'status'); p.log.append(n); p.log.scrollTop = p.log.scrollHeight;
}
function holdOn(pid) { return !!store.flow.heldProjects?.[pid]; } // Flow.hold/release own the per-project pause and its ordered queue
function heldCount(pid) { return (store.flow.queue || []).filter((o) => o.pid === pid).length; }
const holdGid = (gid) => holdOn(store.groups.find((g) => g.id === gid)?.projectId), holdSid = (sid) => holdOn(sess(sid)?.projectId);
function deliver(sid, o, key) { // send one routed message to a chat; a failed send pauses the conveyor. Each send is recorded in store.flow.out so the watchdog can retry a failed or lost one.
  key ||= uid(); const rec = (store.flow.out ||= {})[key] = { ...(store.flow.out[key] || {}), from: sid, to: o.to, o, sentAt: Date.now(), failed: false };
  return call('chat:send', o.to, o.text, [], { queue: true }).then(ok => {
    if (ok === null || ok === false) {
      rec.failed = true; const message = 'Arrow delivery failed. Check the target chat, then send a new message to continue.';
      (store.flow.paused ||= {})[sid] = message; flowPause(sid, message);
    }
    save();
  }).finally(() => watchDelivery(o.to, -1));
}
function fireWait(k) { const w = store.flow.waits?.[k]; if (!w) return; delete store.flow.waits[k]; const pid = sess(w.o.to)?.projectId; if (holdOn(pid)) (store.flow.queue ||= []).push({ ...w.o, pid }); else deliver(w.sid, w.o); save(); } // a delayed message that comes due while its project is paused waits in the queue
function setHold(G, on) { // pauses G's whole project
  if (!G) return; const pid = G.projectId;
  if (on) Flow.hold(store.flow, pid);
  else { const q = Flow.release(store.flow, pid); let paused = false; for (const o of q) paused = dispatch(store.groups.find((g) => g.sessionIds.includes(o.src)) || G, o.src, o) || paused; if (paused) flowPause(q[0].src, 'Paused after 12 automatic arrow steps. Review the results, then send a message to continue.'); } // Resume sends the queued messages in order
  save(); syncHold();
}
function syncHold() { const b = document.querySelector('#rail [data-act="hold"]'); if (!b) return; const pid = mg?.projectId, on = holdOn(pid), n = heldCount(pid), tip = on ? `Resume this project${n ? ` and send ${n} queued message${n > 1 ? 's' : ''}` : ''}` : 'Pause this project (other projects keep running)'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.dataset.tip = tip; b.setAttribute('aria-label', tip); b.replaceChildren(ic(on ? 'play' : 'pause')); if (on && n) b.append(el('span', 'hn', String(n))); }
const arrowName = (f) => `${nameOf(f.from)} → ${nameOf(f.to)}`;
function dispatch(G, sid, o) { // deliver one routed message; returns true when the 12-step limit stopped it
  if (o.to.startsWith('o:')) watchCandidate(G, o);
  else if (o.to.startsWith('pk:')) pickAdd(o.to, nameOf(o.src), o.text);
  else if (sess(o.to)) {
    const own = G.flows.find(f => f.from === sid && f.to === o.to)?.max; // an arrow's own cap replaces the general 12-step limit
    if (!own && (routeHops.get(sid) || 0) >= 12) return true;
    const hops = (routeHops.get(sid) || 0) + 1;
    routeHops.set(o.to, hops); (store.flow.hops ||= {})[o.to] = hops;
    watchDelivery(o.to, 1);
    if (o.delay > 0) { const wk = uid(); (store.flow.waits ||= {})[wk] = { due: Date.now() + o.delay * 1000, sid, o }; save(); setTimeout(() => fireWait(wk), o.delay * 1000); } // saved, so a reload re-arms it (watchdog)
    else deliver(sid, o);
  }
  return false;
}
function route(G, sid, at, text) {
  for (const f of G.flows) f.toName = nameOf(f.to); // lets @route name an arrow by its target
  const component = Flow.components(G.flows).find(ids => ids.includes(sid)) || [sid];
  if (component.some(id => store.flow.paused?.[id])) return;
  const outgoing = Flow.onDone(store.flow, G.flows, sid, at, text, nameOf, sink, G.id, G.projectId);
  let paused = false, hitCap = null;
  for (const c of outgoing.capped || []) { const f = typeof c === 'object' ? c : G.flows.find(x => x.id === c); if (f) { (store.flow.capped ||= {})[f.id] = 1; hitCap ||= f; } }
  for (const o of outgoing) if (dispatch(G, sid, o)) paused = true;
  if (hitCap) { const message = `Paused: arrow ${arrowName(hitCap)} reached its limit of ${hitCap.max} repeats. Review the results, then send a message to continue.`; (store.flow.paused ||= {})[sid] = message; flowPause(sid, message); linksSoon(); }
  else if (paused) {
    const message = 'Paused after 12 automatic arrow steps. Review the results, then send a message to continue.';
    (store.flow.paused ||= {})[sid] = message; flowPause(sid, message);
  }
  if (G.flows.some(f => f.from === sid && f.condition?.trim())) {
    if (Flow.decided(text, G.flows, sid)) { delete (store.flow.repair ||= {})[sid]; relayEmit('route-ok', { sid }); }
    else { (store.flow.repair ||= {})[sid] = { gid: G.id, at, text: Flow.clean(text) }; relayEmit('route-missing', { gid: G.id, sid, at }); }
  }
  save();
}
// ---------- recovery screens: one calm pill + one quiet notice per stall (updated in place); raw text only in a folded Details ----------
const RECOVER = { // kind -> [pill tone, pill text, notice]
  retry: ['working', 'Retrying route', (n, d) => `No route found. Asking ${n} again (${d.tries || 1} of 2).`], boss: ['done', 'Rerouted by boss', (n, d) => `Boss routed this to ${d.target || 'the next step'}.`],
  attention: ['failed', 'Needs attention', () => "Couldn't find where this goes next. The flow is paused here."], stuck: ['waiting', 'Checking in', () => 'No activity for 20 min. Nudged once.'],
  resend: ['working', 'Re-sending', (n, d) => `Handoff to ${d.target || 'the next chat'} re-sent.`], final: ['waiting', 'Waiting for result', (n) => `Asked ${n} for the final result.`],
  limit: ['waiting', 'Sent to boss', () => 'Step limit reached. The boss decides whether to continue.'], ask: ['waiting', 'Asked the boss', () => 'Question sent to the boss.'] };
const recoverUI = new Map();
function recovery(d) { // d: {sid, kind, tries?, target?, raw?}; d.kind may also be the bus's stall kind (route/stuck/handoff/delivery/final/limit) with d.action
  const kind = { route: d.action === 'boss' ? 'boss' : d.action === 'auto-none' ? 'attention' : 'retry', handoff: 'resend', delivery: 'resend' }[d.kind] || d.kind, spec = RECOVER[kind], p = panes.get(d.sid); if (!spec || !p) return;
  let u = recoverUI.get(d.sid); if (!u || !u.note.isConnected) { u = { note: el('div', 'sys recover'), pill: el('span', 'rpill') }; u.note.setAttribute('role', 'status'); recoverUI.set(d.sid, u); p.log.append(u.note); p.tt.after(u.pill); }
  const nm = nameOf(d.sid); u.pill.className = 'rpill ' + spec[0]; u.pill.textContent = spec[1]; u.pill.hidden = false; u.note.replaceChildren(spec[2](nm, d));
  if (kind === 'attention') { const pick = el('button', 'rbtn', 'Pick route'), go = el('button', 'rbtn', 'Resume'); pick.onclick = (e) => pickRoute(e, d.sid); go.onclick = () => resolveRoute(d.sid, 'none'); u.note.append(' ', pick, go); }
  if (d.raw) { const dt = el('details', 'rdetails'); dt.append(el('summary', '', 'Details'), el('pre', '', String(d.raw).slice(0, 1500))); u.note.append(dt); }
  p.log.scrollTop = p.log.scrollHeight;
}
function clearRecovery(sid) { const u = recoverUI.get(sid); if (u) { u.pill.hidden = true; u.note.remove(); recoverUI.delete(sid); } }
function resolveRoute(sid, value) { const r = (store.flow.repair || {})[sid], G = r && store.groups.find((g) => g.id === r.gid); if (!G) return; delete store.flow.repair[sid]; route(G, sid, Date.now(), r.text + '\n@route ' + value); clearRecovery(sid); }
function pickRoute(e, sid) { const r = (store.flow.repair || {})[sid], G = r && store.groups.find((g) => g.id === r.gid); if (!G) return; menu(e, [['Send to…', null], ...G.flows.filter((f) => f.from === sid).map((f) => [nameOf(f.to), () => resolveRoute(sid, f.id)]), ['Nowhere (stop here)', () => resolveRoute(sid, 'none')]]); }
RelayExt.on('stall', recovery); RelayExt.on('route-ok', (d) => clearRecovery(d.sid));
// The boss answers for another chat: "@route-for <chat> <arrow id|none>" picks its arrow, "@answer-for <chat> <text>" answers its question.
function bossDirectives(sid, m) {
  if (sid !== store.boss) return;
  for (const d of Flow.directives(m.text, 'route-for')) {
    const r = (store.flow.repair || {})[d.sid], G = r && store.groups.find((g) => g.id === r.gid); if (!G) continue;
    delete store.flow.repair[d.sid]; route(G, d.sid, m.at, r.text + '\n@route ' + d.value); const hit = G.flows.find((f) => f.from === d.sid && (String(f.id) === d.value || f.toName === d.value)); recovery({ sid: d.sid, kind: 'boss', target: hit ? nameOf(hit.to) : '' });
  }
  for (const d of Flow.directives(m.text, 'answer-for')) if (sess(d.sid) && store.groups.some((g) => g.sessionIds.includes(sid) && g.sessionIds.includes(d.sid))) call('chat:send', d.sid, 'Answer from the boss:\n' + d.value, [], { queue: true });
}

// ---------- pick card: a human chooses which answer (or which numbered/bulleted option) moves on ----------
store.pickRows ||= {};
const splitOpts = (t) => { // "1. a / - b" lists become one option per item; anything else is one option
  const re = /^\s*(?:\d+[.)]|[-*•])\s+/, out = [];
  for (const l of String(t).split('\n')) { if (re.test(l)) out.push(l.replace(re, '').trim()); else if (out.length && l.trim()) out[out.length - 1] += '\n' + l.trim(); }
  return out.length > 1 ? out : [String(t).trim()];
};
function addPick(G, x, y) { H(G); const c = { type: 'pick', id: uid() }; G.cards.push(c); G.layout['pk:' + c.id] = { x, y, w: 340, h: 300 }; save(); if (mg === G) reconcile(); renderSide(); }
function pickAdd(cid, src, text) {
  const row = (store.pickRows[cid] ||= { opts: [] }); for (const t of splitOpts(text)) if (t) row.opts.push({ id: uid(), text: t, src, at: Date.now() });
  row.opts = row.opts.slice(-100); save(); cards.get(cid)?.render?.();
}
function pickChoose(cid, o) {
  const row = store.pickRows[cid], G = store.groups.find((g) => g.cards.some((c) => artId(c) === cid)); if (!row || !G) return;
  row.last = o.text; row.opts = []; save(); cards.get(cid)?.render?.(); route(G, cid, Date.now(), o.text); save();
}
function fillPick(c, body) {
  const id = c.id, list = el('div', 'orows'); body.classList.add('out'); body.append(list);
  c.render = () => {
    const row = store.pickRows[id] || { opts: [] }; list.replaceChildren(); c.root.classList.toggle('waiting', row.opts.length > 0);
    if (!row.opts.length) { const e = el('div', 'es'); e.append(el('b', '', row.last ? 'Forwarded' : 'Waiting for answers'), el('span', '', row.last ? row.last.slice(0, 160) : 'Draw arrows in from chats, then click one option to send it on.')); return list.append(e); }
    list.append(el('div', 'pkh', 'Pick one to forward'));
    for (const o of row.opts) { const b = el('button', 'popt'); b.append(el('span', 'pt', o.text), el('small', '', o.src)); b.onclick = () => pickChoose(id, o); list.append(b); }
  };
  c.render();
}

// ---------- frames: labelled rectangles that group chats and cards ----------
const TINTS = [['Slate', '#8A8A93'], ['Blue', '#8FB0DA'], ['Green', '#6FC79A'], ['Amber', '#D9A557'], ['Rose', '#D9708A']], frames = new Map(); // id -> {f, G, root, ft}
const members = (G, f) => [...panes.keys(), ...cards.keys()].filter((k) => { const r = G.layout[k]; return r && r.x + r.w / 2 >= f.x && r.x + r.w / 2 <= f.x + f.w && r.y + r.h / 2 >= f.y && r.y + r.h / 2 <= f.y + f.h; });
function addFrame(G, x, y, w = 560, h = 380) { H(G); const f = { id: uid(), title: 'Frame', x, y, w, h, tint: 0 }; (G.frames ||= []).push(f); save(); if (mg === G) reconcileFrames(); return f; }
function frameSel(G) { const rs = msel.size ? selRects() : [G.layout[sel]].filter(Boolean); if (!rs.length) return; const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y)); addFrame(G, x - 24, y - 40, Math.max(...rs.map((r) => r.x + r.w)) - x + 48, Math.max(...rs.map((r) => r.y + r.h)) - y + 64); }
function paintFrame(o) { const f = o.f; Object.assign(o.root.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' }); o.root.style.setProperty('--ft', TINTS[f.tint | 0]?.[1] || TINTS[0][1]); o.root.dataset.id = f.id; o.ft.textContent = f.title; }
function renameFrame(o) {
  const i = el('input', 'ftin'); i.value = o.f.title; i.setAttribute('aria-label', 'Frame title'); o.ft.replaceWith(i); i.focus(); i.select(); let done = false;
  const end = (ok) => { if (done) return; done = true; const t = i.value.trim(); if (ok && t && t !== o.f.title) { H(o.G); o.f.title = t; save(); } i.replaceWith(o.ft); paintFrame(o); };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true);
}
const fitFrame = (o) => smooth(() => { fitView(cv, V(), [o.f]); applyView(); saveSoon(); });
function frameMenu(e, o) {
  menu(e, [['Rename', () => renameFrame(o)], ['Fit to frame', () => fitFrame(o)], ['Color', null], ...TINTS.map(([n], i) => [(o.f.tint | 0) === i ? [n, ic('check')] : n, () => { H(o.G); o.f.tint = i; save(); paintFrame(o); }]),
    ['Delete frame (keeps its chats and cards)', () => { H(o.G); o.G.frames = o.G.frames.filter((x) => x !== o.f); save(); reconcileFrames(); }]]);
}
function buildFrame(f) {
  const G = mg, root = el('div', 'frame'), bar = el('div', 'fttl'), ft = el('span', 'ft'), rz = el('div', 'frz'), o = { f, G, root, ft }, more = icb('ico sm', 'more', 'Frame actions', (e) => { e.stopPropagation(); frameMenu(e, o); });
  rz.title = 'Resize'; bar.append(ft, helpBtn('frame'), more); root.append(bar, rz); $('#world').prepend(root); frames.set(f.id, o); let ms = [], b0 = null, grp = null;
  const ok = (e) => !e.button && !e.target.closest('input,button') && !cv.classList.contains('tile') && !cv.classList.contains('fs');
  dragBy(bar, { ok, z: () => V().z, down: () => { b0 = { x: o.f.x, y: o.f.y }; ms = members(G, o.f).map((k) => [k, G.layout[k].x, G.layout[k].y]); grp = selGroup(G, 'fr:' + o.f.id, ms.map(([k]) => k)); }, start: () => H(G),
    move: (dx, dy) => { o.f.x = b0.x + dx; o.f.y = b0.y + dy; for (const [k, x, y] of ms) { G.layout[k].x = x + dx; G.layout[k].y = y + dy; applyGeom(panes.get(k) || cards.get(k)); } moveGroup(G, grp, dx, dy); paintFrame(o); linksSoon(); }, end: save });
  dragBy(rz, { ok, z: () => V().z, down: () => { b0 = { w: o.f.w, h: o.f.h }; }, start: () => H(G), move: (dx, dy) => { o.f.w = Math.max(160, b0.w + dx); o.f.h = Math.max(100, b0.h + dy); paintFrame(o); }, end: save });
  ft.ondblclick = () => renameFrame(o); bar.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); frameMenu(e, o); };
  return o;
}
function reconcileFrames() {
  if (mg) mg.frames ||= [];
  const want = new Map((mg?.frames || []).map((f) => [f.id, f]));
  for (const [id, o] of [...frames]) if (!want.has(id) || o.G !== mg) { o.root.remove(); frames.delete(id); }
  for (const f of want.values()) { const o = frames.get(f.id) || buildFrame(f); o.f = f; paintFrame(o); }
}

// ---------- outputs card ----------
function addOutputs(G, x, y) { H(G); const c = { type: 'outputs', id: uid() }; G.cards.push(c); G.layout['o:' + c.id] = { x, y, w: 340, h: 380 }; save(); if (mg === G) reconcile(); renderSide(); return 'o:' + c.id; }
function outAdd(cid, src, text) {
  const rows = (store.outRows[cid] ||= []), line = String(text).split('\n').map((l) => l.replace(/^[#*>\-\s]+/, '').trim()).find(Boolean) || 'Answer';
  rows.unshift({ id: uid(), title: line.slice(0, 80), src, at: Date.now(), kept: false, text: String(text) });
  while (rows.length > 200) { const i = rows.findLastIndex((r) => !r.kept); rows.splice(i < 0 ? rows.length - 1 : i, 1); }
  save(); cards.get(cid)?.render?.();
}
function fillOutputs(c, body) {
  const watch = el('button', 'btn', 'Watch this flow'); watch.type = 'button'; watch.onclick = () => openFlowWatch(c.G, c.id); body.append(watch);
  const id = c.id, bar = el('div', 'ofil'), list = el('div', 'orows'), fin = el('div', 'ofin'), bAll = el('button', 'seg', 'All'), bKept = el('button', 'seg', 'Kept'), cnt = el('small'); let filter = 'all';
  body.classList.add('out'); bar.append(bAll, bKept, el('span', 'sp'), cnt); body.append(fin, bar, list);
  c.render = () => {
    const rows = store.outRows[id] || [], shown = filter === 'kept' ? rows.filter((r) => r.kept) : rows, last = rows[0]; fin.replaceChildren(); fin.hidden = !last; // the newest answer is the flow's final output
    if (last) {
      const h = el('div', 'ofh'), cp = el('button', 'cbtn', 'Copy'), sv = el('button', 'cbtn', 'Save to vault');
      cp.onclick = (e) => { e.stopPropagation(); navigator.clipboard?.writeText(last.text).then(() => toastMsg('Copied'), () => toastMsg("Couldn't copy")); };
      sv.onclick = (e) => { e.stopPropagation(); saveOutToVault(e, c.G, last); };
      h.append(el('b', '', 'Final output'), el('span', 'sp'), cp, sv); fin.append(h, el('div', 'ofx', last.text), el('div', 'ometa', `${last.src} \u00b7 ${clock(last.at)}`));
    }
    for (const [b, f] of [[bAll, 'all'], [bKept, 'kept']]) { b.classList.toggle('on', filter === f); b.setAttribute('aria-pressed', filter === f); }
    cnt.textContent = `${rows.length} answer${rows.length === 1 ? '' : 's'}`; list.replaceChildren();
    if (!shown.length) { const e = el('div', 'es'); e.append(el('b', '', filter === 'kept' ? 'Nothing kept yet' : 'No answers yet'), el('span', '', filter === 'kept' ? 'Use the bookmark on a row to keep it.' : "Drag from a chat's right-edge handle onto this card.")); list.append(e); }
    for (const r of shown) {
      const row = el('div', 'orow' + (r.kept ? ' kept' : '')), top = el('div', 'otop'), tx = el('div', 'otx', r.text); tx.hidden = true;
      const k = icb('ico sm keep' + (r.kept ? ' on' : ''), 'bookmark', r.kept ? 'Remove from kept' : 'Keep', (e) => { e.stopPropagation(); r.kept = !r.kept; save(); c.render(); }); k.setAttribute('aria-pressed', !!r.kept);
      top.append(el('span', 'ot', r.title), k); row.append(top, el('div', 'ometa', `${r.src} · ${clock(r.at)}`), tx); row.onclick = () => (tx.hidden = !tx.hidden); list.append(row);
    }
  };
  bAll.onclick = () => { filter = 'all'; c.render(); }; bKept.onclick = () => { filter = 'kept'; c.render(); }; c.render();
}

async function saveOutToVault(e, G, r) { // same bubble picker as saveArtToVault, but the result is saved as a text note
  const pid = G?.projectId; if (!pid) return; const bs = (await call('vault:get', pid))?.bubbles || [];
  const put = async (b) => { b ||= bs.find((x) => x.name === 'Artifacts') || await call('vault:bubble:create', pid, 'Artifacts'); if (!b) return; toastMsg((await call('vault:note:add', pid, b.id, r.text, r.title)) ? `Saved to vault \u2192 ${b.name}` : "Couldn't save to vault"); };
  menu(e, [['Save to bubble', null], ...bs.map((b) => [b.name, () => put(b)]), ...(bs.some((b) => b.name === 'Artifacts') ? [] : [['New bubble "Artifacts"', () => put(null)]])]);
}

// ---------- history (undo/redo): snapshots of the canvas layout + membership, per canvas ----------
const hist = new Map(); // gid -> {u:[], r:[]}
const hs = (G) => hist.get(G.id) || (hist.set(G.id, { u: [], r: [] }), hist.get(G.id));
const snap = (G) => JSON.stringify({ layout: G.layout, sessionIds: G.sessionIds, cards: G.cards, flows: G.flows, frames: G.frames, ownerLinks: G.ownerLinks, skillLinks: G.skillLinks || [] });
function H(G = mg, pre) { if (!G) return; const h = hs(G); h.u.push(pre || snap(G)); if (h.u.length > 100) h.u.shift(); h.r = []; updRail(); } // call BEFORE mutating
function step(redo) {
  if (!mg) return; const h = hs(mg), from = redo ? h.r : h.u, to = redo ? h.u : h.r; if (!from.length) return;
  to.push(snap(mg)); Object.assign(mg, JSON.parse(from.pop())); save(); reconcile(); for (const o of [...panes.values(), ...cards.values()]) applyGeom(o); linksSoon(); renderSide();
}

// ---------- canvas view: pan / zoom / fit / full screen ----------
const cv = $('#canvas'), ZMIN = 0.25, ZMAX = 2;
const V = () => (mg.view ||= { x: 0, y: 0, z: 1 });
const toWorld = (cx, cy, c = cv, v = c === cv && V()) => { const r = c.getBoundingClientRect(); return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }; };
const items = () => (mg ? [...panes.keys(), ...cards.keys()].map((k) => mg.layout[k]).filter(Boolean) : []);
let saveT = 0; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 300); };
const xform = (c, w, v) => { w.style.setProperty('--zi', Math.min(4, Math.max(1, 1 / v.z)).toFixed(2)); w.classList.toggle('zout', v.z < 0.8); w.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`; c.style.backgroundSize = `${22 * v.z}px ${22 * v.z}px`; c.style.backgroundPosition = `${v.x}px ${v.y}px`; }; // dot grid pans/zooms with the world (chat + vault canvases)
function zoomView(c, v, f, cx, cy) { const r = c.getBoundingClientRect(), nz = Math.round(Math.min(ZMAX, Math.max(ZMIN, v.z * f)) * 1000) / 1000, px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top; v.x = px - (px - v.x) * nz / v.z; v.y = py - (py - v.y) * nz / v.z; v.z = nz; }
function fitView(c, v, rs) { // 56px kept clear for the rail
  const W = c.clientWidth - 56, Hh = c.clientHeight, M = 48; if (!rs.length) return Object.assign(v, { x: 0, y: 0, z: 1 });
  const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y)), bw = Math.max(...rs.map((r) => r.x + r.w)) - x0, bh = Math.max(...rs.map((r) => r.y + r.h)) - y0;
  v.z = Math.round(Math.min(1, Math.max(ZMIN, Math.min((W - 2 * M) / bw, (Hh - 2 * M) / bh))) * 1000) / 1000; v.x = (W - bw * v.z) / 2 - x0 * v.z; v.y = (Hh - bh * v.z) / 2 - y0 * v.z;
}
function applyView() { if (!mg) return; xform(cv, $('#world'), V()); syncZoom(); }
function zoomAt(f, cx, cy) { if (!mg) return; zoomView(cv, V(), f, cx, cy); applyView(); saveSoon(); }
function canvasZoom(action) {
  if (!mg || cv.hidden || fsId || cv.classList.contains('tile') || (mg.mode || 'canvas') !== 'canvas') return;
  if (action === 'in' || action === 'out' || action === 'reset') zoomAt(action === 'reset' ? 1 / V().z : action === 'in' ? 1.25 : 0.8);
}
bridge.on('canvas:zoom', canvasZoom);
// Also handle DOM-delivered shortcuts (for example synthetic input); main consumes native menu accelerators first.
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const action = ['+', '='].includes(e.key) || e.code === 'NumpadAdd' ? 'in'
    : ['-', '_'].includes(e.key) || ['Minus', 'NumpadSubtract'].includes(e.code) ? 'out'
    : e.key === '0' || ['Digit0', 'Numpad0'].includes(e.code) ? 'reset' : null;
  if (action) { e.preventDefault(); canvasZoom(action); }
});
function fit() { if (!mg) return; fitView(cv, V(), items()); applyView(); saveSoon(); }
function reveal(id) { // pan so the item is on screen (centered if it is not fully visible)
  const g = mg?.layout[id]; if (!g) return; const v = V(), W = cv.clientWidth, Hh = cv.clientHeight, l = g.x * v.z + v.x, t = g.y * v.z + v.y;
  if (l >= 0 && t >= 0 && l + g.w * v.z <= W && t + g.h * v.z <= Hh) return;
  v.x = W / 2 - (g.x + g.w / 2) * v.z; v.y = Hh / 2 - (g.y + g.h / 2) * v.z; applyView(); saveSoon();
}
for (const ev of ['pointerdown', 'wheel']) cv.addEventListener(ev, () => cv.classList.remove('anim'), { capture: true, passive: true }); // direct manipulation never lags behind an easing
let smoothT = 0; function smooth(fn, c = cv) { c.classList.add('anim'); clearTimeout(smoothT); fn(); smoothT = setTimeout(() => c.classList.remove('anim'), 380); } // eased view changes for buttons, instant for wheel/drag
function exitFull() { if (!fsId) return; (panes.get(fsId) || cards.get(fsId))?.root.classList.remove('full'); fsId = null; cv.classList.remove('fs', 'strip'); for (const p of panes.values()) p.root.style.removeProperty('--i'); updRail(); syncZoom(); }
// full screen: the chosen chat fills the canvas, the group's other chats sit as clickable thumbnails on the right
function stripFs() { let i = 0; for (const [id, p] of panes) id === fsId ? p.root.style.removeProperty('--i') : p.root.style.setProperty('--i', i++); cv.classList.toggle('strip', i > 0 && mg?.mode !== 'focus'); }
function showFull(id) { const o = panes.get(id) || cards.get(id); if (!o) return; (panes.get(fsId) || cards.get(fsId))?.root.classList.remove('full'); fsId = sel = id; o.root.classList.add('full'); cv.classList.add('fs'); cv.scrollTop = 0; cv.scrollLeft = 0; stripFs(); if (panes.has(id)) focusPane(id); updRail(); }
function toggleFull(id) { if (mg?.mode === 'focus') return; if (fsId && (!id || id === fsId)) return exitFull(); showFull(id || sel); }
function stepFull(d) { const ids = [...panes.keys()], i = ids.indexOf(fsId); if (i >= 0 && ids.length > 1) showFull(ids[(i + d + ids.length) % ids.length]); }
addEventListener('pointerdown', (e) => { if (!fsId) return; const t = e.target.closest?.('.pane'); if (t && !t.classList.contains('full') && cv.contains(t)) { e.preventDefault(); e.stopPropagation(); showFull(t.dataset.id); } }, true);
addEventListener('keydown', (e) => { if (fsId && e.ctrlKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); stepFull(e.key === 'ArrowDown' ? 1 : -1); } });
const typing = (t) => /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t?.tagName) || t?.isContentEditable;
let space = false;
cv.addEventListener('pointerdown', (e) => { // drag empty canvas to pan (Space+drag works anywhere, middle-drag too); Ctrl+drag draws a selection box
  if ((e.button !== 0 && e.button !== 1) || !mg || cv.classList.contains('fs') || cv.classList.contains('tile') || e.target.closest('#rail,#mini,#help')) return;
  const empty = e.target === cv || e.target === $('#world'); if (!empty && !space) return; if (space || e.button === 1) { e.preventDefault(); e.stopPropagation(); }
  if (e.button === 0 && !space && (e.ctrlKey || e.metaKey)) return marquee(e);
  const v = V(), x0 = e.clientX - v.x, y0 = e.clientY - v.y; cv.classList.add('pan');
  let moved = false; const mv = (ev) => { moved = true; v.x = ev.clientX - x0; v.y = ev.clientY - y0; applyView(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); cv.classList.remove('pan'); if (!moved && !space) setSel([]); save(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}, true);
let stripScroll = 0;
cv.addEventListener('wheel', (e) => {
  if (!mg || e.target.closest('#rail,#mini,#help')) return;
  if (cv.classList.contains('fs')) { // full screen: the wheel scrolls the open chat, never the canvas behind it
    cv.scrollTop = 0; cv.scrollLeft = 0;
    const own = e.target.closest('.log,.code,textarea,.orows,.otx,.ofx,.pnl'), strip = e.target.closest('.pane:not(.full),.card:not(.full)');
    if (strip) { // the side column of other chats scrolls on its own
      e.preventDefault(); const n = cv.querySelectorAll('.pane:not(.full)').length, max = Math.max(0, n * 150 + 32 - cv.clientHeight);
      stripScroll = Math.min(max, Math.max(0, stripScroll + e.deltaY)); cv.style.setProperty('--so', stripScroll + 'px'); return;
    }
    if (own && own.scrollHeight > own.clientHeight) return;
    e.preventDefault(); const log = (panes.get(fsId) || cards.get(fsId))?.root.querySelector('.log'); if (log) log.scrollTop += e.deltaY; return;
  }
  if (cv.classList.contains('tile')) return;
  if (e.ctrlKey) { e.preventDefault(); return zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }
  if (e.target.closest('.log,.code,textarea,.orows,.otx,.ofx,.pnl')) return; // let content scroll itself
  if (pref('wheelZoom') && !e.target.closest('.pane')) { e.preventDefault(); return zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }
  e.preventDefault(); const v = V(); v.x -= e.deltaX; v.y -= e.deltaY; applyView(); saveSoon();
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !typing(e.target) && !cv.hidden) { space = true; cv.classList.add('space'); e.preventDefault(); }
  if (e.key === 'Escape') { if (mg?.mode !== 'focus') exitFull(); $('#help').hidden = true; setSel([]); }
  if ((e.ctrlKey || e.metaKey) && !typing(e.target) && !cv.hidden && /^[zy]$/i.test(e.key)) { e.preventDefault(); step(e.key.toLowerCase() === 'y' || e.shiftKey); }
});
addEventListener('keydown', (e) => { // Delete removes the selection, ? opens shortcuts, F toggles full screen; never while typing
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || e.defaultPrevented || $('dialog[open]') || !mg || cv.hidden || e.target.closest?.('#pal,#menu')) return;
  if (e.key === 'Delete' && (mg.mode || 'canvas') === 'canvas' && (msel.size || sel)) { e.preventDefault(); removeSel(); }
  else if (e.key === '?') { e.preventDefault(); $('#rail [data-act="help"]')?.click(); }
  else if ((e.key === 'f' || e.key === 'F') && (sel || fsId)) { e.preventDefault(); toggleFull(sel); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') { space = false; cv.classList.remove('space'); } });
addEventListener('blur', () => { space = false; cv.classList.remove('space'); });

// ---------- multi-select + copy/paste of flows (chats, cards, frames and the arrows between them) ----------
const selRect = (k) => (k.startsWith('fr:') ? frames.get(k.slice(3))?.f : mg?.layout[k]);
const selRects = () => [...msel].map(selRect).filter(Boolean);
const allSel = () => (mg ? [...panes.keys(), ...cards.keys(), ...(mg.frames || []).map((f) => 'fr:' + f.id)] : []);
function paintSel() {
  for (const k of [...msel]) if (!(k.startsWith('fr:') ? frames.has(k.slice(3)) : panes.has(k) || cards.has(k))) msel.delete(k);
  for (const [k, o] of [...panes, ...cards]) o.root.classList.toggle('msel', msel.has(k));
  for (const [id, o] of frames) o.root.classList.toggle('msel', msel.has('fr:' + id));
}
function setSel(ids) { msel.clear(); for (const k of ids) msel.add(k); paintSel(); }
function selGroup(G, id, skip = []) { // the rest of the selection follows a drag of `id`
  if (!msel.has(id)) return { it: [], fr: [] };
  const ks = [...msel].filter((k) => k !== id && !skip.includes(k));
  return { it: ks.filter((k) => !k.startsWith('fr:') && G.layout[k]).map((k) => [k, G.layout[k].x, G.layout[k].y]),
    fr: ks.filter((k) => k.startsWith('fr:')).map((k) => frames.get(k.slice(3))).filter(Boolean).map((o) => [o, o.f.x, o.f.y]) };
}
function moveGroup(G, g, dx, dy) {
  if (!g) return;
  for (const [k, x, y] of g.it) { const q = G.layout[k]; if (!q) continue; q.x = x + dx; q.y = y + dy; const o = panes.get(k) || cards.get(k); if (o) applyGeom(o); }
  for (const [o, x, y] of g.fr) { o.f.x = x + dx; o.f.y = y + dy; paintFrame(o); }
}
function marquee(e) { // Ctrl+drag: items the box touches are selected, frames only when fully inside it; add Shift to keep the current selection
  const add = e.shiftKey, base = add ? [...msel] : [], a = toWorld(e.clientX, e.clientY), box = el('div', 'marq'); let on = false;
  document.activeElement?.blur?.();
  const inside = (o, i) => i.x >= o.x && i.y >= o.y && i.x + i.w <= o.x + o.w && i.y + i.h <= o.y + o.h;
  const mv = (ev) => {
    if (!on && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 4) return;
    if (!on) { on = true; $('#world').append(box); }
    const b = toWorld(ev.clientX, ev.clientY), r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    setSel([...base, ...allSel().filter((k) => { const q = selRect(k); return q && (k.startsWith('fr:') ? inside(r, q) : rectsHit(r, q)); })]);
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); box.remove(); if (!on && !add) setSel([]); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
cv.addEventListener('pointerdown', (e) => { // Ctrl/Shift+click toggles an item; a plain click on an unselected item drops the selection
  if (e.button || !mg || cv.classList.contains('fs') || cv.classList.contains('tile')) return;
  const it = e.target.closest('.pane,.frame'); if (!it || !cv.contains(it) || !it.dataset.id) return;
  const k = it.classList.contains('frame') ? 'fr:' + it.dataset.id : it.dataset.id;
  if ((e.ctrlKey || e.metaKey || e.shiftKey) && !typing(e.target)) { e.preventDefault(); e.stopPropagation(); document.activeElement?.blur?.(); msel.has(k) ? msel.delete(k) : msel.add(k); paintSel(); return; }
  if (!msel.has(k) && msel.size) setSel([]);
}, true);
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || typing(e.target) || cv.hidden || !mg || mg.auto || (mg.mode || 'canvas') !== 'canvas') return;
  const k = e.key.toLowerCase();
  if (k === 'a') { e.preventDefault(); setSel(allSel()); }
  else if (k === 'c' && msel.size && !getSelection().toString()) { e.preventDefault(); copySel(); }
});
document.addEventListener('paste', (e) => { // Ctrl+V outside text fields: paste a copied flow at the view centre
  if (typing(e.target) || cv.hidden || !mg || mg.auto) return;
  const t = e.clipboardData?.getData('text/plain'); if (!t || !t.includes('"relayFlow"')) return;
  e.preventDefault(); const r = cv.getBoundingClientRect(); pasteFlow(t, toWorld(r.left + r.width / 2, r.top + r.height / 2));
});
function selMenu(e, id) { // right-click on one of several selected items: act on all of them
  if (msel.size < 2 || !msel.has(id) || !mg || mg.auto) return false;
  e.preventDefault(); e.stopPropagation(); const G = mg, n = msel.size;
  menu(e, [[`Remove ${n} from canvas`, removeSel], ['Frame selection', () => frameSel(G)], ['Copy selection', copySel], ['Duplicate', dupSel], ['Connect in a chain', chainSel], ['Align in a row', alignRow], ['Clear selection', () => setSel([])]]); return true;
}
let dupNext = false, tplNext = null;
const dupSel = () => { dupNext = true; copySel(); };
function removeSel() { // chats leave the canvas (the chats themselves stay); undo restores
  const G = mg; if (!G || G.auto) return; const ids = msel.size ? [...msel] : sel ? [sel] : [];
  for (const k of ids) { if (k.startsWith('fr:')) continue; if (G.sessionIds.includes(k)) closePane(k); else cards.get(k)?.rm?.(); } setSel([]);
}
const chainable = () => (mg && !mg.auto ? [...msel].filter((k) => mg.sessionIds.includes(k)).sort((a, b) => mg.layout[a].x - mg.layout[b].x) : []);
function chainSel() { // a -> b -> c by left-to-right position; refused when it would close a loop
  const G = mg, ids = chainable(); if (!G || ids.length < 2) return toastMsg('Select two or more chats first');
  const edges = G.flows.map((f) => [f.from, f.to]), reach = (a, b) => { const seen = new Set(), st = [a]; while (st.length) { const n = st.pop(); if (n === b) return true; if (seen.has(n)) continue; seen.add(n); for (const [x, y] of edges) if (x === n) st.push(y); } return false; };
  const add = []; for (let i = 0; i < ids.length - 1; i++) { const [a, b] = [ids[i], ids[i + 1]]; if (edges.some(([x, y]) => x === a && y === b)) continue; if (reach(b, a)) return toastMsg('Not connected: that would make a loop'); edges.push([a, b]); add.push([a, b]); }
  if (!add.length) return toastMsg('Already connected'); H(G); for (const [a, b] of add) G.flows.push({ id: uid(), from: a, to: b }); save(); linksSoon(); relayEmit('flow-added', { chain: true }); toastMsg(`Connected ${add.length} arrow${add.length === 1 ? '' : 's'}`);
}
function alignRow() { // same top edge, left to right in current order, 24px apart
  const G = mg, ks = G && !G.auto ? [...msel].filter((k) => G.layout[k]).sort((a, b) => G.layout[a].x - G.layout[b].x) : []; if (ks.length < 2) return toastMsg('Select two or more items first');
  H(G); let x = G.layout[ks[0]].x; const y = Math.min(...ks.map((k) => G.layout[k].y));
  for (const k of ks) { const r = G.layout[k]; r.x = Math.round(x); r.y = y; x += r.w + 24; applyGeom(panes.get(k) || cards.get(k)); } save(); linksSoon();
}
async function copySel() {
  const G = mg; if (!G) return; const dup = dupNext, tpl = tplNext; dupNext = false; tplNext = null;
  const chats = G.sessionIds.filter((k) => msel.has(k)), cs = G.cards.filter((c) => msel.has(artId(c)) && (c.type === 'outputs' || c.type === 'pick' || c.type === 'skill' || c.type === 'input' || PANEL[c.type]));
  const keep = new Set([...chats, ...cs.map(artId)]), infos = await Promise.all(chats.map((sid) => call('chat:info', sid)));
  const clip = { relayFlow: 1,
    chats: chats.map((id, i) => { const n = infos[i] || {}; return { id, title: n.title || sess(id)?.title || 'Chat', bio: n.bio || '', lead: n.lead, chatModels: n.chatModels, chatEffort: n.chatEffort, autoSwitch: !!n.autoSwitch, r: G.layout[id] }; }),
    cards: cs.map((c) => ({ c: c.type === 'input' ? { ...c, requests: [] } : c, id: artId(c), r: G.layout[artId(c)] })),
    frames: (G.frames || []).filter((f) => msel.has('fr:' + f.id)),
    flows: G.flows.filter((f) => keep.has(f.from) && keep.has(f.to)),
    owners: (G.ownerLinks || []).filter((l) => l.every((k) => keep.has(k))),
    skills: (G.skillLinks || []).filter((l) => keep.has(l.from) && keep.has(l.to)) };
  const n = clip.chats.length + clip.cards.length + clip.frames.length;
  if (!n) return toastMsg('Nothing to copy: file and preview cards stay with their chat');
  if (tpl) { (store.factoryTemplates ||= []).push({ id: uid(), name: 'Selection ' + (store.factoryTemplates.length + 1), clip: { ...clip, boss: undefined } }); save(); toastMsg('Saved as a factory template'); return tpl(); }
  if (dup) { const rs = [...clip.chats, ...clip.cards].map((o) => o.r).filter(Boolean).concat(clip.frames); const x0 = Math.min(...rs.map((r) => r.x)), x1 = Math.max(...rs.map((r) => r.x + r.w)), y0 = Math.min(...rs.map((r) => r.y)), y1 = Math.max(...rs.map((r) => r.y + r.h)); return pasteFlow(JSON.stringify(clip), { x: x1 + 40 + (x1 - x0) / 2, y: (y0 + y1) / 2 }); }
  try { await navigator.clipboard.writeText(JSON.stringify(clip)); toastMsg(`Copied ${n} item${n === 1 ? '' : 's'} and ${clip.flows.length} arrow${clip.flows.length === 1 ? '' : 's'}. Open any canvas and press Ctrl+V.`); }
  catch { toastMsg("Couldn't copy"); }
}
let pasting = false;
async function pasteFlow(text, at) { // copied chats come back as new idle chats with the same name, job, agent, model, effort and auto-switch preference (no history or temporary stand-in)
  let clip; try { clip = JSON.parse(text); } catch { return; }
  const G = mg; if (clip?.relayFlow !== 1 || !G || G.auto || pasting) return;
  const rs = [...(clip.chats || []), ...(clip.cards || [])].map((o) => o.r).filter(Boolean).concat(clip.frames || []); if (!rs.length) return;
  const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y)), x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h));
  const dx = at.x - (x0 + x1) / 2, dy = at.y - (y0 + y1) / 2, put = (r) => ({ ...r, x: Math.round(r.x + dx), y: Math.round(r.y + dy) }), ids = {}, fac = {};
  pasting = true; H(G); toastMsg('Pasting…');
  try {
    for (const ch of clip.chats || []) {
      const s = await call('sessions:create', G.projectId, String(ch.title || 'Chat').slice(0, 60)); if (!s?.id) continue;
      const patch = { bio: ch.bio || '' }; for (const k of ['lead', 'chatModels', 'chatEffort']) if (ch[k]) patch[k] = ch[k];
      if (typeof ch.autoSwitch === 'boolean') patch.autoSwitch = ch.autoSwitch;
      await call('sessions:update', s.id, patch); assign(s.id, G); G.layout[s.id] = put(ch.r || { x: 0, y: 0, w: 520, h: 480 }); ids[ch.id] = s.id;
    }
    for (const { c, id, r } of clip.cards || []) { const n = { ...c, id: uid() }, k = artId(n); G.cards.push(n); G.layout[k] = put(r || { x: 0, y: 0, w: 340, h: 380 }); ids[id] = k; }
    const fr = (clip.frames || []).map((f) => ({ ...put(f), id: uid() })); (G.frames ||= []).push(...fr);
    for (const f of clip.flows || []) if (ids[f.from] && ids[f.to]) G.flows.push({ ...f, id: uid(), from: ids[f.from], to: ids[f.to], ...(f.gate ? { gate: { ...f.gate, factory: (fac[f.gate.factory] ||= 'paste-' + uid()) } } : {}) });
    for (const l of clip.owners || []) if (l.every((k) => ids[k])) (G.ownerLinks ||= []).push(l.map((k) => ids[k]));
    for (const l of clip.skills || []) if (ids[l.from] && ids[l.to]) (G.skillLinks ||= []).push({ id: uid(), from: ids[l.from], to: ids[l.to] });
    save(); await refreshTree(); if (mg === G) { reconcile(); setSel([...Object.values(ids), ...fr.map((f) => 'fr:' + f.id)]); } renderSide(); linksSoon();
    toastMsg(`Pasted ${Object.keys(ids).length + fr.length} items`); return { ids };
  } catch (err) { save(); toastMsg('Paste failed: ' + err.message); } finally { pasting = false; }
}


// ---------- view modes (per group; Canvas keeps the saved layout, the others only override geometry on screen) ----------
const VMODES = [['canvas', 'Canvas'], ['focus', 'Focus'], ['split', 'Split'], ['grid', 'Grid']];
let lockUntil = 0; // resize observers must not save the animated tile sizes into the layout
function tileIds() { // split: the 2-4 most recently focused chats; grid: all
  const ids = [...panes.keys()]; if (mg.mode === 'grid') return ids;
  const out = (mg.recent || []).filter((s) => panes.has(s)).slice(0, 4); for (const s of ids) if (out.length < Math.min(2, ids.length) && !out.includes(s)) out.push(s); return out;
}
function tileRects(n, W, Hh, grid) {
  const cols = grid ? Math.ceil(Math.sqrt(n)) : n === 4 ? 2 : n, rows = Math.ceil(n / cols), M = 12, w = (W - 56 - M * (cols + 1)) / cols, h = (Hh - M * (rows + 1)) / rows;
  return Array.from({ length: n }, (_, i) => ({ x: M + (i % cols) * (w + M), y: M + Math.floor(i / cols) * (h + M), w, h }));
}
function applyMode() {
  if (!mg) return; const m = mg.mode || 'canvas', fm = m === 'focus', tl = m === 'split' || m === 'grid', wasFm = cv.classList.contains('fm');
  cv.classList.toggle('fm', fm); cv.classList.toggle('tile', tl);
  if (fm) { const id = [fsId, focus, ...(mg.recent || []), ...panes.keys()].find((s) => s && panes.has(s)); id ? showFull(id) : exitFull(); } else if ((wasFm || tl) && fsId) exitFull();
  const ids = tl ? tileIds() : [], rs = tileRects(ids.length, cv.clientWidth, cv.clientHeight, m === 'grid');
  for (const [sid, p] of panes) { const i = ids.indexOf(sid); p.root.classList.toggle('hid', tl && i < 0); if (!fm) { if (i >= 0) Object.assign(p.root.style, { left: rs[i].x + 'px', top: rs[i].y + 'px', width: rs[i].w + 'px', height: rs[i].h + 'px' }); else if (!tl) applyGeom(p); } }
  if (!tl && !fm) { clearOverlaps(); for (const c of cards.values()) applyGeom(c); }
  if (fm) for (const p of panes.values()) applyGeom(p);
  lockUntil = Date.now() + 700; setTimeout(drawLinks, 400); updRail();
}
function setViewMode(m) { if (!mg || (mg.mode || 'canvas') === m) return; mg.mode = m; save(); smooth(applyMode); }
const viewMenu = (e) => { const r = e.currentTarget.getBoundingClientRect(); menu({ clientX: r.left, clientY: r.bottom + 4 }, VMODES.map(([k, n]) => [(mg?.mode || 'canvas') === k ? [n, ic('check')] : n, () => setViewMode(k)])); };
// ---------- control rail + help ----------
const RAIL = [
  ['chat', 'chatplus', 'New chat', () => { // at the view center, or the next free grid slot when that would overlap
    const r = cv.getBoundingClientRect(), c = toWorld(r.left + r.width / 2, r.top + r.height / 2), q = { x: c.x - 260, y: c.y - 240, w: 520, h: 480 };
    const hit = items().some((o) => q.x < o.x + o.w && q.x + q.w > o.x && q.y < o.y + o.h && q.y + q.h > o.y); const at = hit ? findSpot(mg) : q; newChatHere(at.x, at.y);
  }],
  ['in', 'zin', 'Zoom in', () => smooth(() => zoomAt(1.25))], ['out', 'zout', 'Zoom out', () => smooth(() => zoomAt(0.8))],
  ['undo', 'undo', 'Undo', () => step(false)], ['redo', 'redo', 'Redo', () => step(true)],
  ['fit', 'fit', 'Fit to content', () => smooth(fit)], ['view', 'layout', 'View mode', viewMenu], ['hold', 'pause', 'Pause this project (other projects keep running)', () => mg && setHold(mg, !holdOn(mg.projectId))], ['full', 'full', 'Full screen selected item', () => toggleFull()], ['github', 'github', 'Open Relay on GitHub', () => call('github:open').catch(() => {})], ['help', 'help', 'Help', () => { $('#help').hidden = !$('#help').hidden; }],
];
for (const [k, icn, tip, fn] of RAIL) { const b = icb('', icn, tip, fn); b.dataset.act = k; b.dataset.tip = tip; b.title = tip; $('#rail').append(b); }
const railMore = icb('', 'more', 'More canvas tools', (e) => menu(e, [['Zoom in', () => smooth(() => zoomAt(1.25))], ['Zoom out', () => smooth(() => zoomAt(0.8))], ['Full screen selected item', toggleFull], ['Open Relay on GitHub', () => call('github:open').catch(() => {})], ['Help and shortcuts', () => { $('#help').hidden = !$('#help').hidden; }]])); railMore.id = 'rail-more'; $('#rail').append(railMore);
syncHold();
{ const sw = el('div', 'railsw'); sw.setAttribute('role', 'switch'); sw.tabIndex = 0; sw.append(el('span', '', 'Artifacts'), el('i', 'track')); const flip = () => { (store.prefs ||= {}).artifacts = !pref('artifacts'); save(); syncArt(); }; sw.onclick = flip; sw.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } }; document.querySelector('#rail').prepend(sw); }
{ const g = $('#rail [data-act="github"]'), off = (why) => { if (!g) return; g.disabled = true; g.dataset.tip = 'Open Relay on GitHub: ' + why; g.setAttribute('aria-label', 'Open Relay on GitHub (unavailable: ' + why + ')'); }; // greyed out with the reason when no link can be found
  Promise.resolve(call('github:url')).then((u) => { if (!u) off('no GitHub link is set. Add one in Settings, Discord, or in package.json.'); }).catch(() => off('no GitHub link is set. Add one in Settings, Discord, or in package.json.')); }
const HELP = [['Space + drag', 'Pan the canvas'], ['Middle-drag', 'Pan the canvas'], ['Drag empty canvas', 'Pan the canvas'], ['Ctrl + drag', 'Select everything the box touches (add Shift to keep the current selection)'], ['Ctrl/Shift + click', 'Add or remove a chat, card or frame title'], ['Ctrl + A', 'Select everything on the canvas'], ['Ctrl + C / Ctrl + V', 'Copy the selection; paste it on any canvas, in any project, as new idle chats'], ['Wheel', 'Scroll the canvas'], ['Ctrl + wheel', 'Zoom, 25% to 200%'], ['Ctrl + + / Ctrl + -', 'Zoom the canvas in or out (Ctrl + = also works)'], ['Ctrl + 0', 'Reset canvas zoom to 100%'], ['Ctrl + Z', 'Undo'], ['Ctrl + Shift + Z', 'Redo'], ['Esc', 'Exit full screen'], ['Right-click arrow', 'Delete the arrow'], ['Right-click canvas', 'Add a chat, outputs, terminal, changes or files card'], ['Rail: view mode', 'Canvas, Focus, Split or Grid; Ctrl + Up/Down switches chats in Focus']];
{ const h = $('#help'), dl = el('dl'); h.append(el('h3', '', 'Shortcuts'), dl); for (const [k, d] of HELP) dl.append(el('dt', '', k), el('dd', '', d)); }
addEventListener('pointerdown', (e) => { if (!e.target.closest('#help,#rail [data-act="help"]')) $('#help').hidden = true; });
function updRail() {
  for (const b of document.querySelectorAll('.fsbtn,#rail [data-act="full"]')) { const it = b.closest('.pane'), on = !!fsId && (!it || it.classList.contains('full')), want = on ? 'min' : 'full'; if (b.dataset.ico !== want) { b.dataset.ico = want; b.querySelector('svg')?.replaceWith(ic(want)); } }
  if (sel && !panes.has(sel) && !cards.has(sel)) sel = null;
  const h = mg ? hs(mg) : { u: [], r: [] }, dis = { chat: !mg || mg.auto, in: !mg || (mg.mode || 'canvas') !== 'canvas', out: !mg || (mg.mode || 'canvas') !== 'canvas', undo: !h.u.length, redo: !h.r.length, fit: !items().length || (mg?.mode || 'canvas') !== 'canvas', view: !mg, full: !fsId && !sel };
  syncHold(); for (const b of $('#rail').children) { if (b.dataset.act in dis) b.disabled = !!dis[b.dataset.act]; b.classList.toggle('on', (b.dataset.act === 'full' && !!fsId) || (b.dataset.act === 'help' && !$('#help').hidden) || (b.dataset.act === 'view' && !!mg && (mg.mode || 'canvas') !== 'canvas')); }
  syncZoom();
}

const syncZoom = () => { $('#zoomv').textContent = mg ? Math.round(V().z * 100) + '%' : '100%'; };

// ---------- menus ----------
// "Save to vault": pick a bubble of the artifact's project (or a new "Artifacts" bubble); files are copied, links saved as notes
async function saveArtToVault(e, a) {
  const pid = sess(a.sid)?.projectId; if (!pid) return;
  const v = await call('vault:get', pid), bs = v?.bubbles || [];
  const put = async (b) => {
    b ||= bs.find((x) => x.name === 'Artifacts') || await call('vault:bubble:create', pid, 'Artifacts'); if (!b) return;
    const ok = a.type === 'preview' ? await call('vault:note:add', pid, b.id, a.url, a.url) : (await call('vault:add', pid, b.id, [a.path]))?.added;
    toastMsg(ok ? `Saved to vault → ${b.name}` : "Couldn't save to vault"); if (ok) relayEmit('vault-saved');
  };
  menu(e, [['Save to bubble', null], ...bs.map((b) => [b.name, () => put(b)]), ...(bs.some((b) => b.name === 'Artifacts') ? [] : [['New bubble "Artifacts"', () => put(null)]])]);
}
function toastMsg(text) { const t = el('div', 'vtoast', text); document.body.append(t); setTimeout(() => t.remove(), 2600); }
function menu(e, items) {
  const m = $('#menu'); m.replaceChildren(); m.hidden = false;
  for (const [label, fn] of items) { if (fn === null) { m.append(el('div', 'mh', label)); continue; } const danger = typeof label === 'string' && /^(Delete|Remove project)/.test(label); if (danger && m.lastChild && !m.lastChild.matches('.msep')) m.append(el('div', 'msep')); const b = el('button', danger ? 'danger' : '', typeof label === 'string' ? label : ''); if (typeof label !== 'string') b.append(...label); b.setAttribute('role', 'menuitem'); b.onclick = () => { m.hidden = true; fn(); }; m.append(b); }
  m.style.left = Math.min(e.clientX, innerWidth - 190) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - 40 * items.length) + 'px'; m.querySelector('button')?.focus();
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#menu')) $('#menu').hidden = true; });
addEventListener('keydown', (e) => e.key === 'Escape' && ($('#menu').hidden = true));
async function newChatHere(x, y) {
  const G = mg; if (!G || G.auto) return; const pre = snap(G), s = await call('sessions:create', G.projectId); if (!s) return; // snapshot first: sessions:changed may add the chat before we get here
  H(G, pre); assign(s.id, G); G.layout[s.id] = { x, y, w: 520, h: 480 }; save(); if (cfg?.defaultEffort && cfg.defaultEffort !== 'low') await call('sessions:update', s.id, { chatEffort: cfg.defaultEffort }); await refreshTree(); if (mg === G) openPane(s.id); return s.id;
}
async function newFlowHere(x, y) { const a = await newChatHere(x, y), b = a && await newChatHere(x + 580, y); if (b && mg) addFlow(mg, a, b); } // two chats joined by an arrow: a's answers go to b
$('#canvas').addEventListener('contextmenu', (e) => {
  e.preventDefault(); if (!mg || e.target.closest('#rail,#mini,#help')) return; const G = mg, { x, y } = toWorld(e.clientX, e.clientY);
  const addable = tree.sessions.filter((s) => s.projectId === G.projectId && !G.sessionIds.includes(s.id)).slice(0, 8);
  const more = () => menu(e, [...(G.auto ? [] : [['Add pick card', () => addPick(G, x, y)], ['Add frame', () => addFrame(G, x, y)], ['Add terminal', () => addPanel(G, 'term', x, y)], ['Add changes', () => addPanel(G, 'changes', x, y)], ['Add files', () => addPanel(G, 'files', x, y)]]), ...(addable.length ? [['Add existing chat', null], ...addable.map((s) => [s.title.slice(0, 32), () => { if (mg === G) { H(G); delete G.layout[s.id]; openPane(s.id); } }])] : [])]);
  menu(e, [...(G.auto ? [] : [['New chat', () => newChatHere(x, y)], ['New flow', () => newFlowHere(x, y)], ['New outputs card', () => addOutputs(G, x, y)], ['New skill card', () => addSkill(G, x, y)], ['New input card', () => addInput(G, x, y)], ...(typeof RelayFactory !== 'undefined' ? [['New memory card', () => RelayExt.addPanel('memory', x, y)], ['Build a factory…', () => relayEmit('open-factory')], ['Add error handler', () => RelayFactory.addErrorHandler()]] : [])]), ...((msel.size || (sel && G.layout[sel])) && !G.auto ? [['Frame selection', () => frameSel(G)]] : []), ...(msel.size && !G.auto ? [['Copy selection', copySel]] : []), ...(!G.auto ? [['Paste', () => navigator.clipboard?.readText().then((t) => pasteFlow(t, toWorld(e.clientX, e.clientY)), () => toastMsg("Couldn't read the clipboard"))]] : []), ['Auto-arrange', arrange], ['More…', () => setTimeout(more)]]);
});
function arrange() {
  if (!mg) return; H(mg); const per = Math.max(1, Math.floor(($('#canvas').clientWidth - 24) / 544)); let i = 0;
  for (const [sid, o] of [...panes, ...cards]) { Object.assign(mg.layout[sid], { x: 24 + (i % per) * 544, y: 24 + Math.floor(i / per) * 504, w: o.a ? 380 : 520, h: o.a ? 300 : 480 }); applyGeom(o); i++; }
  save(); linksSoon(); 
}

// ---------- top bar ----------
$('#tog').onclick = () => { store.sideHidden = !store.sideHidden; save(); $('#side').hidden = store.sideHidden; };
$('#top-more').onclick = (e) => menu(e, [['New group', () => $('#newtab').click()], ['New project', addProject], ['Usage', () => openTab({ id: 'usage', kind: 'usage' })], ['Settings', openSettings], ['Find an action', palOpen]]);
{ const narrow = matchMedia('(max-width: 760px)'), fold = () => { if (narrow.matches && !store.sideHidden) $('#tog').click(); }; narrow.addEventListener?.('change', fold); setTimeout(fold, 0); } // folds itself below 760 px
$('#addproj').onclick = addProject; $('#emptyb').onclick = addProject;
$('#newtab').onclick = async () => {
  const cur = store.tabs.find((t) => t.id === store.active); let pid = (cur && tabProject(cur))?.id || tree.projects[0]?.id;
  if (!pid) return addProject();
  newGroup(pid);
};
{
  const side = $('#side'), grip = $('#sgrip');
  const setWidth = (width) => { const n = Math.round(Math.max(190, Math.min(380, width))); side.style.width = n + 'px'; grip.setAttribute('aria-valuenow', n); store.sideWidth = n; };
  setWidth(store.sideWidth || 240);
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const x0 = e.clientX, w0 = side.offsetWidth; grip.setPointerCapture(e.pointerId);
    const move = (ev) => setWidth(w0 + ev.clientX - x0);
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); save(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up);
  });
  grip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); setWidth(e.key === 'Home' ? 190 : e.key === 'End' ? 380 : side.offsetWidth + (e.key === 'ArrowRight' ? 16 : -16)); save();
    }
  });
}

// ---------- settings tab: General / Rules / Agents / Skills / Appearance (settings:*, rules:get|save, agents:list|save|delete, skills:list|inUse) ----------
const SECS = [['general', 'General'], ['connections', 'Connections'], ['canvas', 'Canvas & chats'], ['rules', 'Rules'], ['agents', 'Agents'], ['subagents', 'Subagents'], ['skills', 'Skills'], ['appearance', 'Appearance'], ['sounds', 'Sounds'], ['phone', 'Phone'], ['discord', 'Discord']];
const SET = [ // [key, title, type, options, group]; saved to the main settings file
  ['lead', 'Default agent', 'select', [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']], 'New chats'],
  ['defaultMode', 'Mode for new chats', 'select', [['edits', 'Full access'], ['auto', 'Auto'], ['super', 'Super Auto']], 'New chats'],
  ['defaultEffort', 'Effort for new chats', 'select', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'New chats'],
  ['maxTurns', 'Max turns', 'number', null, 'New chats'],
  ['claudeCmd', 'Claude Code command', 'text', null, 'Agent programs'], ['claudeArgs', 'Claude Code extra arguments', 'text', null, 'Agent programs'],
  ['codexCmd', 'Codex command', 'text', null, 'Agent programs'], ['codexArgs', 'Codex extra arguments', 'text', null, 'Agent programs'],
  ['antigravityCmd', 'Antigravity command', 'text', null, 'Agent programs'], ['antigravityArgs', 'Antigravity extra arguments', 'text', null, 'Agent programs'],
];
const CMD_KEYS = ['claudeCmd', 'codexCmd', 'antigravityCmd'];
const setDraft = (sid, v) => { try { v ? localStorage.setItem('draft:' + sid, v) : localStorage.removeItem('draft:' + sid); } catch {} };
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const ACCENTS = [['Blue', ''], ['Orange', '#D97757'], ['Green', '#4FA77C'], ['Violet', '#8F7BD0'], ['Rose', '#D9708A']]; // '' = the theme's own accent
const lightMQ = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const m = lsGet('relay.theme', 'dark'), a = lsGet('relay.accent', ''), r = document.documentElement;
  r.classList.toggle('light', m === 'light' || (m === 'system' && lightMQ.matches));
  a ? r.style.setProperty('--accent', a) : r.style.removeProperty('--accent');
}
lightMQ.addEventListener('change', applyTheme); applyTheme(); // theme:native does not exist in main.js, so the native frame stays as is
function openSettings(sec) { openTab({ id: 'settings', kind: 'settings' }); if (sec) views.get('settings')?.show(sec); }
$('#gear').onclick = () => openSettings();

// Every Settings switch gets an accessible name and a visible On/Off word that follows aria-checked (also for switches that sections add later).
function labelSwitches(root) {
  const word = (sw) => { if (sw._st) sw._st.textContent = sw.getAttribute('aria-checked') === 'true' ? 'On' : 'Off'; };
  for (const sw of root.querySelectorAll('[role=switch]')) {
    if (!sw.getAttribute('aria-label') && !sw.getAttribute('aria-labelledby') && !sw.labels?.length) { const t = sw.closest('.stsetting, .stcard, .row')?.querySelector('label, .stname, h3, span'); if (t?.textContent.trim()) sw.setAttribute('aria-label', t.textContent.trim()); }
    if (!sw._st) { sw._st = el('span', 'swstate'); sw.after(sw._st); new MutationObserver(() => word(sw)).observe(sw, { attributes: true, attributeFilter: ['aria-checked'] }); }
    word(sw);
  }
}
const stHead = (t, p) => { const h = el('div', 'sthead'); h.append(el('h2', '', t)); if (p) h.append(el('p', '', p)); return h; };
const stField = (label, f) => { const l = el('label', 'stf'); l.append(el('span', '', label), f); return l; };

let updateState = {}, paintUpdates = null;
bridge.on('update:state', state => { updateState = {...updateState,...state}; paintUpdates?.(); });
function mountUpdates(box) {
  const root=el('section','stgroup'),head=el('h3','stgh','Updates'),body=el('div','update-content'),text=el('div'),version=el('strong'),status=el('p','sthelp'),button=el('button','btn'),progress=el('progress'),error=el('p','sterr'),notes=el('p','update-notes');
  root.id='update-card';status.setAttribute('role','status');status.setAttribute('aria-live','polite');button.type='button';progress.max=100;progress.setAttribute('aria-label','Update download progress');error.setAttribute('role','alert');text.append(version,status);body.append(text,button,progress,error,notes);root.append(head,body);box.append(root);
  const paint=()=>{
    if(!root.isConnected)return;
    const u=updateState;version.textContent='Relay '+(u.current||'');
    status.textContent=u.packaged===false?'Development copy. Updates install from the installed app.':({checking:'Checking for updates...',downloading:`Downloading ${u.version||'update'} - ${u.percent||0}%`,ready:`Version ${u.version} is ready`,installing:'Saving chats and restarting...',none:'You are up to date',error:'Update check failed'})[u.state]||'Checks automatically every 30 minutes';
    button.textContent=u.state==='ready'?'Restart and install':u.state==='error'?'Retry':'Check for updates';button.disabled=u.packaged===false||!u.current||['checking','downloading','installing'].includes(u.state);
    progress.hidden=u.state!=='downloading';progress.value=u.percent||0;error.textContent=u.error||'';error.hidden=!u.error;notes.textContent=['ready','downloading'].includes(u.state)?u.notes||'':'';notes.hidden=!notes.textContent;
  };
  paintUpdates=paint;
  button.onclick=async()=>{button.disabled=true;const result=await call(updateState.state==='ready'?'update:install':'update:check');if(result&&typeof result==='object')updateState={...updateState,...result};paint();};
  call('update:get').then(state=>{if(state)updateState={...updateState,...state};paint();});paint();
}

async function secGeneral(box) {
  const defaults = { lead: 'claude', defaultMode: 'edits', defaultEffort: 'low', maxTurns: '4', claudeCmd: 'claude', claudeArgs: '', codexCmd: 'codex', codexArgs: '--skip-git-repo-check', antigravityCmd: 'antigravity', antigravityArgs: '' };
  let settings;
  try { settings = await bridge.call('settings:get'); if (!settings || typeof settings !== 'object') throw new Error('Settings unavailable'); }
  catch {
    const status = el('p', 'ststatus', 'Could not load settings. Try again.'), retry = el('button', 'btn', 'Retry');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    retry.onclick = async () => { retry.disabled = true; box.replaceChildren(); await secGeneral(box); };
    box.append(stHead('General', 'Defaults for new chats.'), status, retry); return;
  }
  const saved = {}, draft = {}, controls = new Map(), resets = new Map(), form = el('div', 'stform');
  const help = { lead: 'The agent selected when you create a new chat.', defaultMode: 'Full access allows edits; Auto runs automatically; Super Auto continues with less supervision.', defaultEffort: 'How hard new chats think. Higher effort is slower and uses your limits faster.', maxTurns: 'The maximum number of agent replies one message can trigger. Enter a whole number from 1 to 50.',
    claudeCmd: 'Program Relay runs for Claude Code. Use a full path if it is not on your PATH.', claudeArgs: 'Added to every Claude Code run.', codexCmd: 'Program Relay runs for Codex.', codexArgs: 'Added to every Codex run.', antigravityCmd: 'Program Relay runs for Antigravity.', antigravityArgs: 'Added to every Antigravity run.' };
  let group = null;
  for (const [k, title, type, opts, gname] of SET) {
    const raw = settings[k];
    saved[k] = type === 'select' ? (opts.some(([v]) => v === raw) ? raw : defaults[k]) : type === 'text' ? (typeof raw === 'string' ? raw : defaults[k]) : (Number.isInteger(raw) && raw >= 1 && raw <= 50 ? String(raw) : defaults[k]);
    if (gname !== group?.dataset.name) { group = el('section', 'stgroup'); group.dataset.name = gname; group.append(el('h3', 'stgh', gname)); form.append(group); }
    draft[k] = saved[k];
    const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), label = el('label', '', title), desc = el('p', 'sthelp', help[k]), control = type === 'select' ? el('select') : el('input'), reset = el('button', 'btn streset', 'Reset');
    control.id = 'set-' + k; desc.id = control.id + '-help'; label.htmlFor = control.id; control.setAttribute('aria-describedby', desc.id);
    if (type === 'select') for (const [v, t] of opts) control.append(Object.assign(el('option', '', t), { value: v }));
    else if (type === 'text') { control.type = 'text'; control.spellcheck = false; control.autocomplete = 'off'; control.placeholder = defaults[k] || 'None'; control.classList.add('stmono'); }
    else { control.type = 'number'; control.min = '1'; control.max = '50'; control.step = '1'; control.required = true; control.setAttribute('aria-describedby', desc.id + ' set-maxTurns-error'); }
    control.value = draft[k]; control.oninput = control.onchange = () => { draft[k] = control.value; failed = false; success = false; sync(); };
    reset.type = 'button'; reset.dataset.reset = k; reset.setAttribute('aria-label', 'Reset ' + title); reset.onclick = () => { draft[k] = defaults[k]; control.value = draft[k]; failed = false; success = false; sync(); };
    controls.set(k, control); resets.set(k, reset); info.append(label, desc); row.append(info, control, reset); group.append(row);
  }
  const error = el('p', 'sterr'), status = el('span', 'stok ststatus'), save = el('button', 'btn go', 'Save changes'), discard = el('button', 'btn', 'Discard'), foot = el('div', 'stfoot');
  error.id = 'set-maxTurns-error'; error.setAttribute('aria-live', 'polite'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.setAttribute('aria-atomic', 'true'); save.id = 'setsave'; discard.id = 'set-discard';
  let busy = false, failed = false, success = false;
  const validTurns = () => /^\d+$/.test(draft.maxTurns) && Number(draft.maxTurns) >= 1 && Number(draft.maxTurns) <= 50;
  const validCmds = () => CMD_KEYS.every((k) => draft[k].trim());
  const changed = () => SET.filter(([k]) => k === 'maxTurns' && validTurns() ? Number(draft[k]) !== Number(saved[k]) : draft[k] !== saved[k]);
  function sync() {
    const valid = validTurns() && validCmds(), dirty = changed().length > 0;
    error.textContent = !validTurns() ? 'Enter a whole number from 1 to 50.' : !validCmds() ? 'Agent commands cannot be empty.' : ''; error.hidden = valid;
    for (const k of CMD_KEYS) controls.get(k).setAttribute('aria-invalid', String(!draft[k].trim()));
    controls.get('maxTurns').setAttribute('aria-invalid', String(!valid));
    status.textContent = busy ? 'Saving changes?' : failed ? 'Could not save changes. Your edits are kept. Retry to save them.' : dirty ? 'Unsaved changes' : success ? 'Saved' : 'No unsaved changes';
    status.dataset.state = failed ? 'error' : success && !dirty ? 'saved' : busy ? 'saving' : dirty ? 'dirty' : 'clean';
    save.textContent = failed ? 'Retry' : 'Save changes'; save.disabled = busy || !dirty || !valid; discard.disabled = busy || !dirty;
    for (const [k, control] of controls) { control.disabled = busy; resets.get(k).disabled = busy || draft[k] === defaults[k]; }
  }
  discard.onclick = () => { Object.assign(draft, saved); for (const [k, control] of controls) control.value = draft[k]; failed = false; success = false; sync(); };
  save.onclick = async () => {
    if (busy || !validTurns() || !validCmds()) { sync(); return; }
    const patch = Object.fromEntries(changed().map(([k, , type]) => [k, type === 'number' ? Number(draft[k]) : type === 'text' ? draft[k].trim() : draft[k]]));
    if (!Object.keys(patch).length) return;
    busy = true; failed = false; success = false; sync();
    try {
      const result = await bridge.call('settings:save', patch);
      if (result === false || result === null || result?.error || result?.ok === false) throw new Error('Save failed');
      for (const [k, value] of Object.entries(patch)) { saved[k] = String(value); draft[k] = saved[k]; controls.get(k).value = draft[k]; }
      success = true;
      for (const p of panes.values()) call('chat:info', p.sid).then(i => { if (i) { p.info = i; setPlaceholder(p); } });
      loadPickCfg();
    } catch { failed = true; }
    finally { busy = false; sync(); }
  };
  foot.append(save, discard, status); box.append(stHead('General', 'Defaults for new chats and the programs Relay runs for each agent.')); mountUpdates(box); box.append(form, error, foot); sync();
}

const PREFS = [ // [key, title, help, default]; saved on this device, applied immediately
  ['snap', 'Snap to grid', 'Chats, cards and selections snap to the canvas dots while you drag them.', false],
  ['wheelZoom', 'Mouse wheel zooms', 'Scroll the wheel over empty canvas to zoom instead of pan. Ctrl + wheel always zooms.', false],
  ['artifacts', 'Create artifact cards on the canvas', 'Files and localhost previews a chat makes get their own card beside it. Off: nothing new is added.', true],
  ['doneToast', 'Notify when a chat finishes', 'Show a small notice you can click to jump to the chat.', true],
  ['errorHandler', 'Error handler', 'Adds a chat that logs stalled arrows and crashes and may start one paid retry. Off: Relay still re-asks a chat for a missing route and watches for stuck chats on its own.', false],
  ['confirmRemove', 'Confirm before removing a chat from the canvas', 'Removing only takes it off the canvas; the chat itself is kept.', false],
];
function syncArt() { const b = document.querySelector('#rail .railsw'); if (!b) return; b.setAttribute('aria-label', 'Artifact cards on the canvas'); const on = !!pref('artifacts'); b.setAttribute('aria-checked', String(on)); b.title = 'Artifact cards on the canvas: ' + (on ? 'on' : 'off'); }
const pref = (k) => (store.prefs && k in store.prefs ? store.prefs[k] : PREFS.find((p) => p[0] === k)?.[3]);
syncArt();
function secCanvas(box) {
  box.append(stHead('Canvas & chats', 'How the canvas behaves on this device. Changes apply right away.'));
  const group = el('section', 'stgroup'); group.append(el('h3', 'stgh', 'Behaviour'));
  for (const [k, title, help] of PREFS) {
    const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), sw = el('button', 'stswitch'), id = 'pref-' + k, label = el('label', '', title), desc = el('p', 'sthelp', help);
    sw.id = id; sw.type = 'button'; sw.setAttribute('role', 'switch'); label.htmlFor = id; desc.id = id + '-help'; sw.setAttribute('aria-describedby', desc.id);
    const paint = () => sw.setAttribute('aria-checked', String(!!pref(k)));
    sw.onclick = () => { (store.prefs ||= {})[k] = !pref(k); save(); paint(); syncArt(); }; paint();
    info.append(label, desc); row.append(info, sw); group.append(row);
  }
  box.append(group);
}

const RULE_NAMES = { shared: 'Shared chat rules', forced: 'Forced skills and plugins', claude: 'Claude Code', codex: 'Codex' };
async function secRules(box) {
  const r = (await call('rules:get')) || {}; box.append(stHead('Rules', 'Markdown files read by every agent. Forced skills: one name per line.'));
  if (!Object.keys(r).length) { box.append(el('p', 'dim', 'Rules could not be loaded.')); return; }
  for (const [k, v] of Object.entries(r)) {
    const card = el('div', 'stcard'), head = el('div', 'strh'), t = el('div'), ta = el('textarea', 'stta'), save = el('button', 'btn sm', 'Save'), dirty = el('span', 'stdirty', 'Unsaved'), ok = el('span', 'stok');
    let saved = v.text || ''; ta.value = saved; ta.id = 'rule-' + k; ta.rows = 9; ta.spellcheck = false; ta.placeholder = 'No rules yet'; save.dataset.key = k; dirty.hidden = true; save.disabled = true;
    const sync = () => { const d = ta.value !== saved; dirty.hidden = !d; save.disabled = !d; if (d) ok.textContent = ''; };
    ta.oninput = sync;
    save.onclick = async () => { const val = ta.value; await call('rules:save', k, val); saved = val; sync(); ok.textContent = 'Saved'; setTimeout(() => (ok.textContent = ''), 1800); };
    const p = el('p', 'stpath', v.path || ''); p.title = v.path || ''; const nm = el('label', 'strlabel', RULE_NAMES[k] || k); nm.htmlFor = ta.id; p.id = 'rule-path-' + k; ta.setAttribute('aria-describedby', p.id); t.append(nm, p);
    const acts = el('div', 'stacts'); acts.append(dirty, ok, save); head.append(t, acts); card.append(head, ta); box.append(card);
  }
}

const AGENT_NAME = /^[\w.-]+$/, AGENT_TPL = (n) => `---\nname: ${n}\ndescription: When to use this agent\nmodel: inherit\ntools: Read, Grep, Glob\n---\n\nYou are ${n}. Describe its job here.\n`;
const agentParse = (text) => { const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text || ''), fm = m ? m[1].split(/\r?\n/) : [], get = (k) => (fm.find((l) => l.startsWith(k + ':')) || '').slice(k.length + 1).trim(); return { fm, body: (m ? m[2] : text || '').replace(/^\s*\n/, ''), description: get('description'), model: get('model') || 'inherit' }; };
const agentBuild = (old, name, description, model, prompt) => { const fm = [...old.fm], set = (k, v) => { const i = fm.findIndex((l) => l.startsWith(k + ':')); i < 0 ? fm.push(k + ': ' + v) : (fm[i] = k + ': ' + v); }; set('name', name); set('description', description); set('model', model); return `---\n${fm.join('\n')}\n---\n\n${prompt.replace(/\s+$/, '')}\n`; };
function secConnections(box) {
  box.append(stHead('Connections','Connect your subscriptions through the provider CLI. Sign-in opens a terminal; Relay does not ask for your password.'));
  const group=el('section','stgroup'),head=el('h3','stgh','Providers'),refreshButton=el('button','btn sm','Refresh status'),list=el('div'),error=el('p','sterr');
  refreshButton.id='connections-refresh';refreshButton.type='button';error.setAttribute('role','alert');head.append(refreshButton);head.classList.add('connection-heading');group.append(head,list);box.append(group,error);
  let auth={},settings=null,checking=false,loaded=false,timer=null,deadline=0,confirm=null;
  const busy=new Set(),waiting=new Map();
  const request=async(ch,...args)=>{const r=await call(ch,...args);if(r===null||r===false)throw Error('Request failed. Try again.');return r;};
  const poll=()=>{clearTimeout(timer);timer=setTimeout(async()=>{if(!box.isConnected||Date.now()>deadline){waiting.clear();paint();return;}await refresh();if(waiting.size)poll();},3000);};
  async function refresh(){
    if(checking)return;checking=true;paint();
    try{const state=await request('auth:status');if(!state||typeof state!=='object')throw Error('Could not read account status.');auth=state;error.textContent='';for(const [k,action]of waiting)if(action==='login'?auth[k]?.loggedIn:auth[k]?.installed)waiting.delete(k);}
    catch(e){error.textContent=e.message;}finally{checking=false;loaded=true;paint();}
  }
  async function action(k,which){
    if(busy.has(k)||waiting.has(k))return;busy.add(k);error.textContent='';paint();
    try{
      const state=await request('auth:'+which,k);
      if(which==='logout'){auth=state;if(auth[k]?.loggedIn)throw Error('Sign out did not complete. Try again.');confirm=null;}
      else{waiting.set(k,which);deadline=Date.now()+120000;poll();}
    }catch(e){error.textContent=e.message;}finally{busy.delete(k);paint();}
  }
  function paint(){
    list.replaceChildren();refreshButton.disabled=checking;
    for(const [k,name]of [['claude','Claude Code'],['codex','Codex'],['antigravity','Antigravity']]){
      const row=el('div','connection-row'),label=el('label','connection-name'),enabled=el('input'),state=auth[k],status=el('span','connection-status'),actions=el('div','connection-actions');row.id='connection-'+k;
      enabled.type='checkbox';enabled.id='connection-enable-'+k;enabled.checked=!(settings?.disabledProviders||[]).includes(k);enabled.disabled=!settings||busy.has(k);label.htmlFor=enabled.id;label.append(enabled,logo(k),el('strong','',name));
      enabled.onchange=async()=>{if(!settings)return;const previous=settings.disabledProviders||[],next=enabled.checked?previous.filter(p=>p!==k):[...new Set([...previous,k])];busy.add(k);paint();try{await request('settings:save',{disabledProviders:next});settings.disabledProviders=next;loadPickCfg();}catch(e){error.textContent=e.message;}finally{busy.delete(k);paint();}};
      const button=(text,which,fn)=>{const b=el('button','btn sm',text);b.type='button';b.dataset.action=which;b.disabled=busy.has(k)||waiting.has(k);b.onclick=fn;actions.append(b);return b;};
      if(busy.has(k))status.textContent='Saving...';
      else if(waiting.has(k))status.textContent=waiting.get(k)==='login'?'Complete sign-in in the terminal':'Complete CLI installation in the terminal';
      else if(!loaded)status.textContent='Checking...';
      else if(!state||typeof state.installed!=='boolean')status.textContent='Status unavailable';
      else if(!state.installed){status.textContent='CLI not installed';if(k!=='antigravity')button('Install CLI','install',()=>action(k,'install'));}
      else if(k==='antigravity')status.textContent='Installed';
      else if(state.loggedIn){
        const method=({'claude.ai':'Claude.ai',chatgpt:'ChatGPT'})[String(state.method||'').toLowerCase()]||state.method||'account';status.textContent='Signed in - '+method;status.classList.add('connected');
        if(confirm===k){button('Confirm sign out','confirm',()=>action(k,'logout'));button('Cancel','cancel',()=>{confirm=null;paint();});}
        else button('Sign out','logout',()=>{confirm=k;paint();});
      }else{status.textContent='Signed out';button('Sign in','login',()=>action(k,'login'));}
      status.setAttribute('role','status');row.append(label,status,actions);list.append(row);
    }
  }
  refreshButton.onclick=()=>refresh();
  call('settings:get').then(value=>{if(value)settings=value;else error.textContent='Could not load provider preferences. Refresh Settings to retry.';paint();});
  paint();refresh();
}

async function secAgents(box) {
  box.append(stHead('Agents', 'Subagent definitions stored as markdown files.'));
  const wrap = el('div', 'stsplit'), list = el('div', 'stlist'), ed = el('div', 'sted'); wrap.append(list, ed); box.append(wrap);
  let agents = [], cur = null;
  const load = async () => { agents = (await call('agents:list')) || []; renderList(); };
  function renderList() {
    list.replaceChildren(); const nb = el('button', 'btn sm', 'New agent'); nb.id = 'agentnew'; nb.onclick = () => edit(null); list.append(nb);
    for (const a of agents) { const b = el('button', 'stitem' + (a.name === cur ? ' on' : '')); const nm = el('b', '', a.name), md = el('small', '', a.model || 'inherit'); nm.title = a.name; b.title = a.name; md.title = (a.model && a.model !== 'inherit') ? 'Runs on ' + a.model : 'inherit: runs on the same model as the chat that uses it'; b.append(nm, md); b.onclick = () => edit(a); list.append(b); }
    if (!agents.length) list.append(el('p', 'dim stnone', 'No agents yet.'));
  }
  function edit(a) {
    cur = a ? a.name : null; renderList(); ed.replaceChildren();
    const old = agentParse(a ? a.text : AGENT_TPL('my-agent')), name = el('input'), desc = el('input'), model = el('input'), prompt = el('textarea', 'stta'), err = el('p', 'sterr'), dl = el('datalist');
    name.id = 'agent-name'; name.value = a ? a.name : 'my-agent'; name.readOnly = !!a; desc.id = 'agent-desc'; desc.value = old.description; model.id = 'agent-model'; model.value = old.model; model.setAttribute('list', 'agent-models'); dl.id = 'agent-models';
    for (const m of ['inherit', 'sonnet', 'opus', 'haiku']) dl.append(Object.assign(el('option'), { value: m }));
    prompt.id = 'agent-prompt'; prompt.rows = 12; prompt.spellcheck = false; prompt.value = old.body;
    const save = el('button', 'btn go', 'Save'), del = el('button', 'btn', 'Delete'), acts = el('div', 'stfoot'); save.id = 'agentsave'; del.hidden = !a;
    save.onclick = async () => {
      const n = name.value.trim(); if (!AGENT_NAME.test(n)) { err.textContent = 'Name may only use letters, digits, - _ .'; return; } err.textContent = '';
      await call('agents:save', n, agentBuild(old, n, desc.value.trim(), model.value.trim() || 'inherit', prompt.value)); await load(); edit(agents.find((x) => x.name === n) || null);
    };
    del.onclick = () => {
      if (!del.dataset.arm) { del.dataset.arm = 1; del.textContent = 'Confirm delete'; setTimeout(() => { if (del.isConnected) { delete del.dataset.arm; del.textContent = 'Delete'; } }, 3000); return; }
      call('agents:delete', a.name).then(async () => { cur = null; ed.replaceChildren(); await load(); });
    };
    acts.append(save, del); ed.append(stField('Name', name), stField('Description', desc), stField('Model', model), dl, el('span', 'stlbl', 'Prompt'), prompt, err, acts);
  }
  await load(); if (!agents.length) ed.append(el('p', 'dim', 'Select an agent or create a new one.'));
}

function secSubagents(box) { // defaults for chats an agent starts with @spawn; an explicit [agent] in the spawn line still wins
  box.append(stHead('Subagents', 'Agent, model and effort for chats that agents start themselves.'));
  const D = { ...SPAWN_DEF, ...store.spawnDef }, form = el('div', 'stform'), pv = el('select'), md = el('select'), ef = el('select'), ok = el('span', 'stok');
  pv.id = 'spawn-lead'; md.id = 'spawn-model'; ef.id = 'spawn-effort';
  for (const [v, t] of LEADS) pv.append(Object.assign(el('option', '', t), { value: v }));
  for (const [v, t] of EFFORTS.slice(0, 3)) ef.append(Object.assign(el('option', '', t), { value: v }));
  const fill = () => { md.replaceChildren(); for (const [v, t] of modelOpts(pv.value)) md.append(Object.assign(el('option', '', t), { value: v })); if (![...md.options].some((o) => o.value === D.model)) D.model = md.options[0]?.value || ''; md.value = D.model; };
  pv.value = D.lead; ef.value = D.effort; fill();
  const commit = () => { store.spawnDef = { lead: pv.value, model: md.value, effort: ef.value }; save(); ok.textContent = 'Saved'; setTimeout(() => (ok.textContent = ''), 1500); };
  pv.onchange = () => { D.model = ''; fill(); commit(); }; md.onchange = ef.onchange = commit;
  form.append(stField('Agent', pv), stField('Model', md), stField('Effort', ef)); box.append(form, ok);
}

async function secSkills(box) {
  box.append(stHead('Skills', 'Installed skills. Read-only.')); const sid = focus || tree.sessions[0]?.id;
  const [names, use] = await Promise.all([call('skills:list', sid), call('skills:inUse', sid)]);
  const forced = new Set(use?.forced || []), used = new Map((use?.used || []).map((u) => [u.name, u.by]));
  const q = el('input', 'stsearch'), list = el('div', 'stskills'); q.id = 'skillsearch'; q.type = 'search'; q.placeholder = 'Search skills'; q.setAttribute('aria-label', 'Search skills'); box.append(q, list);
  const draw = () => {
    const f = q.value.trim().toLowerCase(), rows = (names || []).filter((n) => n.toLowerCase().includes(f)); list.replaceChildren();
    for (const n of rows) { const r = el('div', 'stskill'); r.append(el('span', '', n)); const tag = forced.has(n) ? 'Forced' : used.has(n) ? 'In use' + (used.get(n) ? ' · ' + disp(used.get(n)) : '') : ''; if (tag) r.append(el('small', 'sttag', tag)); list.append(r); }
    if (!rows.length) list.append(el('p', 'dim stnone', names?.length ? 'No matching skills.' : 'No skills installed.'));
  };
  q.oninput = draw; draw();
}

window.RelayVisual && window.RelayVisual.apply();
function stRow(label, help, ctl) { // shared settings row: label + description stacked left, control centred right
  const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), l = el('span', '', label); l.id = 'st-' + label.toLowerCase().replace(/W+/g, '-');
  info.append(l); if (help) info.append(el('p', 'sthelp', help)); ctl.setAttribute('aria-labelledby', l.id); row.append(info, ctl); return row;
}
function secAppearance(box) {
  box.append(stHead('Appearance', 'Theme, accent colour and how the canvas looks. Saved on this device.'));
  const mode = lsGet('relay.theme', 'dark'), seg = el('div', 'seg2 stseg'); seg.setAttribute('role', 'group');
  for (const [id, n] of [['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]) {
    const b = el('button', id === mode ? 'on' : '', n); b.dataset.theme = id; b.setAttribute('aria-pressed', id === mode);
    b.onclick = () => { lsSet('relay.theme', id); applyTheme(); for (const x of seg.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } }; seg.append(b);
  }
  const acc = lsGet('relay.accent', ''), sw = el('div', 'stsw'); sw.setAttribute('role', 'group');
  for (const [n, c] of ACCENTS) {
    const b = el('button', 'swatch' + (c === acc ? ' on' : '')); b.dataset.accent = c; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', c === acc); if (c) b.style.background = c; else b.classList.add('def');
    b.onclick = () => { lsSet('relay.accent', c); applyTheme(); for (const x of sw.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } }; sw.append(b);
  }
  const g1 = el('section', 'stgroup'); g1.append(el('h3', 'stgh', 'Appearance'), stRow('Theme', 'Dark, light, or follow your system.', seg), stRow('Accent', 'Used for buttons, focus and highlights.', sw)); box.append(g1);
  window.RelayVisual && window.RelayVisual.mountControls(box, stRow);
  const gc = el('button', 'stswitch'); gc.type = 'button'; gc.setAttribute('role', 'switch'); gc.setAttribute('aria-checked', String(!!window.RelayExt.game.on()));
  gc.onclick = () => { const on = gc.getAttribute('aria-checked') !== 'true'; window.RelayExt.game.set(on); gc.setAttribute('aria-checked', String(on)); };
  const g2 = el('section', 'stgroup'); g2.append(el('h3', 'stgh', 'Game mode'), stRow('Game mode', 'XP, levels and achievements. Cosmetic only, never locks a feature.', gc)); box.append(g2);
}

async function discordInfo() {
  const s = sess(focus), G = mg && !mg.auto ? mg : null;
  const ids = G ? G.sessionIds.filter(id => sess(id)) : tree.sessions.filter(c => c.projectId === s?.projectId).map(c => c.id);
  const p = proj(G?.projectId || s?.projectId), i = focus && (await call('chat:info', focus));
  const active = ids.filter(id => working.has(id)).length;
  return { project: p?.name || '', tokens: Object.values(i?.spend || {}).reduce((t, u) => t + (u?.tokens || 0), 0), working: active, total: ids.length, status: active ? 'Working' : 'Idle' };
}
function secDiscord(box) { return window.RelayDiscord ? window.RelayDiscord.mount(box, { call, el, stHead }) : box.append(stHead('Discord', 'The Discord settings file did not load.')); }
function secSoundsSection(box) { return window.secSounds ? window.secSounds(box, { call, el, stHead }) : box.append(stHead('Sounds', 'The sounds settings file did not load.')); }
function secPhone(box) { return window.RelayPhone && window.qrcode ? window.RelayPhone.mount(box, { call, el, stHead, on: (ev, fn) => bridge.on(ev, fn) }) : box.append(stHead('Phone', 'The phone settings file did not load.')); }
function buildSettings() {
  const v = el('section', 'view'), wrap = el('div', 'stwrap'), nav = el('nav', 'stnav'), pane = el('div', 'stpane'); v.id = 'settingsview'; nav.setAttribute('aria-label', 'Settings sections'); wrap.append(nav, pane); v.append(wrap);
  const fns = { general: secGeneral, connections: secConnections, canvas: secCanvas, rules: secRules, agents: secAgents, subagents: secSubagents, skills: secSkills, appearance: secAppearance, sounds: secSoundsSection, phone: secPhone, discord: secDiscord }; let tok = 0, general;
  v.show = async (id) => {
    if (!Object.hasOwn(fns, id)) return null;
    const t = ++tok; v.sec = id; for (const b of nav.children) { b.classList.toggle('on', b.dataset.sec === id); b.setAttribute('aria-current', b.dataset.sec === id ? 'page' : 'false'); }
    // Keep General's form and its draft alive while other sections or app tabs are shown.
    const load = async () => { const box = el('div', 'stbox'); box.dataset.sec = id; await fns[id](box); return box; };
    const box = await (id === 'general' ? (general ||= load()) : load());
    if (t !== tok) return null;
    pane.replaceChildren(box); labelSwitches(box); new MutationObserver(() => labelSwitches(box)).observe(box, { childList: true, subtree: true }); return box;
  };
  for (const [id, n] of SECS) { const b = el('button', '', n); b.dataset.sec = id; b.onclick = () => v.show(id); nav.append(b); }
  window.RelaySettingsSearch?.mount({ root: v, nav, show: id => v.show(id) });
  v.show('general'); return v;
}

// ---------- finish notice: chat stopped working while its pane is not focused / not visible ----------
const seen = (sid) => panes.has(sid) && focus === sid && !cv.hidden && !document.hidden && (!fsId || fsId === sid);
function toast(sid) {
  const s = sess(sid); if (!s || !pref('doneToast')) return;
  let box = $('#toasts'); if (!box) { box = el('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = el('div', 'toast'), go = el('button', 'tmsg', `${s.title} finished`), x = el('button', 'tx'), end = () => t.remove();
  x.setAttribute('aria-label', 'Dismiss'); x.append(ic('x')); x.onclick = end;
  go.onclick = () => { end(); openSession(sid); }; t.append(go, x); box.append(t); setTimeout(end, 5000);
}

// ---------- command palette (Ctrl+K / Ctrl+P): fuzzy over projects, groups, chats, tabs, vault, usage, actions; 3+ chars also sessions:search ----------
const pal = { root: null, inp: null, list: null, src: [], hits: [], items: [], sel: 0, tok: 0, t: 0, prev: null };
const fz = (q, s) => { s = s.toLowerCase(); const i = s.indexOf(q); if (i >= 0) return i; let j = 0, f = -1; for (let k = 0; k < s.length && j < q.length; k++) if (s[k] === q[j]) { if (f < 0) f = k; j++; } return j === q.length ? 1000 + f : -1; }; // substring first, then subsequence
function palSource() {
  const out = [], add = (label, kind, run, hint) => out.push({ label, kind, run, hint }), cur = mg && !mg.auto ? mg : null, pid = mg?.projectId || tree.projects[0]?.id, pn = (id) => proj(id)?.name || '';
  if (pid) add('New chat in current group', 'Action', () => newChat(pid, cur));
  add('New project', 'Action', addProject); add('Toggle sidebar', 'Action', () => $('#tog').click(), 'Ctrl+\\'); add('Fit canvas', 'Action', () => mg && smooth(fit)); if (mg) for (const [k, n] of VMODES) add('View: ' + n, 'View', () => setViewMode(k));
  for (const t of store.tabs) add(tabTitle(t), 'Open tab', () => activate(t.id));
  for (const p of tree.projects) { const g = store.groups.find((x) => x.projectId === p.id && !x.auto); if (g) add(p.name, 'Project', () => openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id })); }
  for (const g of store.groups) if (!g.auto && proj(g.projectId)) add(g.name, 'Group · ' + pn(g.projectId), () => openTab({ id: 'g:' + g.id, kind: 'group', gid: g.id }));
  for (const s of tree.sessions) add(s.title, 'Chat · ' + pn(s.projectId), () => openSession(s.id));
  for (const p of tree.projects) add(p.name + ' Vault', 'Vault', () => openVault(p.id));
  for (const f of window.RelayExt?.palette || []) try { out.push(...f()); } catch {}
  if (mg && !mg.auto && (mg.mode || 'canvas') === 'canvas') { // canvas actions, grouped by kind
    const r = cv.getBoundingClientRect(), c = toWorld(r.left + r.width / 2, r.top + r.height / 2), at = () => findSpot(mg), K = ['Create', 'Selection', 'View'].map((k) => 'Canvas · ' + k);
    add('New chat on canvas', K[0], () => { const a = at(); newChatHere(a.x, a.y); }); add('New flow (two chats joined)', K[0], () => { const a = at(); newFlowHere(a.x, a.y); });
    add('New outputs card', K[0], () => { const a = at(); addOutputs(mg, a.x, a.y); }); add('New skill card', K[0], () => { const a = at(); addSkill(mg, a.x, a.y); }); add('New input card', K[0], () => { const a = at(); addInput(mg, a.x, a.y); });
    for (const t of Object.keys(PANEL)) add('New ' + PANEL[t][0] + ' card', K[0], () => { const a = at(); addPanel(mg, t, a.x, a.y); });
    add('Paste copied chats', K[0], () => navigator.clipboard?.readText().then((t) => pasteFlow(t, c), () => toastMsg("Couldn't read the clipboard")));
    add('Select all', K[1], () => setSel(allSel())); add('Frame selection', K[1], () => frameSel(mg)); add('Copy selection', K[1], copySel); add('Duplicate selection', K[1], dupSel);
    add('Connect selection in a chain', K[1], chainSel); add('Align selection in a row', K[1], alignRow); add('Remove selection from canvas', K[1], removeSel);
    add('Undo', K[2], () => step(false), 'Ctrl+Z'); add('Redo', K[2], () => step(true), 'Ctrl+Shift+Z'); add('Auto-arrange', K[2], arrange); add('Show shortcuts', K[2], () => $('#rail [data-act="help"]')?.click());
  }
  add('Usage', 'Page', () => openTab({ id: 'usage', kind: 'usage' }));
  add('Settings', 'Page', () => openSettings()); for (const [id, n] of SECS) add('Settings: ' + n, 'Page', () => openSettings(id));
  return out;
}
const palKey = (x) => x.kind + '|' + x.label, palUse = (x) => (store.palUse || {})[palKey(x)] || 0;
function palRender() {
  const q = pal.inp.value.trim().toLowerCase(), recent = store.palRecent || [], rank = (x) => { const i = recent.indexOf(palKey(x)); return i < 0 ? 99 : i; };
  const base = q ? pal.src.map((x) => [fz(q, x.label), x]).filter((x) => x[0] >= 0).sort((a, b) => a[0] - b[0] || palUse(b[1]) - palUse(a[1])).map((x) => x[1]) : pal.src.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || palUse(b[0]) - palUse(a[0]) || a[1] - b[1]).map((x) => x[0]);
  pal.items = [...base.slice(0, 40), ...(q.length >= 3 ? pal.hits : [])]; pal.sel = Math.min(pal.sel, Math.max(0, pal.items.length - 1)); pal.list.replaceChildren();
  if (!pal.items.length) pal.list.append(el('div', 'pnone', 'No results'));
  pal.items.forEach((x, i) => {
    const b = el('button', 'pi'); b.setAttribute('role', 'option'); b.id = 'pi' + i; b.tabIndex = -1; b.append(el('span', 'pl', x.label), el('small', 'pk', (!q && rank(x) < 99 ? 'Recent · ' : '') + x.kind)); if (x.hint) b.append(el('kbd', 'ph', x.hint)); if (x.snip) b.append(el('span', 'ps', x.snip));
    b.onmousemove = () => pal.sel !== i && palSel(i); b.onclick = () => palRun(i); pal.list.append(b);
  });
  palSel(pal.sel);
}
function palSel(i) { pal.sel = i; [...pal.list.children].forEach((b, k) => { if (!b.id) return; b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); if (k === i) { b.scrollIntoView({ block: 'nearest' }); pal.inp.setAttribute('aria-activedescendant', b.id); } }); }
function palRun(i) { const x = pal.items[i]; if (!x) return; const k = palKey(x); (store.palUse ||= {})[k] = palUse(x) + 1; store.palRecent = [k, ...(store.palRecent || []).filter((r) => r !== k)].slice(0, 5); save(); palClose(false); x.run(); }
function palClose(restore = true) { if (!pal.root || pal.root.hidden) return; pal.root.hidden = true; pal.tok++; clearTimeout(pal.t); if (restore && pal.prev?.isConnected) pal.prev.focus(); }
function palOpen() {
  if (!pal.root) {
    const r = el('div'), box = el('div', 'pbox'), inp = el('input'), list = el('div', 'plist'); r.id = 'pal'; r.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Command palette');
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-controls', 'pallist'); inp.setAttribute('aria-expanded', 'true'); inp.setAttribute('aria-label', 'Search'); inp.placeholder = 'Search chats, projects, actions'; inp.autocomplete = 'off'; inp.spellcheck = false;
    list.id = 'pallist'; list.setAttribute('role', 'listbox'); box.append(inp, list); r.append(box); document.body.append(r); Object.assign(pal, { root: r, inp, list });
    r.onmousedown = (e) => e.target === r && palClose();
    inp.oninput = () => {
      pal.sel = 0; clearTimeout(pal.t); const q = inp.value.trim(), tok = ++pal.tok; pal.hits = []; palRender(); if (q.length < 3) return;
      pal.t = setTimeout(async () => { // message text: sessions:search -> [{sessionId, title, projectName, snippet}]
        const r = await call('sessions:search', q); if (tok !== pal.tok || pal.root.hidden) return;
        pal.hits = (Array.isArray(r) ? r : []).filter((x) => x.snippet).map((x) => ({ label: x.title, kind: 'Message · ' + x.projectName, snip: x.snippet, run: () => openSession(x.sessionId) })); palRender();
      }, 150);
    };
    inp.onkeydown = (e) => {
      if (e.isComposing) return; const n = pal.items.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) palSel((pal.sel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n); }
      else if (e.key === 'Enter') { e.preventDefault(); palRun(pal.sel); } else if (e.key === 'Escape') { e.stopPropagation(); palClose(); } else if (e.key === 'Tab') e.preventDefault();
    };
  }
  if (!pal.root.hidden) return palClose();
  pal.prev = document.activeElement; pal.src = palSource(); pal.hits = []; pal.sel = 0; pal.inp.value = ''; pal.root.hidden = false; palRender(); pal.inp.focus();
}
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '\\' && !e.target.closest?.('#pal')) { e.preventDefault(); $('#tog').click(); } }, true);
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'p')) { e.preventDefault(); palOpen(); } }, true);

// ---------- live events ----------
bridge.on('chat:msg', (m) => {
  watchMessage(m);
  if (m.from === 'system' && m.failure) relayEmit('chat-error', { gid: store.groups.find((g) => g.sessionIds.includes(m.sessionId))?.id, sid: m.sessionId, at: m.at, text: m.text });
  captureInput(m.sessionId, m);
  const p = panes.get(m.sessionId); if (p) addMsg(p, m);
  managementFrom(m.sessionId, m); spawnFrom(m.sessionId, m); vaultFrom(m.sessionId, m); scanMsg(m.sessionId, m);
  const s = sess(m.sessionId); if (s) s.updated = m.at;
  advanceSessionEvidence(sessionEvidence(m.sessionId), m);
  if (p) syncSessionState(p);
});
bridge.on('agent:status', d => { if (!d?.sid) return; if (d.status) liveStatus.set(d.sid, `${disp(d.who)}: ${d.status}`); else liveStatus.delete(d.sid); const p = panes.get(d.sid); if (p) { tick(p); syncSessionState(p); } });
function onWorking(ids) {
  const next = new Set(Array.isArray(ids) ? ids : Object.keys(ids || {}));
  for (const sid of next) if (!working.has(sid)) {
    const started = Date.now(), e = sessionEvidence(sid); liveStatus.delete(sid); wstart.set(sid, started);
    e.turnAt = Math.max(e.turnAt, started); e.error = null; e.lastAt = Math.max(e.lastAt, started);
    const p = panes.get(sid); if (p) p.workStart = started;
  }
  for (const sid of next) if (!working.has(sid)) watchStart(sid);
  const done = [...working].filter((s) => !next.has(s)); working = next;
  for (const p of panes.values()) syncWork(p);
  linksSoon(); window.RelayDiscord?.notify();
  for (const sid of done) { onTurnDone(sid); if (!seen(sid)) { unread.add(sid); toast(sid); } if (store.sideMode === 'files') buildFiles(true); const p = panes.get(sid); if (p) call('chat:info', sid).then((i) => { p.info = i; syncMode(p); }); for (const k of cards.values()) k.load?.(); refreshLimits(); }
  for (const sid of new Set([...done, ...next])) sideDot(sid);
}
bridge.on('sessions:working', onWorking);
bridge.on('chat:mode', (d) => { const p = d && panes.get(d.sid); if (p) { p.info = { ...(p.info || {}), mode: d.mode }; syncMode(p); } });
bridge.on('chat:queue', (d) => d && setQueue(d.sid, d.items));
bridge.on('sessions:changed', refreshTree);
bridge.on('limits:state', (l) => { lim = l; renderLimits(); });

(async () => {
  $('#side').hidden = !!store.sideHidden;
  renderMode(); await refreshTree();
  const w = await call('sessions:working'); working = new Set(Array.isArray(w) ? w : Object.keys(w || {}));
  window.RelayDiscord?.start({ call, info: discordInfo }); // uses the active canvas, not every saved chat
  store.tabs = store.tabs.filter((t) => (t.kind === 'usage' || t.kind === 'settings' || ((t.kind === 'vault' || t.iid) && proj(t.pid)) || (t.kind === 'group' ? grp(t.gid) : sess(t.sid)))); // drop tabs whose group/chat vanished
  if (!store.tabs.some((t) => t.id === store.active)) store.active = store.tabs[0]?.id ?? null;
  activate(store.active); $('#limref').append(ic('reload')); $('#limref').onclick = (e) => { e.stopPropagation(); refreshLimits(e.currentTarget); }; requestIdleCallback(() => refreshLimits(), { timeout: 3000 }); setInterval(() => refreshLimits(), 60000); loadPickCfg();
})();

// ---------- wire factory.js / errors.js (loaded after this file, so run once the page has parsed) ----------
addEventListener('DOMContentLoaded', () => {
  const ready = () => !!mg && !mg.auto, gidOf = (sid) => store.groups.find((g) => g.sessionIds.includes(sid))?.id;
  if (typeof RelayFactory !== 'undefined') {
    RelayFactory.init({ canvas: cv, ready, emit: relayEmit, toast: toastMsg, toWorld, pasteFlow, center: () => { const r = cv.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); },
      templates: () => store.factoryTemplates || [], saveSelection: (done) => { if (msel.size < 1) return toastMsg('Select chats first'); tplNext = done; copySel(); },
      setErrorHandler: (sid) => { if (mg) { mg.errorHandler = sid; save(); } }, setBoss: (sid) => { store.boss = sid; save(); for (const p of panes.values()) p.crown.hidden = store.boss !== p.sid; } });
    RelayExt.on('open-factory', () => RelayFactory.open());
  }
  if (typeof RelayErrors !== 'undefined') RelayErrors.init({ on: RelayExt.on, enabled: () => !!pref('errorHandler'), now: () => Date.now(), log: (gid) => (store.errlog ||= {})[gid] || [], setLog: (gid, l) => { (store.errlog ||= {})[gid] = l; save(); }, changed: (gid) => relayEmit('errlog-changed', { gid }),
    handlerSid: (gid) => { const G = store.groups.find((g) => g.id === gid); return G?.sessionIds.includes(G.errorHandler) ? G.errorHandler : G?.sessionIds.find((sid) => /error handler/i.test(sess(sid)?.title || '')); }, held: holdGid, stopped: (sid) => userStop.has(sid),
    stall: (d) => relayEmit('stall', d), boss: (gid) => { const G = store.groups.find((g) => g.id === gid); return G?.sessionIds.includes(store.boss) ? store.boss : null; }, name: (sid) => sess(sid)?.title,
    flowsFrom: (gid, sid) => (store.groups.find((g) => g.id === gid)?.flows || []).filter((f) => f.from === sid), retry: (sid) => bridge.call('chat:retry', sid), send: (sid, text) => call('chat:send', sid, text, [], { queue: true }) });
  if (typeof RelayAutopilot !== 'undefined') RelayAutopilot.init({ on: RelayExt.on, store, save, now: () => Date.now(), call, toast: toastMsg, errors: window.RelayErrors, addOutputs: (n) => RelayExt.addOutputs(n), handlerOn: () => !!pref('errorHandler'),
    held: holdGid, gid: () => mg?.id, working: async (gid) => { const g = store.groups.find((x) => x.id === gid), w = await call('sessions:working').catch(() => []); return (w || []).filter((s) => g?.sessionIds.includes(s)); },
    boss: () => (mg?.sessionIds.includes(store.boss) ? store.boss : null), projectId: () => mg?.projectId, inGroup: (gid, sid) => !!store.groups.find((x) => x.id === gid)?.sessionIds.includes(sid), providers: () => ['claude', 'codex'],
    provider: async (sid) => (await call('chat:info', sid).catch(() => null))?.lead || 'claude', nudge: (gid, sid) => call('chat:send', sid, RelayErrors.reaskText((store.groups.find((x) => x.id === gid)?.flows || []).filter((f) => f.from === sid)), [], { queue: true }) });
  if (typeof RelayWatchdog !== 'undefined') { // stall watchdog: unstick, redeliver, re-arm waits, force a late finish, hand limits to the boss (watchdog.js)
    const lastAct = new Map(), wd = (store.watch ||= { tries: {}, reported: {} }), groupOf = (sid) => store.groups.find((g) => g.sessionIds.includes(sid)), bossOf = (g) => (g && g.sessionIds.includes(store.boss) ? store.boss : null);
    bridge.on('chat:msg', (m) => { if (m?.sessionId) lastAct.set(m.sessionId, Date.now()); });
    RelayWatchdog.init({ on: RelayExt.on, state: () => wd, now: () => Date.now(), save, log: (t) => console.info('[watchdog]', t), held: () => false,
      status: (sid, t) => notice(sid, t), statusFor: (key, t) => { const r = store.flow.out?.[key]; if (r) notice(r.from, t); },
      stop: (sid) => call('chat:stop', sid), retry: (sid) => call('chat:retry', sid), redeliver: (key) => { const r = store.flow.out?.[key]; if (!r) return; const g = groupOf(r.from); if (g && store.flow.paused) delete store.flow.paused[r.from]; return deliver(r.from, r.o, key); },
      rearm: (k) => fireWait(k), rearmAll: () => { for (const [k, w] of Object.entries(store.flow.waits || {})) setTimeout(() => fireWait(k), Math.max(0, w.due - Date.now())); },
      finish: (gid) => { const G = store.groups.find((g) => g.id === gid); if (G) flowSettle(G); },
      boss: async (sid, text) => { const g = groupOf(sid) || mg, b = bossOf(g); if (!b || b === sid) return false; notice(sid, 'Asking the boss to reroute…'); await call('chat:send', b, text, [], { queue: true }); notice(sid, 'Rerouted by boss'); return true; },
      limit: (d) => (wd.limitQueue ||= []).push({ key: 'err:' + d.sid + ':' + d.at, sid: d.sid, text: String(d.text || '').slice(0, 200) }),
      observe: () => {
        const now = Date.now(), out = store.flow.out || {}, working_ = [...working].map((sid) => ({ sid, last: Math.max(lastAct.get(sid) || 0, wstart.get(sid) || 0) })).filter((w) => w.last);
        const deliveries = Object.entries(out).map(([key, r]) => { const started = working.has(r.to) || (wstart.get(r.to) || 0) >= r.sentAt - 2000 || (lastAct.get(r.to) || 0) > r.sentAt; if (started && !r.failed) { delete out[key]; return null; } if (now - r.sentAt > 36e5) { delete out[key]; return null; } return { key, from: r.from, to: r.to, sentAt: r.sentAt, started, failed: !!r.failed }; }).filter(Boolean);
        const waits = Object.entries(store.flow.waits || {}).map(([key, w]) => ({ key, due: w.due }));
        const flows = store.groups.filter((g) => g.flowActive).map((g) => ({ gid: g.id, idleSince: g.flowTouchAt || 0, pending: g.sessionIds.some((s) => working.has(s) || awaiting.has(s)) || Object.keys(store.flow.pend || {}).length > 0 || Object.keys(store.flow.paused || {}).length > 0 }));
        const paused = Object.entries(store.flow.paused || {}).map(([sid, text]) => ({ key: 'pause:' + sid + ':' + text, sid, text }));
        for (const k of Object.keys(wd.reported || {})) if (k.startsWith('pause:') && !paused.some((p) => p.key === k)) delete wd.reported[k]; // a resumed flow can pause again
        const limits = [...paused, ...(wd.limitQueue || []).splice(0)];
        const hp = (sid) => holdSid(sid), live = (o) => !hp(o.sid);
        return { held: false, working: working_.filter(live), deliveries: deliveries.filter((d) => d && !hp(d.to)), waits: waits.filter((w) => !hp(store.flow.waits?.[w.key]?.o?.to)), flows: flows.filter((f) => !holdGid(f.gid)), limits: limits.filter((l) => !l.sid || !hp(l.sid)) };
      } });
  }
});

// One place to follow a connected flow; final candidates are published only after work settles.
store.watchRuns ||= {};
for (const run of Object.values(store.watchRuns)) if (run.startedAt && !run.completedAt) run.interrupted = true;
const watchDeliveries = new Map();
let watchDialog = null, watchOutput = null, watchGroup = null;
const watchRun = id => (store.watchRuns[id] ||= {});
const watchIds = (G, id) => FlowWatch.members(G.flows, id);
function watchDelivery(sid, delta) {
  watchDeliveries.set(sid, Math.max(0, (watchDeliveries.get(sid) || 0) + delta));
  for (const G of store.groups) for (const c of G.cards.filter(c => c.type === 'outputs')) if (watchIds(G, artId(c)).includes(sid)) watchRun(artId(c)).changedAt = Date.now();
}
function watchStop(sid) {
  for (const G of store.groups) for (const c of G.cards.filter(c => c.type === 'outputs')) if (watchIds(G, artId(c)).includes(sid)) (watchRun(artId(c)).errors ||= {})[sid] = nameOf(sid) + ': stopped by you. Restart this step to continue.';
  save();
}
function watchStart(sid) {
  for (const G of store.groups) for (const c of G.cards.filter(c => c.type === 'outputs')) {
    const id = artId(c); if (!watchIds(G, id).includes(sid)) continue;
    const run = watchRun(id);
    if (!run.startedAt || run.completedAt || run.interrupted || run.errors?.[sid]) store.watchRuns[id] = { startedAt: Date.now(), changedAt: Date.now(), errors: {}, receipts: {} };
    else {
      // Starting a new turn invalidates this chat's earlier receipt. Other
      // connected chats may still hold receipts from the current flow.
      if (run.receipts?.[sid]) {
        delete run.receipts[sid];
        const receipts = Object.values(run.receipts);
        if (receipts.length) run.candidate = FlowWatch.combine(receipts); else delete run.candidate;
      }
      run.changedAt = Date.now(); delete run.interrupted; delete (run.errors ||= {})[sid];
    }
  }
  save();
}
function watchMessage(m) {
  if (m.from === 'user') watchStart(m.sessionId);
  if (m.from !== 'system' || !m.failure) return;
  for (const G of store.groups) for (const c of G.cards.filter(c => c.type === 'outputs')) {
    const id = artId(c); if (watchIds(G, id).includes(m.sessionId)) { const r = watchRun(id); (r.errors ||= {})[m.sessionId] = m.text; r.changedAt = Date.now(); }
  }
  save();
}
function watchCandidate(G, o) {
  let run = watchRun(o.to);
  if (run.completedAt) run = store.watchRuns[o.to] = { startedAt: Date.now(), errors: {} };
  run.startedAt ||= Date.now(); run.changedAt = Date.now();
  (run.receipts ||= {})[o.src] = { src: nameOf(o.src), sid: o.src, text: String(o.text), at: Date.now() };
  run.candidate = FlowWatch.combine(Object.values(run.receipts));
  delete run.completedAt; save();
}
function flowOrder(G, ids) { // upstream chats first: rank = longest arrow path from a source
  const fl = G.flows.filter(f => !f.off && ids.includes(f.from) && ids.includes(f.to)), d = Object.fromEntries(ids.map(k => [k, 0]));
  for (let i = 0; i < ids.length; i++) for (const f of fl) if (d[f.to] <= d[f.from] && d[f.from] < ids.length) d[f.to] = d[f.from] + 1;
  return [...ids].sort((a, b) => d[a] - d[b]);
}
function watchState(G, id) {
  const ids = watchIds(G, id), run = store.watchRuns[id];
  const chats = flowOrder(G, ids.filter(k => G.sessionIds.includes(k)));
  const waitingIds = chats.filter(k => tree.sessions.find(s => s.id === k)?.waitingQuestion || G.cards.some(c => c.type === 'input' && c.requests?.some(r => r.sid === k && r.status === 'pending')));
  const agents = chats.map(sid => {
    const failure = run?.errors?.[sid], waiting = waitingIds.includes(sid), busy = working.has(sid);
    const queued = !!(panes.get(sid)?.queue?.length || watchDeliveries.get(sid));
    const paused = !!(holdOn(G.projectId) || store.flow.paused?.[sid]);
    const state = busy ? 'working' : failure ? 'failed' : waiting ? 'waiting' : paused ? 'paused' : queued ? 'queued' : 'idle';
    const activity = busy ? liveStatus.get(sid) || 'Working' : failure || (waiting ? 'Waiting for your input' : paused ? 'Paused' : queued ? 'Queued for delivery' : 'Ready');
    return { id: sid, name: nameOf(sid), state, activity };
  });
  const evidence = {
    busy: chats.filter(k => working.has(k)).map(k => `${nameOf(k)}: ${liveStatus.get(k) || 'Working'}`),
    waiting: waitingIds.map(nameOf),
    failures: Object.keys(run?.errors || {}).filter(k => chats.includes(k)).map(k => `${nameOf(k)} needs attention`),
    paused: !!run?.interrupted || holdOn(G.projectId) || chats.some(k => store.flow.paused?.[k]),
    queued: chats.some(k => panes.get(k)?.queue?.length || watchDeliveries.get(k)) || (store.flow.queue || []).some(q => ids.includes(q.to) || ids.includes(q.src)) || Object.entries(store.flow.pend || {}).some(([key, value]) => ids.some(k => key.includes(k)) && value && Object.keys(value).length),
    settling: !!run?.changedAt && Date.now() - run.changedAt < 2500
  };
  const currentActivity = evidence.busy.length ? evidence.busy.join(', ') : evidence.waiting.length ? 'Waiting for your input: ' + evidence.waiting.join(', ') : evidence.failures.length ? 'Needs attention: ' + evidence.failures.join(', ') : evidence.queued ? 'Handing off queued work' : evidence.paused ? 'Flow paused' : evidence.settling ? 'Waiting for handoffs to settle' : 'No active work';
  return { chats, agents, run, ...FlowWatch.status({ run, ...evidence }), snapshot: FlowWatch.snapshot({ run, chats, agents, currentActivity, ...evidence }) };
}
function watchTick() {
  for (const G of store.groups) for (const c of G.cards.filter(c => c.type === 'outputs')) {
    const id = artId(c); if (!store.watchRuns[id] || store.watchRuns[id].completedAt) continue;
    const view = watchState(G, id), run = view.run;
    if (view.state === 'completed' && !run.completedAt) {
      run.completedAt = Date.now(); outAdd(id, run.candidate.src, run.candidate.text);
      store.outRows[id][0].flowFinal = true; store.outRows[id][0].summary = FlowWatch.summary(run.candidate.text); save();
      relayEmit('flow-finished', { gid: G.id, output: id, at: run.completedAt }); call('notify:flow', { sid: run.candidate.sid, text: FlowWatch.summary(run.candidate.text) }).catch(() => {});
    }
  }
  paintFlowWatch();
}
function openFlowWatch(G = mg, output) {
  if (!G) return;
  watchDialog?.close(); watchGroup = G;
  const choices = G.cards.filter(c => c.type === 'outputs');
  watchOutput = output || (choices[0] && artId(choices[0]));
  const d = watchDialog = el('dialog', 'flow-watch'); d.setAttribute('aria-label', 'Watch flow');
  const head = el('header', 'fw-head'), close = el('button', 'btn', 'Close'); close.type = 'button'; close.onclick = () => d.close();
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  head.append(el('h2', '', 'Watch flow'), close); d.append(head, el('div', 'fw-body')); document.body.append(d);
  d._watchUI = null;
  d.onclose = () => { if (watchDialog === d) watchDialog = null; d.remove(); }; paintFlowWatch(); d.showModal(); close.focus();
}
function makeWatchUI(dialog) {
  const body = dialog.querySelector('.fw-body'), identity = el('div', 'fw-canvas fw-agent-heading'), canvasName = el('span', 'fw-agent-name'), projectName = el('span', 'fw-agent-activity'); identity.append(canvasName, projectName);
  const label = el('label', '', 'Final output'), select = el('select'); label.append(select);
  const status = el('section', 'fw-status'); status.dataset.state = 'idle'; status.setAttribute('role', 'status');
  const statusTitle = el('b'), statusDetail = el('p'); status.append(statusTitle, statusDetail);
  const steps = el('div', 'fw-steps'), empty = el('p');
  const delivery = el('section', 'fw-delivery fw-result'), deliveryTitle = el('h3', '', 'Final result');
  const summary = el('section', 'fw-delivery-block'); summary.append(el('h4', '', 'Summary'), el('p', 'fw-summary'));
  const result = el('section', 'fw-delivery-block'), full = el('div', 'ofx'); result.append(el('h4', '', 'Full result'), full);
  const actions = el('div', 'fw-actions'), copy = el('button', 'btn', 'Copy full result'), vault = el('button', 'btn', 'Save to Vault');
  copy.type = vault.type = 'button';
  copy.onclick = () => navigator.clipboard.writeText(dialog._watchText || '').then(() => toastMsg('Copied'), () => toastMsg('Could not copy'));
  vault.onclick = e => saveOutToVault(e, watchGroup, { title: 'Finished flow result', text: dialog._watchText || '' });
  actions.append(copy, vault); delivery.append(deliveryTitle, summary, result, actions); body.replaceChildren(identity, label, status, steps, empty, delivery);
  select.dataset.fwKey = 'output'; select.onchange = () => { watchOutput = select.value; paintFlowWatch(); };
  return dialog._watchUI = { body, identity, canvasName, projectName, select, status, statusTitle, statusDetail, steps, empty, delivery, summary, summaryText: summary.querySelector('.fw-summary'), result, full, actions, stepNodes: new Map(), choicesKey: '', resultKey: '', snapshotKey: '', identityKey: '' };
}
function paintFlowWatch() {
  if (!watchDialog) return;
  const G = watchGroup, ui = watchDialog._watchUI || makeWatchUI(watchDialog);
  if (!store.groups.includes(G)) { ui.empty.textContent = 'This canvas is no longer available.'; ui.empty.hidden = false; ui.select.disabled = true; ui.status.hidden = ui.steps.hidden = ui.delivery.hidden = true; return; }
  const project = proj(G.projectId), identityKey = JSON.stringify([G.name || 'Canvas', project?.name || 'Project']);
  if (ui.identityKey !== identityKey) { ui.identityKey = identityKey; ui.canvasName.textContent = G.name || 'Canvas'; ui.projectName.textContent = project?.name || 'Project'; }
  const choices = G.cards.filter(c => c.type === 'outputs');
  if (!choices.some(c => artId(c) === watchOutput)) watchOutput = choices[0] ? artId(choices[0]) : null;
  const choicesKey = JSON.stringify(choices.map(c => [artId(c), c.name]));
  if (choicesKey !== ui.choicesKey) { ui.choicesKey = choicesKey; ui.select.replaceChildren(); for (const c of choices) { const opt = el('option', '', c.name || 'Outputs'); opt.value = artId(c); ui.select.append(opt); } }
  ui.select.disabled = !choices.length; if (ui.select.value !== (watchOutput || '')) ui.select.value = watchOutput || '';
  if (!choices.length) { ui.empty.textContent = 'Add an Outputs card and connect the final delivery chat to it. Then start the flow and watch its complete result here.'; ui.empty.hidden = false; ui.status.hidden = ui.steps.hidden = ui.delivery.hidden = true; return; }
  ui.empty.hidden = true;
  const view = watchState(G, watchOutput);
  const snapshotKey = JSON.stringify([watchOutput, choicesKey, view.snapshot]);
  if (ui.snapshotKey === snapshotKey) return;
  ui.snapshotKey = snapshotKey;
  ui.status.dataset.state = view.state; ui.statusTitle.textContent = view.label; ui.statusDetail.textContent = view.detail;
  const wanted = new Set(view.chats);
  for (const [sid, node] of ui.stepNodes) if (!wanted.has(sid)) { node.remove(); ui.stepNodes.delete(sid); }
  view.chats.forEach((sid, index) => {
    let node = ui.stepNodes.get(sid);
    if (!node) {
      node = el('button', 'fw-step fw-agent'); node.type = 'button'; node.dataset.fwKey = 'step:' + sid;
      node.append(el('div', 'fw-agent-heading'), el('div', 'fw-agent-activity'));
      node.querySelector('.fw-agent-heading').append(el('span', 'fw-agent-name'), el('span', 'fw-agent-state'));
      node.append(el('span', 'fw-open-chat btn sm ghost', 'Open chat'));
      node.onclick = () => { watchDialog.close(); openSession(sid); }; ui.stepNodes.set(sid, node);
    }
    const agent = view.snapshot.agents.find(item => item.id === sid) || { name: nameOf(sid), state: 'idle', activity: 'Ready' };
    node.dataset.state = agent.state;
    const stateLabel = agent.state === 'working' ? 'Working' : agent.state === 'idle' ? 'Ready' : agent.state[0].toUpperCase() + agent.state.slice(1);
    node.querySelector('.fw-agent-name').textContent = agent.name;
    node.querySelector('.fw-agent-state').textContent = stateLabel;
    { const act = node.querySelector('.fw-agent-activity'); act.textContent = agent.activity === stateLabel || agent.activity === 'Ready' || agent.activity === 'Working' ? '' : agent.activity; act.hidden = !act.textContent; }
    node.querySelector('.fw-agent-name').title = agent.name;
    node.setAttribute('aria-label', `${agent.name}. ${stateLabel}. ${agent.activity}. Open chat.`);
    if (node.parentNode !== ui.steps || ui.steps.children[index] !== node) ui.steps.append(node);
  });
  const complete = view.state === 'completed' && !!view.run?.completedAt && !!view.run?.candidate;
  ui.delivery.hidden = !complete; ui.empty.hidden = complete;
  if (!complete) ui.empty.textContent = 'The full result and summary appear here only after final delivery. Earlier outputs remain in the Outputs card history.';
  if (complete) {
    const text = String(view.run.candidate.text || ''), key = JSON.stringify([watchOutput, view.run.completedAt, view.run.candidate.at, text]);
    ui.summaryText.textContent = FlowWatch.summary(text);
    if (key !== ui.resultKey) { ui.resultKey = key; ui.full.replaceChildren(); md(ui.full, text); }
    watchDialog._watchText = text;
  }
}
const watchButton = icb('', 'branch', 'Watch flow', () => openFlowWatch()); watchButton.id = 'watch-flow'; watchButton.type = 'button'; watchButton.dataset.tip = 'Watch flow'; $('#rail').append(watchButton);
setInterval(watchTick, 1000);
