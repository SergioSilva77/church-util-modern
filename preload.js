const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  listDays: async () => ipcRenderer.invoke('days:list'),
  createDay: async (name) => ipcRenderer.invoke('days:create', name),
  updateDay: async (payload) => ipcRenderer.invoke('days:update', payload),
  deleteDay: async (dayId) => ipcRenderer.invoke('days:delete', dayId),
  listActions: async (dayId) => ipcRenderer.invoke('actions:list', dayId),
  createAction: async (payload) => ipcRenderer.invoke('actions:create', payload),
  updateAction: async (payload) => ipcRenderer.invoke('actions:update', payload),
  deleteAction: async (payload) => ipcRenderer.invoke('actions:delete', payload),
  moveAction: async (payload) => ipcRenderer.invoke('actions:move', payload),
  listProvaiVideos: async (payload) => ipcRenderer.invoke('provai:list-videos', payload),
  downloadProvaiVideo: async (payload) =>
    ipcRenderer.invoke('provai:download-video', payload),
  listInformativoVideos: async (payload) =>
    ipcRenderer.invoke('informativo:list', payload),
  downloadInformativoVideo: async (payload) =>
    ipcRenderer.invoke('informativo:download', payload),
  chooseFile: async () => ipcRenderer.invoke('actions:choose-file'),
  openFilePath: async (filePath) => ipcRenderer.invoke('actions:open-file', filePath),
});
