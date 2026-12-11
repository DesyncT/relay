// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9584;
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  let target;
  for(let i=0;i<100&&!target;i++){try{target=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'&&/demo-ui/.test(t.url));}catch{}if(!target)await sleep(100);}
  assert(target,'isolated canvas opens'); ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(pending.has(d.id)){const[ok,fail]=pending.get(d.id);pending.delete(d.id);d.error?fail(new Error(d.error.message)):ok(d.result);}};
  await cdp('Page.enable'); await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()");await until('panes.size===1');
  await ev("(async()=>{window.a=[...panes.keys()][0];window.b=await newChatHere(640,40);window.output=addOutputs(mg,1200,40);mg.flows=[{id:'dev',from:a,to:b},{id:'final',from:b,to:output}];window.receipts=0;RelayExt.on('flow-finished',()=>receipts++);openFlowWatch(mg,output)})()");
  await until("document.querySelector('.flow-watch[open]')");
  assert.match(await ev("document.querySelector('.fw-status').textContent"),/Not started/);
  await ev('watchStart(a);paintFlowWatch()');assert.match(await ev("document.querySelector('.fw-status').textContent"),/Handing off/);
  await ev('watchRun(output).changedAt=Date.now()-4000;watchTick()');assert.match(await ev("document.querySelector('.fw-status').textContent"),/Waiting for final delivery/);
  await ev("working.add(b);watchCandidate(mg,{to:output,src:b,text:'## Summary\\nBuilt the requested feature.\\n## Result\\nComplete deliverable.\\n## Verification\\nChecks passed.\\n## Remaining limitations\\nNo live provider call.'});watchTick()");
  assert.equal(await ev('(store.outRows[output]||[]).length'),0,'candidate not published while working');
  await ev("working.delete(b);watchRun(output).changedAt=Date.now()-4000;store.flow.heldProjects={[mg.projectId]:true};watchTick()");assert.match(await ev("document.querySelector('.fw-status').textContent"),/Paused/);
  await ev("store.flow.heldProjects={};watchRun(output).errors={[b]:'review failed'};watchTick()");assert.match(await ev("document.querySelector('.fw-status').textContent"),/Needs attention/);
  await ev("delete watchRun(output).errors[b];watchDelivery(b,1);watchRun(output).changedAt=Date.now()-4000;watchTick()");assert.equal(await ev('(store.outRows[output]||[]).length'),0,'pending handoff blocks completion');
  await ev("watchDelivery(b,-1);watchRun(output).changedAt=Date.now()-4000;watchTick();watchTick()");
  assert.equal(await ev('(store.outRows[output]||[]).length'),1);assert.equal(await ev('receipts'),1,'one completion event');
  assert.match(await ev("document.querySelector('.fw-status').textContent"),/Finished/);
  assert(await ev("document.querySelector('.fw-body').textContent.includes('Full result')&&document.querySelector('.fw-body').textContent.includes('Complete deliverable.')"));
  assert(await ev("!!document.querySelector('.fw-result .ofx h2')"),'result uses Markdown headings');
  await cdp('Emulation.setDeviceMetricsOverride',{width:480,height:800,deviceScaleFactor:1,mobile:false});
  assert(await ev("document.querySelector('.flow-watch').getBoundingClientRect().width<=innerWidth"),'fits narrow window');
  const shot=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(os.tmpdir(),'relay-flow-watch-narrow.png'),Buffer.from(shot.data,'base64'));
  await cdp('Emulation.clearDeviceMetricsOverride');
  const desktop=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(os.tmpdir(),'relay-flow-watch-desktop.png'),Buffer.from(desktop.data,'base64'));
  await ev("watchDialog.close();watchStart(a);openFlowWatch(mg,output);watchRun(output).changedAt=Date.now()-4000;watchTick()");assert.match(await ev("document.querySelector('.fw-status').textContent"),/Waiting for final delivery/);assert(!await ev("document.querySelector('.fw-body').textContent.includes('Complete deliverable.')"),'old result is not shown as new completion');
  await ev('watchStop(a);watchTick()');assert.match(await ev("document.querySelector('.fw-status').textContent"),/Needs attention/);
  await ev('watchStart(a);watchRun(output).changedAt=Date.now()-4000;save()');
  await cdp('Page.reload');await until("!!document.querySelector('#watch-flow')");
  await ev('openFlowWatch(mg)');assert.match(await ev("document.querySelector('.fw-status').textContent"),/Paused/,'unfinished reload is not a false finish');
  console.log('Flow watch UI passed: live statuses, final result/summary, once-only delivery, delays, failure, cancellation, narrow layout and reload');
})().then(()=>finish(0),e=>{console.error(e);finish(1)});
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
