// Palette: recent items first, ranked by use, shortcut hints; Ctrl+ folds the sidebar. No AI calls: node demo-ui/check-palette.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-pal-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-pal-project-'));
const port = 9582, shot = process.env.RELAY_PAL_SHOT || path.join(data, 'pal.png');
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
  await until("!!window.RelayExt&&!!document.querySelector('#emptyb')");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  const labels = () => ev("[...document.querySelectorAll('#pal .pi .pl')].slice(0,4).map(x=>x.textContent)");
  await ev("palOpen()"); await sleep(300); await until("!document.querySelector('#pal').hidden");
  assert.strictEqual(await ev("!!([...document.querySelectorAll('#pal .pi')].find(b=>/Toggle sidebar/.test(b.textContent))?.querySelector('kbd'))"), true, 'shortcut hint shown');
  // run an item twice: it becomes the first "Recent" entry, ranked by use
  const run = async (name) => { await ev("pal.inp.value=" + JSON.stringify(name) + ";palRender()"); await ev("(()=>{const i=pal.items.findIndex(x=>x.label===" + JSON.stringify(name) + ");palRun(i)})()"); await sleep(200); await ev("palOpen()"); await until("!document.querySelector('#pal').hidden"); };
  await run('Settings: Appearance'); await run('Usage');
  assert.deepStrictEqual((await labels()).slice(0, 2), ['Usage', 'Settings: Appearance'], 'recent items come first, newest first');
  assert.match(await ev("document.querySelector('#pal .pi .pk').textContent"), /^Recent/, 'marked as recent');
  await ev("palClose()");
  // Ctrl+\ folds the sidebar
  const hidden = () => ev("document.querySelector('#side').hidden");
  const before = await hidden();
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: String.fromCharCode(92), code: 'Backslash', windowsVirtualKeyCode: 220, modifiers: 2 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: String.fromCharCode(92), code: 'Backslash', modifiers: 2 }); await sleep(300);
  assert.strictEqual(await hidden(), !before, 'Ctrl+\ toggles the sidebar');
  console.log('check-palette ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
