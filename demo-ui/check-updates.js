// Missing-data Input card: focused Electron integration check. node demo-ui/check-inputs.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-updates-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-updates-project-'));
const port = 9559, shot = process.env.RELAY_INPUT_SHOT || path.join(data, 'inputs.png');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, t = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 15000); pending.set(id, [r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
const mouse = (type, x, y, extra = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
const key = (k, code) => cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), modifiers: 2 }).then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: 2 }));
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'app page'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev(`(async()=>{window.a=[...panes.keys()][0];window.b=await newChatHere(640,40);mg.layout[a]={x:40,y:40,w:520,h:480};addFlow(mg,a,b);await refreshTree();reconcile();})()`);
  await until('panes.size===2');


  await ev("document.querySelector('#gear').click()");await until("!!document.querySelector('#update-card button')");
  assert(await ev("document.querySelector('#update-card button').disabled"),'dev install/check is disabled');
  assert.match(await ev("document.querySelector('#update-card').textContent"),new RegExp(require('../package.json').version.split('.').join('\\.')));
  await ev("window.actions=[];window.realCall=call;call=async(ch,...args)=>ch==='update:check'?(actions.push(ch),{current:'0.1.95',packaged:true,state:'downloading',version:'0.1.96',percent:30}):ch==='update:install'?(actions.push(ch),true):realCall(ch,...args);updateState={current:'0.1.95',packaged:true,state:'none'};paintUpdates()");
  await ev("document.querySelector('#update-card button').click()");await until("updateState.state==='downloading'");
  assert.strictEqual(await ev("document.querySelector('#update-card progress').value"),30);
  assert(await ev("document.querySelector('#update-card button').disabled"),'no duplicate download');
  await ev("updateState={...updateState,state:'ready',percent:100,notes:'Canvas and workflow improvements'};paintUpdates()");
  assert.strictEqual(await ev("document.querySelector('#update-card button').textContent"),'Restart and install');
  await ev("document.querySelector('#update-card button').click()");
  assert.deepStrictEqual(await ev('actions'),['update:check','update:install']);
  for(const width of [1280,760]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});await ev("document.querySelector('#update-card').scrollIntoView({block:'center'})");const png=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(data,'updates-'+width+'.png'),Buffer.from(png.data,'base64'));assert(await ev("(()=>{const r=document.querySelector('#update-card');return r.scrollWidth<=r.clientWidth+1})()"),'no overflow at '+width)}
  console.log('ok update UI: version, dev guard, check, progress, ready state, explicit install, wide/narrow layout');app.kill();process.exit(0);
})().catch(e=>{console.error(e);app.kill();process.exit(1)});
