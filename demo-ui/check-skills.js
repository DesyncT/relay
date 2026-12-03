// Skill cards: create, link to chats, prompt injection, hidden display, removal, copy/paste. node demo-ui/check-skills.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-skill-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-skill-project-'));
const port = 9549, shot = process.env.RELAY_SKILL_SHOT || path.join(data, 'skills.png');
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
  // the canvas menu offers a skill card
  await ev("document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:700,clientY:620}))");
  assert(await ev("[...document.querySelectorAll('#menu button')].some(b=>b.textContent==='New skill card')"), 'menu has New skill card');
  await ev("[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='New skill card').click()");
  await until("[...cards.keys()].some(k=>k.startsWith('sk:'))"); await ev("window.k=[...cards.keys()].find(k=>k.startsWith('sk:'))");
  // edit it through its own fields
  await ev("(()=>{const r=cards.get(k).root,n=r.querySelector('.skname'),t=r.querySelector('.sktext');n.value='TDD';n.dispatchEvent(new Event('input'));t.value='1. Write a failing test first'+String.fromCharCode(10)+'2. Make it pass';t.dispatchEvent(new Event('input'))})()");
  assert.deepStrictEqual(await ev("(({name,text})=>({name,text}))(mg.cards.find(c=>artId(c)===k))"), { name: 'TDD', text: '1. Write a failing test first\n2. Make it pass' });
  // drag its handle onto chat b
  await ev("mg.layout[k]={x:40,y:600,w:340,h:340};applyGeom(cards.get(k));drawLinks()"); await sleep(100);
  const h = await ev("(()=>{const r=cards.get(k).fhs.querySelector('.fh').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  const t = await ev("(()=>{const r=panes.get(b).root.querySelector('.log').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  const md = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await ev("cards.get(k).fhs.classList.add('near')"); await md('mousePressed', h.x, h.y); for (let i = 1; i <= 8; i++) await md('mouseMoved', h.x + (t.x - h.x) * i / 8, h.y + (t.y - h.y) * i / 8); await md('mouseReleased', t.x, t.y);
  await until('(mg.skillLinks||[]).length===1');
  assert.strictEqual(await ev('mg.skillLinks[0].to===b && mg.skillLinks[0].from===k'), true, 'skill linked to chat b');
  assert.strictEqual(await ev("document.querySelectorAll('#links .skill-link').length"), 1, 'dashed skill line drawn');
  assert.strictEqual(await ev('mg.flows.length'), 1, 'skill link is not a conveyor arrow');
  assert.strictEqual(await ev('Flow.srcs(mg.flows,b).length'), 1, 'routing still sees one source for b');
  assert.match(await ev("cards.get(k).root.querySelector('.skuse').textContent"), /Used by 1 chat/);
  // prompt injection only for the linked chat, hidden in the chat view
  const inj = await ev('skillInstructions(b)');
  assert(inj.includes('Relay required skills for this step') && inj.includes('- TDD:') && inj.includes('Write a failing test first'), 'instructions injected');
  assert.strictEqual(await ev('skillInstructions(a)'), '', 'unlinked chat gets nothing');
  assert.strictEqual(await ev('visibleUserText("Build it"+skillInstructions(b))'), 'Build it', 'skill block hidden from the chat view');
  await ev(`(()=>{const p=cards.get(k).root.querySelector('.skpick');p.append(Object.assign(document.createElement('option'),{value:'tdd-skill',textContent:'tdd-skill'}));p.value='tdd-skill';p.dispatchEvent(new Event('change'))})()`);
  assert((await ev('skillInstructions(b)')).includes('use the installed skill "tdd-skill"'), 'installed skill named');
  // live busy status of arrow targets travels with every message
  assert(/reviewer|New session|: idle/.test(await ev('chatStatus(a)')) && (await ev('chatStatus(a)')).includes(': idle'), 'idle target listed');
  await ev('working.add(b)'); assert((await ev('chatStatus(a)')).includes('WORKING'), 'busy target marked WORKING'); await ev('working.delete(b)');
  assert.strictEqual(await ev('chatStatus(b)'), '', 'no arrows, no status block');
  assert.strictEqual(await ev('visibleUserText("Hi"+chatStatus(a)+skillInstructions(b))'), 'Hi', 'status block hidden from the chat view');
  // copy/paste carries the skill card and its link
  await ev("document.activeElement.blur();setSel([b,k]);copySel()"); await until("navigator.clipboard.readText().then(t=>t.includes('\"skills\"'),()=>false)");
  await ev("navigator.clipboard.readText().then(t=>pasteFlow(t,{x:1400,y:200}))"); await until('mg.skillLinks.length===2&&mg.cards.filter(c=>c.type===\"skill\").length===2');
  assert.strictEqual(await ev("(()=>{const l=mg.skillLinks[1];return l.from!==k&&l.to!==b&&mg.sessionIds.includes(l.to)})()"), true, 'pasted link is remapped');
  // removing the chat from the canvas drops its skill link; removing the card drops the rest
  await ev('closePane(b)'); assert.strictEqual(await ev('mg.skillLinks.filter(l=>l.from===k).length'), 0, 'closing chat drops link');
  await ev("cards.get(k).root.querySelector('.cx').click()"); assert.strictEqual(await ev("mg.cards.some(c=>artId(c)===k)"), false, 'card removed');
  console.log('ok skills + chat status: menu, edit, drag link, no routing impact, prompt injection, hidden text, installed skill, copy/paste, cleanup');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
