// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9494, artifacts = path.join(root, '.relay/artifacts');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
  require('./test-flow'); require('./test-conveyors');
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /demo-ui/.test(t.url)); } catch {} if (!target) await sleep(100); }
  assert(target, 'Test renderer started'); ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { const [ok, fail] = pending.get(d.id); pending.delete(d.id); d.error ? fail(new Error(d.error.message)) : ok(d.result); } };
  await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await until("!!document.querySelector('#emptyb') && !document.querySelector('#emptyb').hidden");
  await ev("document.querySelector('#emptyb').click()"); await until('panes.size===1');
  await ev("document.querySelector('#rail [data-act=chat]').click()"); await until('panes.size===2');
  await ev("document.querySelector('#rail [data-act=chat]').click()"); await until("typeof panes !== 'undefined' && panes.size===3");
  await ev("window.ids=[...panes.keys()]; addFlow(mg,ids[0],ids[1]);addFlow(mg,ids[0],ids[2]);editFlow(mg,mg.flows[0])");
  assert(await ev("document.querySelector('dialog').open"));
  await ev("(()=>{const d=document.querySelector('dialog');d.querySelector('[aria-label=\"Follow this arrow if\"]').value='The review passed';d.querySelector('[aria-label=\"Prompt for the next chat\"]').value='Continue with the approved work.';d.querySelector('form').requestSubmit()})()");
  await ev("mg.flows[1].condition='The review failed';mg.flows[1].prompt='Fix the reported issues.';save();drawLinks()");
  assert.strictEqual(await ev('mg.flows[0].condition'), 'The review passed');
  assert(await ev("[...document.querySelectorAll('#links .flow-label,#links .fhit title')].some(n=>n.textContent.includes('The review passed'))"));
  assert(await ev("JSON.parse(localStorage.getItem('relay.ui.v2')).groups.some(g=>g.flows.some(f=>f.condition==='The review passed'&&f.prompt==='Continue with the approved work.'))"));
  console.log('ok arrow editor, labels and saved conditions/prompts');
  await ev("window.originalCall=call;window.deliveries=[];call=(ch,...a)=>{if(ch==='chat:send'){deliveries.push(a);return Promise.resolve(true)}return originalCall(ch,...a)}");
  await ev("route(mg,ids[0],100,'Review approved.\\n@route '+mg.flows[0].id)");
  assert.strictEqual(await ev('deliveries.length'), 1); assert(await ev("deliveries[0][0]===ids[1]&&deliveries[0][1].includes('Continue with the approved work.')&&!deliveries[0][1].includes('@route')&&deliveries[0][3].queue"));
  await ev("route(mg,ids[0],101,'Needs fixes.\\n@route '+mg.flows[1].id)");
  assert(await ev("deliveries.length===2&&deliveries[1][0]===ids[2]&&deliveries[1][1].includes('Fix the reported issues.')"));
  await ev("route(mg,ids[0],102,'Undecided');routeHops.set(ids[0],12);route(mg,ids[0],103,'Approved.\\n@route '+mg.flows[0].id)");
  assert.strictEqual(await ev("deliveries.filter(d=>!d[1].includes('no valid arrow decision')).length"), 2); // the undecided answer is re-asked, never routed
  assert(await ev("panes.get(ids[0]).log.textContent.includes('Paused after 12')"));
  assert(await ev('addFlow(mg,ids[2],ids[0])'), 'Return arrow allowed');
  await ev("mg.cards.push({id:'test',type:'outputs'});routeHops.clear();deliveries=[];mg.flows=[{id:'review',from:ids[0],to:ids[1]},{id:'fail',from:ids[1],to:ids[2],condition:'Failed'},{id:'pass',from:ids[1],to:'o:test',condition:'Passed'},{id:'retry',from:ids[2],to:ids[0]}];store.flow={fwd:{},pend:{}};route(mg,ids[0],200,'Start');route(mg,ids[1],201,'Needs fixes.\\n@route fail');route(mg,ids[2],202,'Fixed');route(mg,ids[0],203,'Review again');route(mg,ids[1],204,'Approved.\\n@route pass');route(mg,ids[1],204,'Approved.\\n@route pass')");
  assert.deepStrictEqual(await ev('deliveries.map(x=>x[0])'), await ev('[ids[1],ids[2],ids[0],ids[1]]'));
  await until("(store.outRows['o:test']||[]).length===1");
  assert.strictEqual(await ev("store.outRows['o:test'].length"),1,'output delivered once');
  await ev("routeHops.set(ids[1],12);route(mg,ids[1],205,'Approved.\\n@route pass')");
  await until("(store.outRows['o:test']||[]).length===2");
  assert.strictEqual(await ev("store.outRows['o:test'].length"),2,'terminal output remains available at the hop limit');
  await ev("window.savedCall=call;call=(ch,...a)=>ch==='chat:send'?Promise.resolve(null):savedCall(ch,...a);routeHops.clear();route(mg,ids[0],206,'Delivery failure')");
  await until('!!store.flow.paused?.[ids[0]]');
  assert(await ev("store.flow.paused[ids[0]].includes('delivery failed')"),'failed transport pauses rather than blindly resending');
  await ev("call=savedCall;panes.get(ids[0]).log.querySelectorAll('.flow-pause').forEach(n=>n.remove())");
  await ev("routeHops.clear();deliveries=[];mg.flows=[{id:'forward',from:ids[0],to:ids[1]},{id:'back',from:ids[1],to:ids[0]}];store.flow={fwd:{},pend:{}};for(let i=0;i<15;i++)route(mg,ids[i%2],300+i,'Loop '+i)");
  assert.strictEqual(await ev('deliveries.length'),12,'loop bounded to twelve automatic deliveries');
  assert(await ev('!!store.flow.paused[ids[0]]'),'pause persisted');
  assert(await ev("!!panes.get(ids[0]).log.querySelector('[role=status]')"),'pause announced accessibly');
  fs.mkdirSync(artifacts, { recursive: true });
  await ev('reveal(ids[0])');
  fs.writeFileSync(path.join(artifacts, 'conditional-conveyor-paused.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await ev("save();window.reloadIds=ids;location.reload()");
  await until("typeof panes !== 'undefined' && panes.size===3");
  assert(await ev('Object.values(store.flow.paused).some(Boolean)'),'pause survives renderer reload');
  assert(await ev("!!document.querySelector('.flow-pause')"),'pause restored visibly');
  await ev("window.ids=[...panes.keys()];window.originalCall=call;window.deliveries=[];call=(ch,...a)=>{if(ch==='chat:send'){deliveries.push(a);return Promise.resolve(true)}return originalCall(ch,...a)};window.pausedId=Object.keys(store.flow.paused).find(id=>store.flow.paused[id]);window.p=panes.get(pausedId);p.ta.value='Continue after checking results';submit(p)");
  assert(await ev('!store.flow.paused[pausedId]&&!routeHops.has(pausedId)'),'manual message restarts budget');
  console.log('ok actual return-to-start loop, retry branch, duplicate output, bounded pause, reload and manual restart');
  await ev('call=originalCall;routeHops.clear()'); console.log('ok pass/fail routing, prompts, missing decisions, return arrows and loop limit');
  await ev("(()=>{const p=panes.get(ids[0]);onWorking([p.sid]);liveStatus.set(p.sid,'Claude: reading flow.js');tick(p);addMsg(p,{from:'claude',at:Date.now(),text:'Checking review findings before choosing the next arrow.',progress:true})})()");
  assert.match(await ev('panes.get(ids[0]).wt.textContent'), /reading flow.js/);
  assert(await ev("document.querySelector('.a.progress').textContent.includes('Checking review findings')"));
  await ev("panes.get(ids[0]).root.querySelector('[aria-label=\"Chat actions\"]').click()");
  assert(await ev("[...document.querySelectorAll('#menu button')].some(b=>b.textContent.startsWith('Edit arrow to '))"));
  console.log('ok live activity, progress messages and keyboard-accessible arrow menu');
  await ev("document.querySelector('#menu')?.remove();editFlow(mg,mg.flows[0])"); fs.mkdirSync(artifacts, { recursive: true });
  for (const [width, height] of [[1280,800],[720,640]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    assert(await ev("(()=>{const r=document.querySelector('dialog').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()"));
    fs.writeFileSync(path.join(artifacts, `conditional-conveyor-${width}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  console.log('ok editor fits desktop and narrow windows; screenshots saved');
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
