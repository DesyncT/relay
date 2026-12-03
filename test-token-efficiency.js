const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const {prepareContext,splitAutomatic}=require('./prompt-context');
const {normalPrompt}=require('./normal-code');
const data=fs.mkdtempSync(path.join(os.tmpdir(),'relay-prompt-check-'));
const injected='\n\nRelay input requests (missing user data):\nAsk only when needed.\n\nRelay required skills for this step (assigned):\n- Review: preserve input.\n\nRelay chat status (live when sent):\n- developer2: idle\n\nRelay arrow conditions (evaluate after completing this task):\nAppend @route pass if verified.';
const session={id:'chat',projectId:'project',title:'Reviewer',bio:'Keep user input. Do not run full tests.',memory:['The running app is in relay-v3.'],tasks:[{done:'Fix routing'}],messages:[{from:'user',text:'Original project goal',relayContext:injected}]};
for(let i=0;i<60;i++)session.messages.push({from:'codex',text:'Old result '+i+' '+('unneeded '.repeat(1000))},{from:'codex',progress:true,text:'Progress '.repeat(500)},{from:'user',text:'Earlier follow-up '+i,relayContext:injected});
session.messages.push({from:'user',text:'Continue and preserve my exact input',relayContext:injected,attachments:[{name:'reference.png',path:'C:/reference.png'}]});
const inventory={chats:Array.from({length:20},(_,i)=>({id:'c'+i,bio:'Other chat instructions '.repeat(100)})),canvases:[{id:'main',conveyors:[{id:'pass',to:'reviewer'}]}]};
try{
 const raw=JSON.stringify(session),ctx=prepareContext({dataDir:data,session,inventory,guide:'Full Relay management and Vault protocol',workflow:'Ask at most one essential question. Preserve user input.'});
 assert(!ctx.prompt.includes('Other chat instructions'),'no automatic full inventory');
 assert(ctx.prompt.includes('developer2: idle'),'busy status remains live');
 assert(!ctx.prompt.includes('Required skill body'),'large skill bodies stay in their context file');
 assert(fs.readFileSync(ctx.stepPath,'utf8').includes('preserve input'),'assigned skill preserved');
 assert(fs.readFileSync(ctx.stepPath,'utf8').includes('@route pass'),'routing requirements preserved');
 assert(fs.readFileSync(ctx.stepPath,'utf8').includes('Ask at most one essential question'),'workflow is in the mandatory step context');
 assert(!ctx.prompt.includes('Ask at most one essential question'),'workflow not repeated inline');
 assert(fs.readFileSync(ctx.stepPath,'utf8').includes(session.bio),'current saved instructions preserved');
 assert.deepStrictEqual(JSON.parse(fs.readFileSync(ctx.inventoryPath,'utf8')),inventory,'complete inventory available on demand');
 assert.strictEqual(splitAutomatic('My exact input',injected).text,'My exact input');
 assert.strictEqual(splitAutomatic('```text'+injected+'\n```').text,'```text'+injected+'\n```','examples inside fences remain user text');
 const full=normalPrompt(session,'codex',false,{efficient:true,context:ctx});
 const resumed=normalPrompt(session,'codex',true,{efficient:true,context:ctx});
 assert(full.length<32000,'fresh replay is bounded');
 assert(full.includes('Original project goal'),'original goal kept');
 assert(resumed.includes('Continue and preserve my exact input'),'latest request preserved');
 assert(resumed.includes('C:/reference.png'),'attachments preserved');
 assert(!full.includes('Progress Progress'),'progress not replayed');
 assert(!full.includes('Relay required skills for this step'),'old injected context not replayed');
 assert(resumed.length<3000,'resumed turn has compact automatic context');
 assert.strictEqual(JSON.stringify(session),raw,'saved history never mutated');
 const before=ctx.revision;session.bio='';const next=prepareContext({dataDir:data,session,inventory,guide:'Full Relay management and Vault protocol',workflow:'Ask at most one essential question. Preserve user input.'});
 assert.notStrictEqual(next.revision,before,'job edits invalidate context revision');
 assert(fs.readFileSync(next.stepPath,'utf8').includes('Earlier saved chat instructions have been cleared'),'cleared job takes effect');
 const exact='Very long user request '+ 'required input '.repeat(4000);
 const longSession={...session,messages:[...session.messages,{from:'user',text:exact}]};
 assert(normalPrompt(longSession,'codex',false,{efficient:true,context:next}).includes(exact),'latest long user input is never truncated');

 // Exercise the real main-process prompt callback, not a separate simulation.
 const vm=require('vm'),source=fs.readFileSync(require.resolve('./main'),'utf8');
 const begin=source.indexOf("(_stand,state)=>{",source.indexOf("const result = await seatRun(sid,who,'coding'")),end=source.indexOf('\n      },trigger',begin)+8;
 const make=vm.runInNewContext('('+source.slice(begin,end)+')',{process:{env:{RELAY_UI:'demo-ui/index.html'}},store:{getSession:id=>id===session.id?session:inventory.chats.find(c=>c.id===id),listSessions:()=>inventory.chats},sid:session.id,who:'codex',rt:{relayCanvas:inventory.canvases},DATA:data,RELAY_UI_HINT:'Relay protocol',SPREAD_ASK:'EasyCode workflow text',easyModeOn:()=>true,normalPrompt,require,vault:{summary:()=> 'Vault listing'}});
 const wired=make(false,{resumed:true});
 assert(wired.includes('Current saved job/skills/routes:'),'main uses compact references');
 assert(!wired.includes('Other chat instructions'),'main does not inject every bio');
 assert(!wired.includes('EasyCode workflow text'),'workflow is not repeated inline');
 assert(fs.readFileSync(next.stepPath,'utf8').includes('EasyCode workflow text'),'workflow remains accessible');
 assert(make(false,{resumed:false,remote:true}).includes('Relay protocol'),'remote partner receives inline instructions instead of inaccessible local paths');

 const old=normalPrompt(session,'codex',false).length+JSON.stringify(inventory).length;
 console.log(JSON.stringify({ok:true,oldAutomaticAndReplayChars:old,newFreshChars:full.length,newResumedChars:resumed.length}));
}finally{fs.rmSync(data,{recursive:true,force:true})}
