const assert=require('assert'),vm=require('vm'),fs=require('fs'),{EventEmitter}=require('events');
const source=fs.readFileSync(require.resolve('./updater'),'utf8');
function rig(packaged){const handlers={},timers=[],events=[],updater=new EventEmitter();let checks=0,installs=0,saved=0,cancelled=0;
 updater.checkForUpdates=async()=>{checks++;updater.emit('checking-for-update')};updater.quitAndInstall=(silent,relaunch)=>{assert(silent&&relaunch);installs++};
 const api={app:{isPackaged:packaged,getVersion:()=> '0.1.95'},ipcMain:{handle:(ch,fn)=>handlers[ch]=fn},send:(ch,s)=>events.push([ch,s]),prepareInstall:async()=>saved++,cancelInstall:()=>cancelled++};
 const context={module:{exports:{}},require:n=>n==='electron'?{app:api.app}:n==='electron-updater'?(assert(packaged),{autoUpdater:updater}):require(n),setTimeout:fn=>{timers.push(fn);return {unref(){}}},setInterval:fn=>({unref(){}}),Date,console};
 vm.runInNewContext(source,context);context.module.exports.init(api);
 return{handlers,timers,updater,events,get checks(){return checks},get installs(){return installs},get saved(){return saved},get cancelled(){return cancelled}};
}
(async()=>{
 let r=rig(false);assert.strictEqual(r.handlers['update:get']().packaged,false);await r.handlers['update:check']();await r.handlers['update:install']();assert.strictEqual(r.checks,0);assert.strictEqual(r.installs,0);
 r=rig(true);assert.strictEqual(r.updater.autoDownload,true,'download available updates');assert.strictEqual(r.updater.autoInstallOnAppQuit,false,'do not install during an unrelated quit');assert.strictEqual(r.updater.allowDowngrade,false);
 await r.handlers['update:install']();assert.strictEqual(r.installs,0,'cannot install before download');
 await r.handlers['update:check']();assert.strictEqual(r.checks,1);assert.strictEqual(r.handlers['update:get']().state,'checking');
 r.updater.emit('update-available',{version:'0.1.96',releaseNotes:'Release notes'});r.updater.emit('download-progress',{percent:33.4,bytesPerSecond:100,total:1000});assert.strictEqual(r.handlers['update:get']().percent,33);
 r.updater.emit('update-downloaded',{version:'0.1.96'});assert.strictEqual(r.handlers['update:get']().state,'ready');await r.handlers['update:check']();assert.strictEqual(r.checks,1,'ready update is kept');
 await r.handlers['update:install']();assert.strictEqual(r.saved,1,'save chats before installing');assert.strictEqual(r.installs,1);await r.handlers['update:install']();assert.strictEqual(r.installs,1,'no duplicate install');
 r.updater.emit('error',new Error('installer failed'));assert.strictEqual(r.cancelled,1,'restore normal operation after failed install');assert.strictEqual(r.handlers['update:get']().state,'error');
 console.log('ok updater: dev disabled, checks, download, progress, ready state, explicit install, save chats, failure recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
