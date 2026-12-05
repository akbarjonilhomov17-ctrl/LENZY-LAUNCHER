const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lenzyDesktop', {
  isDesktop: true,
  platform: process.platform,
  launchMinecraft: (payload) => ipcRenderer.invoke('lenzy:launch-minecraft', payload),
  openMcDir: () => ipcRenderer.invoke('lenzy:open-mc-dir'),
  onLaunchProgress: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('lenzy:mc-progress', listener);
    return () => ipcRenderer.removeListener('lenzy:mc-progress', listener);
  },
  onDeepLinkLaunch: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('lenzy:deep-link', listener);
    return () => ipcRenderer.removeListener('lenzy:deep-link', listener);
  },
});
