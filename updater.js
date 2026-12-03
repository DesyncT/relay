// GitHub Releases via electron-updater. Development copies never install over source.
const { app } = require('electron');
function init({ ipcMain, send = () => {}, prepareInstall, cancelInstall }) {
  let st = { state:'idle', current:app.getVersion(), packaged:!!app.isPackaged, version:null, percent:0, error:null, checkedAt:0 };
  const set = patch => { st={...st,...patch}; send('update:state',st); return {...st}; };
  ipcMain.handle('update:get',()=>({...st}));
  if (!app.isPackaged) { ipcMain.handle('update:check',()=>({...st})); ipcMain.handle('update:install',()=>false); return; }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload=true;
  autoUpdater.autoInstallOnAppQuit=false;
  autoUpdater.allowPrerelease=false;
  autoUpdater.allowDowngrade=false;
  const info=i=>({version:i.version,notes:(Array.isArray(i.releaseNotes)?i.releaseNotes.map(n=>n.note).join('\n'):i.releaseNotes||'').slice(0,4000)});
  const failed=e=>{ const installing=st.state==='installing'; if(installing)cancelInstall?.(); return set({state:st.state==='ready'?'ready':'error',error:String(e?.message||e).slice(0,300),checkedAt:Date.now()}); };
  autoUpdater.on('checking-for-update',()=>{if(st.state!=='ready'&&st.state!=='installing')set({state:'checking',error:null});});
  autoUpdater.on('update-available',i=>set({state:'downloading',...info(i),percent:0,error:null,checkedAt:Date.now()}));
  autoUpdater.on('update-not-available',()=>{if(st.state!=='ready'&&st.state!=='installing')set({state:'none',error:null,checkedAt:Date.now()});});
  autoUpdater.on('download-progress',p=>set({state:'downloading',percent:Math.round(Math.max(0,Math.min(100,p.percent||0)))}));
  autoUpdater.on('update-downloaded',i=>set({state:'ready',...info(i),percent:100,error:null}));
  autoUpdater.on('error',failed);
  let checking=false;
  const check=async()=>{
    if(checking||['checking','downloading','ready','installing'].includes(st.state))return {...st};
    checking=true;
    try{await autoUpdater.checkForUpdates();}catch(e){failed(e);}finally{checking=false;}
    return {...st};
  };
  ipcMain.handle('update:check',check);
  ipcMain.handle('update:install',async()=>{
    if(st.state!=='ready')return false;
    set({state:'installing',error:null});
    try{await prepareInstall?.();autoUpdater.quitAndInstall(true,true);return true;}catch(e){failed(e);return false;}
  });
  const first=setTimeout(check,5000),periodic=setInterval(check,30*60*1000);first.unref?.();periodic.unref?.();
}
module.exports={init};
