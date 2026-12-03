// Canvas multi-select + copy/paste check. Isolated data, no AI provider calls: node demo-ui/check-multiselect.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-msel-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-msel-project-'));
const port = 9541, shot = process.env.RELAY_MSEL_SHOT || path.join(data, 'multiselect.png');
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
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  // build a small flow: dev -> reviewer -> outputs, inside a frame
  await ev(`(async()=>{window.a=[...panes.keys()][0];await call('sessions:update',a,{title:'dev',bio:'Dev job',lead:'codex',chatEffort:'high'});
    window.b=await newChatHere(700,40);await call('sessions:update',b,{title:'reviewer',bio:'Review job'});
    mg.layout[a]={x:40,y:40,w:520,h:480};window.o=addOutputs(mg,1300,40);addFlow(mg,a,b);addFlow(mg,b,o);addFrame(mg,10,0,1700,560);await refreshTree();reconcile();for(const x of [...panes.values(),...cards.values()])applyGeom(x);fit();})()`);
  await until('panes.size===2&&cards.size===1&&frames.size===1&&mg.flows.length===2');
  // Ctrl+A selects every chat, card and frame
  await ev('document.activeElement.blur()'); await key('a', 'KeyA');
  assert.strictEqual(await ev('msel.size'), 4, 'Ctrl+A selects 2 chats, 1 card, 1 frame');
  assert.strictEqual(await ev("document.querySelectorAll('.msel').length"), 4, 'selection is drawn');
  // plain click on empty canvas clears
  const empty = await ev("(()=>{const r=cv.getBoundingClientRect();return {x:r.right-90,y:r.bottom-30}})()");
  await mouse('mousePressed', empty.x, empty.y); await mouse('mouseReleased', empty.x, empty.y);
  assert.strictEqual(await ev('msel.size'), 0, 'click on empty canvas clears selection');
  // drag a box around the two chats only
  const box = await ev("(()=>{const r=n=>n.getBoundingClientRect(),p1=r(panes.get(a).root),p2=r(panes.get(b).root),c=r(cv);return {x0:c.left+4,y0:c.top+4,x1:(p2.left+p2.right)/2,y1:(p2.top+p2.bottom)/2}})()");
  const v0 = await ev('({...V()})'); await mouse('mousePressed', box.x0, box.y0, { modifiers: 2 }); for (let i = 1; i <= 6; i++) await mouse('mouseMoved', box.x0 + (box.x1 - box.x0) * i / 6, box.y0 + (box.y1 - box.y0) * i / 6, { modifiers: 2 }); await mouse('mouseReleased', box.x1, box.y1, { modifiers: 2 });
  assert.deepStrictEqual(await ev('({...V()})'), v0, 'Ctrl+drag does not pan');
  assert.deepStrictEqual(await ev('[...msel].sort()'), await ev('[a,b].sort()'), 'Ctrl+drag box selects the chats it touches, not the frame it does not contain');
  // plain drag on empty canvas pans and keeps the selection
  const pv = await ev('({...V()})'); await mouse('mousePressed', empty.x, empty.y); for (let i = 1; i <= 5; i++) await mouse('mouseMoved', empty.x - i * 10, empty.y - i * 6); await mouse('mouseReleased', empty.x - 50, empty.y - 30);
  const pv1 = await ev('({...V()})'); assert(Math.abs(pv1.x - pv.x + 50) < 1 && Math.abs(pv1.y - pv.y + 30) < 1, 'plain drag pans'); assert.strictEqual(await ev('msel.size'), 2, 'panning keeps the selection');
  await ev('V().x=' + pv.x + ';V().y=' + pv.y + ';applyView()');
  // Ctrl+click adds the outputs card, then removes it again
  const oc = await ev("(()=>{const r=cards.get(o).root.querySelector('.ph').getBoundingClientRect();return {x:r.left+20,y:r.top+r.height/2}})()");
  await mouse('mousePressed', oc.x, oc.y, { modifiers: 2 }); await mouse('mouseReleased', oc.x, oc.y, { modifiers: 2 });
  assert.strictEqual(await ev('msel.has(o)&&msel.size===3'), true, 'Ctrl+click adds an item');
  await screenshot();
  await mouse('mousePressed', oc.x, oc.y, { modifiers: 2 }); await mouse('mouseReleased', oc.x, oc.y, { modifiers: 2 });
  assert.strictEqual(await ev('!msel.has(o)&&msel.size===2'), true, 'Ctrl+click removes an item');
  // dragging a selected chat moves the whole selection
  const before = await ev('({a:{...mg.layout[a]},b:{...mg.layout[b]}})');
  const hd = await ev("(()=>{const r=panes.get(a).root.querySelector('.tt').getBoundingClientRect();return {x:r.left+5,y:r.top+r.height/2}})()");
  await mouse('mousePressed', hd.x, hd.y); for (let i = 1; i <= 5; i++) await mouse('mouseMoved', hd.x, hd.y + i * 10); await mouse('mouseReleased', hd.x, hd.y + 50);
  const after = await ev('({a:{...mg.layout[a]},b:{...mg.layout[b]}})');
  assert(after.a.y > before.a.y && Math.abs((after.a.y - before.a.y) - (after.b.y - before.b.y)) < 1, 'selected chats move together');
  // Ctrl+A, Ctrl+C, then paste on a fresh canvas
  await ev('document.activeElement.blur()'); await key('a', 'KeyA'); await key('c', 'KeyC');
  await until("navigator.clipboard.readText().then(t=>t.includes('relayFlow'),()=>false)");
  const clip = JSON.parse(await ev('navigator.clipboard.readText()'));
  assert.strictEqual(clip.chats.length, 2); assert.strictEqual(clip.cards.length, 1); assert.strictEqual(clip.frames.length, 1); assert.strictEqual(clip.flows.length, 2);
  assert.strictEqual(clip.chats.find(c => c.title === 'dev').bio, 'Dev job');
  await ev("(()=>{const g=mkGroup(mg.projectId,'Second');openTab({id:'g:'+g.id,kind:'group',gid:g.id});window.g2=g})()");
  await until('mg===g2&&panes.size===0');
  await ev("navigator.clipboard.readText().then(t=>{const dt=new DataTransfer();dt.setData('text/plain',t);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}))})");
  await until('g2.sessionIds.length===2&&g2.flows.length===2&&g2.cards.length===1&&g2.frames.length===1');
  const res = await ev(`(async()=>{const ids=g2.sessionIds,info=await Promise.all(ids.map(i=>call('chat:info',i)));return {fresh:!ids.includes(a)&&!ids.includes(b),info:info.map(i=>({t:i.title,bio:i.bio,lead:i.lead,eff:i.chatEffort})),flowsOk:g2.flows.every(f=>(ids.includes(f.from))&&(ids.includes(f.to)||f.to.startsWith('o:'))&&!f.to.includes(o)),sel:msel.size}})()`);
  assert(res.fresh, 'paste creates new chats'); assert(res.flowsOk, 'arrows are remapped to the new chats');
  const dev = res.info.find(i => i.t === 'dev'); assert(dev && dev.bio === 'Dev job' && dev.lead === 'codex' && dev.eff === 'high', 'chat job, agent and effort carried over');
  assert.strictEqual(res.sel, 4, 'pasted items are selected');
  // undo removes the paste from the canvas
  await ev("document.activeElement.blur()"); await key('z', 'KeyZ');
  await until('g2.sessionIds.length===0&&g2.flows.length===0');
  console.log('ok multiselect: Ctrl+A, drag box, Ctrl+click, group drag, Ctrl+C, Ctrl+V on another canvas, undo');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
async function screenshot() { fs.writeFileSync(shot, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
