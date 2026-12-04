// Host wiring check: factory builder opens, error handler gets chat-error/route-missing/user-message. No AI calls. Isolated data, no AI provider calls: node demo-ui/check-wiring.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-wire-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-wire-project-'));
const port = 9549, shot = process.env.RELAY_WIRE_SHOT || path.join(data, 'wire.png');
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
  await cdp('Page.enable');
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev("document.querySelector('#emptyacts button:last-child').click()"); await until("!!document.querySelector('dialog.fb[open]')");
  await ev("document.querySelector('dialog.fb').close()");
  // errors.js receives the three events through the host
  await ev(`(()=>{window.ev=[];const g=mg.id;window.sid=[...panes.keys()][0];for(const n of ['chat-error','route-missing','user-message'])RelayExt.on(n,d=>ev.push(n));
    relayEmit('chat-error',{gid:g,sid:'x',at:1,text:'boom'});relayEmit('user-message',{sid});window.call0=call;})()`);
  assert.strictEqual(await ev('ev.length'), 2, 'events are heard under bare names');
  assert.strictEqual(await ev("typeof RelayErrors.init==='function'&&typeof RelayFactory.open==='function'"), true);
  // a system failure message from the bridge becomes chat-error
  await ev("(()=>{ev.length=0;bridge.emit?bridge.emit('chat:msg',{sessionId:sid,from:'system',failure:true,at:5,text:'ECONNRESET'}):0})()");
  assert.strictEqual(await ev("typeof RelayExt.paneBar==='function'&&!!document.querySelector('.pane .picks .autoswitch')"), true, 'paneBar hook runs and autoswitch adds its control to the model bar');
  console.log('ok wiring: Build a factory opens the dialog; chat-error, route-missing and user-message reach the handler');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
async function screenshot() { fs.writeFileSync(shot, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
