// Game mode check (isolated data, no provider calls): node demo-ui/check-game.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-game-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-game-project-'));
const port = 9551, shot = process.env.RELAY_GAME_SHOT || path.join(data, 'game.png');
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
  const bar = () => ev("!!document.querySelector('#gamebar')"), xp = () => ev("JSON.parse(localStorage.getItem('relay.game')||'{\"xp\":0}').xp");
  await ev("localStorage.removeItem('relay.game');RelayExt.game.set(false)");
  assert.strictEqual(await bar(), false, 'off: no bar');
  await ev("RelayExt.emit('turn-done',{sid:'x'})");
  assert.strictEqual(await ev("localStorage.getItem('relay.game')"), null, 'off: no relay.game key');
  await ev("RelayExt.game.set(true)"); await until("!!document.querySelector('#gamebar')");
  await ev("RelayExt.emit('turn-done',{sid:'x'})"); assert(await xp() > 0, 'on: XP rises on turn-done');
  await ev("RelayExt.emit('chat-created',{sid:'a'});RelayExt.emit('chat-created',{sid:'b'})");
  assert.strictEqual(await ev("[...document.querySelectorAll('.game-toast')].filter(t=>/First chat/.test(t.textContent)).length"), 1, 'unlock toast once');
  const had = await xp(); await ev("RelayExt.game.set(false)");
  assert.strictEqual(await bar(), false, 'off again: bar removed'); assert.strictEqual(await xp(), had, 'progress kept');
  await ev("RelayExt.emit('turn-done',{sid:'x'})"); assert.strictEqual(await xp(), had, 'off: no further writes');
  console.log('check-game ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
