// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9586;
const app = spawn(require('electron'), [root, `--remote-debugging-port=${port}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], { stdio: 'ignore', windowsHide: true, env: { ...process.env, RELAY_UI: 'demo-ui/index.html', RELAY_TEST_DATA_DIR: data, RELAY_TEST_PICK: project } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, 10000); pending.set(id, [r => { clearTimeout(timer); resolve(r); }, e => { clearTimeout(timer); reject(e); }]); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Evaluation failed'); return r.result.value; }
async function until(expression) { for (let i = 0; i < 80; i++) { if (await ev(expression)) return; await sleep(100); } throw new Error('Timed out: ' + expression); }
(async()=>{
 let target;for(let i=0;i<100&&!target;i++){try{target=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'&&/demo-ui/.test(t.url));}catch{}if(!target)await sleep(100);}
 assert(target);ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(pending.has(d.id)){const[ok,fail]=pending.get(d.id);pending.delete(d.id);d.error?fail(new Error(d.error.message)):ok(d.result);}};
 await cdp('Page.enable');await until("!!document.querySelector('#emptyb')&&!document.querySelector('#emptyb').hidden");
 await ev("document.querySelector('#emptyb').click()");await until('panes.size===1');
 await ev("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.clipText=text},readText:async()=>window.clipText},configurable:true})");
 await ev("(async()=>{window.on=[...panes.keys()][0];window.off=await newChatHere(640,40);window.originalGroup=mg;await call('sessions:update',on,{title:'Auto On',autoSwitch:true,standIn:'codex'});await call('sessions:update',off,{title:'Auto Off',autoSwitch:false});setSel([on,off]);await copySel()})()");
 const flags=await ev('JSON.parse(clipText).chats.map(c=>c.autoSwitch)');
 assert.deepEqual(flags,[true,false],'copy exports both on and off auto-switch settings');
 assert(await ev("JSON.parse(clipText).chats.every(c=>!('standIn' in c))"),'temporary provider stand-in is not copied');
 await ev("window.targetGroup=newGroup(mg.projectId)");await until('mg===targetGroup');
 await ev("(async()=>{window.pasted=await pasteFlow(clipText,{x:400,y:400});})()");await until('targetGroup.sessionIds.length===2');
 assert.deepEqual(await ev("Promise.all(targetGroup.sessionIds.map(id=>call('chat:info',id))).then(v=>v.map(i=>i.autoSwitch))"),[true,false],'paste preserves flags in backend');
 assert(await ev("Promise.all(targetGroup.sessionIds.map(id=>call('chat:info',id))).then(v=>v.every(i=>!i.standIn))"));
 await until("typeof panes!=='undefined'&&panes.size===2&&[...panes.values()].every(p=>p.info&&p.root.querySelector('.autoswitch'))");
 assert.deepEqual(await ev("targetGroup.sessionIds.map(id=>panes.get(id).root.querySelector('.autoswitch').getAttribute('aria-checked'))"),['true','false']);
 await ev("openTab({id:'g:'+originalGroup.id,kind:'group',gid:originalGroup.id})");await until('mg===originalGroup');
 await ev("openTab({id:'g:'+targetGroup.id,kind:'group',gid:targetGroup.id})");await until('mg===targetGroup');
 assert.deepEqual(await ev("Promise.all(mg.sessionIds.map(id=>call('chat:info',id))).then(v=>v.map(i=>i.autoSwitch))"),[true,false],'switching groups does not reset copied flags');
 const ids=await ev('mg.sessionIds');for(let i=0;i<ids.length;i++)assert.equal(JSON.parse(fs.readFileSync(path.join(data,'sessions',ids[i]+'.json'),'utf8')).autoSwitch,i===0,'flag persisted to disk');
 await cdp('Page.reload');await until("typeof panes!=='undefined'&&panes.size===2&&[...panes.values()].every(p=>p.info&&p.root.querySelector('.autoswitch'))");
 assert.deepEqual(await ev("mg.sessionIds.map(id=>panes.get(id).root.querySelector('.autoswitch').getAttribute('aria-checked'))"),['true','false'],'reload restores flags');
 await ev("(async()=>{setSel(mg.sessionIds);dupNext=true;await copySel()})()");await until('mg.sessionIds.length===4');
 assert.deepEqual(await ev("Promise.all(mg.sessionIds.slice(-2).map(id=>call('chat:info',id))).then(v=>v.map(i=>i.autoSwitch))"),[true,false],'Duplicate preserves flags');
 console.log('Auto-switch copy checks passed: on/off, cross-group paste, group navigation, disk persistence, reload and Duplicate');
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
