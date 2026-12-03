const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  call: (ch, ...args) => ipcRenderer.invoke(ch, ...args),
  pathOf: (f) => { try { return webUtils.getPathForFile(f); } catch { return ''; } }, // dropped File -> OS path (vault drops)
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
});
