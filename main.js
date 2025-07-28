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
  const dbPath = path.join(__dirname, 'db', 'data.db');
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('❌ SQLite 연결 실패:', err);
    else console.log('✅ SQLite 연결됨:', dbPath);

    require('./repositories/analysis/analysisRepository')(db, ipcMain);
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
