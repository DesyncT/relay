// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9527, artifacts = require('path').join(require('os').tmpdir(), 'relay-check-shots');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 30000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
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

  await cdp('Emulation.setDeviceMetricsOverride', {width:1400,height:1000,deviceScaleFactor:1,mobile:false});
  await ev("window.ids=[...panes.keys()];mg.ownerLinks=[];addFlow(mg,ids[0],ids[1]);addFlow(mg,ids[1],ids[0]);mg.flows[1].condition='The review failed or actionable defects remain';mg.view={x:30,y:20,z:0.8};applyView()");
  fs.mkdirSync(artifacts,{recursive:true});
  for (const [name, A, B] of [
    ['horizontal',{x:0,y:100,w:400,h:340},{x:800,y:100,w:400,h:340}],
    ['diagonal',{x:0,y:0,w:400,h:340},{x:650,y:420,w:400,h:340}],
    ['vertical',{x:350,y:0,w:400,h:340},{x:350,y:700,w:400,h:340}],
    ['near-vertical',{x:350,y:0,w:400,h:340},{x:390,y:700,w:400,h:340}]
  ]) {
    await ev(`mg.layout[ids[0]]=${JSON.stringify(A)};mg.layout[ids[1]]=${JSON.stringify(B)};ids.forEach(id=>applyGeom(panes.get(id)));drawLinks()`);
    const result = await ev(`(()=>{const paths=[...document.querySelectorAll('#links .fhit')], labels=[...document.querySelectorAll('#links .flow-label')];const points=paths.map(p=>p.getPointAtLength(p.getTotalLength()/2));const boxes=labels.map(l=>l.getBBox());return {gap:Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y),overlap:boxes.length>1&&boxes[0].x<boxes[1].x+boxes[1].width&&boxes[0].x+boxes[0].width>boxes[1].x&&boxes[0].y<boxes[1].y+boxes[1].height&&boxes[0].y+boxes[0].height>boxes[1].y,tipped:labels.length+paths.filter(p=>p.querySelector('title')).length>=paths.length,hitMatches:paths.every(p=>p.previousElementSibling.previousElementSibling.getAttribute('d')===p.getAttribute('d'))}})()`);
    assert(result.gap>=60,name+': reciprocal arrows need clearly separated lanes; got '+result.gap);
    assert(!result.overlap,name+': labels must not overlap');
    assert(result.tipped,name+': an arrow without a label shows its condition as a tooltip');
    assert(result.hitMatches,name+': hit targets must follow the visible path');
    for (let i=0;i<2;i++) {
      await ev(`document.querySelectorAll('#links .fhit')[${i}].dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
      assert.strictEqual(await ev("document.querySelector('dialog textarea').value"),i?'The review failed or actionable defects remain':'');
      await ev("document.querySelector('dialog').close()");
      await until("!document.querySelector('dialog')");
    }
    try { fs.writeFileSync(path.join(artifacts,'separated-arrows-'+name+'.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64')); } catch (e) { console.log('screenshot skipped: '+e.message); } // the picture is only an artifact, never an assertion
    console.log('PASS '+name+': separate curves, labels and correct arrow editor');
  }
  await ev('delFlow(mg.flows[1].id)');
  assert(await ev("document.querySelectorAll('#links .fhit').length===1 && document.querySelector('#links .fhit').getAttribute('d')===link(boxOf(ids[0]),boxOf(ids[1])).d"),'Single arrow returns to original path');
  console.log('PASS single arrow retains original geometry');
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
