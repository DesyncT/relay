// Phone settings check (real local phone server, no AI calls, no real phone): node demo-ui/check-phone.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ph-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ph-project-'));
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ mobileServer: true, mobileDevices: [{ id: 'dev1', hash: 'h1', name: 'Test phone', added: Date.now(), last: Date.now() - 120000 }, { id: 'dev2', hash: 'h2', name: 'Other phone', added: Date.now(), last: Date.now() }] })); // pre-approved: the one-time dialog would block
const port = 9574, shot = process.env.RELAY_PH_SHOT || path.join(data, 'ph.png');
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
  await ev("(()=>{window.__sv=buildSettings();document.body.append(window.__sv);return window.__sv.show('phone')})()");
  const txt = () => ev("window.__sv.querySelector('.phone').innerText");
  await until("/Status: Off/.test(window.__sv.querySelector('.phone')?.innerText||'')");
  assert.match(await txt(), /Test phone[\s\S]*Last seen/, 'paired device listed');
  await ev("[...window.__sv.querySelectorAll('.phone button')].find(b=>/Start phone access/.test(b.textContent)).click()");
  await until("/Status: On/.test(window.__sv.querySelector('.phone').innerText)");
  await until("!!window.__sv.querySelector('.phone svg')");
  assert.match(await txt(), /Pairing link: http:\/\/[^\s]+\?pair=/, 'pairing link shown');
  assert.strictEqual(await ev("window.__sv.querySelectorAll('.phone svg path').length"), 1, 'QR drawn');
  // live update: revoke from outside the UI, the list refreshes by itself
  await ev("call('mobile:revoke','dev2')"); await until("!/Other phone/.test(window.__sv.querySelector('.phone').innerText)");
  // Unlink button
  await ev("[...window.__sv.querySelectorAll('.phone button')].find(b=>b.getAttribute('aria-label')==='Unlink Test phone').click()");
  await until("/No phones are paired yet/.test(window.__sv.querySelector('.phone').innerText)");
  await ev("[...window.__sv.querySelectorAll('.phone button')].find(b=>/Stop phone access/.test(b.textContent)).click()");
  await until("/Status: Off/.test(window.__sv.querySelector('.phone').innerText)");
  console.log('check-phone ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
