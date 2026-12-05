const { contextBridge, ipcRenderer } = require('electron');

// Narrow bridge: the app can only ask about its version and updates. No file system, no Node.
contextBridge.exposeInMainWorld('impact', {
  isDesktop: true,
  version: () => ipcRenderer.invoke('impact:version'),
  updateStatus: () => ipcRenderer.invoke('impact:update:status'),
  checkUpdate: () => ipcRenderer.invoke('impact:update:check'),
  installUpdate: () => ipcRenderer.invoke('impact:update:install'),
  onUpdate: (fn) => {
    const listener = (_e, s) => fn(s);
    ipcRenderer.on('impact:update', listener);
    return () => ipcRenderer.removeListener('impact:update', listener);
  },
});
