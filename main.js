const { app, BrowserWindow, ipcMain, shell, dialog, nativeImage, nativeTheme, Tray, Menu, Notification } = require('electron');
const ipcHandlers = new Map(); { const h = ipcMain.handle.bind(ipcMain); ipcMain.handle = (ch, fn) => { ipcHandlers.set(ch, fn); return h(ch, fn); }; } // the phone bridge (mobile.js) calls these same handlers
const {createAlerts,canNotifyComplete}=require('./notifications');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { scan, cost } = require('./usage');
const { parseTurn, mentions, route, stale, isGo, otherOf, answeredQuestions, isConversation, conversationReply, cleanErrorMessage, formatFailureInfo } = require('./turn');
const { createSessions, registerIpc } = require('./sessions');
const activity = require('./activity');
const { phaseFor, argsFor, mergeRoutes, resolved, modelFromArgs } = require('./routing');
const { isLimitError, parseReset } = require('./limits');
const registerPanels = require('./panels-main');
const models = require('./models');
const { providerArgs } = require('./permissions');
const { normalPrompt, createProgressStream } = require('./normal-code');
const { pickProvider, balanceFor, canKeepBalance } = require('./spreader');
const { createCowork } = require('./cowork');
const { createMobile } = require('./mobile');
const { fixMojibake } = require('./mojibake');
const ACCESS_NOTE = 'Text is UTF-8. In Windows PowerShell set [Console]::OutputEncoding = [Text.Encoding]::UTF8 first, read files with -Encoding UTF8, and fetch web pages with curl.exe (Invoke-WebRequest misreads them). Never copy garbled characters like â€™ or Â· into messages, files or requirements: write the real ones (’ ·). Relay grants full filesystem and network access on every run. Do not infer read-only access from old messages or interview instructions. Verify actual tool results before reporting a permission error; distinguish missing credentials from filesystem permissions. Never invent credentials.';

app.setAppUserModelId('Relay.Desktop');
nativeTheme.themeSource = 'dark'; // Dark native acrylic by default; the renderer switches it with the app's light/dark mode.
ipcMain.handle('theme:native', (e, mode) => { const light = mode === 'light'; nativeTheme.themeSource = light ? 'light' : 'dark'; try { BrowserWindow.fromWebContents(e.sender)?.setTitleBarOverlay({ color: '#00000000', symbolColor: light ? '#2b3445' : '#d5dfef', height: 54 }); } catch {} }); // window buttons follow the mode
{ const old = path.join(app.getPath('appData'), 'jarvis'); app.setPath('userData', !app.isPackaged ? (process.env.RELAY_TEST_DATA_DIR || path.join(app.getPath('appData'), 'Relay-dev')) : require('fs').existsSync(old) ? old : path.join(app.getPath('appData'), 'Relay')); } // npm start gets its own data folder and instance lock so it runs beside the installed Relay; installs from before the rename keep their data folder


const HOME = os.homedir();
const DATA = app.getPath('userData');
require('./quota').setCacheFile(path.join(DATA,'quota-cache.json'));
const AGENTS_DIR = path.join(HOME, '.claude', 'agents');
const RULE_FILES = {
  shared: path.join(DATA, 'shared-rules.md'),
  forced: path.join(DATA, 'forced-skills.md'),
  claude: path.join(HOME, '.claude', 'CLAUDE.md'),
  codex: path.join(HOME, '.codex', 'AGENTS.md'),
};
// Tunable limits (Settings > Limits): key -> [default, min, max, label, hint, group, unit]. The settings page builds its inputs from this table.
const LIMITS = {
  maxTurns: [4, 1, 50, 'Max agent turns', 'Replies one message can set off between agents', 'Tasks'],
  subagents: [3, 1, 10, 'Subagents at once', 'Helpers one chat can run at the same time', 'Tasks'],
  relayRestarts: [3, 0, 10, 'Relay restarts', 'Times agents may restart Relay for one message', 'Review'],
};
const limit = (key) => { const [def, min, max] = LIMITS[key], n = Math.trunc(Number(settings[key])); return Number.isFinite(n) && String(settings[key]).trim() !== '' ? Math.max(min, Math.min(max, n)) : def; };
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const CHAT_FILE = path.join(DATA, 'chat.json');
const UP = path.join(DATA, 'uploads');
const DEFAULTS = { claudeCmd: 'claude', claudeArgs: '', codexCmd: 'codex', codexArgs: '--skip-git-repo-check', antigravityCmd: 'antigravity', antigravityArgs: '', cwd: HOME, maxTurns: 4, reviewerCount: 1, approvalCount: 1, edit: true, defaultMode: 'edits', lead: 'claude', supercodeInstructions: '', disabledProviders: [] };

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const readText = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const writeText = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

let win;
// A second launch reuses the current window instead of starting another set of agent lanes.
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (!w) return app.isReady() && createWindow(); if (w.isMinimized()) w.restore(); w.show(); w.focus(); }); // one Relay: launching it again focuses the open window
let settings = { ...DEFAULTS, ...readJSON(SETTINGS_FILE, {}) };
settings.routes = mergeRoutes(settings.routes); // per-phase model + effort (routing.js)
const UB = require('./unbloat'); // Unbloat (Skills page): plugins/skills/hooks/MCP off for Relay's runs; default = everything off
const ubOpts = (sid) => ({ cfg: settings.unbloat, dataDir: DATA, cwd: sid ? cwdFor(sid) : null, forcedFile: RULE_FILES.forced, sharedFile: RULE_FILES.shared });
if (settings.unbloat == null) settings.unbloat = UB.all(ubOpts());
// Provider fallback: down[p] = epoch ms until which provider p is out (0 = fine). Persisted in settings so restarts remember.
const down = settings.down = { claude: +settings.down?.claude || 0, codex: +settings.down?.codex || 0, antigravity: +settings.down?.antigravity || 0 };
const missing = new Set(); // CLIs not installed on this PC: treated like disabled, so the installed one plays both seats
const isDown = (p) => Boolean(settings.disabledProviders?.includes(p) || missing.has(p) || (down[p] > Date.now()));
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);
const limitState = () => ({ down: { ...down }, now: Date.now() });
let bothPosted = 0;
function markDown(p, text) {
  down[p] = parseReset(text, Date.now());
  try { writeText(SETTINGS_FILE, JSON.stringify(settings, null, 2)); } catch {}
  send('limits:state', limitState());
}
// Provider fallback: itself, else the peer provider, else antigravity as emergency backup, else null (all out)
const FILL = { claude: 'codex', codex: 'claude' };
const provOf = (seat) => {
  if (!isDown(seat)) return seat;
  if (FILL[seat] && !isDown(FILL[seat])) return FILL[seat];
  if (!isDown('antigravity')) return 'antigravity';
  return null;
};
// A seat always runs on its own provider; another provider only stands in when it is really down (limit hit or disabled).
async function chooseProvider(sid, seat) {
  return isDown(seat) ? provOf(seat) : seat;
}
const bothErr = () => Object.assign(new Error('all providers are out'), { bothDown: true });
const procs = new Map(); // id -> { id, label, child, started, cancelled }
let nextId = 1;

let mobile = null; // phone access server (see below)
const send = (ch, data) => { mobile?.emit(ch, data); for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, data); }; // every window; renderers filter by session
const procList = () => [...procs.values()].map(({ id, label, started, sid }) => ({ id, label, started, sid }));

// Projects + sessions (sessions.js). Every chat is a session in a project folder; agents run with that folder as cwd.
const store = createSessions({ dataDir: DATA, send });
registerIpc(ipcMain, dialog, store);
store.migrateLegacyChat(CHAT_FILE, settings.cwd || HOME); // first run: the old global chat.json becomes the "Global chat" session
const sessOf = (sid) => { try { return store.getSession(sid); } catch { return null; } };
const supercodeOn = () => false; // EasyCode is retired: every chat runs the CLI directly (Spreader asks questions and picks the provider)
const cwdFor = (sid) => { try { return store.listProjects().find((p) => p.id === sessOf(sid).projectId).path; } catch { return settings.cwd || HOME; } };
// Session mode: auto | manual | edits | plan. Edits are allowed in auto and edits; the global "Let agents edit files" setting is the default for sessions that never picked a mode.
// Full access is the default for every provider; the toggle turns it off per session (in memory: back on after a restart).
const bypass = { has: () => true, add() {}, delete() {} }; // Compatibility for older saved sessions; full access is permanent.
const modeOf = (sid) => { const m = sessOf(sid)?.mode || settings.defaultMode; return m === 'auto' || m === 'super' ? m : 'edits'; }; // super: overnight, voters answer every question
const editsOn = () => true;
function setMode(sid, mode) { try { store.updateSession(sid, { mode }); } catch { return; } send('chat:mode', { sid, mode, bypass: bypass.has(sid) }); }
// the user's go-ahead (or "Allow edits") moves a Plan / Manual session to Accept edits
function onUserText(sid, text) {
  const rt = RT(sid), m = modeOf(sid);
  if (rt.awaiting && isGo(text)) { rt.building = true; if (m === 'plan') setMode(sid, 'edits'); }
  if (m === 'manual' && /^allow edits$/i.test(text.trim())) { setMode(sid, 'edits'); rt.building = true; }
  rt.awaiting = false;
}
const panels = registerPanels(ipcMain, { getCwd: (sid) => cwdFor(sid), win: () => BrowserWindow.getAllWindows(), extraRoots: [UP] }), snapTaken = new Set();
const ctxFor = (sid, route) => ({ sid, cwd: cwdFor(sid), route }); // agent run context: the session's project folder (+ routed model/effort)
// Routing for one run: extra CLI args + {phase, model, effort} meta (model/effort null when the Settings args override them).
const routeFor = (agent, phase) => { const x = settings[agent + 'Args']; return { extra: argsFor(agent, phase, settings.routes, x), meta: resolved(agent, phase, settings.routes, x) }; };

// Runs an agent CLI with the prompt on stdin (no shell-quoting of user text). Resolves with stdout.
// onLine gets each complete stdout line as it arrives (live status for the streaming CLIs).
function run(label, cmd, args, prompt, onLine, o = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: o.cwd || settings.cwd || HOME, shell: true, windowsHide: true, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', ...o.env } });
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    const id = nextId++;
    procs.set(id, { id, label, child, started: Date.now(), sid: o.sid, sub: o.sub, tag: o.tag });
    const timeout=o.timeoutMs && setTimeout(()=>{const record=procs.get(id);if(record){record.timedOut=true;killProc(record,true);}},o.timeoutMs);
    timeout?.unref?.();
    send('procs', procList());
    let out = '', err = '', buf = '';
    const lines = (flush) => { const ls = buf.split('\n'); buf = flush ? '' : ls.pop(); ls.forEach((l) => {
      if (!l.trim()) return;
      if ((l.includes('rate_limit_event') || l.includes('rate_limits')) && require('./quota').recordEvent(o.quotaProvider || label.split(' ')[0].toLowerCase(),l)) send('usage:quota-update',{});
      onLine(l);
    }); };
    child.stdout.on('data', (d) => { out += d; if (onLine) { buf += d; lines(); } });
    child.stderr.on('data', (d) => { err += d; if (o.onStderr) o.onStderr(d); });
    child.on('error', error=>{clearTimeout(timeout);procs.delete(id);reject(error);});
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (onLine) lines(true);
      const cancelled=procs.get(id)?.cancelled,timedOut=procs.get(id)?.timedOut;
      procs.delete(id);
      send('procs', procList());
      if (o.commandEvidence) resolve({command:o.commandEvidence,exitCode:timedOut?null:code,output:(timedOut?'Command timed out.\n':'')+(out + '\n' + err).trim().slice(-6000)});
      else if (code === 0 && out.trim()) resolve(out.trim());
      else {
        // drop Claude's routine "rate_limit_event" status lines: they're in every run and made any failure look like a quota hit
        const raw = ((err && out) ? `${err}\n${out}` : (err || out)).split('\n').filter((l) => !l.includes('"rate_limit_event"')).join('\n');
        const clean = cleanErrorMessage(raw, label.split(' ')[0]);
        const failure = new Error(clean);
        failure.raw = raw;
        failure.code = code;
        failure.cmd = cmd;
        if (cancelled) failure.cancelled = true;
        reject(failure);
      }
    });
    child.stdin.end(prompt || '');
  });
}

// Live status: send('agent:status', { who, status, since }) on change, { who, status: null } when the run ends.
const statuses = new Map();
function setStatusFor(sid, who, st, meta) {
  const k = sid + '|' + who;
  if (st == null) { if (statuses.delete(k)) send('agent:status', { sid, who, status: null }); return; }
  if (statuses.get(k)?.status === st) return;
  const d = { sid, who, status: st, since: Date.now(), ...meta };
  statuses.set(k, d); send('agent:status', d);
}
const base = (p) => String(p || '').split(/[\\/]/).pop();
const toolStatus = (name, i = {}) =>
  /^(Read|NotebookRead)$/.test(name) ? 'reading ' + base(i.file_path)
  : /^(Glob|Grep)$/.test(name) ? 'reading ' + (i.pattern || '')
  : /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(name) ? 'coding ' + base(i.file_path || i.notebook_path)
  : name === 'Bash' ? 'running ' + String(i.command || '').slice(0, 40)
  : /^Web(Fetch|Search)$/.test(name) ? 'searching'
  : /^(Task|Agent)$/.test(name) ? 'messaging a subagent'
  : 'using ' + name;
const json = (l) => { try { return JSON.parse(l); } catch { return {}; } };
// Token spend of one run, priced with usage.js. usd overrides the estimate when the CLI reports its own cost.
function mkUsage(model, input, cached, output, usd) {
  let c = usd;
  if (c == null) { try { const r = cost({ model, input, cacheWrite: 0, cacheWrite1h: 0, cacheRead: cached, output, fast: false }); c = r.input + r.output + r.cacheWrite + r.cacheRead; } catch { c = 0; } }
  return { model, tokens: input + cached + output, input, output, cached, cost: +(c || 0).toFixed(6) };
}
const addUsage = (a, b) => !a ? b : !b ? a : { model: b.model || a.model, tokens: a.tokens + b.tokens, input: a.input + b.input, output: a.output + b.output, cached: a.cached + b.cached, cost: +(a.cost + b.cost).toFixed(6) };
const q = (p) => { if (String(p).includes('"')) throw new Error('attachment path contains a double quote'); return `"${p}"`; }; // spawn uses shell:true
const splitArgs = (s) => (s || '').split(/\s+/).filter(Boolean);

// Claude Code: stream-json. The final text is the result event.
function claudeRun(label, who, prompt, c = {}) {
  let result = '', failed = false, model = '', usage = null, errText = '', stderrText = '';
  const progress = createProgressStream(c.onProgress);
  const said = []; // every text block: [req:] lines often sit before the tool calls, not in the final result
  const act = [];
  const setStatus = (w, st) => !c.quiet && setStatusFor(c.sid, c.seat || w, st, c.route?.meta); // quiet: subagent runs have their own panel
  setStatus(who, 'thinking');
  // Claude Code's own Task/Agent subagents -> records in the session's subs (kind 'native'); the CLI's stream carries their events with parent_tool_use_id
  const nat = new Map(), tasks = activity.tasks();
  const nativeEvent = (e) => {
    if (!c.sid || (!nat.size && e.type !== 'assistant')) return;
    const blocks = Array.isArray(e.message?.content) ? e.message.content : [], now = Date.now();
    if (e.type === 'assistant') {
      for (const b of blocks) {
        const r = BL.nativeSub(b, { sid: c.sid, owner: c.seat || who, parent: RT(c.sid).bossRun || null, now });
        if (r && !nat.has(b.id)) { nat.set(b.id, r); subsOf(c.sid).push(r); subPush(r); planSub(r, 'doing'); } // its plan step spins while it works
      }
      const r = e.parent_tool_use_id && nat.get(e.parent_tool_use_id), u = r && blocks.findLast((b) => b.type === 'tool_use');
      if (u && r.status === 'running' && now - (r.actAt || 0) >= 1000) { r.actAt = now; r.activity = toolStatus(u.name, u.input); subPush(r); }
    } else if (e.type === 'user') for (const b of blocks) {
      const r = b.type === 'tool_result' && nat.get(b.tool_use_id);
      if (!r || r.status !== 'running') continue;
      const t = BL.resultText(b.content), bg = BL.asyncLaunch(t);
      if (bg && !b.is_error) { r.agentId = bg; r.activity = 'working in the background'; subPush(r); continue; }
      r.status = b.is_error ? 'failed' : 'done'; r.ended = now; r.result = t; r.activity = ''; subPush(r);
    }
    // a background agent's completion arrives later as a notification that names its agentId
    for (const r of nat.values()) if (r.agentId && r.status === 'running') { const done = BL.asyncDone(e, r.agentId); if (done != null) { r.status = 'done'; r.ended = now; r.result = done; r.activity = ''; subPush(r); } }
  };
  let ok = false; // a cleanly finished run has waited for its background agents
  const nativeEnd = () => { for (const r of nat.values()) if (r.status === 'running') { r.status = ok && r.agentId ? 'done' : 'stopped'; r.ended = Date.now(); r.activity = ''; subPush(r); } };
  const isAntigravity = (c.cmd || settings.claudeCmd).includes('antigravity') || String(who).startsWith('antigravity');
  const bare = (!c.conn && (isAntigravity || (!c.nativeCode && process.env.ANTHROPIC_API_KEY) || c.bare)) ? ['--bare'] : [];
  const uargs = (x) => c.conn ? models.dropModel(splitArgs(x)) : splitArgs(x); // a connected model's --model must not be overridden
  const ub = UB.cfgOf(settings.unbloat); if (c.easyCode) { ub.skills = false; ub.shared = false; } // EasyCode needs its design skills
  const chrome = !ub.chrome && !c.nativeCode && !isAntigravity && !c.requirementsOnly && !c.conversation && !c.safeReview ? ['--chrome'] : []; // Code uses the CLI's own browser configuration.
  let shared = bare.length ? [] : UB.args(ub, DATA, q); if (!ub.shared && (c.easyCode || !c.nativeCode) && !bare.length) try { shared.push('--plugin-dir', q(require('./shareskills').sync(DATA))); } catch {} // EasyCode gets design skills; Code keeps its own environment.
  return run(label, c.cmd || settings.claudeCmd, providerArgs(['-p', '--output-format', 'stream-json', '--verbose', ...bare, ...chrome, ...shared, ...(c.resumeId ? ['--resume', c.resumeId] : []), ...(c.safeReview ? [] : uargs(c.extraArgs != null ? c.extraArgs : settings.claudeArgs)), ...(c.route?.extra || []), ...(c.noNativeAgents ? ['--disallowedTools=Task,Agent'] : [])], 'claude', { readonly:c.readonly, textOnly:c.textOnly }).concat(c.onTodos && !bare.length && !c.textOnly ? ['--allowedTools=TodoWrite'] : []), prompt, (l) => {
    const e = json(l);
    try { activity.claude(e, act, c.cwd); const t = activity.todos(e) || tasks(e); if (t) c.onTodos?.(t); } catch {}
    if (e.type === 'error' && (e.message || e.error?.message)) errText = String(e.message || e.error?.message);
    try { nativeEvent(e); } catch {}
    if (e.type === 'assistant') for (const b of e.message?.content || []) { if (b.type === 'text' && b.text) { said.push(b.text); progress.push(b.text); } if (b.type === 'tool_use') progress.flush(); setStatus(who, b.type === 'tool_use' ? toolStatus(b.name, b.input) : b.type === 'text' ? 'typing' : 'thinking'); }
    else if (e.type === 'system' && e.subtype === 'init') { model = e.model || ''; if (e.session_id) c.onSession?.(e.session_id); }
    else if (e.type === 'result') {
      result = e.result || ''; failed = !!e.is_error;
      const u = e.usage || {};
      usage = mkUsage(model || Object.keys(e.modelUsage || {})[0] || 'claude', (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), u.cache_read_input_tokens || 0, u.output_tokens || 0, e.total_cost_usd);
    }
  }, { quotaProvider:!c.conn && !isAntigravity?'claude':'none', cwd: c.cwd, sid: c.sid, sub: c.sub, tag: c.tag, env: c.conn?.env, timeoutMs: c.timeoutMs, onStderr: (d) => { stderrText += d; } }).then(() => {
    if (failed || !result.trim()) throw new Error(cleanErrorMessage(errText || result.trim() || stderrText.trim() || 'No result returned from claude', who));
    progress.finish(result); ok = true;
    return { text: result.trim(), said, usage, activity: activity.clean(act), skills: act.skills || [] };
  }).finally(() => { nativeEnd(); setStatus(who, null); });
}

// Codex: exec --json. The final text is the last agent_message.
const IMG_EXT = /\.(png|jpe?g|gif|webp)$/i;
function codexRun(prompt, images, c = {}) {
  if (c.easyCode || !c.nativeCode) try { require('./shareskills').sync(DATA); } catch {} // Direct Code sessions keep the user's own environment.
  let text = '', inp = 0, cac = 0, out = 0, errText = '', stderrText = '';
  const progress = createProgressStream(c.onProgress);
  const said = []; // every agent message, not just the last
  const generated = require('./generated-images').collectImages(path.join(HOME, '.codex', 'generated_images'), c.resumeId);
  const act = [], seat = c.seat || 'codex';
  const setStatus = (w, st) => !c.quiet && setStatusFor(c.sid, seat, st, c.route?.meta);
  setStatus('codex', 'thinking');
  // --image takes many values; the = form keeps the trailing "-" as the stdin prompt
  const imgs = images.map((a) => '--image=' + q(a.path));
  const args = providerArgs(['exec', ...(c.resumeId ? ['resume'] : []), '--json', ...(!c.nativeCode ? ['--enable','image_generation'] : []), ...(c.safeReview ? ['--skip-git-repo-check'] : (c.conn ? models.dropModel(splitArgs(settings.codexArgs)) : splitArgs(settings.codexArgs))), ...(c.route?.extra || []), ...imgs, ...(c.resumeId ? [c.resumeId] : [])], 'codex', { readonly:c.readonly, textOnly:c.textOnly }).concat('-');
  const runModel = modelFromArgs(args, c.route?.meta?.model || (readText(path.join(HOME, '.codex', 'config.toml')).match(/^model\s*=\s*"([^"]+)"/m) || [])[1] || 'gpt-unknown');
  return run(c.sub ? 'codex (sub)' : 'codex (chat)', settings.codexCmd, args, prompt, (l) => {
    const e = json(l), it = e.item || {};
    generated.event(e);
    try { activity.codex(e, act, c.cwd); const t = activity.todos(e); if (t) c.onTodos?.(t); } catch {}
    if (e.type === 'error' && (e.message || e.error?.message)) errText = String(e.message || e.error.message);
    else if (e.type === 'turn.failed' && (e.error?.message || e.message)) errText = String(e.error?.message || e.message);
    else if (it.error?.message) errText = String(it.error.message);
    if (e.type === 'thread.started' && e.thread_id) c.onSession?.(e.thread_id);
    if (e.type === 'turn.started') setStatus('codex', 'thinking');
    if (e.type === 'turn.completed' && e.usage) { inp += (e.usage.input_tokens || 0) - (e.usage.cached_input_tokens || 0); cac += e.usage.cached_input_tokens || 0; out += e.usage.output_tokens || 0; }
    if (!it.type) return;
    if (['command_execution','file_change','patch','web_search','mcp_tool_call'].includes(it.type)) progress.flush();
    if (it.type === 'agent_message') { setStatus('codex', 'typing'); if (e.type === 'item.completed' && it.text) { said.push(text = it.text); progress.push(it.text); } }
    else if (it.type === 'reasoning') setStatus('codex', 'thinking');
    else if (it.type === 'command_execution') setStatus('codex', 'running ' + String(it.command || '').replace(/^"[^"]*powershell[^"]*"\s+-Command\s+/i, '').replace(/^['"]|['"]$/g, '').slice(0, 40));
    else if (/file_change|patch/.test(it.type)) setStatus('codex', 'coding ' + base(it.changes?.[0]?.path));
    else if (it.type === 'web_search') setStatus('codex', 'searching');
    else if (it.type === 'mcp_tool_call') setStatus('codex', 'using ' + (it.tool || 'tool'));
  }, { cwd: c.cwd, sid: c.sid, sub: c.sub, tag: c.tag, env: c.conn?.env, timeoutMs: c.timeoutMs, onStderr: (d) => { stderrText += d; } }).then(() => {
    if (!text.trim()) {
      const raw = errText || stderrText.trim() || 'No message returned from codex';
      const error = new Error(cleanErrorMessage(raw, 'codex'));
      error.raw = raw;
      throw error;
    }
    progress.finish(text);
    const attachments = generated.finish().map(file => {
      const name = path.basename(file), dest = path.join(UP, `${Date.now()}-${name}`);
      fs.mkdirSync(UP, { recursive: true }); fs.copyFileSync(file, dest);
      return { name, path: dest, size: fs.statSync(dest).size, type: 'image/' + (path.extname(name).slice(1).toLowerCase().replace('jpg', 'jpeg')) };
    });
    return { text: text.trim(), said, attachments, usage: mkUsage(runModel, inp, cac, out), activity: act };
  }).finally(() => setStatus('codex', null));
}

// Chat-only Ollama: no CLI and no tools, so models without tool support (many GGUFs) still answer. Talks to Ollama's native /api/chat.
async function ollamaChat(prompt, c = {}) {
  const cm = c.conn, ac = new AbortController(), id = nextId++, seat = c.seat || 'claude';
  procs.set(id, { id, label: 'ollama (chat)', child: { pid: 0 }, abort: () => ac.abort(), started: Date.now(), sid: c.sid, sub: c.sub, tag: c.tag });
  const setStatus = (st) => !c.quiet && setStatusFor(c.sid, seat, st, c.route?.meta);
  setStatus('thinking');
  try {
    const base = String(cm.conn.baseUrl).replace(/\/+$/, '').replace(/\/v1$/, '');
    const r = await fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac.signal, body: JSON.stringify({ model: cm.model, stream: true, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new Error(cleanErrorMessage(`Ollama ${r.status}: ${(await r.text()).slice(0, 300)}`, 'ollama'));
    let text = '', buf = '', inp = 0, out = 0, err = '';
    const dec = new TextDecoder();
    const eat = (line) => { if (!line.trim()) return; const j = json(line); if (j.error) err = String(j.error); const m = j.message; if (m?.content) { text += m.content; setStatus('typing'); } if (j.done) { inp = j.prompt_eval_count || 0; out = j.eval_count || 0; } };
    for await (const chunk of r.body) { buf += dec.decode(chunk, { stream: true }); const lines = buf.split(String.fromCharCode(10)); buf = lines.pop(); lines.forEach(eat); }
    eat(buf);
    text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    if (!text) throw new Error(cleanErrorMessage(err || 'No message returned from ' + cm.model, 'ollama'));
    return { text, said: [text], usage: mkUsage(cm.model, inp, 0, out, 0), activity: [], skills: [] };
  } catch (e) {
    if (ac.signal.aborted) throw Object.assign(new Error('Stopped'), { cancelled: true });
    throw e;
  } finally { procs.delete(id); setStatus(null); }
}

let proxyProcess = null;
function findProxyScript() {
  const npxCache = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  try {
    const entries = fs.readdirSync(npxCache);
    for (const e of entries) {
      const candidate = path.join(npxCache, e, 'node_modules', 'antigravity-claude-proxy', 'src', 'index.js');
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {}
  return null;
}

async function ensureAntigravityProxy(allowInstall = false) {
  const isAlive = async (timeoutMs) => {
    try {
      const res = await fetch('http://localhost:8080', { signal: AbortSignal.timeout(timeoutMs) });
      return res.ok || res.status === 200 || res.status === 404;
    } catch {
      return false;
    }
  };
  if (await isAlive(400)) return true;

  const script = findProxyScript();
  if (script) {
    try {
      proxyProcess = spawn(process.execPath || 'node', [script], {
        env: { ...process.env, PORT: '8080' },
        windowsHide: true,
        stdio: 'ignore'
      });
      proxyProcess.unref();
    } catch (err) {
      console.error('Failed to spawn proxy script:', err);
    }
  } else {
    if (!allowInstall) throw new Error('Select Antigravity manually to install its proxy.');
    try {
      const cp = spawn('npx antigravity-claude-proxy start', {
        shell: true,
        windowsHide: true,
        detached: true,
        stdio: 'ignore',
      });
      cp.unref();
    } catch (err) {
      console.error('Failed to spawn antigravity-claude-proxy:', err);
    }
  }

  const start = Date.now();
  while (Date.now() - start < 4000) {
    await new Promise((r) => setTimeout(r, 200));
    if (await isAlive(400)) return true;
  }
  return false;
}

// Providers (the CLIs). A seat (@claude / @codex) normally runs on its own provider; c.seat names the seat for status lines.
// Every agent run counts toward its session's spend: chat turns, task workers, reviewers, the integrator, the debugger,
// subagents and votes. Kept on the session (session.spend), so it survives restarts and the footer shows the real total.
function addSpend(sid, provider, usage) {
  const s = sessOf(sid); if (!s || !usage) return;
  // a chat from before the ledger starts from what its messages recorded, so the total never drops
  const base = s.spend || (s.messages || []).reduce((t, m) => { if (!m.usage) return t; const k = (m.via || String(m.from).split(':')[0]) + (m.peer ? '@' + m.peer : ''); return { ...t, [k]:addUsage(t[k], m.usage) }; }, {});
  const spend = { ...base, [provider]:addUsage(base[provider], usage) };
  try { store.updateSession(sid, { spend }); } catch { return; }
  send('spend:update', { sid, spend });
}
const tracked = (provider, sid, result) => { if (sid && result?.usage) addSpend(sid, provider, result.usage); return result; };
const runClaude = claudeRun, runCodex = codexRun;
const preflightCli = async (provider, cmd, c = {}) => {
  const ep = c.sid && typeof RT === 'function' ? RT(c.sid)?.epoch : null;
  await models.requireCli(provider, cmd);
  if (ep != null && RT(c.sid)?.epoch !== ep) {
    const err = new Error('Cancelled');
    err.cancelled = true;
    throw err;
  }
};
claudeRun = async (label, who, prompt, c = {}) => {
  if (!c.cmd) await preflightCli('claude', settings.claudeCmd, c);
  if (c.isCancelled?.()) throw Object.assign(new Error('Co-work run stopped'), { cancelled: true });
  return tracked(/^(claude|codex|antigravity)/.exec(label)?.[1] || 'claude', c.sid, await runClaude(label, who, prompt, c));
};
codexRun = async (prompt, images, c = {}) => {
  await preflightCli('codex', settings.codexCmd, c);
  if (c.isCancelled?.()) throw Object.assign(new Error('Co-work run stopped'), { cancelled: true });
  return tracked('codex', c.sid, await runCodex(prompt, images, c));
};
const PROV = {
  'ollama-chat': (p, _t, c) => ollamaChat(p, c),
  claude: (p, _t, c) => c.sub ? claudeRun('claude (sub)', 'claude:sub', p, c) : claudeRun('claude (chat)', c.seat || 'claude', p, c),
  codex: (p, trigger, c) => codexRun(p, (trigger?.attachments || []).filter((a) => IMG_EXT.test(a.name)), c),
  antigravity: async (p, _t, c) => {
    await ensureAntigravityProxy(c.seat === 'antigravity' && !c.spread);
    return c.sub ? claudeRun('antigravity (sub)', 'antigravity:sub', p, { ...c, cmd: settings.antigravityCmd || 'antigravity', extraArgs: settings.antigravityArgs }) : claudeRun('antigravity (chat)', c.seat || 'antigravity', p, { ...c, cmd: settings.antigravityCmd || 'antigravity', extraArgs: settings.antigravityArgs });
  },
};
const AGENT_NAMES = ['claude', 'codex', 'antigravity'];
const standIn = (seat) => `You're standing in for @${seat} (its provider is unavailable or load-shedding to balance 5-hour limits). Keep the same role and name.\n\n`;
// Runs one seat turn on whichever provider is up. A limit error marks that provider down and retries on fallback.
// Returns the run result plus { prov, rd } (the provider that really ran, its routing meta).
async function seatRun(sid, seat, phase, mkPrompt, trigger, c = {}) {
  if (c.spread && RT(sid).remote) { // the Spreader picked the co-work partner's subscription for this turn
    RT(sid).remote = false;
    try { return await remoteRun(sid, seat, mkPrompt, trigger); }
    catch (e) { if (e.cancelled || e.coworkInterrupted || /^peer:/.test(sessOf(sid)?.lead || settings.lead)) throw e; post(sid, 'system', `Co-work partner could not run this turn (${e.message}). Running it on your own subscription instead.`, null, null, { muted: true }); }
  }
  for (let i = 0; ; i++) {
    const enhanced = supercodeOn(sid);
    // Auto-switch (default on): a provider that is out hands the turn to the next one up; off = always the provider you picked
    const swap = enhanced || c.spread || settings.autoSwitch !== false;
    const prov = c.routeOverride?.provider || (swap ? (i === 0 ? await chooseProvider(sid, seat, c) : provOf(seat)) : seat);
    const note = `${sid}:${seat}:${down[seat]}`; // one note per outage per chat, not per turn
    if (prov && prov !== seat && !c.routeOverride && !c.quiet && !swapNoted.has(note) && swapNoted.add(note)) post(sid, 'system', `${seat} hit its limit (out until ${hhmm(down[seat])}). Switched to ${prov} automatically.`, null, null, { muted: true });
    if (!prov) throw bothErr();
    const rd = routeFor(prov, phase);
    if (c.routeOverride) {
      const route = { model: c.routeOverride.model, effort: c.routeOverride.effort };
      rd.extra = argsFor(prov, phase, { [prov]: { [phase]: route } }, settings[prov + 'Args']);
      rd.meta = { phase, ...route };
    }
    let cm = null;
    if (!enhanced) {
      // The chat's own picker wins; otherwise (and always for Spreader) the provider's default model from Settings
      const session = sessOf(sid), std = settings.routes?.[prov]?.coding || {}, own = !c.spread;
      const model = (own && session?.chatModels?.[prov]) || std.model || 'claude-sonnet-5-5';
      const effort = (own && session?.chatEffort) || std.effort || 'low';
      const routes = { [prov]: { [phase]: { model, effort } } };
      rd.extra = argsFor(prov, phase, routes, settings[prov + 'Args']);
      rd.meta = resolved(prov, phase, routes, settings[prov + 'Args']);
      cm = models.resolve(settings, model, session?.chatModels?.ollamaChat && own ? 'chat' : prov);
      if (cm) { rd.extra = cm.args; rd.meta = { phase, model: cm.model, effort: null }; } // connected model: runs on its connection's engine
    } else if ((cm = models.resolve(settings, sessOf(sid)?.chatModels?.[prov], sessOf(sid)?.chatModels?.ollamaChat ? 'chat' : prov))) { rd.extra = cm.args; rd.meta = { phase, model: cm.model, effort: null }; } // team on a connected model
    if (c.routeOverride) {
      const route = { model:c.routeOverride.model, effort:c.routeOverride.effort };
      rd.extra = argsFor(prov, phase, { [prov]: { [phase]: route } }, settings[prov + 'Args']);
      rd.meta = { phase, ...route }; cm = null;
    }
    // Normal chats continue the CLI's own session (full memory, tools and context, like the terminal); supercode rebuilds the prompt each turn
    const ck = cm ? prov + ':' + cm.conn.id : prov; // CLI session id is kept per connection
    if (!enhanced && !c.sub && sessOf(sid)?.nativeCodeVersion !== 1) store.updateSession(sid,{nativeCodeVersion:1,cli:{}});
    const resumeId = !enhanced && !c.sub && !c.conversation && prov !== 'antigravity' ? sessOf(sid)?.cli?.[ck] : null;
    const onSession = !enhanced && !c.sub && !c.conversation && prov !== 'antigravity' ? (id) => { const cli = sessOf(sid)?.cli || {}; if (cli[ck] !== id) try { store.updateSession(sid, { cli: { ...cli, [ck]: id } }); } catch {} } : null;
    try { return { ...(await PROV[cm ? cm.engine : prov](mkPrompt(prov !== seat,{resumed:!!resumeId,engine:cm ? cm.engine : prov}), trigger, { ...ctxFor(sid, rd), ...c, nativeCode:!enhanced, seat, resumeId, onSession, conn: cm })), prov, rd }; }
    catch (e) {
      if (resumeId && !e.cancelled && !isLimitError(e.message)) { try { store.updateSession(sid, { cli: { ...sessOf(sid).cli, [ck]: null } }); } catch {} continue; } // stale session: start fresh once
      if (e.cancelled || !isLimitError(e.message)) throw e;
      markDown(prov, e.message);
      if (c.routeOverride) throw e; // The coordinator chooses another worker; a pinned route must never retry itself.
      if (!enhanced && !c.spread && settings.autoSwitch === false) throw e;
      if (i >= 2 || !provOf(seat)) throw provOf(seat) ? e : bothErr();
    }
  }
}

var swapNoted = new Set(); // auto-switch notes already posted (see seatRun)
// Forced skills/plugins (Settings): one name per line. Added to every agent and subagent prompt; empty file = nothing.
const forcedLine = () => { if (UB.cfgOf(settings.unbloat).forced) return ''; const n = readText(RULE_FILES.forced).split(/\r?\n/).map((x) => x.trim()).filter(Boolean); return n.length ? `Always use these skills/plugins on every task: ${n.join(', ')}. Invoke them before starting work.\n\n` : ''; };
ipcMain.handle('unbloat:scan', (_e, sid) => ({ ok: true, ...UB.scan(ubOpts(sid)) }));
ipcMain.handle('unbloat:set', (_e, sid, id, off) => { settings.unbloat = UB.toggle(settings.unbloat, String(id), off); saveSettings(); return { ok: true, ...UB.scan(ubOpts(sid)) }; });
ipcMain.handle('unbloat:all', (_e, sid, off) => { settings.unbloat = off === false ? {} : UB.all(ubOpts(sid)); saveSettings(); return { ok: true, ...UB.scan(ubOpts(sid)) }; });
// Installed skill names: folders in ~/.claude/skills and <project>/.claude/skills
ipcMain.handle('skills:list', (_e, sid) => {
  const names = new Set();
  for (const d of [path.join(HOME, '.claude', 'skills'), path.join(HOME, '.agents', 'skills'), path.join(cwdFor(sid), '.claude', 'skills')]) {
    try { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() || e.isSymbolicLink()) names.add(e.name); } catch {}
  }
  return [...names].sort();
});

// ---- Requirements checklist: written at the start of a request, ticked off by agents, wraps the session up at 100% ----
// session.reqs = { items: [{ t, done }], target: n | null }. Kept at the end of the prompt so the cached prefix stays stable.
const reqsOf = (sid) => sessOf(sid)?.reqs || null;
function setReqs(sid, reqs) {
  try { store.updateSession(sid, { reqs }); } catch {}
  send('reqs:update', { sid, reqs });
}
const section = (text, name) => (new RegExp(`\\*\\*${name}:?\\*\\*:?([\\s\\S]*?)(?=\\n\\s*\\*\\*[^*\\n]+\\*\\*|$)`, 'i').exec(text)?.[1] || '').trim(); // **Name:** or **Name**
function closeTask(sid, request, recap = '') {
  const s = sessOf(sid); if (!s) return;
  const know = section(recap, 'Know-how').split('\n').map((l) => l.replace(/^[\s*•-]+/, '').trim()).filter((l) => l && !/^nothing\.?$/i.test(l) && !/password|token|secret|api[ _-]?key/i.test(l));
  const done = section(recap, 'What changed').replace(/\s+/g, ' ').slice(0, 300) || 'ended by the user before it finished';
  const memory = [...new Set([...(s.memory || []), ...know])].slice(-30);
  request = s.messages.find((x) => x.from === 'user' && x.at > (s.doneAt || 0) && !WRAP.test(x.text || ''))?.text || request; // the task itself, not "wrap up"
  const tasks = [...(s.tasks || []), { at: Date.now(), request: String(request || '').replace(/\s+/g, ' ').slice(0, 200), done }].slice(-10);
  try { store.updateSession(sid, { doneAt: Date.now(), memory, tasks }); } catch {}
  setReqs(sid, null);
}

let questionBadge = null;
try {
  const p = path.join(__dirname, 'assets', 'question-badge.png');
  if (fs.existsSync(p)) questionBadge = nativeImage.createFromPath(p);
} catch {}

const alerts=createAlerts({
  windows:()=>BrowserWindow.getAllWindows(),Notification,
  badges:{question:questionBadge,complete:nativeImage.createFromPath(path.join(__dirname,'assets','complete-badge.png'))},
  icon:path.join(__dirname,'assets','relay.ico'),
  playSound(kind) {
    if(process.platform!=='win32')return shell.beep();
    // .NET cannot read inside Electron's ASAR archive; stage the tiny WAV locally.
    const name=kind==='question'?'question.wav':kind==='failure'?'failure.wav':'complete.wav';
    const soundDir=path.join(DATA,'sounds');fs.mkdirSync(soundDir,{recursive:true});
    const soundPath=path.join(soundDir,name);fs.copyFileSync(path.join(__dirname,'assets',name),soundPath);
    const wav=soundPath.replace(/'/g,"''");
    const player=spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',`$p=New-Object System.Media.SoundPlayer '${wav}'; $p.PlaySync()`],{windowsHide:true,stdio:'ignore'});
    player.on('error',()=>shell.beep());player.unref();
  },
  openSession(sid){showApp();if(sid)send('notify:openSession',{sid});},
});
function notifyQuestion(data){alerts.notify('question',data);}
function clearQuestionAlert(){alerts.clear();}

let room = null; // shared chat room (see the co-work section below)
function post(sid, from, text, replyTo, attachments, extra) {
  text = fixMojibake(text);
  const m = { from, text, at: Date.now(), ...(replyTo && { replyTo }), ...(attachments?.length && { attachments }), ...extra };
  try { store.appendMessage(sid, m); } catch { return m; } // session deleted mid-run
  send('chat:msg', { ...m, sessionId: sid }); // the renderer shows it only if that session is open
  if (room && sid === room.sid && !extra?.remote) shareMsg(m);
  if (extra?.remote) return m; // a partner's message: no alerts here
  if (extra?.askUser) {
    notifyQuestion({ from, text, sid });
  } else if (extra?.failure) {
    alerts.notify('failure',{from:extra.failure.provider || from,text,sid});
  }
  return m;
}

// Progress is ordinary persisted chat, labeled with the real task and model.
function chatProgress(sid, who, sub, route, valid = () => true) {
  const epoch=RT(sid).epoch;
  return text => {
    if(epoch===RT(sid).epoch && valid())post(sid,who,text,null,null,{progress:true,...(sub?{sub}:{}),route});
  };
}

const ref = (m) => ({ from: m.from, at: m.at, ...(m.via && { via: m.via }), route: m.route, usage: m.usage, providers: m.providers, text: (m.text || m.attachments?.[0]?.name || '').slice(0, 120) });

// Conversation loop: one lane per agent, so Claude and Codex can run at the same time. A busy agent keeps
// one pending trigger, always the newest message that mentioned it. The turn cap is shared by both lanes.
// All of this state is per session, so several sessions can run at the same time.
const rts = new Map();
const RT = (sid) => {
  let r = rts.get(sid);
  if (!r) rts.set(sid, r = { lanes: Object.fromEntries(AGENT_NAMES.map((a) => [a, { busy: false, next: null }])), turns: 0, autoN: 0, paused: false, epoch: 0, building: false, awaiting: false, leadNow: null }); // epoch bumps on Stop so killed runs stay quiet; building: the user said go, so both agents may run at once
  return r;
};

// ---- boss mode / loop until done / project memory (helpers in boss-loop.js) ----
const BL = require('./boss-loop'), CP = require('./checkpoints');
const loopMaxOf = () => Math.max(1, Math.min(30, Math.trunc(+settings.loopMax) || 6));
const loopInfo = (L) => ({ goal: L.goal, iter: L.iter, max: L.max, status: L.status, reason: L.reason || '', tests: L.tests || 'none', phase: L.phase || 'build', autopilot: !!L.autopilot, review: L.review || null, stalls: L.stalls || 0 });
const emitLoop = (sid) => { const L = RT(sid).loop; if (L) send('loop:update', { sid, ...loopInfo(L) }); };
function setBoss(sid, on) { const rt = RT(sid); rt.boss = on; if (!on) rt.bossRun = null; try { store.updateSession(sid, { boss: on }); } catch {} send('boss:update', { sid, on, run: rt.bossRun || null }); }
function stopLoop(sid) { const L = RT(sid).loop; if (L?.status === 'running') { L.status = 'stopped'; emitLoop(sid); } }
// applies the /boss /loop command attached to the user message that just started this turn
function startCmd(sid) {
  const rt = RT(sid), c = rt.cmd; rt.cmd = null;
  if (!c) return;
  if (c.autopilot) setMode(sid, 'super'); // Super Auto: the voters answer every question
  if (c.boss || c.loop || rt.loopFlag?.on) { rt.bossRun = 'b' + Date.now().toString(36); rt.bossRounds = 0; rt.bossPending = []; setBoss(sid, true); setPlan(sid, []); } else if (rt.boss) setBoss(sid, false);
  if (c.loop || rt.loopFlag?.on) { rt.loop = { goal: c.goal, iter: 0, max: Math.max(1, Math.min(30, Math.trunc(c.loopMax || rt.loopFlag?.max) || loopMaxOf())), status: 'running', reason: '', tests: 'none', runTests: c.runTests, autopilot: !!c.autopilot, phase: c.autopilot ? 'plan' : 'build', review: null, stalls: 0, reviews: 0, base: null, prevReason: '', prevTree: '' }; emitLoop(sid); }
  else if (rt.loop?.status === 'running' && !sessOf(sid)?.messages?.slice(0, -1).findLast((x) => AGENT_NAMES.includes(x.from))?.askUser) stopLoop(sid);
}
// per-turn extras: project memory, tag help, boss preamble, and one-shot feedback (loop reason / subagent results)
const extras = (sid, note, engine) => BL.globalBlock() + BL.memBlock(cwdFor(sid)) + BL.TAGS_HELP + (RT(sid).boss ? BL.bossPrompt(engine) : '') + openPlan(sid) + (note ? note + '\n\n' : '');
// an open plan is shown every turn, so steps also get ticked after boss mode has settled
const openPlan = (sid) => { const p = sessOf(sid)?.plan || []; return p.some((x) => x.status !== 'done') ? `Open plan (the user watches it):\n${p.map((x, i) => `${i + 1}. [${x.status === 'done' ? 'x' : ' '}] ${x.text}`).join('\n')}\nMark a step finished with [done: <number>] on its own line as soon as it is really done. A step that needs the user (an approval, a choice, credentials): stop and ask with [ask-user: your question] instead of working around it.\n\n` : ''; };
function remember(sid, facts, globals = []) { try { if (facts.length && BL.addMem(cwdFor(sid), facts)) send('memory:update', { sid }); if (globals.length && BL.addGlobal(globals)) send('memory:update', { sid, global: true }); } catch {} }
// strips [remember:] (always) and [sub:] (boss mode) tags from a reply, acting on them
// Tags are read from every message of the turn (agents often write [plan:]/[sub:] before their tool calls); the final text comes back stripped.
function takeTags(sid, who, raw, said = []) {
  const rt = RT(sid), T = require('./turn'), fin = String(raw || ''), blob = [...said.filter((x) => x && x.trim() !== fin.trim()), fin].join('\n\n');
  const r = BL.parseRemember(blob); remember(sid, r.facts, r.globals);
  takePlan(sid, blob); // [done:] keeps ticking an open plan after boss mode has settled
  const text = BL.parsePlan(BL.parseRemember(fin).text).text;
  if (!rt.boss) return text;
  gradeSubs(sid, who, BL.parseVerdicts(blob));
  const seen = new Set(), subs = T.parseSubs(blob).subs.filter((x) => { const k = x.title.toLowerCase(); return !seen.has(k) && seen.add(k); });
  if (subs.length) spawnSubs(sid, who, subs);
  return T.parseSubs(BL.parsePlan(BL.parseVerdicts(text).text).text).text.trim();
}
// live plan: session.plan = [{id, text, status: todo|doing|done}]
const setPlan = (sid, plan) => { const s = sessOf(sid); if (!s) return; s.plan = plan; try { store.updateSession(sid, {}); } catch {} send('plan:update', { sid, plan }); const L = RT(sid).loop; if (L?.status === 'running' && L.phase === 'plan' && plan.length) { L.phase = 'build'; emitLoop(sid); } };
function takePlan(sid, text) {
  const p = BL.parsePlan(text); if (p.plan === null && !p.done.length) return text;
  let plan = sessOf(sid)?.plan || [], ch = false;
  if (p.plan?.length) { plan = BL.mkPlan(p.plan); ch = true; }
  for (const d of p.done) ch = BL.planMark(plan, d, 'done') || ch;
  if (ch) setPlan(sid, plan);
  return p.text;
}
const planSub = (r, status) => { const plan = sessOf(r.sid)?.plan; if (plan && !(status === 'doing' && r.depth > 1) && BL.planMark(plan, r.title, status)) setPlan(r.sid, plan); };
ipcMain.handle('plan:get', (_e, sid) => (sessOf(sid)?.plan || []).map((x) => ({ ...x })));
// the boss's wake-up note: finished workers to grade (max 6 review rounds per boss run, then everything is accepted) and anyone fired since the last note
const bossNote = (sid) => {
  const rt = RT(sid), mine = subsOf(sid).filter((x) => x.kind !== 'native' && (x.parent === rt.bossRun || x.depth > 1) && !subLive(x));
  const fired = mine.filter((x) => x.verdict === 'fired' && !x.told), ungraded = mine.filter((x) => x.verdict !== 'fired' && x.verdict !== 'accepted');
  fired.forEach((x) => { x.told = true; }); rt.bossPending = [];
  if (ungraded.length && (rt.bossRounds = (rt.bossRounds || 0) + 1) > 6) { ungraded.forEach((x) => { x.verdict = 'accepted'; subPush(x); }); return 'Review cap reached (6 rounds): every remaining worker result was accepted as it is. Finish now and summarize what is and is not met.' + (fired.length ? ' ' + BL.reviewNote([], fired) : ''); }
  rt.bossPending = ungraded.map((x) => x.id);
  return BL.reviewNote(ungraded, fired);
};
// applies the boss's [accept:]/[redo:] verdicts to the workers listed in its last wake note; unmentioned workers are accepted
function gradeSubs(sid, who, g) {
  const rt = RT(sid), ids = rt.bossPending || []; if (!ids.length) return;
  rt.bossPending = [];
  const ws = subsOf(sid).filter((x) => ids.includes(x.id)), marked = new Map();
  for (const { title, feedback } of g.redos) { const w = BL.matchWorker(ws.filter((x) => !marked.has(x)), title); if (w) marked.set(w, feedback); }
  let fired = false;
  for (const w of ws) {
    if (!marked.has(w)) { w.verdict = 'accepted'; subPush(w); continue; }
    const fb = BL.clip(marked.get(w));
    w.history = [...(w.history || []), { attempt: w.attempt || 1, result: BL.clip(w.result), feedback: fb }]; w.feedback = fb; w.strikes = (w.strikes || 0) + 1;
    if (BL.strikeStep(w.strikes).fire) { w.status = 'failed'; w.verdict = 'fired'; w.ended = Date.now(); fired = true; subPush(w); continue; }
    w.attempt = (w.attempt || 1) + 1; w.verdict = 'redo'; w.status = 'queued'; w.ended = 0; subPush(w);
    const plan = sessOf(sid)?.plan; if (plan && BL.planReopen(plan, w.title)) setPlan(sid, plan);
  }
  pumpSubs(sid);
  // a fired worker with nobody left running: wake the boss now so it can reassign
  if (fired && !subsOf(sid).some((x) => x.owner === who && x.kind !== 'native' && subLive(x))) { const ep = rt.epoch; setImmediate(() => { if (ep !== rt.epoch) return; rt.note = bossNote(sid); const t = sessOf(sid)?.messages?.at(-1); if (rt.note && t) enqueue(sid, who, t); }); }
}
async function loopCheck(sid, ep) {
  const rt = RT(sid), L = rt.loop;
  if (!L || L.status !== 'running' || L.checking || ep !== rt.epoch || rt.paused || rt.awaiting || chatBusy(sid) || userQueues.get(sid)?.length) return;
  const msgs = sessOf(sid)?.messages || [], last = msgs.findLast((m) => AGENT_NAMES.includes(m.from) && !m.progress);
  if (!last || last.askUser) return;
  L.checking = true;
  const since = msgs.slice(msgs.findLastIndex((m) => m.from === 'user') + 1);
  const files = [...new Set(since.flatMap((m) => m.activity || []).filter((a) => ['create', 'edit', 'delete'].includes(a.kind)).map((a) => a.abs || a.file).filter(Boolean))];
  let v, tp = false, tree = '';
  try { if (await CP.isGit(cwdFor(sid))) tree = await CP.worktreeTree(cwdFor(sid)); } catch {}
  const cmd = (L.runTests ?? settings.loopRunTests !== false) ? BL.testCommand(cwdFor(sid)) : null;
  L.tests = 'none'; L.phase = 'test';
  if (cmd) {
    emitLoop(sid); const t = await BL.runTests(cwdFor(sid), cmd); tp = t.pass; L.tests = t.pass ? 'pass' : 'fail';
    if (!t.pass) v = { done: false, reason: `tests failed (${cmd}):
` + t.out };
  }
  const open = (sessOf(sid)?.plan || []).filter((x) => x.status !== 'done');
  const plan = sessOf(sid)?.plan || [], openKey = open.map((x) => x.text).join('; ');
  // same open steps and an unchanged worktree since the last check: nothing moved, so stop instead of burning rounds (usually the step needs the user)
  if (!v && open.length && openKey === L.prevOpen && tree && tree === L.prevTree) { L.checking = false; L.iter++; L.status = 'gave-up'; L.reason = 'no progress on: ' + openKey.slice(0, 300) + ' (needs you?)'; L.prevOpen = ''; emitLoop(sid); return; }
  L.prevOpen = openKey;
  if (!v && open.length) v = { done: false, reason: `plan steps still open: ${openKey.slice(0, 400)}` };
  // whole plan ticked and the tests pass: done, no extra verifier run
  if (!v && plan.length && tp) v = { done: true, reason: '' };
  if (!v) try { v = BL.parseVerdict((await seatRun(sid, last.from, 'other', () => BL.verifierPrompt(L.goal, last.text, files, tp), null, { quiet: true, readonly: true, sub: 'loop-verify' })).text); }
  catch (e) { v = { done: false, failed: true, reason: 'verifier failed: ' + String(e?.message || e).slice(0, 120) }; }
  // autopilot: after DONE, one read-only reviewer pass over the loop's whole diff (max 2 rounds, then accept)
  if (v.done && L.autopilot && L.reviews < 2 && L.base && tree && ep === rt.epoch && L.status === 'running') {
    L.phase = 'review'; L.review = null; emitLoop(sid);
    try {
      const diff = await CP.diffBetween(cwdFor(sid), L.base, tree);
      if (diff.trim()) {
        const rv = BL.parseReview((await seatRun(sid, last.from, 'other', () => BL.reviewPrompt(L.goal, diff), null, { quiet: true, readonly: true, sub: 'loop-review' })).text);
        L.reviews++; L.review = rv.pass ? 'pass' : 'fail';
        if (!rv.pass) v = { done: false, reason: 'code review found blocking bugs: ' + rv.reason };
      }
    } catch {} // a failing reviewer never blocks the result
  }
  L.checking = false;
  if (ep !== rt.epoch || L.status !== 'running') return; // stopped meanwhile
  L.iter++; L.reason = v.reason;
  if (v.done) { L.status = 'done'; L.phase = 'done'; if (rt.boss) setBoss(sid, false); emitLoop(sid); return; }
  // stalls: same reason as last time, or the worktree did not change since the last check
  L.stalls = (L.prevReason && BL.similar(L.prevReason, v.reason)) || (tree && tree === L.prevTree) ? L.stalls + 1 : 0;
  L.prevReason = v.reason; L.prevTree = tree; L.phase = 'build';
  if (v.failed || L.iter >= L.max) { L.status = 'gave-up'; emitLoop(sid); return; }
  if (L.stalls >= 3) { L.status = 'gave-up'; L.reason = 'stalled'; emitLoop(sid); return; }
  emitLoop(sid);
  rt.turns = 0; rt.paused = false; rt.note = (L.stalls ? BL.STALL_NOTE + '\n\n' : '') + `A check says the goal is not met yet: ${v.reason}\nGoal: ${L.goal}\n` + (rt.boss ? 'You are the boss: assign (or redo with [sub: ...]) the work that closes this gap, grade the results, and keep going until the goal is fully met.' : 'Keep working until it is fully met.') + ' If what remains needs the user (an approval, a choice, credentials), end your reply with [ask-user: your question] instead.';
  enqueue(sid, last.from, last);
}
// no loop to run: boss mode ends once everything has settled
const settle = (sid, ep) => { const rt = RT(sid); if (rt.boss && ep === rt.epoch && !rt.loop?.checking && rt.loop?.status !== 'running' && !chatBusy(sid) && !rt.paused) setBoss(sid, false); };
ipcMain.handle('chat:loop', (_e, sid, on, max) => { const rt = RT(sid); rt.loopFlag = { on: !!on, max: Math.trunc(+max) || null }; if (!on) stopLoop(sid); return rt.loopFlag; });
ipcMain.handle('loop:get', (_e, sid) => { const rt = RT(sid), L = rt.loop; return { flag: rt.loopFlag || { on: false, max: null }, ...(L ? loopInfo(L) : {}) }; });
ipcMain.handle('memory:getGlobal', () => ({ path: BL.gmemFile(), text: BL.readGlobal() }));
ipcMain.handle('memory:saveGlobal', (_e, text) => { BL.writeGlobal(String(text || '')); send('memory:update', { global: true }); return true; });
ipcMain.handle('memory:get', (_e, sid) => ({ path: BL.memFile(cwdFor(sid)), text: BL.readMem(cwdFor(sid)) }));
ipcMain.handle('memory:save', (_e, sid, text) => { BL.writeMem(cwdFor(sid), String(text || '')); send('memory:update', { sid }); return true; });

// ---- checkpoints (rewind): a git snapshot before each agent turn; helpers in checkpoints.js ----
const cpOf = (sid) => { const s = sessOf(sid); return s ? (s.checkpoints ||= []) : []; };
let cpChain = Promise.resolve(); // one git operation at a time
async function checkpoint(sid, who, trigger) {
  const cwd = cwdFor(sid), list = cpOf(sid);
  if (!await CP.isGit(cwd)) return;
  const c = await CP.snapshot(cwd, sid, list, who, trigger?.text || '');
  list.push(c); const { keep, drop } = CP.prune(list); list.splice(0, list.length, ...keep); await CP.dropRefs(cwd, drop);
  try { store.updateSession(sid, {}); } catch {} send('checkpoint:update', { sid });
}
const checkpointSafe = (sid, who, trigger) => (cpChain = cpChain.then(() => checkpoint(sid, who, trigger)).catch(() => {}));
ipcMain.handle('checkpoints:list', async (_e, sid) => { const git = await CP.isGit(cwdFor(sid)); return { git, items: git ? cpOf(sid).map((c) => ({ ...c })) : [] }; });
ipcMain.handle('checkpoints:restore', async (_e, sid, id) => {
  if (chatBusy(sid) || subsOf(sid).some(subLive)) throw new Error('An agent is working. Stop it before rewinding.');
  const c = cpOf(sid).find((x) => x.id === id); if (!c) throw new Error('That checkpoint no longer exists.');
  await (cpChain = cpChain.then(() => CP.restore(cwdFor(sid), c.sha)));
  send('checkpoint:update', { sid }); return true;
});

async function ask(sid, who, trigger, isLead) {
  startCmd(sid);
  const rt = RT(sid), ep = rt.epoch, msgs = () => store.getSession(sid).messages, startLen = msgs().length, note = rt.note; rt.note = null;
    try {
      await checkpointSafe(sid, who, trigger);
      { const L = rt.loop; if (L?.status === 'running') { if (!L.base) L.base = cpOf(sid).at(-1)?.sha || ''; if (L.phase === 'test' || L.phase === 'review' || (L.phase === 'plan' && L.iter > 0)) { L.phase = 'build'; emitLoop(sid); } } }
      if (!snapTaken.has(sid)) { snapTaken.add(sid); panels.snapshot(sid)?.catch?.(()=>{}); }
      const spread=isSpreader(sid) || !!rt.remote;
      const result = await seatRun(sid,who,'coding',(_stand,state)=>{
        const session=store.getSession(sid);
        return (easyModeOn(sid)?SPREAD_ASK+'\n\n':'')+extras(sid,note,state.engine)+normalPrompt(session,who,state.resumed);
      },trigger,{spread,easyCode:easyModeOn(sid),onTodos: list => {
        // the agent's todo list drives the progress bar, and in boss/loop mode the live plan
        if (ep === rt.epoch && (rt.boss || rt.loop?.status === 'running' || sessOf(sid)?.plan?.some((x) => x.status !== 'done'))) setPlan(sid, BL.todoPlan(list));
        if (ep === rt.epoch) setReqs(sid,{items:list.map(x=>({t:x.t,done:x.done,...(x.now && {by:who,pct:50})})),requestAt:trigger?.at});
      },onProgress: text => {
        if (ep === rt.epoch && !rt.paused) post(sid,who,text,null,null,{progress:true});
      }});
      if (ep !== rt.epoch) return {next:[]};
      result.text = takeTags(sid, who, result.text, result.said);
      const asked=(easyModeOn(sid)||/\[ask-user/i.test(result.text))?parseTurn(result.text,result.prov || who):null, from=result.prov || who;
      const msg = post(sid,from,asked?.askUser?asked.text:result.text,null,result.attachments,{activity:result.activity || [],usage:result.usage,route:result.rd?.meta,...(result.peer && {peer:result.peer}),...(asked?.askUser && {askUser:true,options:asked.options || []})});
      if (result.usage) send('agent:usage',{sid,who,...result.usage});
      return {next:[],msg,ended:true};
    } catch (error) {
      if (ep===rt.epoch && !error.cancelled) {
        const failure=formatFailureInfo(error.raw || error.message,who);
        post(sid,'system',`${who} failed: ${failure.message}`,null,null,{failure});
      }
      return {next:[],ended:true};
    }
}

function noteSkills(sid, by, names) {
  const s = sessOf(sid); if (!s || !names?.length) return;
  const used = s.usedSkills || [], add = [...new Set(names)].filter((n) => !used.some((u) => u.name === n && u.by === by));
  if (!add.length) return;
  try { store.updateSession(sid, { usedSkills: [...used, ...add.map((name) => ({ name, by }))] }); send('skills:changed', { sid }); } catch {}
}
ipcMain.handle('skills:inUse', (_e, sid) => ({ forced: readText(RULE_FILES.forced).split(/\r?\n/).map((x) => x.trim()).filter(Boolean), used: sessOf(sid)?.usedSkills || [] }));

// ---- Auto mode: a plain [ask-user] is answered by two cheap, independent, read-only voters; the user only hears about it if they disagree or fail ----
function enqueue(sid, who, trigger, after, lead, options = {}) {
  if(quitting) return;
  const lane = RT(sid).lanes[who];
  // Once the user has queued another prompt, don't schedule another agent follow-up;
  // the user queue drains as soon as every active lane settles.
  if (userQueues.get(sid)?.length && !options.resume && !options.user) return;
  if (lane.next) { lane.next.trigger = trigger; lane.next.after = after || lane.next.after; lane.next.lead = lane.next.lead || lead; } // already waiting: answer the newest message instead
  else { lane.next = { trigger, after, lead }; if (!lane.busy) pump(sid, who); }
  saveResume(sid);
}

// Crash/close safety: which agents were working and the wrap-up state live on the session, so a restart picks the work back up.
let restoringSessions = true; // Startup queue reads wait until interrupted runs are restored.
let quitting = false; // quitting kills runs; don't let those kills erase the saved state
function saveResume(sid) {
  if (quitting || restoringSessions) return;
  const rt = RT(sid), who = AGENT_NAMES.filter((a) => rt.lanes[a].busy || rt.lanes[a].next);
  try { store.updateSession(sid, { resume: (who.length || rt.selectionTrigger) ? { who, selectionTrigger:rt.selectionTrigger || null, wrapping: !!rt.wrapping, requests: rt.requests || [], reviewRequestAt: rt.reviewRequestAt || null, building: !!rt.building, by: rt.restartBy || null, restarts: rt.restarts || 0 } : null }); } catch {}
}
const isRelay = (sid) => path.resolve(cwdFor(sid)) === path.resolve(__dirname);
// Planned restart: save every chat's working state, relaunch, and resumeSessions() picks it all back up
function saveAllResume(by) {
  for (const meta of store.listSessions()) { const rt = rts.get(meta.id); if (rt) { rt.restartBy = by; if (by !== 'you') rt.restarts = (rt.restarts || 0) + 1; saveResume(meta.id); } }
  quitting = true;
}
function restartRelay(by) {
  saveAllResume(by);
  setTimeout(() => { app.relaunch(); app.quit(); }, 800);
}
async function resumeSessions() {
  try {
  for (const meta of store.listSessions()) {
    const s = sessOf(meta.id), r = s?.resume, wasSupercode = !!s?.supercode;
    if (s && !s.legacyWorkflowCleaned) {
      const errors = await require('./legacy-workspace-cleanup').cleanupSessionAsync(s).catch(e=>[e.message]);
      if (errors.length) console.warn('Legacy workspace cleanup:', errors.join('; '));
      else store.updateSession(s.id, { legacyWorkflowCleaned:true, easyMode:s.easyMode ?? wasSupercode, supercode:false, easycode:null, easycodeArchive:[], ...(s.reqs?.assignments && {reqs:null}), ...(s.supercode && {resume:null}) });
      if (wasSupercode) continue;
    }
    if (r?.selectionTrigger) { enqueueSpreader(s.id,r.selectionTrigger); continue; }
    if (!r?.who?.length) continue;
    const rt = RT(s.id);
    Object.assign(rt, { wrapping: r.wrapping, requests: r.requests || [], reviewRequest: (r.requests || []).join('\n\n'), reviewRequestAt: r.reviewRequestAt, building: r.building, restarts: r.restarts || 0 });
    const names = r.who.map((w) => '@' + w).join(' and ');
    const note = post(s.id, 'system', r.by
      ? `Relay restarted${r.by === 'you' ? '' : ` for ${r.by}`} and is now running the latest code. ${names}: check that the changes really work now, tell your teammate what you see, then continue.`
      : `Relay closed while ${names} ${r.who.length > 1 ? 'were' : 'was'} working. Pick up where you left off: check the files for edits you already made, tell your teammate where you are, then continue.`, null, null, { muted: true });
    for (const who of r.who.filter(w=>AGENT_NAMES.includes(w))) enqueue(s.id, who, note, null, false, { resume:true });
  }
  } finally {
    restoringSessions=false;
    for(const meta of store.listSessions()) drainUserQueue(meta.id);
  }
}

// ---- subagents: an agent asks with [sub: title | task]; each runs as a cheap ("other" phase) run of the owner's own CLI, limit('subagents') at once per session ----
// Records live in session.subs (persisted). status: queued | running | done | failed | stopped.
const subsFixed = new Set(), subLive = (r) => r.status === 'queued' || r.status === 'running';
const subsOf = (sid) => {
  const s = sessOf(sid); if (!s) return [];
  if (!s.subs) s.subs = [];
  if (!subsFixed.has(sid)) { subsFixed.add(sid); for (const r of s.subs) if (subLive(r)) { r.status = 'stopped'; r.ended = Date.now(); } } // left over from a previous app run
  return s.subs;
};
const subPush = (r) => { send('subagent:update', { ...r }); syncBusy(); try { store.updateSession(r.sid, { subs: subsOf(r.sid) }); } catch {} };
function spawnSubs(sid, owner, list, parent = RT(sid).bossRun || null, depth = 1) {
  const now = Date.now();
  for (const { title, task } of list) {
    const r = { id: 's' + now.toString(36) + Math.random().toString(36).slice(2, 6), sid, owner, parent, depth, title, task, model: '', effort: '', status: 'queued', started: now, ended: 0, tokensIn: 0, tokensOut: 0, cost: 0, result: '', attempt: 1, strikes: 0, verdict: null, feedback: '', history: [] };
    subsOf(sid).push(r); subPush(r);
  }
  pumpSubs(sid);
}
function pumpSubs(sid) {
  const all = subsOf(sid);
  let n = all.filter((r) => r.status === 'running' && r.kind !== 'native').length;
  for (const r of all) if (n < limit('subagents') && r.status === 'queued') { n++; runSub(r); }
}
async function runSub(r) {
  const rt = RT(r.sid), ep = rt.epoch;
  const st = r.verdict === 'redo' ? BL.strikeStep(r.strikes) : null, phase = st?.phase || 'other'; let ov; // strike 2: the stronger 'coding' route at high effort
  if (st?.effort) { const cm = routeFor(provOf(r.owner) || r.owner, 'coding').meta; if (cm.model) ov = { model: cm.model, effort: st.effort }; }
  let rd = routeFor(provOf(r.owner) || r.owner, phase), prov = r.owner;
  r.status = 'running'; r.started = Date.now(); r.model = rd.meta.model || ''; r.effort = rd.meta.effort || ''; subPush(r); planSub(r, 'doing');
  const nest = rt.boss && r.depth < 2;
  const mk = (s) => `${forcedLine()}${BL.memBlock(cwdFor(r.sid))}You are a subagent of @${r.owner}, working in the same project folder as a part of a bigger build. Your task: ${r.title}\n\n${r.task}${st ? BL.redoBlock(r) : ''}\n\nDo only this task. ${editsOn(r.sid) ? '' : 'You cannot edit files; report what you found. '}Share short, plain-language progress updates as you work: what you are checking, useful findings and changes. Keep your final reply under 5 lines with a summary of the diff (files and what changed). ${nest ? 'You may delegate a sub-piece with a line [sub: short title | complete task] (max 3, only if it truly is independent work). Otherwise no tags, no questions.' : 'No tags, no questions.'}${s ? '\n\n' + standIn(r.owner).trim() : ''}`;
  let res, err = '';
  try { res = await seatRun(r.sid, r.owner, phase, mk, null, { quiet: true, routeOverride: ov, onProgress:chatProgress(r.sid,r.owner,r.title,rd.meta,()=>r.status==='running'), sub: r.id }); rd = res.rd; prov = res.prov; r.model = rd.meta.model || r.model; r.effort = rd.meta.effort || r.effort; }
  catch (e) {
    const activeDowns = [down.claude, down.codex, down.antigravity].filter(t => t > Date.now());
    const until = activeDowns.length ? Math.min(...activeDowns) : Math.min(down.claude || Infinity, down.codex || Infinity);
    err = e.bothDown ? `all providers are out until ${hhmm(until)}` : (e.raw || e.message);
  }
  if (r.status === 'stopped') { pumpSubs(r.sid); return drainUserQueue(r.sid); }
  r.ended = Date.now();
  if (res && nest) { const k = require('./turn').parseSubs(res.text); if (k.subs.length) { res.text = k.text.trim(); spawnSubs(r.sid, r.owner, k.subs, r.id, r.depth + 1); } }
  if (res) { r.files = [...new Set((res.activity || []).filter((a) => ['create', 'edit', 'delete'].includes(a.kind)).map((a) => a.abs || a.file).filter(Boolean))]; r.status = 'done'; r.result = res.text; r.model = res.usage.model || r.model; r.tokensIn = res.usage.input + res.usage.cached; r.tokensOut = res.usage.output; r.cost = res.usage.cost; }
  else {
    const failure = formatFailureInfo(err, r.owner);
    failure.title = `Subagent "${r.title}" failed`;
    r.status = 'failed'; r.result = failure.message;
  }
  subPush(r); planSub(r, res ? 'done' : 'todo');
  let m;
  if (res) { m = post(r.sid, r.owner, res.text, null, res.attachments, { sub: r.title, ...(res.activity?.length && { activity: res.activity }), usage: res.usage, ...(prov !== r.owner && { via: prov }), route: { phase, model: r.model, effort: r.effort } }); send('agent:usage', { sid: r.sid, who: r.owner, ...res.usage }); }
  else {
    const failure = formatFailureInfo(err, r.owner);
    failure.title = `Subagent "${r.title}" failed`;
    m = post(r.sid, 'system', `subagent "${r.title}" failed: ${failure.message}`, null, null, { failure });
  }
  pumpSubs(r.sid);
  // wake the owner once its last subagent is in; counts toward maxTurns like any turn
  if (ep === rt.epoch && !subsOf(r.sid).some((x) => x.owner === r.owner && x.kind !== 'native' && subLive(x))) { if (rt.boss) rt.note = bossNote(r.sid); enqueue(r.sid, r.owner, m); }
  drainUserQueue(r.sid); // no-op while a lane or another sub is still busy
}
function stopSub(r) {
  if (!subLive(r)) return;
  r.status = 'stopped'; r.ended = Date.now(); subPush(r);
  for (const p of procs.values()) if (p.sub === r.id) killProc(p);
  drainUserQueue(r.sid);
}
const stopSubs = (sid) => subsOf(sid).forEach(stopSub);
ipcMain.handle('subagents:list', (_e, sid) => subsOf(sid).map(r => ({...r})));
ipcMain.handle('subagents:retry', (_e, id) => {
  for (const session of store.listSessions()) {
    const sub = subsOf(session.id).find(r => r.id === id);
    if (sub?.kind === 'native') return; // Claude Code's own subagent: cannot be rerun on its own
    if (sub) return spawnSubs(sub.sid, sub.owner, [{title:sub.title, task:sub.task}]);
  }
  throw new Error('This subagent no longer exists.');
});
ipcMain.handle('subagents:stop', (_e, id) => {
  for (const session of store.listSessions()) {
    const sub = subsOf(session.id).find(r => r.id === id);
    if (sub?.kind === 'native') return; // ends with its owning run
    if (sub) return stopSub(sub);
  }
});

// sidebar spinner: which chats have an agent running right now
const workingIds = () => [...new Set([...[...rts].filter(([, rt]) => (rt.selecting || Object.values(rt.lanes).some((l) => l.busy))).map(([sid]) => sid)])];
const sendWorking = () => { send('sessions:working', workingIds()); syncBusy(); };
ipcMain.handle('sessions:working', () => workingIds());

async function pump(sid, who) {
  // Supercode chats run until the user says "wrap up" (or the team goes idle); a single agent keeps the maxTurns cap
  const rt = RT(sid), lane = rt.lanes[who], ep = rt.epoch, max = supercodeOn(sid) ? Infinity : rt.boss ? 40 : Math.max(1, +settings.maxTurns || 4);
  let completed=null;
  lane.busy = true; sendWorking(); saveResume(sid); // saved as it starts: closing Relay mid-turn still knows who was working
  while (lane.next && ep === rt.epoch) {
    const { trigger, after, lead } = lane.next; lane.next = null;
    if (rt.paused || rt.turns >= max) {
      if (!rt.paused) { rt.paused = true; post(sid, 'system', `paused after ${rt.turns} agent turns. Reply to keep them going`); }
      for (const l of Object.values(rt.lanes)) l.next = null;
      break;
    }
    rt.turns++;
    // a bug inside ask() must never silently lock this lane: report it and move on
    const { next, msg, ended } = await ask(sid, who, trigger, lead).catch((e) => { post(sid, 'system', `${who} failed: ${String(e?.message || e).slice(0, 300)}`, null, null, { failure: formatFailureInfo(e?.message || String(e), who) }); return { next: [] }; });
    completed=msg || null;
    if (ep !== rt.epoch) break;
    if (rt.awaiting) {
      for (const l of Object.values(rt.lanes)) l.next = null;
      break;
    }
    for (const n of next) if (supercodeOn(sid) && n !== who && AGENT_NAMES.includes(n)) enqueue(sid, n, msg);
    if (supercodeOn(sid) && after && !ended && !next.includes(after)) enqueue(sid, after, trigger); // the second agent starts once the leader has posted, so it reads the reply first
  }
  lane.busy = false; saveResume(sid); sendWorking();
  drainUserQueue(sid);
  loopCheck(sid, ep).then(() => settle(sid, ep)).catch(() => {});
  if(canNotifyComplete({msg:completed,busy:chatBusy(sid),queued:!!userQueues.get(sid)?.length,cancelled:ep!==rt.epoch || rt.paused || quitting})) alerts.notify('complete',{sid,from:completed.from,text:completed.text});
}

// Reading ~600 MB of CLI logs took 5s+ on the UI thread and froze Relay ("not responding"): scan in a worker thread,
// share one run between callers and reuse the result for a minute (Rescan forces a fresh one)
let usageRun = null, usageAt = 0;
ipcMain.handle('usage:scan', (_e, fresh) => {
  if (usageRun && (!usageAt || (fresh !== true && Date.now() - usageAt < 60000))) return usageRun; // running, or fresh enough
  usageAt = 0;
  const { Worker } = require('worker_threads');
  usageRun = new Promise((res, rej) => {
    const usageOptions={ledgerFile:path.join(DATA,'usage-history.json'),accountUsage:true,codexCommand:settings.codexCmd || 'codex',accountCacheFile:path.join(DATA,'codex-account-usage.json')};
    const w = new Worker(`require(${JSON.stringify(path.join(__dirname, 'usage.js'))}).scan(${JSON.stringify(usageOptions)}).then((r) => require('worker_threads').parentPort.postMessage(r))`, { eval: true });
    w.once('message', (r) => { usageAt = Date.now(); res(r); w.terminate(); });
    w.once('error', (e) => { usageRun = null; rej(e); });
  });
  return usageRun;
});
ipcMain.handle('usage:quota', () => require('./quota').readQuota());

ipcMain.handle('chat:history', (_e, sid) => store.getSession(sid).messages);
ipcMain.handle('chat:export', async (event, sid) => {
  const session = store.getSession(sid);
  const markdown = require('./chat-export')(session);
  const filename = String(session.title || 'Relay chat').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').slice(0,100) || 'Relay chat';
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title:'Export chat as Markdown', defaultPath:filename+'.md', filters:[{name:'Markdown',extensions:['md']}],
  });
  if (result.canceled || !result.filePath) return {canceled:true};
  await fs.promises.writeFile(result.filePath, markdown, 'utf8');
  return {canceled:false};
});
// per-session settings the chat header needs: title, lead (falls back to the global default), project
ipcMain.handle('chat:info', (_e, sid) => {
  const s = store.getSession(sid), p = store.listProjects().find((x) => x.id === s.projectId);
  return { shared: room?.sid === sid ? room.role : null, cowork: !!s.cowork, spend: s.spend || null, reqs: s.reqs || null, supercode:false, easyMode:easyModeOn(sid), chatModels:s.chatModels || {}, chatEffort:s.chatEffort || 'low', mode: modeOf(sid), bypass: bypass.has(sid), title: s.title, lead: s.lead || settings.lead || 'claude', project: p && { name: p.name, path: p.path } };
});
// End task: stop the agents, drop the requirements and close the task (know-how stays), so the next message starts fresh
ipcMain.handle('chat:endTask', (_e, sid) => {
  const rt = RT(sid);
  interruptSession(sid, rt);
  closeTask(sid, rt.reviewRequest || store.getSession(sid).messages.findLast((m) => m.from === 'user')?.text, '');
  Object.assign(rt, { wrapping: false, requests: [], reviewChanges: [], reviewRequestAt: null, reviewRequest: '', building: false, idle: 0 });
  post(sid, 'system', 'Task ended. Your next message starts a new task; what the agents learned about this project is kept.', null, null, { muted: true });
  saveResume(sid);
});
ipcMain.handle('chat:workflow', (_e, sid, enabled) => {
  if (chatBusy(sid)) throw new Error('Wait for this chat to finish before switching modes');
  const session = store.getSession(sid);
  const lead = !enabled && ['spreader','random'].includes(session.lead || settings.lead) ? session.spreadLast || 'codex' : session.lead || settings.lead;
  store.updateSession(sid, {easyMode:!!enabled, lead, cli:{}});
  send('workflow:changed', {sid, easyMode:!!enabled, lead});
  return {sid, easyMode:!!enabled, lead};
});
ipcMain.handle('chat:clear', (_e, sid) => { interruptSession(sid); stopSubs(sid); store.updateSession(sid, { subs: [] }); store.clearSession(sid); const r = RT(sid); r.building = r.awaiting = false; r.leadNow = null; });

// Profile: display name + picture. The renderer gets the picture as a data URL (file:// images may be blocked by the CSP).
const PROFILE_DIR = path.join(DATA, 'profile');
const prof = () => ({ name: 'you', avatar: '', ...settings.profile });
const saveSettings = () => writeText(SETTINGS_FILE, JSON.stringify(settings, null, 2));

// Co-work: link with a partner's Relay (cowork.js). Turns borrowed with /cowork on run here read-only in an empty folder; a shared chat
// room mirrors one chat and its project between both machines (cowork-fs.js): each person's AI works on their own machine.
const coworkFs = require('./cowork-fs');
const COWORK_DIR = path.join(DATA, 'cowork'), UNDO_DIR = path.join(COWORK_DIR, 'undo'), ROOMS_DIR = path.join(COWORK_DIR, 'rooms'), SCRATCH_DIR = path.join(COWORK_DIR, 'scratch');
let pendingRoom = null, change = null; // pendingRoom: invite sent/received but not accepted; change: partner edits being grouped for Undo
const lendOf = (p) => p === 'claude' ? settings.coworkLend?.claude !== false : p === 'codex' && settings.coworkLend?.codex === true;
const coworkState = () => ({ ...cowork.status(), lend: { claude: lendOf('claude'), codex: lendOf('codex') }, lendable: { claude: true, codex: true }, server: settings.coworkServer === true, room: room && { role: room.role, sid: room.sid, peerBusy: room.peerBusy, ready: room.ready }, pending: !!pendingRoom });
const cowork = createCowork({
  sharedRuns: true,
  backgroundRuns: true,
  cancel: (rid) => {
    if (workspaces.cancel(rid)) return;
    if (room?.rid !== rid || !room.runBusy) return;
    room.runCancelled = true;
    for (const p of procs.values()) if (p.sid === room.sid && p.sub === 'cowork') killProc(p, true);
  },
  name: () => prof().name,
  sharing: () => lendOf('claude') || lendOf('codex'),
  lends: (p) => lendOf(p),
  quota: () => require('./quota').readQuota().catch(() => ({})),
  onChange: () => { if (!cowork.linked()) { workspaces.disconnect(); if (room) endRoom(false); } send('cowork:state', coworkState()); },
  onMessage: (m, from) => { if (!workspaces.message(m)) onRoomMessage(m, from); },
  recent: () => settings.coworkRecent || [],
  onJoined: (addr) => { settings.coworkRecent = [addr, ...(settings.coworkRecent || []).filter((x) => x !== addr)].slice(0, 3); saveSettings(); },
  publicAddr: () => settings.coworkPublic || '',
  async serve(provider, prompt, { roomId, workspaceId, attachments } = {}) {
    if (!lendOf(provider)) throw new Error(`Your partner is not sharing their ${provider} right now.`);
    if (isDown(provider)) throw new Error(`${provider} is not available on your partner's machine right now.`);
    const rd = routeFor(provider, 'coding');
    if (roomId || workspaceId) {
      const background = !!workspaceId, active = background ? workspaces.incoming(workspaceId) : room;
      if (!active || (!background && active.rid !== roomId)) throw new Error('This project copy is no longer active. Retry the turn.');
      if (active.error) throw new Error(active.error);
      if (!active.ready) throw new Error('The shared project is still syncing. Try again when it finishes.');
      if (active.runBusy || (active.sid && localBusy(active.sid))) throw new Error('Your partner’s agent is busy. Try again when it finishes.');
      active.runBusy = true; active.runCancelled = false; if (!background) syncBusy();
      try {
        const files = unpackFiles(attachments);
        const historyFiles = (active.sid && sessOf(active.sid)?.messages || []).flatMap(m => m.attachments || []);
        const localFiles = [...historyFiles, ...files].filter(f => f.path).map(f => `${f.name}: ${f.path}`).join('\n');
        const r = await PROV[provider](`You are working in a project copy for your partner. Your local project root is ${active.root}. Resolve project files relative to this folder; paths in the conversation may refer to the other computer. Your file edits are returned to your partner.\n\n${prompt}${localFiles ? '\n\nAttachments on THIS computer (use these paths instead of upload paths in the conversation):\n' + localFiles : ''}`, { attachments: files }, { cwd: active.root, sid: active.sid, quiet: true, nativeCode: true, route: rd, sub: background ? 'cowork:' + workspaceId : 'cowork', isCancelled: () => (background ? workspaces.incoming(workspaceId) !== active : room !== active) || active.runCancelled || !lendOf(provider) });
        return { text: r.text, usage: r.usage };
      } finally {
        if (background) workspaces.completeIncoming(workspaceId);
        else if (room === active) { active.sync.flush(); active.runBusy = false; syncBusy(); drainUserQueue(active.sid); }
      }
    }
    if (provider === 'codex') throw new Error('Start a shared chat first so your partner’s Codex can edit the shared project.');
    fs.mkdirSync(SCRATCH_DIR, { recursive: true });
    const r = await PROV[provider](prompt, null, { cwd: SCRATCH_DIR, quiet: true, readonly: true, textOnly: true, safeReview: true, nativeCode: true, route: rd, sub: 'cowork' });
    return { text: r.text, usage: r.usage };
  },
});
const workspaces = require('./cowork-workspace').createWorkspaces({
  dir: path.join(COWORK_DIR, 'background'),
  send: message => cowork.send(message),
  cancel: id => { for (const process of procs.values()) if (process.sub === 'cowork:' + id) killProc(process, true); },
  onError: error => { for (const [sid, rt] of rts) if (rt.borrowedWorkspace) post(sid, 'system', `Background file transfer: ${error.message}`, null, null, { muted: true }); },
  onFinish: ({ sid, author, id, entries, conflicts }) => {
    if (!sessOf(sid)) return;
    if (entries.length) {
      const changeId = 'c' + id;
      coworkFs.saveChange(UNDO_DIR, changeId, { author, sid, at: Date.now() }, entries);
      post(sid, 'system', `${author}'s AI changed ${entries.length} file${entries.length === 1 ? '' : 's'}: ${entries.slice(0, 4).map(e => e.rel).join(', ')}`, null, null, { coworkUndo: changeId });
    }
    if (conflicts.length) post(sid, 'system', `Kept your newer local edits in ${conflicts.map(f => f.rel).join(', ')}. Partner versions are saved at ${conflicts.filter(f => f.path).map(f => f.path).join(', ') || 'no file: the partner deleted it'}.`, null, null, { muted: true });
  },
});
const REMOTE_NOTE = "You are answering for a teammate whose project files you cannot see or edit. Work only from the conversation below and reply in text (code in fenced blocks); never claim you changed their files.\n\n";
async function remoteRun(sid, seat, mkPrompt, trigger) {
  const user = cowork.peerName(), rd = routeFor(seat, 'coding');
  const shared = room?.sid === sid;
  if (shared && !cowork.status().peer?.sharedRuns) throw new Error('Your partner needs to update Relay to run agents with shared file edits.');
  if (shared && !room.ready) throw new Error('The shared project is still syncing. Try again when it finishes.');
  const background = !shared && cowork.status().peer?.backgroundRuns;
  if (seat === 'codex' && !shared && !background) throw new Error('Update both clients to use background Codex borrowing.');
  if (shared) room.sync.flush();
  const active = shared ? room : null;
  let r;
  const workspaceId = background ? workspaces.start({ root: cwdFor(sid), sid, author: user }) : null;
  if (workspaceId) RT(sid).borrowedWorkspace = workspaceId;
  if (active) active.outgoing = true;
  try { r = await cowork.request(seat, (shared || background ? '' : REMOTE_NOTE) + mkPrompt(false, { resumed: false }), active || workspaceId ? { roomId: active?.rid, workspaceId, attachments: packFiles(trigger?.attachments) } : {}); }
  finally { if (active) active.outgoing = false; if (workspaceId) { if (RT(sid).borrowedWorkspace === workspaceId) RT(sid).borrowedWorkspace = null; const completed = workspaces.finish(workspaceId); if (completed?.error) throw new Error(`Background file transfer failed: ${completed.error}`); } }
  addSpend(sid, `${seat}@${user}`, r.usage); // shown per user in the chat's spend strip
  send('agent:usage', { sid, who: seat, ...r.usage });
  return { text: r.text, said: [], attachments: [], activity: [], usage: r.usage, prov: seat, rd, peer: user };
}

// ---- shared chat room ----
const toPeer = (o) => { try { cowork.send(o); } catch {} };
function packFiles(files) { // images and files travel inside the message (5 MB each, 8 MB per message)
  let budget = 8e6;
  return (files || []).slice(0, 10).map((a) => {
    const o = { name: a.name, size: a.size, type: a.type, previewUrl: a.previewUrl };
    try { if (a.path && inUploads(a.path)) { const st = fs.statSync(a.path); if (st.size <= 5e6 && st.size * 1.4 < budget) { o.b64 = fs.readFileSync(a.path).toString('base64'); budget -= o.b64.length; } } } catch {}
    return o;
  });
}
function unpackFiles(files) {
  fs.mkdirSync(UP, { recursive: true });
  return (Array.isArray(files) ? files : []).slice(0, 10).map((a) => {
    if (!a || typeof a !== 'object') return null;
    const name = path.basename(String(a.name || 'file')).slice(0, 120) || 'file', out = { name, size: +a.size || 0, type: String(a.type || 'application/octet-stream').slice(0, 100) };
    if (typeof a.previewUrl === 'string' && /^data:image\//.test(a.previewUrl) && a.previewUrl.length < 4e5) out.previewUrl = a.previewUrl;
    if (typeof a.b64 !== 'string') return out;
    const buf = Buffer.from(a.b64, 'base64'); if (buf.length > 5e6) return null;
    const file = path.join(UP, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${name.replace(/[^\w.-]+/g, '_').slice(-80)}`);
    writeText(file, buf); return { ...out, path: file, size: buf.length };
  }).filter(Boolean);
}
const packMsg = (m) => { const { attachments, activity, files, ...rest } = m; return { ...rest, ...(attachments?.length && { attachments: packFiles(attachments) }), ...(m.from === 'user' && !m.author && { author: prof().name }) }; };
function shareMsg(m) { toPeer({ t: 'msg', m: packMsg(m) }); }
function syncBusy() { if (!room) return; const b = !!room.runBusy || localBusy(room.sid); if (b !== room.lastBusy) { room.lastBusy = b; toPeer({ t: 'busy', busy: b }); } }
function shareQueue(sid) { if (room?.sid === sid) toPeer({ t: 'queue', items: (userQueues.get(sid) || []).map((i) => ({ text: String(i.text || '').slice(0, 120), n: (i.files || []).length })) }); }

// Partner edits arrive continuously; group them into one change set (4 s quiet) so the chat shows one Undo per burst of work.
function noteChange(applied) {
  change ||= { sid: room.sid, author: cowork.peerName() || 'partner', entries: new Map(), timer: null };
  for (const e of applied) { const old = change.entries.get(e.rel); change.entries.set(e.rel, old ? { ...old, after: e.after } : e); }
  clearTimeout(change.timer); change.timer = setTimeout(closeChange, 4000);
}
function closeChange() {
  if (!change) return;
  const c = change; change = null; clearTimeout(c.timer);
  const entries = [...c.entries.values()], id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  try { coworkFs.saveChange(UNDO_DIR, id, { author: c.author, sid: c.sid, at: Date.now() }, entries); } catch { return; }
  const names = entries.map((e) => e.rel), list = names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
  post(c.sid, 'system', `${c.author}'s AI changed ${names.length} file${names.length === 1 ? '' : 's'}: ${list}`, null, null, { coworkUndo: id, remote: true });
}
function endRoom(notify) {
  const pendingSid = pendingRoom?.sid;
  pendingRoom = null;
  if (!room) { send('cowork:state', coworkState()); if (pendingSid) drainUserQueue(pendingSid); return; }
  if (room.outgoing) cowork.cancel(room.rid);
  closeChange(); room.sync.close();
  const r = room; room = null;
  for (const p of procs.values()) if (p.sid === r.sid && p.sub === 'cowork') killProc(p, true);
  if (notify) toPeer({ t: 'room-end' });
  post(r.sid, 'system', 'Shared chat ended. This chat is no longer synced.', null, null, { muted: true, remote: true });
  send('cowork:state', coworkState()); drainUserQueue(r.sid);
}
// Guest side: the host invited us. Ask first, then keep a disposable copy of the project in our own data folder.
async function offerRoom(m, from) {
  if (room || pendingRoom || typeof m.rid !== 'string') return toPeer({ t: 'room-no' });
  const title = String(m.title || 'Shared chat').slice(0, 80), proj = String(m.project || 'project').slice(0, 60);
  pendingRoom = { guest: true };
  const r = await dialog.showMessageBox({ type: 'question', buttons: ['Join', 'Decline'], defaultId: 0, cancelId: 1, title: 'Shared chat', message: `${from} wants to share a chat with you`, detail: `"${title}" in ${proj}. A copy of the project (without .git, node_modules and secret files) is stored on this computer and your AI works on that copy. Every file change either of you makes is synced to the other, and messages, typing, images and queued messages are shared.` });
  pendingRoom = null;
  if (r.response !== 0 || !cowork.linked()) return toPeer({ t: 'room-no' });
  try {
    const key = `${from}|${m.rid}`, root = path.join(ROOMS_DIR, require('crypto').createHash('sha1').update(key).digest('hex').slice(0, 16));
    fs.mkdirSync(root, { recursive: true });
    const project = store.addProject(root, `${proj} (shared by ${from})`);
    let sid = store.listSessions().map((s) => s.id).find((id) => sessOf(id)?.coworkRoom === key);
    if (sid) store.clearSession(sid); else { sid = store.createSession(project.id, title).id; store.updateSession(sid, { coworkRoom: key }); }
    room = { role: 'guest', sid, rid: m.rid, root, ready: false, peerBusy: false, lastBusy: false, sync: coworkFs.createSync({ root, send: toPeer, allowSnap: true }) };
    toPeer({ t: 'room-ok' });
    send('cowork:state', coworkState());
    send('cowork:open', sid); // both clients land in the same chat
  } catch (e) { toPeer({ t: 'room-no' }); }
}
// Host side: the guest accepted. Send the project copy, the recent chat, then start watching for edits.
function startHostRoom() {
  const { sid } = pendingRoom; pendingRoom = null;
  try {
    room = { role: 'host', sid, rid: sid, ready: true, root: cwdFor(sid), peerBusy: false, lastBusy: false, sync: coworkFs.createSync({ root: cwdFor(sid), send: toPeer }) };
    room.sync.snapshot();
    for (const m of (sessOf(sid)?.messages || []).slice(-100)) toPeer({ t: 'msg', hist: true, m: packMsg(m) });
    room.sync.watch(); syncBusy(); shareQueue(sid);
    post(sid, 'system', `Shared with ${cowork.peerName()}. Their AI edits your files directly; each batch of changes appears here with an Undo button.`, null, null, { muted: true });
  } catch (e) {
    toPeer({ t: 'room-end' }); try { room?.sync.close(); } catch {} room = null;
    post(sid, 'system', `Could not share this chat: ${e.message}`, null, null, { muted: true, remote: true });
  }
  send('cowork:state', coworkState()); drainUserQueue(sid);
}
const MSG_KEYS = ['progress', 'sub', 'via', 'route', 'usage', 'askUser', 'options', 'optionInfo', 'important', 'lead', 'muted', 'failure', 'providers', 'viaAuto', 'auto'];
const AGENT_FROM = /^(claude|codex|antigravity)(:[\w-]{1,30})?$/;
function onRoomMessage(m, from) {
  if (m.t === 'room') return offerRoom(m, from);
  if (m.t === 'room-ok' && pendingRoom && !pendingRoom.guest) return startHostRoom();
  if (m.t === 'room-no' && pendingRoom && !pendingRoom.guest) { const sid = pendingRoom.sid; pendingRoom = null; post(sid, 'system', `${from} declined the shared chat.`, null, null, { muted: true, remote: true }); send('cowork:state', coworkState()); drainUserQueue(sid); return; }
  if (!room) return;
  if (m.t === 'msg') {
    const x = m.m;
    if (!x || typeof x !== 'object' || typeof x.from !== 'string' || !(x.from === 'user' || x.from === 'system' || x.from === 'auto' || AGENT_FROM.test(x.from))) return;
    const agent = AGENT_FROM.test(x.from), extra = { remote: true };
    for (const k of MSG_KEYS) if (x[k] !== undefined) extra[k] = x[k];
    if (typeof x.at === 'number') extra.at = x.at;
    if (x.from === 'user') extra.author = from;
    if (agent && x.peer !== prof().name) { extra.peer = from; if (x.usage && typeof x.usage === 'object' && !m.hist) addSpend(room.sid, `${x.from.split(':')[0]}@${from}`, x.usage); }
    const reply = x.replyTo && typeof x.replyTo === 'object' ? { from: String(x.replyTo.from || ''), at: +x.replyTo.at || 0, text: String(x.replyTo.text || '').slice(0, 200) } : null;
    return post(room.sid, x.from, String(x.text || '').slice(0, 1e5), reply, unpackFiles(x.attachments), extra);
  }
  if (m.t === 'fs') {
    if (m.error) post(room.sid, 'system', `Sync problem on ${from}'s side: ${String(m.error).slice(0, 200)}`, null, null, { muted: true, remote: true });
    const applied = room.sync.apply(m);
    if (m.snapEnd && room.role === 'guest') { room.sync.watch(); room.ready = true; send('cowork:state', coworkState()); drainUserQueue(room.sid); }
    if (room.ready && applied.length) noteChange(applied);
  } else if (m.t === 'typing') send('cowork:typing', { sid: room.sid, name: from });
  else if (m.t === 'busy') { room.peerBusy = !!m.busy; send('cowork:state', coworkState()); if (!room.peerBusy) drainUserQueue(room.sid); }
  else if (m.t === 'queue') send('cowork:peerQueue', { sid: room.sid, name: from, items: (Array.isArray(m.items) ? m.items : []).slice(0, 10).map((i) => ({ text: String(i?.text || '').slice(0, 120), n: +i?.n || 0 })) });
  else if (m.t === 'room-end') endRoom(false);
}

ipcMain.handle('cowork:state', () => coworkState());
// One-time approval: the built-in listener only ever starts after the user clicks Yes here.
ipcMain.handle('cowork:host', async (e) => {
  if (settings.coworkServer !== true) {
    const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type: 'question', buttons: ['Yes, allow', 'No'], defaultId: 0, cancelId: 1, title: 'Co-work', message: 'Allow Relay to accept co-work connections on this computer?', detail: 'Relay starts a small built-in server so a partner with your 9-digit code can link with you. Only someone with the current code can connect, everything is encrypted, and five wrong guesses retire the code. You can stop it any time.' });
    if (r.response !== 0) return coworkState();
    settings.coworkServer = true; saveSettings();
  }
  await cowork.host(); return coworkState();
});
ipcMain.handle('cowork:reset', async () => { await cowork.reset(); return coworkState(); });
ipcMain.handle('chat:cowork', (_e, sid, on) => { store.updateSession(sid, { cowork: !!on }); return !!on; });
ipcMain.handle('cowork:join', async (_e, code) => { await cowork.join(code); return coworkState(); });
ipcMain.handle('cowork:stop', () => { endRoom(true); cowork.stop(); return coworkState(); });
ipcMain.handle('cowork:leave', () => { endRoom(true); cowork.leave(); return coworkState(); });
ipcMain.handle('cowork:lend', (_e, provider, on) => {
  if (provider !== 'claude' && provider !== 'codex') throw new Error('Unknown provider');
  settings.coworkLend = { ...settings.coworkLend, [provider]: !!on };
  if (!on) for (const p of procs.values()) if (p.sub?.startsWith('cowork') && p.label.startsWith(provider)) killProc(p, true);
  saveSettings(); cowork.sharingChanged(); send('cowork:state', coworkState()); return coworkState();
});
ipcMain.handle('cowork:typing', (_e, sid) => { if (room?.sid === sid) toPeer({ t: 'typing' }); });
ipcMain.handle('cowork:unshare', () => { endRoom(true); return coworkState(); });
ipcMain.handle('cowork:share-chat', async (e, sid) => {
  if (!cowork.linked()) throw new Error('Link with your partner first (Settings → Co-work).');
  if (room || pendingRoom) throw new Error('A chat is already shared. Use /cowork unshare first.');
  const p = cwdFor(sid), name = cowork.peerName();
  const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type: 'warning', buttons: ['Share and allow edits', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Share this chat', message: `Let ${name} work in this chat and edit your project files?`, detail: `A copy of "${path.basename(p)}" (without .git, node_modules and secret files like .env or keys) is sent to ${name}. Their AI, using their own subscription, works on that copy and every change is applied to your files straight away. Each batch of changes is posted in the chat with an Undo button. Stop any time with /cowork unshare.` });
  if (r.response !== 0) return coworkState();
  pendingRoom = { sid };
  toPeer({ t: 'room', rid: sid, title: sessOf(sid)?.title, project: path.basename(p) });
  setTimeout(() => { if (pendingRoom?.sid === sid) { pendingRoom = null; post(sid, 'system', `${name} did not answer the shared chat invite.`, null, null, { muted: true, remote: true }); send('cowork:state', coworkState()); drainUserQueue(sid); } }, 60000).unref?.();
  send('cowork:state', coworkState()); return coworkState();
});
ipcMain.handle('cowork:undo', (_e, id) => {
  const ch = readJSON(path.join(UNDO_DIR, String(id).replace(/[^\w-]/g, ''), 'change.json'), null);
  if (!ch) throw new Error('That change is no longer available.');
  const r = coworkFs.undoChange(UNDO_DIR, id, cwdFor(ch.sid));
  if (room?.sid === ch.sid) room.sync.push(r.restored);
  post(ch.sid, 'system', `Undid ${r.restored.length} file${r.restored.length === 1 ? '' : 's'} from ${ch.author}'s changes${r.skipped.length ? ` (kept ${r.skipped.length} you changed since: ${r.skipped.slice(0, 3).join(', ')})` : ''}.`, null, null, { muted: true });
  return r;
});
app.on('before-quit', () => { cowork.stop(); mobile?.stop(); mcpServer?.stop(); });

// ---- MCP server (mcp.js): other tools connect to Relay over localhost to start sessions, send messages and read chats ----
const { createMcp } = require('./mcp');
let mcpServer = null;
const mcpState = () => ({ running: !!mcpServer && mcpServer.status().running, url: mcpServer ? mcpServer.status().url : `http://127.0.0.1:${settings.mcpPort || 7717}/mcp`, token: settings.mcpToken || '', port: settings.mcpPort || 7717, tools: mcpServer ? mcpServer.tools : [] });
async function startMcp() {
  if (!settings.mcpToken) { settings.mcpToken = require('crypto').randomBytes(24).toString('base64url'); saveSettings(); }
  mcpServer = mcpServer || createMcp({ port: settings.mcpPort || 7717, token: settings.mcpToken, version: app.getVersion(), invoke: async (ch, args) => { const fn = ipcHandlers.get(ch); if (!fn) throw new Error('Unknown request'); return fn({ sender: null }, ...args); } });
  await mcpServer.start();
  send('mcp:state', mcpState());
}
ipcMain.handle('mcp:state', () => mcpState());
ipcMain.handle('mcp:start', async () => { settings.mcpOn = true; saveSettings(); await startMcp(); return mcpState(); });
ipcMain.handle('mcp:stop', () => { settings.mcpOn = false; saveSettings(); mcpServer?.stop(); send('mcp:state', mcpState()); return mcpState(); });
ipcMain.handle('mcp:rotate', async () => { settings.mcpToken = require('crypto').randomBytes(24).toString('base64url'); saveSettings(); if (mcpServer) { mcpServer.stop(); mcpServer = null; if (settings.mcpOn) await startMcp(); } return mcpState(); });
if (settings.mcpOn) app.whenReady().then(() => startMcp().catch((e) => console.error('MCP server failed to start:', e.message)));

// ---- phone access (mobile.js): the same app on a paired phone, served from this computer on the local network ----
mobile = createMobile({
  root: path.join(__dirname, 'renderer-dist'), uploads: UP,
  invoke: async (ch, args) => { const fn = ipcHandlers.get(ch); if (!fn) throw new Error('Unknown request'); return fn({ sender: null }, ...args); },
  approve: async ({ name, ip }) => (await dialog.showMessageBox({ type: 'question', buttons: ['Allow', 'Deny'], defaultId: 1, cancelId: 1, title: 'Phone access', message: `Allow ${name} to connect to Relay?`, detail: `It scanned your QR code (from ${ip}). Until you remove it in Settings → Phone it can chat with your agents, including letting them edit files on this computer.` })).response === 0,
  load: () => settings.mobileDevices || [],
  save: (list) => { settings.mobileDevices = list; saveSettings(); },
  onChange: () => send('mobile:state', mobileState()),
});
const mobileState = () => ({ ...mobile.status(), approved: settings.mobileServer === true });
ipcMain.handle('mobile:state', () => mobileState());
// One-time approval to open the local web server; after that Start just opens it. Returns a fresh QR link.
ipcMain.handle('mobile:start', async (e) => {
  if (settings.mobileServer !== true) {
    const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type: 'question', buttons: ['Yes, allow', 'No'], defaultId: 0, cancelId: 1, title: 'Phone access', message: 'Let Relay open a page for your phone on this network?', detail: 'Relay starts a small web server on your local network. A phone can only use it after scanning your QR code and you approving that device, and it can only chat (no settings, files or terminal). Use it on a Wi-Fi you trust. You can turn it off any time.' });
    if (r.response !== 0) return mobileState();
    settings.mobileServer = true;
  }
  settings.mobileOn = true; saveSettings();
  await mobile.start(); return { ...mobileState(), pair: mobile.pair() };
});
ipcMain.handle('mobile:pair', () => ({ ...mobileState(), pair: mobile.pair() }));
ipcMain.handle('mobile:rename', (_e, id, name) => { mobile.rename(String(id), name); return mobileState(); });
ipcMain.handle('mobile:revoke', (_e, id) => { mobile.revoke(String(id)); return mobileState(); });
ipcMain.handle('mobile:stop', () => { settings.mobileOn = false; saveSettings(); mobile.stop(); return mobileState(); });
const AV_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
function profileOut() {
  const p = prof();
  let avatar = '';
  try { avatar = `data:${AV_MIME[path.extname(p.avatar).slice(1)]};base64,${fs.readFileSync(p.avatar).toString('base64')}`; } catch {}
  return { name: p.name, avatar };
}
ipcMain.handle('profile:get', profileOut);
ipcMain.handle('profile:setName', (_e, name) => { settings.profile = { ...prof(), name: String(name || '').trim().slice(0, 32) || 'you' }; saveSettings(); return profileOut(); });
ipcMain.handle('profile:setAvatar', (_e, name, b64) => {
  try { for (const f of fs.readdirSync(PROFILE_DIR)) if (f.startsWith('avatar.')) fs.rmSync(path.join(PROFILE_DIR, f), { force: true }); } catch {}
  let file = '';
  if (name) {
    const ext = path.extname(String(name)).slice(1).toLowerCase();
    if (!AV_MIME[ext]) throw new Error('Pick a png, jpg, webp or gif image');
    const buf = Buffer.from(String(b64), 'base64');
    if (buf.length > 5e6) throw new Error('Picture is over 5 MB');
    file = path.join(PROFILE_DIR, 'avatar.' + ext);
    writeText(file, buf);
  }
  settings.profile = { ...prof(), avatar: file }; saveSettings(); return profileOut();
});
const inUploads = (p) => { const r = path.relative(UP, path.resolve(String(p))); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
const IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' };
ipcMain.handle('chat:attach', (_e, name, b64) => {
  if (String(b64).length > 25e6 * 4 / 3 + 8) throw new Error(`${name} is over the 25 MB limit`);
  const buf = Buffer.from(String(b64), 'base64');
  if (buf.length > 25e6) throw new Error(`${name} is over the 25 MB limit`);
  const orig = path.basename(String(name)), safe = orig.replace(/[^\w.-]+/g, '_').slice(-80) || 'file';
  const file = path.join(UP, `${Date.now()}-${safe}`);
  writeText(file, buf);
  // Persist a small, self-contained preview so the queue survives a missing file URL.
  let previewUrl = '';
  try {
    const image = nativeImage.createFromBuffer(buf);
    if (!image.isEmpty()) {
      const { width, height } = image.getSize();
      previewUrl = image.resize({ ...(width >= height ? { width: Math.min(width, 160) } : { height: Math.min(height, 160) }), quality: 'good' }).toDataURL();
    }
  } catch { /* A file without a decodable thumbnail can still be attached. */ }
  return { name: orig, path: file, size: buf.length, type: IMG[path.extname(orig).slice(1).toLowerCase()] || 'application/octet-stream', previewUrl };
});
// Runs `code .` in the chat's folder; `code` is a .cmd shim on Windows, so it needs a shell. No user text reaches the command line.
ipcMain.handle('chat:vscode', (_e, sid) => new Promise((resolve, reject) => {
  const p = spawn('code', ['.'], { cwd: cwdFor(sid), shell: true, windowsHide: true, stdio: 'ignore' });
  p.once('error', () => reject(new Error('Could not start VS Code.')));
  p.once('exit', (c) => (c ? reject(new Error('VS Code is not installed, or its "code" command is not on your PATH.')) : resolve(true)));
}));
ipcMain.handle('chat:open',(_e, p) => { if (inUploads(p)) return shell.openPath(path.resolve(p)); });
const userQueues = {
  get: (sid) => { try { return store.getSession(sid).queuedMessages || []; } catch { return []; } },
  set: (sid, items) => store.updateSession(sid, { queuedMessages: items }),
  delete: (sid) => store.updateSession(sid, { queuedMessages: [] }),
};
const drainingUserQueue = new Set();
const queueUpdate = (sid) => { send('chat:queue', { sid, items: (userQueues.get(sid) || []) }); shareQueue(sid); };
const chatBusy = (sid) => localBusy(sid) || pendingRoom?.sid === sid || (room?.sid === sid && (room.peerBusy || room.runBusy || !room.ready)); // in a shared room only one person's AI works at a time
const localBusy = (sid) => RT(sid).selecting || Object.values(RT(sid).lanes).some((l) => l.busy || l.next) || subsOf(sid).some(subLive);
function drainUserQueue(sid) {
  if (quitting || restoringSessions || drainingUserQueue.has(sid)) return;
  const q = userQueues.get(sid);
  if (!q?.length || chatBusy(sid)) return;
  // Dispatch starts lanes synchronously; lock the dequeue so parallel lane completions can't
  // both claim a queued message before chatBusy() reflects the new work.
  drainingUserQueue.add(sid);
  try {
    const item = q.shift(); userQueues.set(sid, q); queueUpdate(sid);
    dispatchUser(sid, item);
  } finally { drainingUserQueue.delete(sid); }
}
const WRAP = /\b(wrap(?:\s*it)?[\s-]*up|finish up|let'?s see (?:it|the changes))\b/i;
// Spreader: one normal agent run per message, on the subscription with the most quota left.
const easyModeOn = sid => sessOf(sid)?.easyMode ?? !!sessOf(sid)?.supercode;
const isSpreader = (sid) => easyModeOn(sid) && ['spreader', 'random'].includes(sessOf(sid)?.lead || settings.lead);
const SPREAD_ASK = require('./easycode-design').easyCodePrompt(require('./easycode-design').ensureDesignSkill(DATA));
async function spreadTo(sid) {
  const sess = sessOf(sid), avail = AGENT_NAMES.filter((p) => !isDown(p));
  const prev = sess?.messages?.findLast((x) => AGENT_NAMES.includes(x.from));
  const quota = await require('./quota').readQuota({fresh:true}).catch(() => ({}));
  const theirs = sess?.cowork ? cowork.peerQuota() : null; // per chat: /cowork on // the co-work partner's subscriptions compete as extra providers: peer:claude, peer:codex
  for (const k of ['claude', 'codex']) if (theirs?.[k] && (k !== 'codex' || cowork.status().peer?.backgroundRuns || (room?.sid === sid && cowork.status().peer?.sharedRuns))) { quota['peer:' + k] = theirs[k]; avail.push('peer:' + k); }
  // Keep question context unless that provider has exhausted a reported limit.
  if (prev?.askUser && avail.includes(prev.from) && pickProvider(quota,[prev.from])) return prev.from;
  const p = pickProvider(quota, avail, sess?.spreadLast, sess?.spreadBalance);
  if (!p) throw new Error('No provider currently has quota available. Wait for a limit to reset.');
  const balance = sess?.spreadBalance;
  const keep = p === sess?.spreadLast && canKeepBalance(quota,p,balance);
  try { store.updateSession(sid, { spreadLast: p, spreadBalance: keep ? balance : balanceFor(quota,avail,p) }); } catch {}
  RT(sid).remote = p.startsWith('peer:');
  return p.replace(/^peer:/, '');
}
function enqueueSpreader(sid,trigger) {
  const rt=RT(sid), epoch=rt.epoch; rt.selecting=true; rt.selectionTrigger=trigger; saveResume(sid); sendWorking();
  return spreadTo(sid).then(p=>{if (!quitting && rt.epoch===epoch) enqueue(sid,p,trigger,null,true,{user:true});})
        .catch(error=>{if(rt.epoch===epoch)post(sid,'system','Could not select a provider.',null,null,{failure:formatFailureInfo(error.message,'spreader')});})
        .finally(()=>{if(rt.epoch===epoch){rt.selecting=false;rt.selectionTrigger=null;saveResume(sid);sendWorking();drainUserQueue(sid);}});
}
function dispatchUser(sid, { text, files, reply, cmd }) {
  const sess = store.getSession(sid), rt = RT(sid); // throws on an unknown session
  rt.cmd = cmd || null; // boss/loop flags for this message, applied when the agent turn starts
  const m = post(sid, 'user', text, reply, files);
  if (!supercodeOn(sid)) {
    const selected=sess.lead || settings.lead;
    rt.turns=0; rt.paused=false; rt.awaiting=false;
    // a new task (not an answer to the agent's question) starts with an empty progress bar
    const answering=sessOf(sid)?.messages?.slice(0,-1).findLast(x=>AGENT_NAMES.includes(x.from))?.askUser;
    if (!answering && reqsOf(sid)) setReqs(sid,null);
    if (isSpreader(sid)) {
      enqueueSpreader(sid,m);
      return;
    }
    const peerSeat = /^peer:(claude|codex)$/.exec(selected)?.[1]; // the partner's agent picked in the lead menu
    if (peerSeat && cowork.peerQuota()?.[peerSeat]) rt.remote = true;
    else if (peerSeat) { rt.remote = false; post(sid, 'system', `${cowork.peerName() || 'Your partner'}'s ${peerSeat} is not available right now. Reconnect or choose one of your own agents.`, null, null, { muted: true }); return; }
    enqueue(sid,AGENT_NAMES.includes(selected) ? selected : peerSeat || 'codex',m,null,true,{user:true});
    return;
  }
}
ipcMain.handle('chat:queue', (_e, sid) => { drainUserQueue(sid); return userQueues.get(sid); });
ipcMain.handle('chat:queue-edit', (_e, sid, id, text, files) => {
  const q = userQueues.get(sid), item = q.find((x) => x.id === id);
  if (!item) return false;
  const attachments = files === undefined ? item.files : files;
  if (attachments !== undefined && !Array.isArray(attachments)) throw new Error('Invalid attachments.');
  if (typeof text !== 'string' || (!text.trim() && !attachments?.length)) throw new Error('Enter a message or keep an attachment.');
  item.text = text;
  item.files = attachments || [];
  userQueues.set(sid, q); queueUpdate(sid);
  return true;
});
ipcMain.handle('chat:queue-delete', (_e, sid, id) => {
  const q = userQueues.get(sid), remaining = q.filter((item) => item.id !== id);
  if (remaining.length === q.length) return false;
  userQueues.set(sid, remaining); queueUpdate(sid);
  return true;
});
ipcMain.handle('chat:queue-send', (_e, sid, id) => {
  const q = userQueues.get(sid) || [], i = q.findIndex((x) => x.id === id);
  if (i < 0) return false;
  // Move it to the front and let it start when the current work finishes, so nothing in progress gets corrupted.
  const [item] = q.splice(i, 1); q.unshift(item); userQueues.set(sid, q); queueUpdate(sid);
  drainUserQueue(sid); // starts now if idle, otherwise the lane that finishes last drains it
  return true;
});
ipcMain.handle('chat:queue-interrupt-send', (_e, sid, id) => {
  const q = userQueues.get(sid) || [], i = q.findIndex((x) => x.id === id);
  if (i < 0) return false;
  const [item] = q.splice(i, 1); q.unshift(item); userQueues.set(sid, q); queueUpdate(sid);
  const rt = RT(sid);
  interruptSession(sid, rt);
  drainUserQueue(sid); // waits until active lane promises unwind
  return true;
});
ipcMain.handle('notify:test', (_e,kind) => {
  if(!['question','complete','failure'].includes(kind))throw new Error('Unknown alert');
  alerts.notify(kind,{from:'Relay',text:kind==='question'?'This is the input-request tone.':kind==='failure'?'This is the failure tone.':'This is the completion tone.'});
});
ipcMain.handle('notify:clearQuestion', () => {
  clearQuestionAlert();
  return true;
});
// options {boss, loop, loopMax} from the UI toggles; "/boss" "/loop" text prefixes still work
const cmdFrom = (text, o = {}) => { const c = BL.parseCommand(text), ap = !!o.autopilot; return { autopilot: ap, boss: c.boss || !!o.boss || c.loop || !!o.loop || ap, loop: c.loop || !!o.loop || ap, loopMax: Math.trunc(+o.loopMax) || (ap ? 12 : null), runTests: ap ? true : typeof o.runTests === 'boolean' ? o.runTests : undefined, goal: c.goal || String(text).trim() }; };
ipcMain.handle('chat:send', (_e, sid, text, attachments = [], options = {}) => {
  clearQuestionAlert();
  const sess = store.getSession(sid);
  const files = (Array.isArray(attachments) ? attachments : []).filter((a) => a && inUploads(a.path)).map(({ name, path: p, size, type, previewUrl }) => ({ name, path: p, size, type, previewUrl }));
  if (typeof text !== 'string' || (!text.trim() && !files.length)) throw new Error('Enter a message or keep an attachment.');
  const target = options.reply && sess.messages.find((m) => m.at === options.reply.at && m.from === options.reply.from);
  const cmd = cmdFrom(text, options); if (cmd.goal) text = cmd.goal;
  const item = { text, files, reply: target ? ref(target) : null, cmd };
  const instant = !files.length && (conversationReply(text) !== null);
  if (quitting || restoringSessions || (!instant && options.queue !== false && (chatBusy(sid) || userQueues.get(sid).length))) {
    const q = userQueues.get(sid) || []; q.push({ ...item, id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), queuedAt: Date.now() }); userQueues.set(sid, q); queueUpdate(sid);
    drainUserQueue(sid);
    return { queued: true };
  }
  dispatchUser(sid, item);
});
ipcMain.handle('chat:interrupt-send', (_e, sid, text, attachments = [], options = {}) => {
  clearQuestionAlert();
  const sess = store.getSession(sid);
  const files = (Array.isArray(attachments) ? attachments : []).filter((a) => a && inUploads(a.path)).map(({ name, path: p, size, type, previewUrl }) => ({ name, path: p, size, type, previewUrl }));
  if (typeof text !== 'string' || (!text.trim() && !files.length)) throw new Error('Enter a message or keep an attachment.');
  const target = options.reply && sess.messages.find((m) => m.at === options.reply.at && m.from === options.reply.from);
  const q = userQueues.get(sid) || [];
  const cmd = cmdFrom(text, options); if (cmd.goal) text = cmd.goal;
  q.unshift({ text, files, reply: target ? ref(target) : null, cmd, id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), queuedAt: Date.now() });
  userQueues.set(sid, q); queueUpdate(sid);
  const rt = RT(sid);
  interruptSession(sid, rt);
  drainUserQueue(sid); // waits until active lane promises unwind
  return { queued: true, interrupted: true };
});
ipcMain.handle('chat:mode', (_e, sid, mode) => {
  if (!['auto', 'super', 'manual', 'edits', 'plan'].includes(mode)) return;
  setMode(sid, mode);
});
ipcMain.handle('chat:retry', async (_e, sid, targetProv) => {
  if (chatBusy(sid)) throw new Error('Agents are currently busy.');
  const sess = store.getSession(sid);
  if (!sess) throw new Error('Session not found.');
  const lastUser = sess.messages.slice().reverse().find((m) => m.from === 'user');
  if (!lastUser) throw new Error('No user message to retry.');
  if (targetProv) {
    sess.lead = targetProv;
    store.updateSession(sid, { lead: targetProv });
  }
  const rt = RT(sid);
  rt.epoch++;
  rt.turns = 0; rt.paused = false; rt.escalations = 0; rt.building = false; rt.awaiting = false;
  if (isSpreader(sid)) return enqueueSpreader(sid,lastUser).then(()=>true);
  const target = targetProv || sess.lead || settings.lead || 'claude';
  const { first, after, lead } = supercodeOn(sid) ? route(lastUser.text, target, rt.building, Math.random, !reqsOf(sid)?.items?.length) : { first:[AGENT_NAMES.includes(target) ? target : 'claude'], after:null, lead:null };
  rt.planningRecipients = first;
  rt.leadNow = lead || null;
  for (const who of first) enqueue(sid, who, lastUser, after, who === lead);
  return true;
});
ipcMain.handle('chat:bypass', (_e, sid, on) => { on ? bypass.add(sid) : bypass.delete(sid); send('chat:mode', { sid, mode: modeOf(sid), bypass: bypass.has(sid) }); }); // the renderer shows the confirm dialog first
ipcMain.handle('chat:stop', (_e, sid) => {
  const rt = RT(sid);
  // Queued messages survive a stop: each lane drains the queue once its killed turn unwinds.
  interruptSession(sid, rt);
  drainUserQueue(sid); // nothing was running: send the next queued message now
});

function interruptSession(sid, rt = RT(sid)) {
  if (rt.borrowedWorkspace) cowork.cancel(rt.borrowedWorkspace);
  if (room?.sid === sid && room.outgoing) cowork.cancel(room.rid);
  rt.epoch++; rt.selecting=false; rt.selectionTrigger=null;
  stopLoop(sid); if (rt.boss) setBoss(sid, false);
  for (const l of Object.values(rt.lanes)) l.next = null;
  for (const p of procs.values()) if (p.sid === sid) killProc(p,true);
  stopSubs(sid);
  if(restoringSessions) { try { store.updateSession(sid,{resume:null}); } catch {} }
  else saveResume(sid);
}

require('./plugins').register(ipcMain, { shell, HOME, cwdFor, cmds: () => ({ claude: settings.claudeCmd, codex: settings.codexCmd }) });
ipcMain.handle('rules:get', () => Object.fromEntries(Object.entries(RULE_FILES).map(([k, f]) => [k, { path: f, text: readText(f) }])));
ipcMain.handle('rules:save', (_e, key, text) => { if (RULE_FILES[key]) writeText(RULE_FILES[key], text); });

const agentPath = (name) => {
  if (!/^[\w.-]+$/.test(name)) throw new Error('Name may only use letters, digits, - _ .');
  return path.join(AGENTS_DIR, name + '.md');
};
ipcMain.handle('agents:list', () => {
  let files = [];
  try { files = fs.readdirSync(AGENTS_DIR).filter((f) => f.endsWith('.md')); } catch {}
  return files.map((f) => {
    const text = readText(path.join(AGENTS_DIR, f));
    const desc = (text.match(/^description:\s*(.*)$/m) || [])[1] || '';
    const model = (text.match(/^model:\s*(.*)$/m) || [])[1] || 'inherit';
    return { name: f.slice(0, -3), desc, model, text };
  });
});
ipcMain.handle('agents:save', (_e, name, text) => writeText(agentPath(name), text));
ipcMain.handle('agents:delete', (_e, name) => fs.rmSync(agentPath(name), { force: true }));
ipcMain.handle('agents:run', async (_e, name, task) => {
  agentPath(name); // validates
  const sid = store.getActive(); // a subagent task runs in, and reports to, the open session
  if (!sid) throw new Error('Open or create a session first');
  post(sid, 'user', `[task for subagent ${name}] ${task}`);
  try {
    const rd = routeFor('claude', 'other');
    const { text: out, usage } = await claudeRun(`subagent ${name}`, `claude:${name}`, `${forcedLine()}Use the ${name} subagent to do this task, then report its result:\n\n${task}`, ctxFor(sid, rd));
    post(sid, `claude:${name}`, out, null, null, { ...(usage && { usage }), route: rd.meta });
    if (usage) send('agent:usage', { sid, who: `claude:${name}`, ...usage });
  } catch (e) {
    const errStr = e.raw || e.message;
    if (!e.cancelled && isLimitError(errStr)) markDown('claude', errStr);
    const failure = formatFailureInfo(errStr, 'claude');
    failure.title = `Subagent ${name} failed`;
    post(sid, 'system', `subagent ${name} failed: ${failure.message}`, null, null, { failure });
  }
});

ipcMain.handle('procs:list', procList);
function killProc(p, cancelled = false) {
  if (cancelled) p.cancelled = true;
  if (p.abort) return p.abort();
  // shell:true spawns cmd.exe on Windows; kill the whole tree or the agent keeps running
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(p.child.pid), '/T', '/F']);
  else p.child.kill();
}
ipcMain.handle('procs:kill', (_e, id) => { const p = procs.get(id); if (p) killProc(p); });

ipcMain.handle('limits:get', limitState);
ipcMain.handle('limits:clear', (_e, which) => { for (const p of which ? [which] : AGENT_NAMES) if (p in down) down[p] = 0; bothPosted = 0; try { writeText(SETTINGS_FILE, JSON.stringify(settings, null, 2)); } catch {} send('limits:state', limitState()); return limitState(); }); // "Retry now" (spec: clears down.claude; codex expiry is by time)
ipcMain.handle('settings:get', () => ({ ...settings, connections: undefined, mobileDevices: undefined })); // connection keys stay in the main process
ipcMain.handle('settings:limits', () => LIMITS);
ipcMain.handle('settings:pickFolder', async () => { const r = await dialog.showOpenDialog({ properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0] || null; });
models.register(ipcMain, { get: () => settings, save: () => writeText(SETTINGS_FILE, JSON.stringify(settings, null, 2)), cmds: () => ({ claude: settings.claudeCmd, codex: settings.codexCmd, antigravity: settings.antigravityCmd }) });
ipcMain.handle('prices:get', () => readJSON(path.join(__dirname, 'prices.json'), {}));
let generatingTheme=null;
ipcMain.handle('themes:generate', () => {
  if (generatingTheme) return generatingTheme;
  generatingTheme=(async()=>{
    const {parseTheme,themePrompt}=require('./theme-generator');
    const prompt=themePrompt(), routes=initialWorkerRoutes(settings.routes, settings.taskMaxModel);
    let lastError;
    for(const provider of ['codex','claude','antigravity'].filter(provider=>!isDown(provider))) {
      try {
        const route={extra:argsFor(provider,'coding',routes,''),meta:{phase:'theme',...routes[provider].coding}};
        const result=await PROV[provider](prompt,null,{cwd:HOME,quiet:true,readonly:true,safeReview:true,nativeCode:true,route,sub:'theme-generation'});
        return parseTheme(result.text);
      } catch(error) {lastError=error; if(isLimitError(error.message)) markDown(provider,error.message); if(error.cancelled) throw error;}
    }
    throw new Error(lastError ? `Theme generation failed: ${lastError.message}` : 'No AI provider is available. Connect a provider in Settings and try again.');
  })().finally(()=>{generatingTheme=null;});
  return generatingTheme;
});
ipcMain.handle('settings:save', (_e, s) => { settings = { ...DEFAULTS, ...settings, ...s, down, connections: settings.connections }; settings.routes = mergeRoutes(settings.routes); writeText(SETTINGS_FILE, JSON.stringify(settings, null, 2)); });

// Every window is a full Relay view; each one opens its own session, and all of them get every event (renderers filter by session).
// `win` stays the first/main window for the few things that need one.
// Windows leaves the acrylic backdrop dead (a black window) after fullscreen and nothing repairs that in place, so the window is rebuilt with the same bounds.
function rebuildWindow(old) {
  if (process.platform !== 'win32' || old.isDestroyed()) return;
  const bounds = old.getBounds(), maximized = old.isMaximized();
  const fresh = createWindow();
  fresh.setBounds(bounds); if (maximized) fresh.maximize();
  fresh.webContents.once('did-finish-load', () => setTimeout(() => { if (!old.isDestroyed()) old.destroy(); win = fresh; }, 400));
}
function createWindow() {  const w = new BrowserWindow({
    icon: path.join(__dirname, 'assets', 'relay.ico'),
    width: 1400, height: 900, minWidth: 760, minHeight: 600, backgroundColor: '#00000000', title: 'Relay',
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' } : {}),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#d5dfef', height: 54 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, webviewTag: true },
  });
  // closing the last window hides Relay to the tray (agents keep working); the tray's Exit quits for real
  w.on('close', (e) => { if (!quitting && tray && BrowserWindow.getAllWindows().every((x) => x === w || x.isDestroyed())) { e.preventDefault(); w.hide(); } });
  if(process.env.RELAY_TEST_DATA_DIR && !app.isPackaged) { w.on('page-title-updated',e=>e.preventDefault()); w.setTitle('Relay - Test'); }
  w.setMenuBarVisibility(false);
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('context-menu', (_event, params) => {
    if (params.mediaType !== 'image' || !params.srcURL) return;
    Menu.buildFromTemplate([
      { label: 'Copy Image', enabled: params.hasImageContents, click: () => w.webContents.copyImageAt(params.x, params.y) },
      { label: 'Save Image As…', click: () => w.webContents.downloadURL(params.srcURL) },
    ]).popup({ window: w });
  });
  // the app window only ever shows index.html; the Browser panel's <webview> gets no preload and no node
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  w.webContents.on('will-attach-webview', (_e, prefs) => { delete prefs.preload; Object.assign(prefs, { nodeIntegration: false, contextIsolation: true, sandbox: true }); });
  // Ctrl+Shift+R: restart Relay without losing running work (Ctrl+R still just reloads the window). Ctrl+Shift+N: another window.
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !i.control || !i.shift) return;
    const k = i.key.toLowerCase();
    if (k === 'r') { e.preventDefault(); restartRelay('you'); }
    if (k === 'n') { e.preventDefault(); createWindow(); }
  });
  w.on('closed', () => { if (w === win) win = BrowserWindow.getAllWindows()[0] || null; });
  w.on('focus', () => clearQuestionAlert());
  // Windows drops the acrylic backdrop while a window is fullscreen. The page shows a solid blue theme meanwhile, and the window is rebuilt on the way back.
  const tellFullscreen = (on) => { if (!w.isDestroyed()) w.webContents.send('window:fullscreen', on); };
  w.on('enter-full-screen', () => tellFullscreen(true));
  w.on('leave-full-screen', () => { if (process.platform === 'win32') rebuildWindow(w); else tellFullscreen(false); });
  w.webContents.on('did-finish-load', () => tellFullscreen(w.isFullScreen()));  // React renderer (npm run build:ui); the legacy index.html remains until every screen is ported
  const built = path.join(__dirname, 'renderer-dist', 'index.html');
  w.loadFile(fs.existsSync(built) && !process.env.RELAY_LEGACY_UI ? built : path.join(__dirname, 'index.html'));
  if (!win) win = w;
  return w;
}
app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return;
  require('./updater').init({ ipcMain, send, prepareInstall: () => saveAllResume('you') });
  if (settings.mobileServer === true && settings.mobileOn === true) mobile.start().catch(() => {}); // it was on when Relay last closed
  models.detect({ claude: settings.claudeCmd, codex: settings.codexCmd, antigravity: settings.antigravityCmd }).then((d) => { for (const [k, ok] of Object.entries(d.cli)) if (!ok) missing.add(k); }).catch(() => {});
  createWindow().webContents.once('did-finish-load', () => setTimeout(resumeSessions, 1500)); // let the renderer settle, then restart interrupted work
});
app.on('before-quit', () => { if (!quitting) for (const meta of store.listSessions()) if (rts.has(meta.id)) saveResume(meta.id); quitting = true; panels.killAll(); if (proxyProcess) { try { proxyProcess.kill(); } catch {} } });
app.on('window-all-closed', () => app.quit());
// Tray: click shows Relay; the menu shows what's running and your 5h usage, and Exit is the real quit
let tray = null;
function showApp() { const w = BrowserWindow.getAllWindows()[0]; if (!w) return createWindow(); if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
async function trayMenu() {
  if (!tray) return;
  const q = await require('./quota').readQuota().catch(() => ({}));
  const pct = (p) => { const x = q?.[p]?.windows?.[0]; return x && !x.budget ? Math.round(x.used) + '%' : 'unknown'; };
  const busy = [...rts.values()].filter((rt) => Object.values(rt.lanes).some((l) => l.busy)).length;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show Relay', click: showApp },
    { type: 'separator' },
    { label: busy ? `${busy} chat${busy === 1 ? '' : 's'} working` : 'Agents idle', enabled: false },
    { label: `Claude · 5h ${pct('claude')}`, enabled: false },
    { label: `Codex · 5h ${pct('codex')}`, enabled: false },
    { type: 'separator' },
    { label: 'Exit', click: () => app.quit() },
  ]));
  tray.setToolTip(busy ? `Relay · ${busy} working` : 'Relay');
}
app.whenReady().then(() => {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'relay.ico')));
  tray.on('click', showApp);
  trayMenu(); setInterval(trayMenu, 30000);
});
