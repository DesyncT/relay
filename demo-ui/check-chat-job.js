// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9498, artifacts = path.join(root, '.relay/artifacts');
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async () => {
 let target;
 for(let i=0;i<80&&!target;i++){try{target=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'&&/demo-ui/.test(t.url));}catch{} if(!target)await sleep(100);}
 assert(target); ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(pending.has(d.id)){const[ok,fail]=pending.get(d.id);pending.delete(d.id);d.error?fail(new Error(d.error.message)):ok(d.result);}};
 await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
 await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
 await ev("document.querySelector('#emptyb').click()");await until('panes.size===1');
 await ev("window.sid=[...panes.keys()][0];window.p=panes.get(sid);p.ta.value='Unsent draft';setDraft(sid,p.ta.value);p.root.querySelector('[aria-label=\"Chat actions\"]').click()");
 await ev("[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='Job title and instructions').click()");await until("!!document.querySelector('.job-editor[open]')");
 await ev("document.querySelector('[aria-label=\"Job title\"]').value='Accessibility reviewer';document.querySelector('[aria-label=\"Bio / instructions\"]').value='Check keyboard access. Preserve user data.';document.querySelector('.job-editor form').requestSubmit()");
 await until("!document.querySelector('.job-editor')");
 assert(await ev("p.tt.textContent==='Accessibility reviewer'&&p.ta.value==='Unsent draft'"));
 assert(await ev("bridge.call('chat:info',sid).then(i=>i.bio==='Check keyboard access. Preserve user data.'&&i.title==='Accessibility reviewer')"));
 await ev('editChatJob(p)');await until("!!document.querySelector('.job-editor[open]')");
 await ev("document.querySelector('[aria-label=\"Bio / instructions\"]').value='Cancelled edit';document.querySelector('.job-editor button[type=button]').click()");
 assert(await ev("bridge.call('chat:info',sid).then(i=>i.bio==='Check keyboard access. Preserve user data.')"));
 await cdp('Page.reload'); await until('typeof panes!=="undefined"&&panes.size===1');
 await ev("window.p=[...panes.values()][0];window.sid=p.sid;editChatJob(p)");await until("!!document.querySelector('.job-editor[open]')");
 assert(await ev("document.querySelector('[aria-label=\"Job title\"]').value==='Accessibility reviewer'&&document.querySelector('[aria-label=\"Bio / instructions\"]').value==='Check keyboard access. Preserve user data.'&&p.ta.value==='Unsent draft'"));
 fs.mkdirSync(artifacts,{recursive:true});
 for(const [width,height] of [[1280,800],[390,700]]){
 await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 assert(await ev("(()=>{const r=document.querySelector('.job-editor').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()"));
 fs.writeFileSync(path.join(artifacts,`chat-job-${width}.png`),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 }
 await ev("p.sid='missing-session-for-save-test';document.querySelector('[aria-label=\"Bio / instructions\"]').value='Retain on failed save';document.querySelector('.job-editor form').requestSubmit()");
 await until("!document.querySelector('.job-editor [role=alert]').hidden");
 assert(await ev("document.querySelector('[aria-label=\"Bio / instructions\"]').value==='Retain on failed save'&&!document.querySelector('.job-editor button[type=submit]').disabled"));
 await ev("p.sid=sid;document.querySelector('[aria-label=\"Bio / instructions\"]').value='';document.querySelector('.job-editor form').requestSubmit()"); await until("!document.querySelector('.job-editor')");
 assert(await ev("bridge.call('chat:info',sid).then(i=>i.bio==='')"));
 console.log('PASS editor menu, save, cancel, reload persistence, preserved draft, narrow layout, failed-save recovery, clear instructions');
 finish(0);
})().catch(e=>{console.error(e);finish(1);});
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
