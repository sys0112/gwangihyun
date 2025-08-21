const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DB', {
    getRawData: () => ipcRenderer.invoke('analysis:getRawData'),
    getCategoryData: () => ipcRenderer.invoke('analysis:getCategoryData'),
    getWeightData: () => ipcRenderer.invoke('analysis:getWeightData'),
    getSggList: () => ipcRenderer.invoke('analysis:getSggList'),
});

contextBridge.exposeInMainWorld('ShapefileAPI', {
  loadShapefileZip: (path) => ipcRenderer.invoke('shapefile:loadZip', path),
  exportEditedShapefile: (data) => ipcRenderer.invoke('shapefile:exportEditedShapefile', data),
});