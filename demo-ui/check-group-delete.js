// Group delete check (no AI calls): node demo-ui/check-group-delete.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-gd-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-gd-project-'));
const port = 9572, shot = process.env.RELAY_GD_SHOT || path.join(data, 'gd.png');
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
  await until("!!window.RelayExt&&!!document.querySelector('#emptyb')");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  const r = await ev(`(()=>{
    const A=[...panes.keys()][0], G1=mg, pid=G1.projectId, out={};
    const mk=(name,path)=>{const G=mkGroup(pid,name);assign(A,G);const c={type:'file',path,sid:A,at:1};G.cards.push(c);G.layout[A]={x:10,y:10,w:500,h:400};G.layout[artId(c)]={x:600,y:10,w:300,h:300};G.flows.push({from:A,to:artId(c)});return [G,c];};
    // keep artifacts (default)
    const [G2,c2]=mk('G2','keep.txt'); deleteGroup(G2,false);
    out.keep={gone:!store.groups.includes(G2),chat:G1.sessionIds.includes(A),card:G1.cards.some(x=>artId(x)===artId(c2)),lay:!!G1.layout[artId(c2)],flow:G1.flows.some(f=>f.to===artId(c2)),hidden:!!store.deletedArts?.[artifactKey(c2,pid)]};
    // also delete artifacts
    const [G3,c3]=mk('G3','drop.txt'); deleteGroup(G3,true);
    out.drop={gone:!store.groups.includes(G3),chat:G1.sessionIds.includes(A),card:G1.cards.some(x=>artId(x)===artId(c3)),hidden:!!store.deletedArts?.[artifactKey(c3,pid)]};
    // confirm dialog option: unticked by default, passed to the callback
    const row=document.createElement('div');document.body.append(row);let got;confirmRow(row,'t','Go',(v)=>{got=v},'opt');
    const cb=document.querySelector('.confirm input[type=checkbox]');out.dlg={has:!!cb,def:cb.checked};cb.click();document.querySelector('.confirm .danger').click();out.dlg.got=got;
    // F32: deleting a project's only group creates Main and keeps the chat
    for(const x of store.groups.filter(x=>x.projectId===pid&&x!==G1&&!x.auto))deleteGroup(x,false);
    const sid1=A;deleteGroup(G1,false);const mainG=store.groups.find(x=>x.projectId===pid&&!x.auto);out.only={name:mainG?.name,chat:!!mainG?.sessionIds.includes(sid1)};
    return out;})()`);
  assert.deepStrictEqual(r.only, { name: 'Main', chat: true }, 'deleting the only group creates Main and keeps its chat');
  assert.deepStrictEqual(r.keep, { gone: true, chat: true, card: true, lay: true, flow: true, hidden: false }, 'artifacts kept by default and everything moved home');
  assert.deepStrictEqual(r.drop, { gone: true, chat: true, card: false, hidden: true }, 'ticked: artifacts deleted');
  assert.deepStrictEqual(r.dlg, { has: true, def: false, got: true }, 'option off by default');
  console.log('check-group-delete ok'); app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
