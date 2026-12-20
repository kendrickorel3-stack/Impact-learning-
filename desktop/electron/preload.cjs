const { contextBridge, ipcRenderer } = require('electron');

// Narrow bridge: version, updates, and opening an IMPACT website page in an app window. No file system, no Node.
contextBridge.exposeInMainWorld('impact', {
  isDesktop: true,
  version: () => ipcRenderer.invoke('impact:version'),
  updateStatus: () => ipcRenderer.invoke('impact:update:status'),
  checkUpdate: () => ipcRenderer.invoke('impact:update:check'),
  installUpdate: () => ipcRenderer.invoke('impact:update:install'),
  openWeb: (path, at, rt) => ipcRenderer.invoke('impact:open-web', { path, at, rt }),
  onUpdate: (fn) => {
    const listener = (_e, s) => fn(s);
    ipcRenderer.on('impact:update', listener);
    return () => ipcRenderer.removeListener('impact:update', listener);
  },
});
