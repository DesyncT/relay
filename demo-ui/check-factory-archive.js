// Focused canvas arrow/activity checks. Uses isolated data and no AI provider calls.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrows-')), project = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-arrow-project-'));
const port = 9532, artifacts = require('path').join(require('os').tmpdir(), 'relay-check-shots');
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
 await ev("window.sid=[...panes.keys()][0];window.p=panes.get(sid);p.ta.value='Preserve this draft';setDraft(sid,p.ta.value)");
 await ev("window.legacyPrompt='Create a factory with one developer and one reviewer.';window.legacyMessage={from:'user',at:1,text:legacyPrompt+Management.instructions({projectId:sess(sid).projectId})};addMsg(p,legacyMessage);showFull(sid)");
 assert.strictEqual(await ev("p.log.querySelector('.u').textContent"), 'Create a factory with one developer and one reviewer.');
 assert(await ev("legacyMessage.text.includes('Relay chat/factory management')&&p.ta.value==='Preserve this draft'"), 'Display filtering preserves source and draft');
 const promptShot = process.env.RELAY_PROMPT_SCREENSHOT || path.join(artifacts, 'hidden-prompt.png');
 fs.mkdirSync(path.dirname(promptShot), {recursive:true});
 fs.writeFileSync(promptShot,Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await ev('exitFull()');
 await ev("bridge.call('sessions:update',sid,{title:'dev',bio:'Keep user input.'}).then(refreshTree)");
 const send=async batch=>ev(`managementFrom(sid,{from:'codex',at:10,text:${JSON.stringify('@manage '+JSON.stringify(batch))}})`);
 await send({id:'named',updates:[{target:'DEV',appendBio:'Handle concurrency and edge cases.'}]});
 assert(await ev("bridge.call('chat:info',sid).then(i=>i.bio==='Keep user input.\\n\\nHandle concurrency and edge cases.')"));
 assert(await ev("p.ta.value==='Preserve this draft'&&p.log.textContent.includes('Applied named')"));
 assert(await ev("managementContext(sid).then(t=>t.includes('Keep user input.')&&t.includes(sid)&&t.includes('NEXT turn'))"));
 await send({id:'invalid',machines:[{name:'would-be-created',bio:'Never create this'}],conveyors:[{from:'would-be-created',to:'missing'}]});
 assert.strictEqual(await ev('tree.sessions.length'),1,'batch preflight before creation');
 await ev("managementFrom(sid,{from:'user',text:'@manage {}'});managementFrom(sid,{from:'codex',progress:true,text:'@manage {}'});managementFrom(sid,{from:'codex',text:'```\\n@manage {}\\n```'});managementFrom(sid,{from:'codex',text:'@manage {bad'})");
 assert.strictEqual(await ev('tree.sessions.length'),1);
 await ev("bridge.call('sessions:create',sess(sid).projectId,'DEV').then(refreshTree)");
 await send({id:'ambiguous',updates:[{target:'dev',bio:'Do not overwrite'}]});
 assert(await ev("p.log.textContent.includes('Ambiguous target')"));
 await send({id:'by-id',updates:[{target:await ev('sid'),appendBio:'Use stable IDs.'}]});
 await ev("window.executeBeforeLive=Management.execute;Management.execute=(plan,ledger,key,api)=>executeBeforeLive(plan,ledger,key,{...api,commit:async(p,c)=>{if(p.machines.length===3&&p.machines.some(m=>!panes.has(c[m.name])))throw Error('Created factory panes did not appear before commit');return api.commit(p,c)}})");
 await send({id:'pipeline',factory:{dev:'senior dev',reviewer1:'reviewer1',reviewer2:'reviewer2',brief:'Preserve user data and verify the implementation.'}});
 assert.strictEqual(await ev('tree.sessions.length'),5);
 assert.strictEqual(await ev('mg.flows.length'),5);
 assert.strictEqual(await ev('working.size'),0,'factory stays idle');
 assert(await ev("Promise.all(tree.sessions.filter(s=>s.title.startsWith('reviewer')).map(s=>bridge.call('chat:info',s.id))).then(x=>x.every(s=>s.bio.includes('actionable')||s.bio.includes('concrete defects')))"));
 await ev("window.originalCall=call;window.deliveries=[];call=(ch,...a)=>ch==='chat:send'?(deliveries.push(a),Promise.resolve(true)):originalCall(ch,...a);window.factoryFlows=mg.flows;window.dev=tree.sessions.find(s=>s.title==='senior dev').id;window.r1=tree.sessions.find(s=>s.title==='reviewer1').id;window.r2=tree.sessions.find(s=>s.title==='reviewer2').id;window.out=mg.flows.find(f=>f.gate.stage==='second-pass').to;window.mark=stage=>'\\n@route '+mg.flows.find(f=>f.gate.stage===stage).id");
 await ev("route(mg,r2,20,'Premature'+mark('second-pass'));route(mg,dev,21,'Implementation');route(mg,r1,22,'Fix null inputs'+mark('first-fail'));route(mg,dev,23,'Fixed');route(mg,r1,24,'Approved'+mark('first-pass'));route(mg,r2,25,'Fix race'+mark('second-fail'));route(mg,r2,26,'Premature'+mark('second-pass'));route(mg,dev,27,'Fixed race');route(mg,r1,28,'Approved'+mark('first-pass'));route(mg,r2,29,'Both approved'+mark('second-pass'))");
 assert.deepStrictEqual(await ev('deliveries.map(x=>x[0])'),await ev('[r1,dev,r1,r2,dev,r1,r2]'));
 await ev("watchRun(out).changedAt=Date.now()-4000;watchTick()"); // FlowWatch publishes the final result only once the flow settles
 assert.strictEqual(await ev('store.outRows[out].length'),1);
 assert(await ev("deliveries.find(x=>x[0]===dev)[1].includes('Fix null inputs')"));
 await ev('call=originalCall;save()');
 await cdp('Page.reload'); await until('typeof panes!=="undefined"&&panes.size===5');
 await ev("window.sid=tree.sessions.find(s=>s.title==='dev').id;window.p=panes.get(sid)");
 await send({id:'pipeline',factory:{dev:'senior dev',reviewer1:'reviewer1',reviewer2:'reviewer2'}});
 assert.strictEqual(await ev('tree.sessions.length'),5,'replayed factory does not create duplicates');
 assert.strictEqual(await ev('mg.flows.length'),5);
 assert(await ev("bridge.call('chat:info',sid).then(i=>i.bio.includes('Use stable IDs.'))"));
 assert(await ev("p.ta.value==='Preserve this draft'"));
 await ev("window.realExecute=Management.execute;Management.execute=(plan,ledger,key,api)=>realExecute(plan,ledger,key,{...api,update:async()=>{throw Error('Simulated settings write failure')}})");
 await send({id:'partial',machines:[{name:'partial',bio:'Useful job'}]});
 assert(await ev("p.log.textContent.includes('Simulated settings write failure')&&p.log.textContent.includes('Applied: Created partial')"));
 await ev('Management.execute=realExecute');
 await send({id:'partial',machines:[{name:'partial',bio:'Useful job'}]});
 assert.strictEqual(await ev("tree.sessions.filter(s=>s.title==='partial').length"),1);
 await ev("editChatJob(panes.get(tree.sessions.find(s=>s.title==='reviewer1').id))");await until("!!document.querySelector('.job-editor[open]')");
 fs.mkdirSync(artifacts,{recursive:true});
 fs.writeFileSync(path.join(artifacts,'agent-management-job.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await ev("document.querySelector('.job-editor').close();fit()");
 fs.writeFileSync(path.join(artifacts,'agent-management-factory.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));

 const removed = await ev("[...tree.sessions.filter(s=>['senior dev','reviewer1','reviewer2'].includes(s.title)).map(s=>s.id),mg.cards.find(c=>c.type==='outputs').id].map(id=>({target:id===mg.cards.find(c=>c.type==='outputs').id?'o:'+id:id}))");
 await ev("window.archiveExecute=Management.execute;Management.execute=(p,l,k,a)=>archiveExecute(p,l,k,{...a,archive:async()=>{throw Error('Archive unavailable')}})");
 await send({id:'archive-fails',removes:removed});
 assert.strictEqual(await ev('mg.flows.length'),5,'archive failure preserves factory');
 assert(await ev("p.log.textContent.includes('Archive unavailable')"));
 await ev('Management.execute=archiveExecute');
 await send({id:'archive-factory',removes:removed});
 assert.strictEqual(await ev('mg.flows.length'),0,'arrows removed live');
 assert.strictEqual(await ev('panes.size'),3,'factory panes disappear live, unrelated panes stay');
 assert.strictEqual(await ev('tree.sessions.length'),6,'original sessions preserved');
 const archive = await ev("bridge.call('vault:get',sess(sid).projectId).then(v=>v.bubbles.find(b=>b.name==='Factory history'))");
 assert.strictEqual(archive.items.length,4);
 const snapshots=archive.items.map(i=>JSON.parse(fs.readFileSync(i.path,'utf8')));
 assert.strictEqual(snapshots.flatMap(s=>s.chats).length,3);
 assert(snapshots.flatMap(s=>s.chats).every(c=>c.bio&&Array.isArray(c.messages)),'archives contain complete sessions');
 assert(snapshots.some(s=>s.outputs.some(o=>o.rows.some(r=>r.text.includes('Both approved')))),'output history archived');
 await send({id:'archive-factory',removes:removed});
 assert.strictEqual(await ev("bridge.call('vault:get',sess(sid).projectId).then(v=>v.bubbles.find(b=>b.name==='Factory history').items.length)"),4,'replay does not duplicate archives');
 await ev('fit()');
 fs.writeFileSync(path.join(artifacts,'factory-archived-live.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await cdp('Page.reload'); await until('typeof panes!=="undefined"&&panes.size===3');
 assert.strictEqual(await ev('mg.flows.length'),0,'removal survives reload');
 assert(await ev("managementContext(tree.sessions.find(s=>s.title==='dev').id).then(t=>t.includes('removes'))"),'future agents know archive command');
 await ev("openVault(tree.sessions.find(s=>s.title==='dev').projectId)");
 await until("document.body.textContent.includes('Factory history')");
 fs.writeFileSync(path.join(artifacts,'factory-history-vault.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
 console.log('PASS live creation, Vault archives, failed-archive preservation, live removal, original sessions, outputs, replay and reload');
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

