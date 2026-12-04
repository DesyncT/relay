// Canvas QoL check (palette actions, Delete/?/F, empty-canvas buttons, chain/align/duplicate). Isolated data, no AI provider calls: node demo-ui/check-qol.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-qol-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-qol-project-'));
const port = 9547, shot = process.env.RELAY_QOL_SHOT || path.join(data, 'qol.png');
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
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  // empty canvas buttons
  await ev("(async()=>{closePane([...panes.keys()][0])})()"); await until('panes.size===0'); await ev('showEmpty()');
  assert.strictEqual(await ev("!document.querySelector('#emptyacts').hidden&&document.querySelectorAll('#emptyacts button').length>=3"), true, 'empty canvas shows buttons');
  await ev("document.querySelector('#emptyacts button').click()"); await until('panes.size===1');
  // three chats in a row, reverse order
  await ev(`(async()=>{window.a=[...panes.keys()][0];mg.layout[a]={x:1200,y:300,w:520,h:480};window.b=await newChatHere(640,40);window.c=await newChatHere(40,120);await refreshTree();reconcile();for(const x of panes.values())applyGeom(x);fit();})()`);
  await until('panes.size===3');
  // palette lists canvas actions
  const kinds = await ev("(()=>{const s=palSource();return [...new Set(s.filter(x=>/^Canvas/.test(x.kind)).map(x=>x.kind))]})()");
  assert.deepStrictEqual(kinds, ['Canvas · Create', 'Canvas · Selection', 'Canvas · View'], 'palette canvas actions are grouped by kind');
  // chain: c -> b -> a by position
  await ev('document.activeElement.blur()'); await ev('setSel([a,b,c])'); await ev('chainSel()');
  assert.strictEqual(await ev("mg.flows.map(f=>f.from+'>'+f.to).sort().join()"), await ev("[c+'>'+b,b+'>'+a].sort().join()"), 'chain follows left-to-right order');
  // loop refused: make a -> c order, chaining would add a>?; move so order is a,b,c while c>b>a exists
  await ev('mg.layout[a].x=40;mg.layout[c].x=1200'); await ev('setSel([a,b,c])'); const n = await ev('mg.flows.length'); await ev('chainSel()');
  assert.strictEqual(await ev('mg.flows.length'), n, 'a chain that would make a loop is refused');
  // align in a row
  await ev('setSel([a,b,c])'); await ev('alignRow()');
  assert.strictEqual(await ev('new Set([a,b,c].map(k=>mg.layout[k].y)).size'), 1, 'align puts them on one row');
  // duplicate
  await ev('setSel([a,b])'); await ev('dupSel()'); await until('panes.size===5');
  // undo removes the duplicate in one step
  await ev('document.activeElement.blur()'); await key('z', 'KeyZ'); await until('panes.size===3');
  // Delete removes the selection from the canvas (chats stay), undo restores
  await ev('document.activeElement.blur()'); await ev('setSel([a])'); await plain('Delete', 'Delete'); await until('panes.size===2');
  await key('z', 'KeyZ'); await until('panes.size===3');
  // ? opens shortcuts, F toggles full screen, neither fires while typing
  await ev('sel=b;document.activeElement.blur()'); await plain('?', 'Slash', '?', 8); await until("!document.querySelector('#help').hidden"); await ev("document.querySelector('#help').hidden=true");
  await plain('f', 'KeyF', 'f'); await until('fsId===b'); await plain('Escape', 'Escape'); await until('fsId===null'); await ev('document.activeElement.blur()');
  await ev("panes.get(b).root.querySelector('textarea').focus()"); await plain('f', 'KeyF', 'f'); await plain('?', 'Slash', '?', 8); await plain('Delete', 'Delete');
  assert.strictEqual(await ev("fsId===null&&document.querySelector('#help').hidden&&panes.size===3"), true, 'shortcuts never fire while typing');
  await screenshot();
  console.log('ok qol: empty-canvas buttons, palette groups, chain (loop refused), align, duplicate, Delete, ? and F (not while typing)');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
async function screenshot() { fs.writeFileSync(shot, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
