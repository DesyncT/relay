// Visual options (chat density, arrow colour/line, canvas background). Stored on this device only.
// "Default" stores nothing and sets nothing, so the app looks exactly as before. Hooks: RelayVisual.apply(), RelayVisual.mountControls(box).
window.RelayVisual = (() => {
  const KEY = 'relay.visual', root = document.documentElement;
  const OPTS = { // id: [label, help, [[value, label], ...]]; the first value is the default
    palette: ['Theme style', 'Full colour set for surfaces, text and accent. The Accent above still overrides it.', [['', 'Claude'], ['graphite', 'Graphite'], ['midnight', 'Midnight'], ['forest', 'Forest'], ['mono', 'Mono']]],
    density: ['Chat density', 'How much space chat messages take.', [['comfortable', 'Comfortable'], ['compact', 'Compact']]],
    arrow: ['Arrow colour', 'Colour of the arrows between chats.', [['', 'Default'], ['accent', 'Accent'], ['ok', 'Green'], ['text-2', 'Light']]],
    line: ['Arrow line', 'Solid or dashed.', [['solid', 'Solid'], ['dashed', 'Dashed']]],
    width: ['Arrow thickness', 'Line weight of arrows.', [['normal', 'Normal'], ['thin', 'Thin'], ['thick', 'Thick']]],
    bg: ['Canvas background', 'Pattern behind the chats.', [['plain', 'Plain'], ['dots', 'Dots'], ['grid', 'Grid']]],
  };
  const def = (id) => OPTS[id][2][0][0];
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return Object.fromEntries(Object.keys(OPTS).map((k) => [k, OPTS[k][2].some(([v]) => v === p[k]) ? p[k] : def(k)])); } catch { return Object.fromEntries(Object.keys(OPTS).map((k) => [k, def(k)])); } };
  const write = (p) => { const keep = Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== def(k))); try { Object.keys(keep).length ? localStorage.setItem(KEY, JSON.stringify(keep)) : localStorage.removeItem(KEY); } catch {} };
  function apply() {
    const p = read(), set = (name, on, v = '') => on ? root.setAttribute(name, v) : root.removeAttribute(name);
    set('data-vp-density', p.density !== 'comfortable', p.density);
    set('data-vp-arrow', !!p.arrow, p.arrow); if (p.arrow) root.style.setProperty('--vp-arrow', `var(--${p.arrow})`); else root.style.removeProperty('--vp-arrow');
    set('data-vp-line', p.line !== 'solid', p.line);
    set('data-vp-width', p.width !== 'normal', p.width);
    set('data-vp-bg', p.bg !== 'plain', p.bg);
    set('data-palette', !!p.palette, p.palette);
    return p;
  }
  function mountControls(box, stRow) {
    const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const form = mk('section', 'stgroup'); form.append(mk('h3', 'stgh', 'Canvas and chat')); box.append(form);
    for (const id of Object.keys(OPTS)) {
      const [label, help, choices] = OPTS[id], grp = mk('div', id === 'arrow' ? 'stsw' : 'seg2 stseg'), reset = mk('button', 'streset', 'Reset');
      grp.setAttribute('role', 'group'); grp.dataset.vp = id; reset.type = 'button'; reset.setAttribute('aria-label', 'Reset ' + label.toLowerCase());
      const sync = () => { const cur = read()[id]; for (const b of grp.children) { const on = b.dataset.value === cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } reset.disabled = cur === def(id); };
      for (const [v, t] of choices) {
        const sw = id === 'arrow', b = mk('button', sw ? 'swatch' : '', sw ? '' : t); b.type = 'button'; b.dataset.value = v; b.title = t; b.setAttribute('aria-label', t);
        if (sw) { if (v) b.style.background = 'var(--' + v + ')'; else b.classList.add('def'); }
        b.onclick = () => { write({ ...read(), [id]: v }); apply(); for (const s of form.querySelectorAll('[data-vp]')) s.sync(); }; grp.append(b);
      }
      grp.sync = sync; reset.onclick = () => { write({ ...read(), [id]: def(id) }); apply(); for (const s of form.querySelectorAll('[data-vp]')) s.sync(); };
      sync(); const row = stRow(label, help, grp); row.append(reset); form.append(row);
    }
  }
  return { apply, mountControls, prefs: read, OPTS };
})();
