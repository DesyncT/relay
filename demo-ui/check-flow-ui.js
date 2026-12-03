// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-flowui-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9495, artifacts = path.join(root, '.relay/artifacts');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {

  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'Test renderer started'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await until("!!document.querySelector('#emptyb') && !document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev("document.querySelector('#rail [data-act=chat]').click()"); await until('panes.size===2');
  await ev("document.querySelector('#rail [data-act=chat]').click()"); await until("typeof panes !== 'undefined' && panes.size===3");
  await ev("window.ids=[...panes.keys()]; window.originalCall=call; window.deliveries=[]; call=(ch,...a)=>{if(ch==='chat:send'){deliveries.push(a);return Promise.resolve(true)}return originalCall(ch,...a)}");
  // 1. an arrow that is off gets the link-off class (delivery of off arrows is Flow's job)
  await ev("mg.flows=[{id:'a',from:ids[0],to:ids[1],off:true},{id:'b',from:ids[1],to:ids[2]}];save();drawLinks()");
  assert.strictEqual(await ev("document.querySelectorAll('#links .flow.link-off').length"), 1);
  // 2. editor: validation error instead of silent correction, then saving the new options
  await ev("editFlow(mg,mg.flows[1])");
  await ev("(()=>{const d=document.querySelector('dialog');d.querySelector('[aria-label=Active]');const i=[...d.querySelectorAll('input[type=number]')];i[0].value='500';d.querySelector('form').requestSubmit()})()");
  assert(await ev("document.querySelector('dialog').open && /1 to 100/.test(document.querySelector('dialog .sterr').textContent)"), 'invalid max shows an error and keeps the dialog open');
  await ev("(()=>{const d=document.querySelector('dialog');const i=[...d.querySelectorAll('input[type=number]')];i[0].value='2';i[1].value='5';d.querySelector('select').value='each';d.querySelector('input[type=checkbox]').checked=false;d.querySelector('form').requestSubmit()})()");
  assert.strictEqual(await ev("JSON.stringify([mg.flows[1].max,mg.flows[1].delay,mg.flows[1].wait,mg.flows[1].off])"), '[2,5,"each",true]');
  // 3. a capped arrow pauses the conveyor naming the arrow, and is drawn link-capped
  await ev("mg.flows=[{id:'c',from:ids[0],to:ids[1],max:2}];store.flow.paused={};const real=Flow.onDone;Flow.onDone=()=>{const r=[];r.capped=[mg.flows[0]];return r};route(mg,ids[0],200,'x');Flow.onDone=real");
  assert(await ev("panes.get(ids[0]).log.textContent.includes('limit of 2 repeats')"));
  assert.strictEqual(await ev("document.querySelectorAll('#links .flow.link-capped').length"), 1);
  // 4. hold queues in order; Resume sends them in that order
  await ev("store.flow.paused={};store.flow.capped={};store.flow.fwd={};mg.flows=[{id:'h1',from:ids[0],to:ids[1]},{id:'h2',from:ids[0],to:ids[2]}];deliveries=[];document.querySelector('#rail [data-act=hold]').click()");
  await ev("route(mg,ids[0],300,'one');route(mg,ids[0],301,'two')");
  await ev("route(mg,ids[0],300,'one');route(mg,ids[0],301,'two')");
  await ev("document.querySelector('#rail [data-act=hold]').click()");
  assert.strictEqual(await ev("JSON.stringify(deliveries.map(x=>[x[0]===ids[1]?1:2,/one/.test(x[1])?'one':'two']))"), '[[1,"one"],[2,"one"],[1,"two"],[2,"two"]]');
  assert.strictEqual(await ev('heldCount()'), 0);
  console.log('ok flow UI: off/capped classes, editor validation, cap pause, hold and resume order');
})().then(() => finish(0), e => { console.error(e.message); finish(1); });
function finish(code) {
  ws?.close(); const kill = spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
  kill.on('exit', async () => {
    await sleep(1000); // Windows releases Chromium profile locks shortly after taskkill exits.
    for (const dir of [data, project]) {
      assert.strictEqual(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()), 'Cleanup stays in the test temp directory');
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
    process.exit(code);
  });
}
