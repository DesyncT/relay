// Discord status: settings section, live numbers for the main process, and pure helpers (shared with check-discord-settings.js).
// Nothing is sent anywhere unless the "Show Discord status" switch is on. A chat title is never sent: snapshot() builds a fresh object
// from a fixed set of keys. Main-process channels used: settings:get/save, discord:state, github:url, github:open.
window.RelayDiscord = (() => {
  const SWITCHES = [ // [setting key, title, help]
    ['discordOn', 'Show Discord status', 'Show what you are doing in Relay on your Discord profile. On by default; turn it off to stop sharing your activity.'],
    ['discordHideProject', 'Hide project names', 'Replace the project name on your status with a generic label.'],
    ['discordTokens', 'Show tokens', 'Include how many tokens the active chat has used.'],
    ['discordAgents', 'Show agents working', 'Include how many agents are working out of all your chats.'],
    ['discordElapsed', 'Show elapsed time', 'Include how long this session has been running.'],
    ['discordActivity', 'Show what the active chat is doing', 'Include one word for the active chat: Working or Idle. Never the chat title.'],
  ];
  const FIELDS = [
    ['discordAppId', 'Discord Application ID', 'Built into Relay. In Discord, turn on Settings, Activity Privacy, Share my activity.'],
    ['githubUrl', 'GitHub repository URL', 'The official Relay repository, used by the GitHub button and your Discord status. Built into Relay.'],
  ];
  const validAppId = (s) => /^\d{17,20}$/.test(String(s ?? '').trim());
  const validGithub = (s) => { s = String(s ?? '').trim(); return s === '' || /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(s); };
  const num = (n) => (Number.isFinite(+n) && +n >= 0 ? Math.floor(+n) : 0);
  // The only shape that ever leaves the page. status is one fixed word; project is blanked when names are hidden.
  const snapshot = (raw = {}, cfg = {}) => ({
    project: cfg.discordHideProject ? null : String(raw.project || '').slice(0, 64) || null,
    tokens: num(raw.tokens), working: num(raw.working), total: num(raw.total), status: raw.status === 'Working' ? 'Working' : 'Idle',
  });

  function mount(box, { call, el, stHead }) {
    box.append(stHead('Discord', 'Show a status on your Discord profile while you use Relay. On by default; you can turn it off.'));
    const form = el('div', 'stform'), group = el('section', 'stgroup'), msg = el('p', 'ststatus'); msg.setAttribute('role', 'status'); group.append(el('h3', 'stgh', 'Status'));
    let cfg = {};
    const save = async (patch) => { // only the keys that changed
      try { await call('settings:save', patch); Object.assign(cfg, patch); msg.textContent = 'Saved'; msg.className = 'ststatus stok'; window.RelayDiscord.notify?.(); return true; }
      catch (e) { msg.textContent = 'Could not save: ' + (e?.message || e); msg.className = 'ststatus err'; return false; }
    };
    for (const [k, title, help] of SWITCHES) {
      const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), sw = el('button', 'stswitch'), id = 'dc-' + k, label = el('label', '', title), desc = el('p', 'sthelp', help);
      sw.id = id; sw.type = 'button'; sw.setAttribute('role', 'switch'); label.htmlFor = id; desc.id = id + '-help'; sw.setAttribute('aria-describedby', desc.id); sw.dataset.key = k;
      const paint = () => sw.setAttribute('aria-checked', String(!!cfg[k]));
      sw.onclick = async () => { const v = !cfg[k]; if (await save({ [k]: v })) paint(); }; sw._paint = paint;
      info.append(label, desc); row.append(info, sw); group.append(row);
    }
    form.append(group);
    const fg = el('section', 'stgroup'); fg.append(el('h3', 'stgh', 'Connection'));
    for (const [k, title, help] of FIELDS) {
      const row = el('div', 'stsetting'), info = el('div', 'stsetting-info stname'), inp = el('input'), desc = el('p', 'sthelp', help);
      inp.id = 'dc-' + k; inp.type = 'text'; inp.readOnly = true; inp.setAttribute('aria-describedby', inp.id + '-help'); desc.id = inp.id + '-help';
      const label = el('label', '', title); label.htmlFor = inp.id; info.append(label, desc);
      row.append(info, inp); fg.append(row);
    }
    form.append(fg); box.append(form, msg);
    return call('settings:get').then((s) => { cfg = { ...(s || {}) }; for (const sw of form.querySelectorAll('.stswitch')) sw._paint(); for (const i of form.querySelectorAll('input')) { i.value = cfg[i.id.slice(3)] || ''; } }).catch(() => {});
  }

  // Live numbers: sent when the working agents change and every 15 seconds, only while the switch is on.
  let deps = null, timer = 0, last = '';
  async function publish(force) {
    if (!deps) return;
    try {
      const cfg = (await deps.call('settings:get')) || {}; if (!cfg.discordOn) { last = ''; return; }
      const snap = snapshot(await deps.info(), cfg), key = JSON.stringify(snap); if (!force && key === last) return; last = key;
      await deps.call('discord:state', snap);
    } catch {} // main-process handler missing or Discord closed: never bother the user
  }
  function start(d) { deps = d; clearInterval(timer); timer = setInterval(() => publish(true), 15000); publish(true); }
  const notify = () => publish(false);
  return { SWITCHES, FIELDS, validAppId, validGithub, snapshot, mount, start, notify, publish };
})();
