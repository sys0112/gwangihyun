// main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const unzipper = require('unzipper');
const iconv = require('iconv-lite');
const shapefile = require('shapefile');
const { write } = require('shp-write');
const tmp = require('tmp');
const archiver = require('archiver');

let db;

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  win.loadFile(path.join(__dirname, 'pages/index.html'));
}


app.whenReady().then(() => {
  // ✅ 사용자 폴더에 복사해서 쓰기 가능한 위치 확보
  const userDataPath = app.getPath('userData');
  const dbTargetPath = path.join(userDataPath, 'data.db');

  // ❗ 최초 실행 시에만 복사
  if (!fs.existsSync(dbTargetPath)) {
    const sourceDbPath = path.join(__dirname, 'db', 'data.db');
    try {
      fs.copyFileSync(sourceDbPath, dbTargetPath);
      console.log("✅ DB 복사 완료:", dbTargetPath);
    } catch (err) {
      console.error("❌ DB 복사 실패:", err);
    }
  }

  // ✅ 복사된 위치에서 SQLite 연결
  db = new sqlite3.Database(dbTargetPath, (err) => {
    if (err) {
      console.error('❌ SQLite 연결 실패:', err);
    } else {
      console.log('✅ SQLite 연결됨:', dbTargetPath);
      require('./static/js/repositories/common/commonRepository')(db, ipcMain);
      require('./static/js/repositories/analysis/analysisRepository')(db, ipcMain);
      require('./static/js/repositories/result/resultRepository')(db, ipcMain);
      require('./static/js/repositories/data/dataRepository')(db, ipcMain);
      require('./static/js/repositories/network/networkRepository')(db, ipcMain);

      const registerShapefileHandlers = require('./static/js/ipcHandlers/shapefile');
      registerShapefileHandlers(ipcMain, app);
    }
  });
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});
