const assert = require('assert'), fs = require('fs'), vm = require('vm'), {EventEmitter} = require('events'), D = require('./discord-presence');
const main = fs.readFileSync(require.resolve('./main.js'),'utf8');
let socket, instance, connecting=[];
const settings={discordOn:true,discordAppId:'1577982107362525235',githubUrl:'https://github.com/DesyncT/relay',discordHideProject:true,discordTokens:false};
const handlers=new Map();
const context=vm.createContext({settings,console,Date,setTimeout,clearTimeout,app:{whenReady:()=>({then(){}})},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},shell:{openExternal:async()=>{}},require(name){
 if(name==='./github-url') return require('./github-url');
 if(name==='./package.json') return {};
 if(name==='./discord-presence') return {...D,createPresence(options){instance=D.createPresence(options);return instance},netConnect:async(path)=>{
  connecting.push(path);socket=new EventEmitter();socket.writes=[];socket.write=frame=>{socket.writes.push(...D.decode(frame).messages);if(D.decode(frame).messages[0]?.op===0)queueMicrotask(()=>socket.emit('data',D.encode(1,{evt:'READY'})));return true};socket.end=()=>{};socket.destroy=()=>{};return socket;
 }};
 if(name==='net') return {createConnection(path){connecting.push(path);throw new Error('Use netConnect with the complete pipe path')}};
 throw new Error('Unexpected dependency '+name);
}});
const section=main.slice(main.indexOf("const { resolveRepoUrl } = require('./github-url');"),main.indexOf('app.whenReady().then(syncDiscord);')+'app.whenReady().then(syncDiscord);'.length);
vm.runInContext(section,context);
(async()=>{
 try{
  vm.runInContext('syncDiscord()',context);
  assert(instance?.status().running,'main process starts the Discord presence client');
  await new Promise(r=>setImmediate(r));
  assert.strictEqual(connecting[0],D.pipePath(0),'connection receives a complete pipe path once');
  assert.strictEqual(socket.writes[0].data.client_id,'1577982107362525235','correct handshake ID');
  handlers.get('discord:state')(null,{project:'Private project',tokens:1234,working:2,total:3,status:'Working'});
  const activity=socket.writes.find(m=>m.data.cmd==='SET_ACTIVITY').data.args.activity;
  assert.strictEqual(activity.details,'Working on a project','privacy setting applied');
  assert.match(activity.state,/2 of 3 agents working/,'raw snapshot keeps agent counts');
  assert(!activity.state.includes('tokens'),'privacy/settings survive serialization');
  assert.strictEqual(activity.buttons[0].url,settings.githubUrl,'GitHub button retained');
  settings.discordOn=false;vm.runInContext('syncDiscord()',context);
  assert(!instance.status().running,'off switch stops presence');
  assert.strictEqual(socket.writes.at(-1).data.args.activity,null,'off clears Discord activity');
  const defaultStatement=main.match(/const DEFAULTS = (\{[^\n]+\});/)[0];
  assert.strictEqual(vm.runInNewContext(defaultStatement+'; DEFAULTS.discordOn',{HOME:'home'}),true,'Discord presence defaults on');
  const renderer=fs.readFileSync(require.resolve('./demo-ui/app.js'),'utf8');
  const sessions=Array.from({length:20},(_,i)=>({id:'s'+i,projectId:'p'}));
  const canvas={projectId:'p',sessionIds:sessions.slice(0,8).map(s=>s.id).concat('deleted')};
  const ui=vm.createContext({mg:canvas,focus:'s0',tree:{sessions},working:new Set(['s0','s3','s15']),sess:id=>sessions.find(s=>s.id===id),proj:()=>({name:'jarvis'}),call:async()=>({spend:{codex:{tokens:1234}}})});
  const infoSource=renderer.slice(renderer.indexOf('async function discordInfo()'),renderer.indexOf('function secDiscord(box)'));
  vm.runInContext(infoSource,ui);
  const info=await vm.runInContext('discordInfo()',ui);
  assert.strictEqual(info.total,8,'presence counts eight canvas chats, not twenty saved chats');
  assert.strictEqual(info.working,2,'working count excludes chats outside this canvas');
  assert.strictEqual(info.status,'Working','any active canvas chat marks the canvas working');
  ui.working.clear();assert.strictEqual((await vm.runInContext('discordInfo()',ui)).status,'Idle');
  console.log('ok Discord wiring: started, pipe path, handshake, snapshot, settings, button, off clears, default on');
 }finally{await instance?.stop()}
})().catch(e=>{console.error(e);process.exitCode=1});
