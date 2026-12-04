// Factory builder end to end in the real UI. No AI calls: node demo-ui/check-factory.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-fac-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-fac-project-'));
const port = 9551, shot = process.env.RELAY_FAC_SHOT || path.join(data, 'fac.png');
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
  await ev("window.G0=mg;[...panes.keys()].forEach(s=>closePane(s));0"); await until('panes.size===0');
  // Full factory, 3 developers: boss + 3 devs + 2 reviewers = 6 chats, 1 outputs card, 14 arrows
  await ev("RelayFactory.open()"); await until("!!document.querySelector('dialog.fb[open]')");
  await ev("(()=>{const s=document.querySelectorAll('dialog.fb select');s[1].value='3';s[1].dispatchEvent(new Event('change'));0})()");
  await ev("document.querySelector('dialog.fb .primary').click()"); await until('panes.size===6');
  assert.strictEqual(await ev("mg.cards.filter(c=>c.type==='outputs').length"), 1, 'one outputs card');
  assert.strictEqual(await ev('mg.flows.length'), 14, 'arrows');
  assert.strictEqual(await ev("mg.flows.every(f=>f.gate&&f.gate.factory===mg.flows[0].gate.factory)"), true, 'one gated loop');
  assert.strictEqual(await ev("(async()=>{for(const s of panes.keys()){const i=await call('chat:info',s);if(!(i.bio||'').length)return false}return true})()"), true, 'every chat has a job');
  assert.strictEqual(await ev('working.size'), 0, 'nothing is working');
  assert.strictEqual(await ev("!!store.boss&&mg.sessionIds.includes(store.boss)&&sess(store.boss).title==='boss'"), true, 'boss marked');
  // one Ctrl+Z undoes the whole build
  await ev('step(false)'); await until('panes.size===0'); assert.strictEqual(await ev('mg.flows.length+mg.cards.length'), 0, 'undo removes arrows and card too'); await ev('step(true)'); await until('panes.size===6');
  // save a selection as a template, then build it again
  await ev("setSel([...panes.keys(),...mg.cards.map(artId)])"); await ev("RelayFactory.open()"); await until("!!document.querySelector('dialog.fb[open]')");
  await ev("[...document.querySelectorAll('dialog.fb button')].find(b=>/Save selection/.test(b.textContent)).click()"); await until('(store.factoryTemplates||[]).length===1');
  await ev("(()=>{const s=document.querySelector('dialog.fb select');s.value='s:'+store.factoryTemplates[0].id;s.dispatchEvent(new Event('change'));document.querySelector('dialog.fb .primary').click()})()");
  await until('panes.size===12'); assert.strictEqual(await ev('mg.flows.length'), 28, 'saved template builds the same arrows');
  // dropping a role chip creates a chat at the drop point
  const n0 = await ev('(window.before=new Set(panes.keys())).size'), pt = await ev('(()=>{const r=cv.getBoundingClientRect(),v=V(),wx=Math.max(...Object.values(mg.layout).map(l=>l.x+l.w))+400;return {x:r.left+v.x+wx*v.z,y:r.top+v.y+200*v.z}})()'); // a free spot, so overlap clearing leaves it alone
  await ev(`(()=>{const dt=new DataTransfer();dt.setData('application/x-relay-role',JSON.stringify(RelayFactory.roles('full',1)[1]));cv.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,clientX:${pt.x},clientY:${pt.y},bubbles:true,cancelable:true}))})()`);
  await until(`panes.size===${n0 + 1}`);
  const d = await ev(`(()=>{const id=[...panes.keys()].find(k=>!before.has(k)),r=mg.layout[id],w=toWorld(${pt.x},${pt.y});return Math.hypot(r.x+r.w/2-w.x,r.y+r.h/2-w.y)})()`); assert(d < 5, 'chat centred on the drop point, off by ' + d);
  // the Error handler role becomes G.errorHandler
  await ev('RelayFactory.addErrorHandler()'); await until('!!mg.errorHandler');
  assert.strictEqual(await ev('sess(mg.errorHandler).title'), 'error handler');
  // the Errors card renders the log, the stepper and a Retry now button on a held entry
  await ev("(()=>{(store.errlog||={})[mg.id]=[{t:Date.now(),sid:'x',at:1,type:'crash',act:'skip',why:'held',text:'boom',retryable:true},{t:Date.now(),type:'renderer',act:'log',text:'oops'}];RelayExt.addPanel('errlog',50,50)})()");
  await until("!!document.querySelector('.errlog .el-row')");
  assert.strictEqual(await ev("document.querySelectorAll('.errlog .el-row').length"), 2); assert.strictEqual(await ev("[...document.querySelectorAll('.errlog button')].map(b=>b.textContent).filter(t=>/Retry now|Send to handler/.test(t)).length"), 2);
  console.log('ok factory: build, one-step undo, saved template, role drop, error handler');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
