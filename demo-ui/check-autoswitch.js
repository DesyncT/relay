// Auto-switch check (fake CLIs, no real AI): node demo-ui/check-autoswitch.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-as-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-as-project-'));
const fake = path.join(__dirname, 'fake-cli.js'), log = path.join(data, 'fake.log');
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-as-bin-')); // claude.cmd / codex.cmd shims in front of PATH
for (const n of ['claude', 'codex']) fs.writeFileSync(path.join(bin, n + '.cmd'), `@node "${fake}" ${n} %*
`);
const port = 9553, shot = process.env.RELAY_GAME_SHOT || path.join(data, 'as.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project, FAKE_LOG: log, PATH: bin + path.delimiter + process.env.PATH } });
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
  const sid = await ev('[...panes.keys()][0]');
  const used = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []);
  const hist = () => ev(`call('chat:history','${sid}')`);
  // off: a cap error is an error, codex never runs
  await ev(`call('sessions:update','${sid}',{lead:'claude',chatModels:{claude:'claude-opus-5-5'}})`);
  await ev(`call('chat:send','${sid}','hi',[],{})`); for (let i = 0; i < 100 && !used().length; i++) await sleep(100); await sleep(1500);
  assert(used().length >= 1 && used().every(u => u.who === 'claude'), 'off: only claude ran');
  // on: stand-in runs codex with the mapped model, lead stays claude, one notice
  await ev(`call('sessions:update','${sid}',{autoSwitch:true})`);
  await ev(`call('limits:clear')`).catch(() => {});
  await ev(`call('chat:send','${sid}','again',[],{})`); await until(`call('chat:history','${sid}').then(h=>JSON.stringify(h).includes('ok from codex'))`);
  const cx = used().filter(u => u.who === 'codex'); assert(cx.length >= 1 && cx[0].args.join(' ').includes('gpt-6.1-sol'), 'codex ran on the mapped model');
  const info = await ev(`call('chat:info','${sid}')`); assert.strictEqual(info.lead, 'claude', 'lead unchanged'); assert.strictEqual(info.standIn, 'codex');
  assert.strictEqual((JSON.stringify(await hist()).match(/Switched to Codex/g) || []).length, 1, 'switch notice once');
  console.log('check-autoswitch ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
