// static/js/ipcHandlers/result.js
const fs = require('fs');
const path = require('path');
const os = require('os');
const { dialog } = require('electron');
const shpwrite = require('shp-write');
const archiver = require('archiver');
const unzipper = require('unzipper');
const shapefile = require('shapefile');
const tmp = require('tmp');

const PRJ_LOCAL = `PROJCS["Canvas_Local_CS",
    GEOGCS["GCS_Undefined",DATUM["D_Undefined",
    SPHEROID["Undefined",6378137,298.257223563]],
    PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],
    PROJECTION["Identity"],UNIT["unknown",1]]`;

/* ===== (저장) 기존 구현: fcToZipBuffer / mergeZipsToSingleZip / exportEditedShapefile ===== */
// ... (당신이 이전에 적용한 저장용 코드 그대로 둡니다.)

/* ===== (불러오기) ZIP → 임시폴더로 풀고 *.shp 읽어 GeoJSON 반환 ===== */

function runAsync(db, sql, params = []) {
    return new Promise((resolve, reject) => {
      db.run(sql, params, function(err){ err ? reject(err) : resolve(this); });
});
}
function allAsync(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
});
}

