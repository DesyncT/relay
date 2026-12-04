// Memory card: vault bubbles + selected chat's job. Pure helpers here; DOM mount via mount(host, deps) once RelayExt exists.
(function (root) {
  const bubbleRows = (v) => (v?.bubbles || []).map((b) => ({ id: b.id, name: b.name || 'Untitled', count: (b.items || []).length }));
  // Composer text for a dropped bubble: fills, never sends.
  const dropText = (b) => `[vault: ${b.name}] `;
  // deps: { el, getVault():Promise, openVault(), getJob():string, editJob(), fill(chatId,text), on(evt,fn) }
  function mount(host, d) {
    const jobBox = d.el('div', 'mem-job'), list = d.el('div', 'mem-list');
    host.append(jobBox, list);
    async function draw() {
      jobBox.textContent = ''; const job = d.getJob();
      const b = d.el('button', 'mem-edit', 'Edit'); b.onclick = d.editJob;
      jobBox.append(d.el('p', 'mem-jobtext', job || 'No job set for this chat'), b);
      list.textContent = '';
      const rows = bubbleRows(await d.getVault());
      if (!rows.length) list.append(d.el('p', 'mem-empty', 'Vault is empty'));
      for (const r of rows) {
        const x = d.el('button', 'mem-bubble', `${r.name} (${r.count})`); x.draggable = true;
        x.onclick = d.openVault; x.ondragstart = (e) => e.dataTransfer.setData('text/relay-vault', JSON.stringify(r));
        list.append(x);
      }
    }
    d.on('vault:changed', draw); draw();
    return draw;
  }
  const api = { bubbleRows, dropText, mount };
  if (typeof document !== 'undefined') addEventListener('DOMContentLoaded', () => {
    const X = window.RelayExt; if (!X) return;
    const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
    X.panel('memory', 'Memory', 320, 380, (c, body) => {
      const d = { el, openVault: () => X.openVault(X.projectId()), editJob: () => (X.editJob ? X.editJob(X.selectedChat()) : X.toast('Right-click a chat and choose Job title and instructions')),
        getVault: () => X.call('vault:get', X.projectId()).catch(() => null),
        getJob: () => memJob, on: (n, f) => X.on(n.replace(':', '-'), f) };
      let memJob = ''; const draw = mount(body, d);
      const sync = async () => { const sid = X.selectedChat(); const i = sid && await X.call('chat:info', sid).catch(() => null); memJob = i ? [i.title, i.bio].filter(Boolean).join(' - ') : ''; draw(); };
      X.on('chat-created', sync); document.addEventListener('pointerup', () => setTimeout(sync, 0)); sync();
    });
    X.palette.push(() => [{ label: 'Memory card', kind: 'Canvas · Create', run: () => X.addPanel('memory', 80, 80) }]);
    document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('text/relay-vault')) e.preventDefault(); });
    document.addEventListener('drop', (e) => {
      const raw = e.dataTransfer?.getData('text/relay-vault'), ta = e.target.closest?.('.pane')?.querySelector('textarea'); if (!raw || !ta) return;
      e.preventDefault(); ta.value += dropText(JSON.parse(raw)); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus();
    });
  });
  if (typeof module !== 'undefined') module.exports = api; else root.RelayMemory = api;
})(typeof window !== 'undefined' ? window : globalThis);
