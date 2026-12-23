import { installNimiElectronRuntimeBridge } from '@nimiplatform/kit/shell/electron/preload-cjs';
import { contextBridge, ipcRenderer } from 'electron';

installNimiElectronRuntimeBridge({ contextBridge, ipcRenderer });

contextBridge.exposeInMainWorld('monicaNimiHost', {
  getConnectionStatus: () => ipcRenderer.invoke('monica:get-connection-status'),
  testConnection: (payload: { serverUrl: string; apiToken: string }) =>
    ipcRenderer.invoke('monica:test-connection', payload),
  connectServer: (payload: { serverUrl: string; apiToken: string }) =>
    ipcRenderer.invoke('monica:connect-server', payload),
  disconnectServer: () => ipcRenderer.invoke('monica:disconnect-server'),
  openExternal: (url: string) => ipcRenderer.invoke('monica:open-external', { url }),
});
