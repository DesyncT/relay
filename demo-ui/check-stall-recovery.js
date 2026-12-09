// Stall recovery in the real UI with chat:send / chat:stop / chat:retry stubbed (no AI calls). node demo-ui/check-stall-recovery.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-st-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-st-project-'));
const port = 9615, shot = process.env.RELAY_ST_SHOT || path.join(data, 'st.png');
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
  await ev(`(async()=>{window.a=[...panes.keys()][0];window.b=await newChatHere(640,40);window.c=await newChatHere(1240,40);mg.layout[a]={x:40,y:40,w:520,h:480};addFlow(mg,b,c);await refreshTree();reconcile();store.boss=a;
    window.log=[];window.ok=true;const orig=call;call=async(ch,...x)=>{if(ch==='chat:send'||ch==='chat:stop'||ch==='chat:retry'){log.push([ch,...x]);return ch==='chat:send'?ok:true}return orig(ch,...x)}})()`);
  await until('panes.size===3');
  const sends = (to) => ev(`log.filter(l=>l[0]==='chat:send'&&l[1]===${to}).length`);
  // 1. a failed delivery is retried by the watchdog and un-pauses the conveyor
  await ev("ok=null;deliver(b,{to:c,text:'hello'})"); await until("!!Object.values(store.flow.out).find(r=>r.failed)"); assert.strictEqual(await ev('!!store.flow.paused[b]'), true, 'a failed send pauses');
  await ev("ok=true"); await ev('RelayWatchdog.tick()'); await until("!store.flow.paused[b]"); assert.strictEqual(await sends('c'), 2, 'sent again');
  // 2. a lost handoff (sent, target never started) is re-sent, then the boss decides
  await ev("store.flow.out={};store.watch.tries={};store.watch.reported={};log.length=0;deliver(b,{to:c,text:'again'})"); await sleep(200); await ev("for(const r of Object.values(store.flow.out))r.sentAt=Date.now()-3*60000");
  await ev('RelayWatchdog.tick()'); await sleep(200); assert.strictEqual(await sends('c'), 2, 'lost handoff re-sent once');
  await ev("for(const r of Object.values(store.flow.out))r.sentAt=Date.now()-3*60000;RelayWatchdog.tick()"); await sleep(200);
  await ev("for(const r of Object.values(store.flow.out))r.sentAt=Date.now()-3*60000;RelayWatchdog.tick()"); await sleep(300);
  assert.strictEqual(await ev("log.filter(l=>l[0]==='chat:send'&&l[1]===a&&/never started/.test(l[2])).length"), 1, 'after 2 retries the boss is asked, once');
  assert.strictEqual(await ev("[...panes.get(b).root.querySelectorAll('.sys')].some(n=>/Rerouted by boss/.test(n.textContent))"), true, 'calm status line');
  // 3. a wait that came due while the app was closed fires
  await ev("store.flow.out={};log.length=0;store.flow.waits={w1:{due:Date.now()-5000,sid:b,o:{to:c,text:'late'}}};RelayWatchdog.tick()"); await sleep(300);
  assert.strictEqual(await ev("log.some(l=>l[1]===c&&l[2]==='late')&&!store.flow.waits.w1"), true, 'saved wait re-armed');
  // 4. a chat stuck on working is stopped and retried
  await ev("log.length=0;working.add(c);wstart.set(c,Date.now()-30*60000);RelayWatchdog.tick()"); await sleep(300);
  assert.strictEqual(await ev("log.some(l=>l[0]==='chat:stop'&&l[1]===c)&&log.some(l=>l[0]==='chat:retry'&&l[1]===c)"), true, 'stuck chat: stop then retry'); await ev("working.delete(c)");
  // 5. hold: nothing happens
  await ev("log.length=0;store.flow.held=true;working.add(c);wstart.set(c,Date.now()-90*60000);store.watch.tries={};store.watch.reported={};RelayWatchdog.tick()"); await sleep(300); assert.strictEqual(await ev('log.length'), 0, 'held factory: watchdog is quiet'); await ev("store.flow.held=false;working.delete(c)");
  // 6. a hit step limit is handed to the boss
  await ev("log.length=0;store.flow.paused[b]='Paused after 12 automatic arrow steps. Review the results.';RelayWatchdog.tick()"); await sleep(300);
  assert.strictEqual(await ev("log.filter(l=>l[0]==='chat:send'&&l[1]===a&&/step limit/.test(l[2])).length"), 1, 'limit goes to the boss');
  console.log('ok stall recovery: failed and lost handoffs, saved waits, stuck chat, hold, limits to the boss');
  app.kill(); process.exit(0);
})().catch(e => { console.error(e); app.kill(); process.exit(1); });
