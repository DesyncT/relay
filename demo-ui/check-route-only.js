// Route-only reply check: a reply of only @route lines forwards the earlier answer. No AI calls. Isolated data, no AI provider calls: node demo-ui/check-route-only.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-rto-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-rto-project-'));
const port = 9548, shot = process.env.RELAY_RTO_SHOT || path.join(data, 'rto.png');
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
  await ev(`(()=>{window.a=[...panes.keys()][0];window.o=addOutputs(mg,900,40);addFlow(mg,a,o);mg.flows[0].condition='when done';window.fid=String(mg.flows[0].id);
    window.got=[];window.watchCandidate=(G,o)=>got.push(o.text);const orig=call;call=(ch,...r)=>ch==='chat:history'?Promise.resolve(window.H1):orig(ch,...r);})()`);
  const run = async (hist) => { await ev('got.length=0;window.H1=' + JSON.stringify(hist)); await ev('wstart.delete(a);onTurnDone(a)'); await sleep(400); return ev('got.slice()'); };
  const T = Date.now();
  let r = await run([{ from: 'agent', at: T - 5, text: 'The full answer.\n@route ' + 'X' }]);
  await ev('0'); const fid = await ev('fid');
  r = await run([{ from: 'agent', at: T - 9, text: 'The full answer.' }, { from: 'user', at: T - 8, text: 'give the route' }, { from: 'agent', at: T, text: '@route ' + fid }]);
  assert.strictEqual(r.length, 1, 'route-only reply forwards once'); assert(/The full answer\./.test(r[0]) && !/@route/.test(r[0]), 'forwards the earlier answer, without route lines: ' + r[0]);
  r = await run([{ from: 'agent', at: T + 1, text: 'Fresh answer\n@route ' + fid }]);
  assert(r.length === 1 && /Fresh answer/.test(r[0]), 'a normal reply still forwards itself');
  console.log('ok route-only: earlier answer sent downstream; normal replies unchanged');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
