// Settings finder: searches setting names, help text and synonyms (not rule bodies or agent instructions).
// window.RelaySettingsSearch.mount({root, nav, show}); show(sectionId) -> Promise<sectionElement|null>. Never saves anything.
(function (g) {
  // sec: section id; sel: control to focus (falls back to the section heading when absent, e.g. needs an item selected first)
  const INDEX = [
    { sec: 'connections', name: 'Provider connections', help: 'Sign in, sign out, install CLI and enable providers', syn: 'claude codex account subscription login logout connect authentication', sel: '#connections-refresh' },
    { sec: 'general', name: 'Default agent', help: 'Agent new chats start with', syn: 'lead claude codex antigravity provider', sel: '#set-lead' },
    { sec: 'general', name: 'Mode for new chats', help: 'How much freedom agents get', syn: 'mode permissions auto overnight super edits access', sel: '#set-defaultMode' },
    { sec: 'general', name: 'Max turns', help: 'Turn limit per run', syn: 'turns limit steps iterations', sel: '#set-maxTurns' },
    { sec: 'general', name: 'Effort for new chats', help: 'Default thinking effort', syn: 'effort reasoning thinking default new chat', sel: '#set-defaultEffort' },
    { sec: 'general', name: 'Claude Code command', help: 'Program and arguments for Claude Code', syn: 'claude cli path command args arguments binary', sel: '#set-claudeCmd' },
    { sec: 'general', name: 'Codex command', help: 'Program and arguments for Codex', syn: 'codex cli path command args arguments binary', sel: '#set-codexCmd' },
    { sec: 'general', name: 'Antigravity command', help: 'Program and arguments for Antigravity', syn: 'antigravity gemini cli path command args arguments binary', sel: '#set-antigravityCmd' },
    { sec: 'canvas', name: 'Snap to grid', help: 'Snap items to the canvas dots while dragging', syn: 'snap grid align canvas drag', sel: '#pref-snap' },
    { sec: 'canvas', name: 'Mouse wheel zooms', help: 'Wheel zooms the canvas instead of panning', syn: 'wheel zoom scroll mouse canvas', sel: '#pref-wheelZoom' },
    { sec: 'canvas', name: 'Notify when a chat finishes', help: 'Finished notice', syn: 'notification toast finished done alert', sel: '#pref-doneToast' },
    { sec: 'canvas', name: 'Confirm before removing a chat', help: 'Ask before taking a chat off the canvas', syn: 'confirm remove close delete canvas', sel: '#pref-confirmRemove' },
    { sec: 'rules', name: 'Shared chat rules', help: 'Markdown rules read by every agent', syn: 'rules instructions shared markdown', sel: '#rule-shared' },
    { sec: 'rules', name: 'Forced skills and plugins', help: 'One name per line', syn: 'rules forced skills plugins', sel: '#rule-forced' },
    { sec: 'rules', name: 'Claude Code rules', help: 'Rules for Claude Code only', syn: 'rules claude', sel: '#rule-claude' },
    { sec: 'rules', name: 'Codex rules', help: 'Rules for Codex only', syn: 'rules codex', sel: '#rule-codex' },
    { sec: 'agents', name: 'Agents', help: 'Subagent definitions stored as markdown files', syn: 'agent definitions new agent', sel: '#agentnew' },
    { sec: 'subagents', name: 'Subagent agent', help: 'Which agent spawned chats use', syn: 'spawn lead default agent', sel: '#spawn-lead' },
    { sec: 'subagents', name: 'Subagent model', help: 'Model spawned chats use', syn: 'spawn model', sel: '#spawn-model' },
    { sec: 'subagents', name: 'Subagent effort', help: 'Reasoning effort for spawned chats', syn: 'effort reasoning thinking spawn', sel: '#spawn-effort' },
    { sec: 'skills', name: 'Skills', help: 'Filter installed skills', syn: 'skill plugins filter search', sel: '#skillsearch' },
    { sec: 'appearance', name: 'Theme', help: 'Dark, light or system', syn: 'dark light system color mode appearance', sel: '[data-theme]' },
    { sec: 'appearance', name: 'Accent color', help: 'Highlight color', syn: 'accent colour swatch appearance', sel: '[data-accent]' },
  ];
  const SECN = { general: 'General', connections: 'Connections', canvas: 'Canvas & chats', rules: 'Rules', agents: 'Agents', subagents: 'Subagents', skills: 'Skills', appearance: 'Appearance' };
  const find = (q) => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
    return INDEX.map((e) => { const n = e.name.toLowerCase(), h = (n + ' ' + e.help + ' ' + e.syn + ' ' + SECN[e.sec]).toLowerCase(); return w.every((x) => h.includes(x)) ? [w.some((x) => n.startsWith(x) || n.includes(' ' + x)) ? 0 : n.includes(w[0]) ? 1 : 2, e] : null; })
      .filter(Boolean).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  };
  function mount({ root, nav, show }) {
    if (!nav || !nav.parentNode || nav.parentNode.querySelector('.stfinder')) return;
    const box = document.createElement('div'), inp = document.createElement('input'), clear = document.createElement('button'), list = document.createElement('div'), live = document.createElement('div');
    box.className = 'stfinder'; inp.type = 'search'; inp.placeholder = 'Search settings'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.id = 'stfinder-input';
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-label', 'Search settings'); inp.setAttribute('aria-controls', 'stfinder-list'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-autocomplete', 'list');
    clear.type = 'button'; clear.textContent = 'Clear'; clear.className = 'stfinder-clear'; clear.hidden = true; clear.setAttribute('aria-label', 'Clear search');
    list.id = 'stfinder-list'; list.className = 'stfinder-results'; list.setAttribute('role', 'listbox'); list.hidden = true;
    live.className = 'stfinder-status'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
    box.append(inp, clear, list, live); nav.parentNode.insertBefore(box, nav);
    let hits = [], sel = 0, tok = 0;
    const paint = () => {
      list.replaceChildren(); const q = inp.value.trim(); clear.hidden = !inp.value; list.hidden = !q; inp.setAttribute('aria-expanded', String(!!q));
      if (!q) { live.textContent = ''; inp.removeAttribute('aria-activedescendant'); return; }
      if (!hits.length) { const n = document.createElement('div'); n.className = 'stfinder-none stnone'; n.textContent = 'No settings match “' + q + '”'; list.append(n); live.textContent = 'No results'; return; }
      hits.forEach((e, i) => {
        const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.tabIndex = -1; b.id = 'stfr' + i; b.className = 'stfinder-result' + (i === sel ? ' on' : ''); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === sel));
        s.textContent = SECN[e.sec]; b.append(Object.assign(document.createElement('b'), { textContent: e.name }), s);
        b.onmousedown = (ev) => ev.preventDefault(); b.onclick = () => go(i); list.append(b);
      });
      inp.setAttribute('aria-activedescendant', 'stfr' + sel); live.textContent = hits.length + (hits.length === 1 ? ' result' : ' results');
    };
    const reset = () => { inp.value = ''; hits = []; sel = 0; paint(); };
    async function go(i) {
      const e = hits[i]; if (!e) return; const t = ++tok, el = await show(e.sec);
      if (t !== tok || !el || !el.isConnected) return; // a newer search/section change won: never focus a stale panel
      const c = el.querySelector(e.sel) || el.querySelector('h2'); if (!c) return; if (!c.matches('input,select,textarea,button')) c.tabIndex = -1; c.focus(); c.scrollIntoView?.({ block: 'nearest' });
    }
    inp.oninput = () => { tok++; hits = find(inp.value); sel = 0; paint(); };
    inp.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!hits.length) return; e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); } else if (e.key === 'Escape' && inp.value) { e.preventDefault(); e.stopPropagation(); tok++; reset(); }
    };
    nav.addEventListener('click', () => { tok++; }, true); // a manual section change cancels any pending result focus
    clear.onclick = () => { tok++; reset(); inp.focus(); };
  }
  g.RelaySettingsSearch = { mount, find, INDEX };
  if (typeof module !== 'undefined') module.exports = g.RelaySettingsSearch;
})(typeof window !== 'undefined' ? window : globalThis);
