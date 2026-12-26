import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('miyoOverlay', {
  getDisplayInfo: () =>
    ipcRenderer.invoke('overlay:info') as Promise<{
      id: number;
      bounds: { x: number; y: number; width: number; height: number };
      isCursorDisplay: boolean;
    }>,
  complete: (selection: { x: number; y: number; width: number; height: number }) => {
    ipcRenderer.send('overlay:complete', selection);
  },
  cancel: () => {
    ipcRenderer.send('overlay:cancel');
  },
});
