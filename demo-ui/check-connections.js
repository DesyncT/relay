// Missing-data Input card: focused Electron integration check. node demo-ui/check-inputs.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-auth-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-auth-project-'));
const port = 9563, shot = process.env.RELAY_INPUT_SHOT || path.join(data, 'inputs.png');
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


  await ev(`window.calls=[];window.realCall=call;window.authFixture={claude:{installed:true,loggedIn:true,method:'claude.ai'},codex:{installed:true,loggedIn:false},antigravity:{installed:true}};call=async(ch,...args)=>{if(ch==='auth:status')return structuredClone(authFixture);if(ch==='auth:login'){calls.push([ch,...args]);authFixture.codex.loggedIn=true;authFixture.codex.method='ChatGPT';return true}if(ch==='auth:logout'){calls.push([ch,...args]);authFixture.claude.loggedIn=false;return structuredClone(authFixture)}if(ch==='auth:install'){calls.push([ch,...args]);return true}if(ch==='settings:save'){calls.push([ch,...args]);return undefined}return realCall(ch,...args)}`);
  await ev("document.querySelector('#gear').click()");await until("!!document.querySelector('[data-sec=connections]')");await ev("document.querySelector('.stnav [data-sec=connections]').click()");await until("document.querySelector('#connection-claude')?.textContent.includes('Signed in')");
  assert.match(await ev("document.querySelector('#connection-claude').textContent"),/Claude.ai/);
  await ev("document.querySelector('#connection-codex [data-action=login]').click()");await until("calls.some(c=>c[0]==='auth:login')");await until("document.querySelector('#connection-codex').textContent.includes('Signed in')");
  await ev("document.querySelector('#connection-claude [data-action=logout]').click()");assert.strictEqual(await ev("calls.filter(c=>c[0]==='auth:logout').length"),0,'sign out requires confirmation');
  await ev("document.querySelector('#connection-claude [data-action=cancel]').click()");assert.strictEqual(await ev("calls.filter(c=>c[0]==='auth:logout').length"),0,'cancel leaves account signed in');
  await ev("document.querySelector('#connection-claude [data-action=logout]').click();document.querySelector('#connection-claude [data-action=confirm]').click()");await until("document.querySelector('#connection-claude').textContent.includes('Signed out')");
  await ev("document.querySelector('#connection-enable-codex').click()");await until("calls.some(c=>c[0]==='settings:save')");assert(await ev("calls.find(c=>c[0]==='settings:save')[1].disabledProviders.includes('codex')"),'provider checkbox saves disabled list');
  await ev("authFixture.codex={installed:false,loggedIn:false};document.querySelector('#connections-refresh').click()");await until("!!document.querySelector('#connection-codex [data-action=install]')");
  await ev("document.querySelector('#connection-codex [data-action=install]').click()");assert(await ev("calls.some(c=>c[0]==='auth:install'&&c[1]==='codex')"),'missing CLI install action');
  for(const width of [1280,760]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});await ev("document.querySelector('#connection-claude').scrollIntoView({block:'center'})");const png=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(data,'connections-'+width+'.png'),Buffer.from(png.data,'base64'));assert(await ev("(()=>{const r=document.querySelector('.stbox[data-sec=connections]');return r.scrollWidth<=r.clientWidth+1})()"),'layout fits '+width)}
  console.log('ok connections: status, sign in, guarded sign out, cancel, provider toggles, CLI install, wide/narrow layout');app.kill();process.exit(0);
})().catch(e=>{console.error(e);app.kill();process.exit(1)});
