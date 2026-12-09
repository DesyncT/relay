// Empty-state scope: the canvas empty state never shows over Settings, Usage, the Vault or (with a folder) the wrong text over Artifacts. Empty data folder, no AI calls: node demo-ui/check-empty-state-scope.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-es-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-es-project-'));
const port = 9578, shot = process.env.RELAY_ES_SHOT || path.join(data, 'es.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 15000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
const key = (k, code) => cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), modifiers: 2 }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: 2 }));
const plain = (k, code, text, modifiers = 0) => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, text, modifiers }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers }));
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await until("!!document.querySelector('#empty')&&!document.querySelector('#empty').hidden");
  const shown = () => ev("(()=>{const e=document.querySelector('#empty');return !e.hidden&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0})()");
  assert.strictEqual(await shown(), true, 'empty canvas shows its message');
  assert.match(await ev("document.querySelector('#emptyt').textContent"), /Open a folder to start/);
  await ev("openSettings()"); await until("!!document.querySelector('#settingsview')&&!document.querySelector('#settingsview').hidden");
  assert.strictEqual(await shown(), false, 'hidden over Settings');
  await ev("showEmpty();renderSide()"); assert.strictEqual(await shown(), false, 'a refresh while Settings is open does not bring it back');
  await ev("openTab({id:'usage',kind:'usage'})"); await sleep(300); assert.strictEqual(await shown(), false, 'hidden over Usage');
  await ev("activate(null)"); await sleep(200); assert.strictEqual(await shown(), true, 'back on the canvas view');
  // with a folder: Vault hides it, Artifacts never shows the open-a-folder text
  await ev("document.querySelector('#emptyb').click()"); await until('tree.projects.length===1');
  await ev("openVault(tree.projects[0].id)"); await until("!!document.querySelector('.vaultview')"); await ev("showEmpty()");
  assert.strictEqual(await shown(), false, 'hidden over the Vault');
  assert.strictEqual(await ev("[...document.querySelectorAll('#tabs .tab, #top .tab')].some(t=>t.textContent.trim()==='Vault')"), true, 'F34: the Vault tab is titled Vault');
  await ev("const g=store.groups.find(g=>g.auto);openTab({id:'g:'+g.id,kind:'group',gid:g.id})"); await sleep(300);
  assert.doesNotMatch(await ev("document.querySelector('#emptyt').textContent"), /Open a folder/, 'Artifacts board has its own text');
  console.log('check-empty-state-scope ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
