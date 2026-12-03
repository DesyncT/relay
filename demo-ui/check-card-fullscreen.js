// Missing-data Input card: focused Electron integration check. node demo-ui/check-inputs.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-card-full-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-card-full-project-'));
const port = 9555, shot = process.env.RELAY_INPUT_SHOT || path.join(data, 'cards.png');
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


  await ev(`(()=>{window.realCall=call;call=async(ch,...args)=>ch.startsWith('panel:')||ch==='art:read'?null:realCall(ch,...args);for(const type of ['outputs','input','skill','pick','term','changes','files','file','preview']){const c={type,id:uid(),requests:[],path:'fullscreen-sample.txt',url:'about:blank',sid:a};mg.cards.push(c);mg.layout[artId(c)]={x:40,y:40,w:390,h:380}}reconcile()})()`);
  const ids=await ev('[...cards.keys()]');
  assert.strictEqual(ids.length,9,'every card type rendered');
  for(const id of ids){
    const q=JSON.stringify(id);
    assert(await ev(`!!cards.get(${q}).root.querySelector('.card-full')`),'fullscreen button: '+id);
    const geometry=await ev(`JSON.stringify(mg.layout[${q}])`);
    await ev(`cards.get(${q}).root.querySelector('.card-full').click()`);
    assert.strictEqual(await ev(`fsId===${q}&&cards.get(${q}).root.classList.contains('full')`),true,'entered fullscreen: '+id);
    assert(await ev(`cards.get(${q}).root.getBoundingClientRect().width>600`),'expanded card width');
    if(id.startsWith('in:')||id.startsWith('o:')){const png=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(data,id.startsWith('in:')?'input-full.png':'outputs-full.png'),Buffer.from(png.data,'base64'))}
    await ev(`cards.get(${q}).root.querySelector('.card-full').click()`);
    assert.strictEqual(await ev('fsId'),null,'button exits fullscreen');
    assert.strictEqual(await ev(`JSON.stringify(mg.layout[${q}])`),geometry,'layout unchanged');
    await ev(`cards.get(${q}).root.querySelector('.card-full').click()`);
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    assert.strictEqual(await ev('fsId'),null,'Escape exits fullscreen');
  }
  console.log('ok fullscreen: all 9 card types, header button, expand, toggle exit, Escape, unchanged layout');
  app.kill();process.exit(0);
})().catch(e=>{console.error(e);app.kill();process.exit(1)});
