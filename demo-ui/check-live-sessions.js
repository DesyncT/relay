// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9521, artifacts = path.join(root, '.relay/artifacts');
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

 await ev("window.keep=[...panes.keys()][0];window.keepPane=panes.get(keep);keepPane.ta.value='Preserve this unsent draft'");
 await ev("bridge.call('sessions:create',sess(keep).projectId,'delete while fullscreen').then(s=>window.victim=s.id)");
 await until('panes.has(victim)');
 await ev("addCard(mg,{type:'file',path:'orphan-preview.js',sid:victim,at:1});showFull(victim)");
 assert(await ev('fsId===victim&&cards.size===1'));
 await ev("bridge.call('sessions:delete',victim)");
 await until('!panes.has(victim)');
 assert.strictEqual(await ev('fsId'),null,'deleting fullscreen chat must exit fullscreen live');
 assert(await ev("!cv.classList.contains('fs')"),'canvas must leave fullscreen immediately');
 assert.strictEqual(await ev('cards.size'),0,'deleted chat artifact cards must disappear live');
 assert(await ev("panes.get(keep)===keepPane&&keepPane.ta.value==='Preserve this unsent draft'"));
 const batch={id:'idle-dev-review-live',machines:[{name:'dev',agent:'codex',bio:'Implement requested work and fix review findings.'},{name:'reviewer',agent:'codex',bio:'Review with evidence; return failures to dev.'}],outputs:[{name:'finished'}],conveyors:[{from:'dev',to:'reviewer',condition:'',prompt:'Review this implementation.'},{from:'reviewer',to:'dev',condition:'The review failed',prompt:'Fix the findings and resubmit.'},{from:'reviewer',to:'finished',condition:'The review passed',prompt:''}]};
 await ev(`managementFrom(keep,{from:'codex',at:31,text:${JSON.stringify('@manage '+JSON.stringify(batch))}})`);
 await until('panes.size===3');
 assert.strictEqual(await ev('mg.flows.length'),3);
 assert(await ev("Promise.all(tree.sessions.filter(s=>s.id!==keep).map(s=>bridge.call('chat:history',s.id))).then(h=>h.every(m=>m.length===0))"),'configured factory must stay idle');
 assert(await ev("!working.size&&keepPane.ta.value==='Preserve this unsent draft'"));
 // Deliberately complete an old tree request last; it must not resurrect deleted panes.
 await ev("window.realCall=call;window.oldTree=JSON.parse(JSON.stringify(tree));window.releaseOld=null;window.fetchN=0;call=(ch,...a)=>ch==='sessions:tree'&&++fetchN===1?new Promise(r=>releaseOld=r):realCall(ch,...a);window.oldRefresh=refreshTree();void 0");
 await ev("bridge.call('sessions:delete',tree.sessions.find(s=>s.title==='reviewer').id)");
 await until("!tree.sessions.some(s=>s.title==='reviewer')");
 await ev('releaseOld(oldTree);oldRefresh');
 assert(await ev("!tree.sessions.some(s=>s.title==='reviewer')"),'late stale snapshot must not restore a deleted chat');
 await ev('call=realCall');
 console.log('PASS live create/delete, fullscreen removal, artifact cleanup, stale snapshots, preserved draft and idle factory');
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
