// Missing-data Input card: focused Electron integration check. node demo-ui/check-inputs.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-input-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-input-project-'));
const port = 9553, shot = process.env.RELAY_INPUT_SHOT || path.join(data, 'inputs.png');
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

  assert.strictEqual(await ev("typeof captureInput"), 'function', 'Input questions supported');
  await ev("window.q="+JSON.stringify({from:"codex",at:Date.now(),askUser:true,text:'What are the campaign details?\n@input {"questions":["Who is the audience?","What is the budget?"]}'})+";captureInput(a,q)");
  await until("mg.cards.some(c=>c.type==='input')");
  await ev("window.ik=artId(mg.cards.find(c=>c.type==='input'))");
  assert.strictEqual(await ev('cards.get(ik).a.requests[0].questions.length'),2,'two fields');
  await ev('captureInput(a,q)');
  assert.strictEqual(await ev('cards.get(ik).a.requests.length'),1,'deduped');
  assert.strictEqual(await ev("cards.get(ik).root.querySelector('button[type=submit]').disabled"),true,'required answers');
  await ev(`(()=>{const fields=cards.get(ik).root.querySelectorAll('textarea');fields.forEach((f,i)=>{f.value=['Design teams','500 euros'][i];f.dispatchEvent(new Event('input'))})})()`);
  // Simulate transport only: no paid agent runs. Capture the outgoing message after renderer context has been attached.
  await ev(`window.sent=[];window.realCall=call;call=async(ch,...args)=>ch==='chat:send'?(sent.push(args),{queued:true}):realCall(ch,...args)`);
  await ev("cards.get(ik).root.querySelector('button[type=submit]').click()");
  await until('sent.length===1');
  assert.strictEqual(await ev('sent[0][0]===a'),true,'answer returns to asker');
  assert.match(await ev('sent[0][1]'),/Who is the audience\?[\s\S]*Design teams[\s\S]*500 euros/);
  await until("cards.get(ik).a.requests[0].status==='sent'");
  assert.strictEqual(await ev('mg.flows.length'),1,'flow wiring unchanged');

  assert.match(await ev('inputInstructions(a)'), /@input/,'agents get request instructions');
  assert.strictEqual(await ev('visibleUserText("Build it"+inputInstructions(a))'),'Build it','hidden instructions');
  assert.strictEqual(await ev("inputQuestions({from:'codex',progress:true,askUser:true,text:'Ignore me'}).length"),0);
  assert.strictEqual(await ev("inputQuestions({from:'user',askUser:true,text:'Ignore me'}).length"),0);
  assert.strictEqual(await ev("inputQuestions("+JSON.stringify({from:"codex",text:'```text\n@input {"questions":["Example?"]}\n```'})+").length"),0,"code examples ignored");
  // The actual completion handler must hold questions and route resumed results.
  await ev("window.turnMessage=q;window.beforeHold=sent.length;call=async(ch,...args)=>ch==='chat:history'?[turnMessage]:ch==='chat:send'?(sent.push(args),{queued:true}):realCall(ch,...args)");
  await ev('onTurnDone(a)');
  assert.strictEqual(await ev('sent.length===beforeHold'),true,'question never forwarded');
  await ev("turnMessage={from:'codex',at:Date.now()+100,text:'Campaign ready'};onTurnDone(a)");
  await until('sent.length>beforeHold');
  assert.strictEqual(await ev('sent.at(-1)[0]===b'),true,'finished result routes to next step');

  // A normal ask-user message needs no special syntax.
  await ev("captureInput(b,{from:'claude',at:Date.now()+1,askUser:true,text:'Which region?',options:['EU','US']})");
  assert.strictEqual(await ev('cards.get(ik).a.requests[1].sid===b'),true,'second asker');
  assert.strictEqual(await ev("cards.get(ik).root.querySelectorAll('.input-option').length"),2,'quick choices');
  await ev("cards.get(ik).root.querySelector('.input-option').click()");
  assert.strictEqual(await ev('cards.get(ik).a.requests[1].questions[0].value'),'EU');
  // Failed delivery preserves drafts and remains retryable.
  await ev("call=async(ch,...args)=>ch==='chat:send'?null:realCall(ch,...args)");
  await ev("cards.get(ik).root.querySelector('button[type=submit]').click()");
  await until("!!cards.get(ik).root.querySelector('[role=alert]').textContent");
  assert.strictEqual(await ev('cards.get(ik).a.requests[1].status'),'pending');
  assert.strictEqual(await ev('cards.get(ik).a.requests[1].questions[0].value'),'EU');
  // Rebuild from persisted state; it keeps questions, answers and submission status.
  await ev('save();window.gid=mg.id');
  await cdp('Page.reload'); await until("typeof captureInput==='function'&&mg&&mg.cards.some(c=>c.type==='input')&&cards.size>0");
  await ev("window.ik=artId(mg.cards.find(c=>c.type==='input'))");
  assert.strictEqual(await ev("cards.get(ik).a.requests[0].status"),'sent');
  assert.strictEqual(await ev("cards.get(ik).a.requests[1].questions[0].value"),'EU');
  await ev('mg.layout[ik]={x:40,y:40,w:390,h:570};applyGeom(cards.get(ik));reveal(ik)');
  assert(await ev("(()=>{const r=cards.get(ik).root;return r.scrollWidth<=r.clientWidth+1&&r.querySelector('textarea').getBoundingClientRect().width>200})()"),'readable card layout');
  const png=await cdp('Page.captureScreenshot');fs.writeFileSync(shot,Buffer.from(png.data,'base64'));
  await ev('mg.layout[ik].w=280;applyGeom(cards.get(ik))');
  assert(await ev("(()=>{const r=cards.get(ik).root;return r.scrollWidth<=r.clientWidth+1})()"),'narrow card has no horizontal overflow');
  const narrow=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(data,'inputs-narrow.png'),Buffer.from(narrow.data,'base64'));
  // Copying a flow creates an empty inbox in its new project, with no old requester IDs or answers.
  await ev('document.activeElement.blur();setSel([mg.sessionIds[0],ik]);copySel()');
  await until("navigator.clipboard.readText().then(t=>t.includes('relayFlow'))");
  assert.strictEqual(await ev("navigator.clipboard.readText().then(t=>JSON.parse(t).cards.find(o=>o.c.type==='input').c.requests.length)"),0,'clipboard inbox excludes private answers and old requester IDs');
  await ev("captureInput(cards.get(ik).a.requests[1].sid,{from:'claude',at:Date.now()+1000,text:'Completed with the supplied region'})");
  assert.strictEqual(await ev('cards.get(ik).a.requests[1].status'),'resolved','continuing in chat clears an old request');
  await ev("cards.get(ik).root.querySelector('.cx').click();document.querySelector('#canvas').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:700,clientY:620}))");
  assert(await ev("[...document.querySelectorAll('#menu button')].some(b=>b.textContent==='New input card')"),'manual Input menu');
  await ev("[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='New input card').click()");
  assert.strictEqual(await ev("mg.cards.find(c=>c.type==='input').requests.length"),0,'manual inbox starts empty');
  console.log('ok input: multi-field requests, deduplication, validation, answer delivery, choices, failure recovery, persistence');
  app.kill();process.exit(0);
})().catch(e=>{console.error(e);app.kill();process.exit(1)});

