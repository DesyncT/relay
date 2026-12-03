// Vault: per-project, user-curated memory ("bubbles" of files, folders, images and notes) the agents are told about.
// Storage: <dir>/<projectId>/vault.json + <dir>/<projectId>/files/ (dropped files are copied; folders are kept as path references).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const IMG = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg']), MAX_FILE = 100e6, MAX_NOTES = 20000, DEFAULT = 'From chats';
let root = '', emit = () => {}; const dbs = new Map(); // projectId -> {bubbles}
const id = () => crypto.randomBytes(5).toString('hex');
const nm = (v, d = 'Untitled') => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60) || d;
const safe = (pid) => { if (!/^[\w-]{1,80}$/.test(String(pid))) throw new Error('Bad project'); return String(pid); };
const dirOf = (pid) => path.join(root, safe(pid));
function load(pid) {
  if (dbs.has(pid)) return dbs.get(pid);
  let db; try { const j = JSON.parse(fs.readFileSync(path.join(dirOf(pid), 'vault.json'), 'utf8')); db = { bubbles: Array.isArray(j.bubbles) ? j.bubbles : [] }; } catch { db = { bubbles: [] }; }
  dbs.set(pid, db); return db;
}
function save(pid) { const d = dirOf(pid), f = path.join(d, 'vault.json'), t = f + '.tmp'; fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(t, JSON.stringify(load(pid), null, 2)); fs.renameSync(t, f); emit('vault:changed', { projectId: pid }); }
const bub = (pid, bid) => { const b = load(pid).bubbles.find((x) => x.id === bid); if (!b) throw new Error('Bubble not found'); return b; };
const usedElsewhere = (pid, path_) => load(pid).bubbles.some((o) => o.items.some((x) => x.path === path_));
function addPath(pid, b, p, from) {
  p = path.resolve(String(p || '')); let st; try { st = fs.statSync(p); } catch { return false; }
  if (b.items.some((i) => i.src === p)) return false; // already remembered
  const item = { id: id(), name: path.basename(p).slice(0, 120) || p, addedAt: Date.now(), from: nm(from, 'You'), src: p };
  if (st.isDirectory()) Object.assign(item, { kind: 'folder', path: p });
  else if (st.isFile() && st.size <= MAX_FILE) {
    const ext = path.extname(p).slice(1).toLowerCase(), dest = path.join(dirOf(pid), 'files', `${Date.now()}-${id()}-${item.name.replace(/[^\w.-]+/g, '_').slice(-80)}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(p, dest);
    Object.assign(item, { kind: IMG.has(ext) ? 'image' : 'file', path: dest });
  } else return false;
  b.items.push(item); return true;
}
function remember(pid, files, from) { // called for chat attachments: this project's "From chats" bubble
  try {
    if (!pid) return; const d = load(safe(pid)); let b = d.bubbles.find((x) => x.name === DEFAULT);
    if (!b) d.bubbles.push((b = { id: id(), name: DEFAULT, notes: '', items: [] }));
    let n = 0; for (const f of files || []) if (f?.path && addPath(pid, b, f.path, from)) n++;
    if (n) save(pid);
  } catch (e) { console.error('vault.remember', e.message); }
}
function summary(pid, max = 2000) { // compact text for the agent prompt: names, notes and paths, never file contents
  const lines = [];
  if (!pid) return '';
  for (const b of load(safe(pid)).bubbles) {
    const it = b.items.map((i) => (i.kind === 'note' ? `note "${i.name}"` : i.path)).join(', '), n = b.notes ? ` Notes: ${b.notes.replace(/\s+/g, ' ').slice(0, 300)}` : '';
    if (n || it) lines.push(`- ${b.name}:${n}${it ? ` Items: ${it}` : ''}`);
  }
  if (!lines.length) return '';
  // vault.json is the authoritative index, updated by every save, including removals.
  const index = `- Vault index (all factory history archives and other saved items): ${path.join(dirOf(pid), 'vault.json')}`;
  const s = "Relay vault (user's saved memory; read files from these paths when relevant):\n" + index + '\n' + lines.join('\n');
  const budget = Math.max(0, max - 2);
  return (s.length > budget ? s.slice(0, Math.max(0, budget - 1)) + (budget ? '\u2026' : '') : s) + '\n\n'.slice(0, max);
}
function register(ipcMain, opts) {
  root = opts.dir; emit = opts.send || emit;
  const h = (ch, fn) => ipcMain.handle(ch, (_e, pid, ...a) => fn(safe(pid), ...a));
  h('vault:get', (pid) => load(pid));
  h('vault:archive', (pid, snapshot) => {
    if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.chats)) throw Error('Invalid archive');
    const chats = snapshot.chats.map(sid => {
      const session = opts.getSession(sid);
      if (!session || session.projectId !== pid) throw Error('Archive chat is outside this project');
      return session;
    });
    const db = load(pid);let b = db.bubbles.find(b => b.name === 'Factory history');
    if (!b) {b = {id:id(),name:'Factory history',notes:'Archived factory chats and outputs. Read the transcript files for context from earlier work.',items:[]};db.bubbles.unshift(b);}
    const dest = path.join(dirOf(pid),'files',`${Date.now()}-${id()}-factory-history.json`);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,JSON.stringify({archivedAt:new Date().toISOString(),chats,outputs:snapshot.outputs||[],conveyors:snapshot.conveyors||[]},null,2));
    b.items.push({id:id(),kind:'file',name:nm(snapshot.name,'Factory history')+'.json',path:dest,addedAt:Date.now(),from:'Relay'});
    save(pid);return {path:dest};
  });
  const item = (pid, iid) => { const i = load(pid).bubbles.flatMap(b => b.items).find(i => i.id === iid); if (!i) throw new Error('This item is no longer in the Vault.'); return i; };
  h('vault:read', (pid, iid) => { try { const i = item(pid, iid); return i.kind === 'note' ? { kind: 'text', text: i.text, name: i.name, ext: 'txt' } : require('./content-reader')(i.path); } catch (e) { return { error: e.code === 'ENOENT' ? 'This file is missing. It may have been moved or deleted.' : e.message }; } });
  h('vault:open', async (pid, iid) => { try { const i = item(pid, iid); if (!i.path) return false; fs.statSync(i.path); return (await require('electron').shell.openPath(i.path)) || true; } catch (e) { return { error: e.message }; } });
  h('vault:bubble:create', (pid, name) => { const b = { id: id(), name: nm(name, 'New bubble'), notes: '', items: [] }; load(pid).bubbles.push(b); save(pid); return b; });
  h('vault:bubble:rename', (pid, bid, name) => { bub(pid, bid).name = nm(name); save(pid); return true; });
  h('vault:bubble:delete', (pid, bid) => { // copied files go with the bubble unless another bubble still points at them
    const b = bub(pid, bid), db = load(pid); db.bubbles = db.bubbles.filter((x) => x !== b);
    for (const i of b.items) if (i.kind !== 'folder' && i.kind !== 'note' && !usedElsewhere(pid, i.path)) fs.rmSync(i.path, { force: true });
    save(pid); return true;
  });
  h('vault:notes:set', (pid, bid, text) => { bub(pid, bid).notes = String(text ?? '').slice(0, MAX_NOTES); save(pid); return true; });
  h('vault:add', (pid, bid, paths) => { const b = bub(pid, bid), list = Array.isArray(paths) ? paths.slice(0, 200) : []; let n = 0; for (const p of list) try { if (addPath(pid, b, p, 'You')) n++; } catch (e) { console.error('vault:add', e.message); } if (n) save(pid); return { added: n, skipped: list.length - n }; });
  h('vault:remove', (pid, bid, iid) => {
    const b = bub(pid, bid), i = b.items.find((x) => x.id === iid); if (!i) return false;
    b.items = b.items.filter((x) => x !== i);
    if (i.kind !== 'folder' && i.kind !== 'note' && !usedElsewhere(pid, i.path)) fs.rmSync(i.path, { force: true });
    save(pid); return true;
  });
  h('vault:note:add', (pid, bid, text, title) => { const b = bub(pid, bid), t = String(text ?? '').trim().slice(0, MAX_NOTES); if (!t) return false; b.items.push({ id: id(), kind: 'note', name: nm(title || t, 'Note'), path: '', text: t, addedAt: Date.now(), from: 'You' }); save(pid); return true; });
  h('vault:thumb', (pid, iid) => { // only images that live in this project's vault can be read
    const i = load(pid).bubbles.flatMap((b) => b.items).find((x) => x.id === iid && x.kind === 'image'); if (!i) return null;
    try { const img = require('electron').nativeImage.createFromPath(i.path); if (img.isEmpty()) return null; const { width, height } = img.getSize(); return img.resize(width >= height ? { width: Math.min(width, 240) } : { height: Math.min(height, 240) }).toDataURL(); } catch { return null; }
  });
}
module.exports = { register, remember, summary };
