const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DB', {
    getRawData: () => ipcRenderer.invoke('analysis:getRawData'),
    getCategoryData: () => ipcRenderer.invoke('analysis:getCategoryData'),
    getWeightData: () => ipcRenderer.invoke('analysis:getWeightData'),
});

