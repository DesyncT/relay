// flow-finished fires exactly once per finished flow, only when every chat is idle; sounds can be muted. Sound muted in the test data. node demo-ui/check-flow-finished.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ff-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-ff-project-'));
const port = 9571, shot = process.env.RELAY_FF_SHOT || path.join(data, 'ff.png');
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
  await ev("call('settings:save',{sounds:{master:false}})");
  await ev(`(async()=>{window.a=[...panes.keys()][0];window.b=await newChatHere(640,40);mg.layout[a]={x:40,y:40,w:520,h:480};window.output=addOutputs(mg,1200,40);mg.flows=[{id:'dev',from:a,to:b},{id:'final',from:b,to:output}];await refreshTree();reconcile();window.fin=0;window.sawSound=0;RelayExt.on('flow-finished',()=>fin++)})()`);
  await until('panes.size===2');
  const TXT = ['## Summary', 'Built it.', '## Result', 'Done.', '## Verification', 'Checked.', '## Remaining limitations', 'None.'].join(String.fromCharCode(10)), deliver = 'watchStart(a);watchCandidate(mg,{to:output,src:b,text:' + JSON.stringify(TXT) + '})', settle = 'watchRun(output).changedAt=Date.now()-4000;watchTick()';
  await ev(`working.add(b);${deliver};${settle}`); assert.strictEqual(await ev('fin'), 0, 'FlowWatch: not finished while a chat is working');
  await ev(`working.delete(b);${settle}`); assert.strictEqual(await ev('fin'), 1, 'one flow-finished when all chats are idle');
  await ev(`${settle};${settle}`); await sleep(500); assert.strictEqual(await ev('fin'), 1, 'never repeats for the same flow');
  await ev(`store.flow.held=true;${deliver};${settle}`); assert.strictEqual(await ev('fin'), 1, 'hold: no event'); await ev(`store.flow.held=false;${settle}`); assert.strictEqual(await ev('fin'), 2, 'fires after the hold is released');
  assert.strictEqual(await ev("call('settings:get').then(s=>s.sounds.master)"), false, 'mute is saved');
  // the Sounds section: master mute reflects the saved value; each switch saves on its own
  await ev("(()=>{window.sbox=el('div');document.body.append(sbox);secSounds(sbox,{call,el,stHead})})()"); await until("sbox.querySelector('#snd-master')&&sbox.querySelector('#snd-master').getAttribute('aria-checked')==='false'");
  await ev("sbox.querySelector('#snd-flow').click()"); await until("call('settings:get').then(s=>s.sounds.flow===false)"); assert.strictEqual(await ev("sbox.querySelectorAll('.stsetting').length"), 5, 'master + 4 sounds');
  await ev("sbox.querySelector('#snd-master').click()"); await until("call('settings:get').then(s=>s.sounds.master===true&&s.sounds.flow===false)");
  console.log('ok flow-finished: once per finished flow, waits for idle, respects hold, Sounds section saves');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
