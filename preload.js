const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DB', {
    getSggList: () => ipcRenderer.invoke('common:getSggList'),
    getZscore: () => ipcRenderer.invoke('result:save-zscore'),
    getRawData: () => ipcRenderer.invoke('result:raw-data'),
    getArgsData: () => ipcRenderer.invoke('result:getArgs'),
    getResultN1Data: (results) => ipcRenderer.invoke('result:savePrecomputed', results),
    getNextAltIndex: () => ipcRenderer.invoke('alt:getNextIndex'),
    getResultDetail: (params) => ipcRenderer.invoke('result:getDetailGrid', params),
    runResult: (results) => ipcRenderer.invoke('result:run', results),
    getArgs:      (opts)    => ipcRenderer.invoke('data:getArgs', opts),
    getArgsCount: (opts)    => ipcRenderer.invoke('data:getArgsCount', opts),
    addArg:       (payload) => ipcRenderer.invoke('data:addArg', payload),
    updateArg:    (payload) => ipcRenderer.invoke('data:updateArg', payload),
    deleteArgs:   (payload) => ipcRenderer.invoke('data:deleteArgs', payload),
    argInUse:     (payload) => ipcRenderer.invoke('data:argInUse', payload),
    saveValuesBulk: (payload) => ipcRenderer.invoke('data:saveValuesBulk', payload),
    getValues:    (opts)    => ipcRenderer.invoke('data:getValues', opts),
    getResultAltList: (opts) => ipcRenderer.invoke('result:getAltList', opts),
    getPivotResults:  (opts) => ipcRenderer.invoke('result:getPivotRows', opts),
    getRunMeta:       (opts) => ipcRenderer.invoke('result:getRunMeta', opts),
    getRunWeights:    (opts) => ipcRenderer.invoke('result:getRunWeights', opts),
});

contextBridge.exposeInMainWorld('ShapefileAPI', {
  loadShapefileZip: (path) => ipcRenderer.invoke('shapefile:loadZip', path),
  exportEditedShapefile: (data) => ipcRenderer.invoke('shapefile:exportEditedShapefile', data),
  readShpDir: (dir, base) => ipcRenderer.invoke('shapefile:readShpDir', { dir, base }),
});