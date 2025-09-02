const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DB', {
    getSggList: () => ipcRenderer.invoke('common:getSggList'),
    getZscore: () => ipcRenderer.invoke('result:save-zscore'),
    getArgsData: () => ipcRenderer.invoke('result:getArgs'),
    runResult: (results) => ipcRenderer.invoke('result:run', results),
});

contextBridge.exposeInMainWorld('ShapefileAPI', {
  loadShapefileZip: (path) => ipcRenderer.invoke('shapefile:loadZip', path),
  exportEditedShapefile: (data) => ipcRenderer.invoke('shapefile:exportEditedShapefile', data),
});