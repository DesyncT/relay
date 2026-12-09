// Settings > Sounds: one master mute and a switch per sound, each with a Test button. Saved as settings.sounds; a missing key means on.
// Pure helper (merge) is Node-testable; secSounds(box, {call, el, stHead}) mounts the section (app.js / settings wiring owns the nav entry).
(function (root) {
  const ROWS = [ // [key, title, help]
    ['step', 'Step finished', 'A short, soft sound when a single chat or subagent finishes a step.'],
    ['flow', 'Flow finished', 'A fuller sound, played once, when every chat in a flow has finished.'],
    ['question', 'Needs your input', 'The sound when an agent asks you a question.'],
    ['failure', 'Failure', 'The sound when a turn fails.'],
  ];
  const merge = (cur, patch) => ({ ...(cur || {}), ...patch });
  function secSounds(box, { call, el, stHead }) {
    box.append(stHead('Sounds', 'Choose which sounds Relay plays. The master switch mutes all of them.'));
    const group = el('section', 'stgroup'), msg = el('p', 'ststatus'); msg.setAttribute('role', 'status'); let cur = {};
    const sw = (k, title, help, test) => {
      const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), b = el('button', 'stswitch'), id = 'snd-' + k, label = el('label', '', title), desc = el('p', 'sthelp', help);
      b.id = id; b.type = 'button'; b.setAttribute('role', 'switch'); b.dataset.key = k; label.htmlFor = id; desc.id = id + '-help'; b.setAttribute('aria-describedby', desc.id);
      const paint = () => b.setAttribute('aria-checked', String(cur[k] !== false)); b._paint = paint;
      b.onclick = async () => { const next = merge(cur, { [k]: cur[k] === false }); try { await call('settings:save', { sounds: next }); cur = next; msg.textContent = 'Saved'; msg.className = 'ststatus stok'; } catch (e) { msg.textContent = 'Could not save: ' + (e?.message || e); msg.className = 'ststatus err'; } for (const x of group.querySelectorAll('.stswitch')) x._paint(); };
      info.append(label, desc); row.append(info); if (test) { const t = el('button', 'sttest', 'Test'); t.type = 'button'; t.setAttribute('aria-label', 'Test the ' + title + ' sound'); t.onclick = () => call('notify:test', test).catch(() => {}); row.append(t); }
      row.append(b); group.append(row); return b;
    };
    sw('master', 'Play sounds', 'Off mutes every Relay sound, whatever the switches below say.', null);
    for (const [k, t, h] of ROWS) sw(k, t, h, k);
    box.append(group, msg);
    Promise.resolve(call('settings:get')).then((s) => { cur = { ...(s?.sounds || {}) }; for (const x of group.querySelectorAll('.stswitch')) x._paint(); }).catch(() => {});
  }
  const api = { ROWS, merge, secSounds };
  if (typeof module !== 'undefined') module.exports = api; else { root.RelaySounds = api; root.secSounds = secSounds; }
})(typeof window !== 'undefined' ? window : globalThis);
