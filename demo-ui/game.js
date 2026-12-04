// Game mode: XP, levels, achievements from relay:* events. Cosmetic only. When off: no DOM, no storage writes.
(function (root) {
  const KEY = 'relay.game';
  const XP = { 'chat-created': 5, 'turn-done': 10, 'flow-added': 5, 'factory-built': 50, 'vault-saved': 5 };
  const ACH = [
    ['first-chat', 'First chat', (s) => s.n['chat-created'] >= 1],
    ['five-chats', 'Crowd', (s) => s.n['chat-created'] >= 5],
    ['first-run', 'First run', (s) => s.n['turn-done'] >= 1],
    ['ten-runs', 'Ten runs', (s) => s.n['turn-done'] >= 10],
    ['wired', 'Wired up', (s) => s.n['flow-added'] >= 1],
    ['factory', 'Factory built', (s) => s.n['factory-built'] >= 1],
    ['rememberer', 'Rememberer', (s) => s.n['vault-saved'] >= 3],
  ];
  const levelOf = (xp) => 1 + Math.floor(Math.sqrt(xp / 25)); // level n starts at 25*(n-1)^2 xp
  const floorXp = (lv) => 25 * (lv - 1) * (lv - 1);
  function load(st) { try { const s = JSON.parse(st.getItem(KEY)); if (s && typeof s.xp === 'number') return { xp: s.xp, n: s.n || {}, got: s.got || [] }; } catch {} return { xp: 0, n: {}, got: [] }; }
  // enabled(): live check of the `game` setting; storage is touched only while enabled.
  function create({ storage, enabled, onUnlock }) {
    let s = load(storage);
    function handle(type) {
      if (!enabled() || !(type in XP)) return;
      s.xp += XP[type]; s.n[type] = (s.n[type] || 0) + 1;
      const fresh = ACH.filter(([id, , f]) => !s.got.includes(id) && f({ n: new Proxy(s.n, { get: (o, k) => o[k] || 0 }) }));
      fresh.forEach(([id, name]) => { s.got.push(id); onUnlock && onUnlock(name); });
      storage.setItem(KEY, JSON.stringify(s));
    }
    const view = () => { const lv = levelOf(s.xp), a = floorXp(lv), b = floorXp(lv + 1); return { xp: s.xp, level: lv, pct: (s.xp - a) / (b - a), got: s.got.slice() }; };
    return { handle, view, reload: () => { s = load(storage); } };
  }
  if (typeof module !== 'undefined') module.exports = { create, levelOf, floorXp, ACH, XP, KEY };
  else root.RelayGame = { create, XP };
  // Browser wiring: nothing is added to the page or storage unless the game setting is on.
  if (typeof document !== 'undefined') addEventListener('DOMContentLoaded', () => {
    const X = window.RelayExt; if (!X) return;
    let bar, toastT;
    const g = create({ storage: localStorage, enabled: X.game.on, onUnlock: (n) => { const t = document.createElement('div'); t.className = 'game-toast'; t.setAttribute('role', 'status'); t.textContent = 'Unlocked: ' + n; document.body.append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3500); setTimeout(() => t.remove(), 3500); } });
    const draw = () => {
      if (!X.game.on()) { bar?.remove(); bar = null; return; }
      if (!bar) { bar = document.createElement('div'); bar.id = 'gamebar'; bar.innerHTML = '<span class="game-lv"></span><span class="game-xp"><i></i></span>'; (document.querySelector('#rail') || document.body).append(bar); }
      const v = g.view(); bar.className = 'lv-' + Math.min(v.level, 10); bar.querySelector('.game-lv').textContent = 'Lv ' + v.level; bar.querySelector('i').style.width = Math.round(v.pct * 100) + '%'; bar.title = v.xp + ' XP, ' + v.got.length + ' achievements';
    };
    for (const e of Object.keys(XP)) X.on(e, () => { g.handle(e); draw(); });
    X.on('game-toggled', () => { g.reload(); draw(); }); draw();
  });
})(typeof window !== 'undefined' ? window : globalThis);
