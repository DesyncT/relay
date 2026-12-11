// Lag check: node demo-ui/check-perf.js. Isolated data, no AI calls. Env: PERF_UI=<dir>/index.html to measure another copy, PERF_SAVE=1 to write the baseline.
// Limits: frame p95 <= 20 ms, no task > 50 ms, update cost >= 50% below the saved baseline (when one exists), a 2,000-message chat opens in < 300 ms.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-perf-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-perf-project-'));
const port = 9571, base = path.join(root, '.relay', 'perf-baseline.json');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: process.env.PERF_UI || 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 300000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /index\.html/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  const m = await ev(String.raw`(async () => {
    const sid = [...panes.keys()][0], p = panes.get(sid), T0 = Date.now() - 4e6;
    const msg = (i) => ({ from: i % 2 ? 'claude' : 'user', at: T0 + i * 1000, text: i % 2 ? 'Here is a plan for step ' + i + '.\n\n1. Read the file src/app.js and check the loop.\n2. Change the handler.\n\n\`\`\`js\nconst x = ' + i + ';\nfor (const k of list) run(k);\n\`\`\`\nSee C:\\work\\notes\\n' + i + '.md for details, and https://example.com/a' + i + ' too.' : 'Please continue with item ' + i, activity: i % 2 ? [{ kind: 'edit', file: 'src/a' + (i % 7) + '.js', add: 3, del: 1 }] : undefined });
    const hist = Array.from({ length: ${+(process.env.PERF_N||2000)} }, (_, i) => msg(i)), orig = call; call = (ch, ...a) => (ch === 'chat:history' ? Promise.resolve(hist) : orig(ch, ...a));
    const longs = [], po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(e.duration); }); try { po.observe({ entryTypes: ['longtask'] }); } catch {}
    const t0 = performance.now(); await loadPane(p); await new Promise((r) => requestAnimationFrame(() => r())); const openMs = performance.now() - t0;
    // live updates: 60 turns of (working on -> new answer -> working off), frames sampled the whole time
    const frames = []; let last = performance.now(), run = true; const loop = () => { const n = performance.now(); frames.push(n - last); last = n; if (run) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    const costs = []; for (let i = 0; i < 60; i++) { const t = performance.now(); onWorking([sid]); addMsg(p, msg(2001 + i * 2)); onWorking([]); costs.push(performance.now() - t); await new Promise((r) => setTimeout(r, 60)); }
    run = false; await new Promise((r) => requestAnimationFrame(() => r())); po.disconnect(); call = orig;
    frames.sort((a, b) => a - b); const p95 = frames[Math.floor(frames.length * 0.95)], mean = costs.reduce((a, b) => a + b, 0) / costs.length;
    return { openMs, frameP95: p95, updateMs: mean, longest: Math.max(0, ...longs), longTasks: longs.length, dom: p.log.querySelectorAll('*').length };
  })()`);
  console.log('perf', JSON.stringify(m, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  if (process.env.PERF_SAVE) { fs.mkdirSync(path.dirname(base), { recursive: true }); fs.writeFileSync(base, JSON.stringify(m)); console.log('baseline saved'); app.kill(); process.exit(0); }
  assert(m.openMs < 300, `a 2,000-message chat opens in ${m.openMs.toFixed(0)} ms (limit 300)`);
  assert(m.frameP95 <= 20, `frame p95 ${m.frameP95.toFixed(1)} ms (limit 20)`);
  assert(m.longest <= 50, `longest task ${m.longest.toFixed(0)} ms (limit 50)`);
  if (fs.existsSync(base)) { const b = JSON.parse(fs.readFileSync(base, 'utf8')); assert(m.updateMs <= b.updateMs * 0.5, `update cost ${m.updateMs.toFixed(1)} ms vs baseline ${b.updateMs.toFixed(1)} ms (needs 50% less)`); }
  console.log('ok perf: open, frames, long tasks, update cost within limits'); app.kill(); process.exit(0);
})().catch(e => { console.error(e.message || e); app.kill(); process.exit(1); });
