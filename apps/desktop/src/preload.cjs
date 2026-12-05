const { contextBridge, ipcRenderer } = require('node:electron');

contextBridge.exposeInMainWorld('bravoDesktop', {
  getDeviceInfo: () => ipcRenderer.invoke('bravo:device-info'),
  writeEncryptedVault: (payload) => ipcRenderer.invoke('bravo:vault-write', payload),
  readEncryptedVault: () => ipcRenderer.invoke('bravo:vault-read'),
  backupLocalVault: () => ipcRenderer.invoke('bravo:backup-local-vault'),
  checkForUpdates: () => ipcRenderer.invoke('bravo:check-updates'),
});
