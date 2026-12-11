// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 30000 + Math.floor(Math.random() * 10000);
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
 await cdp('Page.enable');await until("!!document.querySelector('#watch-flow')");
 await ev("document.querySelector('#emptyb').click()");await until('panes.size===1');
 for(const width of [1400,900,640,480]){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
   const state=await ev(`(()=>{const w=document.querySelector('#watch-flow'),r=document.querySelector('#rail'),m=document.querySelector('#main'),crumb=document.querySelector('#crumb'),more=document.querySelector('#rail-more'),b=w.getBoundingClientRect(),i=w.querySelector('svg').getBoundingClientRect();return {buttonWidth:w.clientWidth,iconFits:i.left>=b.left&&i.right<=b.right+1,railRight:r.getBoundingClientRect().right,railBottom:r.getBoundingClientRect().bottom,mainBottom:m.getBoundingClientRect().bottom,viewport:innerWidth,label:w.getAttribute('aria-label'),crumbDisplay:getComputedStyle(crumb).display,moreDisplay:more&&getComputedStyle(more).display,zoomInDisplay:getComputedStyle(r.querySelector('[data-act="in"]')).display}})()`);
   assert(state.iconFits,`Watch icon spills outside its button at ${width}px: ${JSON.stringify(state)}`);
   assert.equal(state.label,'Watch flow','button has an accessible name');
   assert(state.railRight<=state.viewport,`toolbar escapes viewport at ${width}px`);
   assert(state.railBottom>=state.mainBottom-50,`canvas tools are in the slim bottom bar at ${width}px`);
   if(width<=1280){assert(state.moreDisplay&&state.moreDisplay!=='none','secondary canvas tools are available through More');assert.equal(state.zoomInDisplay,'none','secondary zoom control moves into More at compact widths');assert.equal(state.crumbDisplay,'none','breadcrumb hides below 1400px');}
   const widths=await ev("[...document.querySelectorAll('#rail button')].filter(b=>getComputedStyle(b).display!=='none').map(b=>b.getBoundingClientRect().width)");
   assert(widths.every(w=>w>=28),'toolbar buttons keep usable sizes');
   await ev("document.querySelector('#watch-flow').focus();document.querySelector('#watch-flow').scrollIntoView({block:'nearest',inline:'center'})");
   const pos=await ev("(()=>{const r=document.querySelector('#watch-flow').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
   assert(pos.x>=0&&pos.x<=width,'Watch control can be brought into view');
   await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:pos.x,y:pos.y,button:'left',buttons:1,clickCount:1});
   await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:pos.x,y:pos.y,button:'left',buttons:0,clickCount:1});
   await until("!!document.querySelector('.flow-watch[open]')");
   await ev('watchDialog.close()');
   const stateView=await ev("(()=>{const p=[...panes.values()][0],s=p.sessionState.getBoundingClientRect(),i=p.stateIcon.getBoundingClientRect(),l=p.stateLabel.getBoundingClientRect();return {display:getComputedStyle(p.sessionState).display,height:s.height,sameLine:Math.abs(i.top-l.top)<3,role:p.sessionState.getAttribute('role'),label:p.stateLabel.textContent}})()");
   assert(['flex','inline-flex'].includes(stateView.display),'session state stays in a compact chip');
   assert(stateView.height<=22&&stateView.sameLine,`session state icon and label stay on one line: ${JSON.stringify(stateView)}`);
   assert.equal(stateView.role,'status','session state is announced accessibly');
   await ev("(()=>{const p=[...panes.values()][0];working.add(p.sid);syncSessionState(p)})()");
   assert.deepStrictEqual(await ev("(()=>{const p=[...panes.values()][0];return [p.root.dataset.sessionState,p.stateLabel.textContent]})()"),['working','Working'],'working state is visible');
   await ev("(()=>{const p=[...panes.values()][0],e=sessionEvidence(p.sid);working.delete(p.sid);e.pendingAt=Date.now();syncSessionState(p)})()");
   assert.deepStrictEqual(await ev("(()=>{const p=[...panes.values()][0];return [p.root.dataset.sessionState,p.stateLabel.textContent]})()"),['waiting','Needs input'],'waiting state is visible');
   await ev("(()=>{const p=[...panes.values()][0],e=sessionEvidence(p.sid);e.pendingAt=0;e.error={at:Date.now(),turnAt:e.turnAt};syncSessionState(p)})()");
   assert.deepStrictEqual(await ev("(()=>{const p=[...panes.values()][0];return [p.root.dataset.sessionState,p.stateLabel.textContent]})()"),['error','Error'],'error state is visible');
   await ev("(()=>{const p=[...panes.values()][0];sessionEvidence(p.sid).error=null;syncSessionState(p)})()");
   assert.deepStrictEqual(await ev("(()=>{const p=[...panes.values()][0];return [p.root.dataset.sessionState,p.stateLabel.textContent]})()"),['idle','Idle'],'idle state restores');
   const base=await ev("getComputedStyle([...panes.values()][0].root.querySelector('.comp')).borderColor");
   await ev("[...panes.values()][0].ta.focus()");
   assert.notEqual(await ev("getComputedStyle([...panes.values()][0].root.querySelector('.comp')).borderColor"),base,'composer focus changes its border');
   const bounds=await ev("[...document.querySelectorAll('#rail>*')].map(b=>{const r=b.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width}}).filter(r=>r.width).sort((a,b)=>a.x-b.x)");
   for(let i=1;i<bounds.length;i++)assert(bounds[i].x>=bounds[i-1].right-1,'toolbar controls never overlap');
   if(width===1400||width===480){const shot=await cdp('Page.captureScreenshot');fs.writeFileSync(path.join(os.tmpdir(),'relay-toolbar-'+width+'.png'),Buffer.from(shot.data,'base64'));}
 }
 await cdp('Emulation.clearDeviceMetricsOverride');
 await ev("openSettings()");
 assert.equal(await ev("getComputedStyle(document.querySelector('#rail')).display"),'none','canvas toolbar is hidden on Settings');
 await ev("activate(store.tabs.find(t=>t.kind==='group')?.id)");
 await ev("if(document.querySelector('#side').hidden)document.querySelector('#tog').click()");
 const side0=await ev("document.querySelector('#side').getBoundingClientRect().width"), grip=await ev("(()=>{const r=document.querySelector('#sgrip').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+80}})()");
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:grip.x,y:grip.y});await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:grip.x,y:grip.y,button:'left',clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:grip.x+36,y:grip.y,button:'left',buttons:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:grip.x+36,y:grip.y,button:'left',clickCount:1});
 assert(await ev("document.querySelector('#side').getBoundingClientRect().width")>=side0+30,'sidebar resizes from its edge');
 console.log('Toolbar regression passed: no label overflow, readable controls and real Watch clicks at 1400/900/640/480px');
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
