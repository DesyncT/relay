// Canvas zoom shortcuts: native intercept plus isolated Electron renderer check. node demo-ui/check-canvas-zoom.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');

// Native Electron accelerators are intercepted before Chromium/menu zoom sees them.
{
  const vm=require('vm'),main=fs.readFileSync(path.join(__dirname,'..','main.js'),'utf8'),callbacks={},sent=[];
  let factor=0.5,restarts=0;
  const w={webContents:{on:(ch,fn)=>callbacks[ch]=fn,setZoomFactor:n=>factor=n,send:(ch,action)=>sent.push([ch,action])}};
  const section=main.slice(main.indexOf('  // Browser zoom scales'),main.indexOf("  w.on('closed'",main.indexOf('  // Browser zoom scales')));
  vm.runInNewContext(section,{w,restartRelay:()=>restarts++,createWindow:()=>{}});
  callbacks['did-finish-load']();assert.strictEqual(factor,1,'startup repairs saved page zoom');
  for(const [key,code,shift,action]of [['-','Minus',false,'out'],['=','Equal',false,'in'],['+','Equal',true,'in'],['+','NumpadAdd',false,'in'],['-','NumpadSubtract',false,'out'],['0','Digit0',false,'reset']]){
    let prevented=false;factor=0.5;
    callbacks['before-input-event']({preventDefault:()=>prevented=true},{type:'keyDown',key,code,control:true,shift});
    assert(prevented,'blocks native page zoom: '+code);assert.strictEqual(factor,1);assert.deepStrictEqual(sent.at(-1),['canvas:zoom',action]);
  }
  callbacks['before-input-event']({preventDefault(){}},{type:'keyDown',key:'r',control:true,shift:true});assert.strictEqual(restarts,1,'restart shortcut preserved');
}
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-zoom-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-zoom-project-'));
const port = 9557, shot = process.env.RELAY_INPUT_SHOT || path.join(data, 'inputs.png');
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


  await ev('V().z=1;applyView();document.activeElement.blur()');
  const before=await ev('({ratio:devicePixelRatio,side:document.querySelector("#side").getBoundingClientRect().width})');
  const shortcut=async(key,code,vk,shift=false)=>{await cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode:vk,modifiers:shift?6:2});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk,modifiers:shift?6:2})};
  await shortcut('-','Minus',189);
  assert.strictEqual(await ev('V().z'),0.8,'Ctrl-minus zooms the canvas out');
  assert.deepStrictEqual(await ev('({ratio:devicePixelRatio,side:document.querySelector("#side").getBoundingClientRect().width})'),before,'app chrome size unchanged');
  await shortcut('0','Digit0',48);assert.strictEqual(await ev('V().z'),1,'Ctrl-0 resets canvas to 100%');
  await shortcut('=','Equal',187);assert.strictEqual(await ev('V().z'),1.25,'Ctrl-equals zooms in');
  await shortcut('+','Equal',187,true);assert.strictEqual(await ev('V().z'),1.563,'Ctrl-Shift-equals zooms in');
  await shortcut('+','NumpadAdd',107);assert.strictEqual(await ev('V().z'),1.954,'numeric keypad plus');
  await shortcut('-','NumpadSubtract',109);assert.strictEqual(await ev('V().z'),1.563,'numeric keypad minus');
  await shortcut('0','Digit0',48);
  await ev('document.querySelector(".comp textarea").focus()');
  await shortcut('-','Minus',189);assert.strictEqual(await ev('V().z'),0.8,'canvas zoom works while composing');
  assert.deepStrictEqual(await ev('({ratio:devicePixelRatio,side:document.querySelector("#side").getBoundingClientRect().width})'),before,'whole app still at normal size');
  await shortcut('0','Digit0',48);
  const png=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(data,'zoom-reset.png'),Buffer.from(png.data,'base64'));
  console.log('ok zoom: Ctrl-minus, Ctrl-equals, Ctrl-plus, keypad, Ctrl-0, composer focus, unchanged app scale');
  app.kill();process.exit(0);
})().catch(e=>{console.error(e);app.kill();process.exit(1)});
