// Autopilot panel in the real UI. Start/Stop only: the 30s tick never runs, so no chat is sent. node demo-ui/check-autopilot.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ap-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ap-project-'));
const port = 9553, shot = process.env.RELAY_AP_SHOT || path.join(data, 'ap.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 15000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable');
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev("document.querySelector('.autopilot-btn').click()"); await until("!!document.querySelector('dialog.ap[open]')");
  assert.strictEqual(await ev("[...document.querySelectorAll('dialog.ap button')].find(b=>b.textContent==='Start').disabled"), true, 'Start is disabled until a boss is marked');
  await ev("document.querySelector('dialog.ap').close(); store.boss=[...panes.keys()][0]; save(); document.querySelector('.autopilot-btn').click()"); await until("!!document.querySelector('dialog.ap[open]')");
  assert.strictEqual(await ev("[...document.querySelectorAll('dialog.ap button')].find(b=>b.textContent==='Start').disabled"), false);
  await ev("(()=>{const d=document.querySelector('dialog.ap'),t=d.querySelectorAll('textarea');t[0].value='ship it';t[0].dispatchEvent(new Event('change'));t[1].value='a'+String.fromCharCode(10)+'b';t[1].dispatchEvent(new Event('change'))})()");
  assert.deepStrictEqual(await ev("[store.autopilot.goal,store.autopilot.backlog,store.autopilot.max,store.autopilot.stop,store.autopilot.idle]"), ['ship it', ['a', 'b'], 150, '07:00', 10], 'goal, backlog and the defaults are saved');
  await ev("[...document.querySelectorAll('dialog.ap button')].find(b=>b.textContent==='Start').click()"); await until('store.autopilot.on===true');
  await until("[...document.querySelectorAll('dialog.ap button')].some(b=>b.textContent==='Stop')");
  await ev("[...document.querySelectorAll('dialog.ap button')].find(b=>b.textContent==='Stop').click()"); await until('store.autopilot.on===false');
  assert.strictEqual(await ev("mg.cards.some(c=>c.type==='outputs')"), false, 'no empty outputs card'); assert.strictEqual(await ev("/stopped by you/.test(store.autopilot.summary)&&!!document.querySelector('.ap-summary')"), true, 'summary shown in the panel');
  console.log('ok autopilot: panel, Start gated on a boss, defaults, Stop keeps the summary in the panel');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
