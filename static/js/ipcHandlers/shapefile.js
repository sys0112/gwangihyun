const fs = require('fs');
const path = require('path');
const unzipper = require('unzipper');
const shapefile = require('shapefile');
const tmp = require('tmp');
const { write } = require('shp-write');
const archiver = require('archiver');

function normalizePolygonCoordinates(coords) {
  if (!Array.isArray(coords)) return [];
  if (coords.length > 0 && Array.isArray(coords[0]) && typeof coords[0][0] === 'number') {
    return [coords];
  }
  return coords;
}

function sanitizeGeoJSONFeatures(geojson) {
  return {
    ...geojson,
    features: geojson.features
      .filter(f => {
        const c = f.geometry?.coordinates;
        return f.geometry?.type === 'Polygon' && Array.isArray(c) && Array.isArray(c[0]) && Array.isArray(c[0][0]);
      })
      .map(f => ({
        ...f,
        geometry: {
          type: 'Polygon',
          coordinates: normalizePolygonCoordinates(f.geometry.coordinates)
        }
      }))
  };
}

module.exports = function registerShapefileHandlers(ipcMain, app) {
  ipcMain.handle('shapefile:exportEditedShapefile', async (event, { geojson, tempDir }) => {
    const tmpDir = tmp.dirSync({ unsafeCleanup: true }).name;
    const cleaned = sanitizeGeoJSONFeatures(geojson);
    const properties = cleaned.features.map(f => f.properties);
    const geometries = cleaned.features.map(f => f.geometry);
    const geometryType = cleaned.features[0]?.geometry?.type?.toUpperCase() || 'POLYGON';

    const files = await new Promise((resolve, reject) => {
      write(properties, geometryType, geometries, (err, result) => {
        if (err) return reject(err);
        resolve(result);
      });
    });

    const base = path.join(tmpDir, 'exported');
    fs.writeFileSync(`${base}.shp`, Buffer.from(files.shp.buffer));
    fs.writeFileSync(`${base}.shx`, Buffer.from(files.shx.buffer));
    fs.writeFileSync(`${base}.dbf`, Buffer.from(files.dbf));
    fs.writeFileSync(`${base}.prj`, files.prj);

    const zipPath = path.join(tempDir, 'shapefile_export.zip');
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.pipe(output);
    archive.file(`${base}.shp`, { name: 'exported.shp' });
    archive.file(`${base}.shx`, { name: 'exported.shx' });
    archive.file(`${base}.dbf`, { name: 'exported.dbf' });
    archive.file(`${base}.prj`, { name: 'exported.prj' });
    await archive.finalize();

    return { message: 'Export 성공', path: zipPath };
  });

  ipcMain.handle('shapefile:loadZip', async (event, filePath) => {
    const tempDir = path.join(app.getPath('temp'), 'shp-' + Date.now());
    fs.mkdirSync(tempDir);
    await fs.createReadStream(filePath).pipe(unzipper.Extract({ path: tempDir })).promise();

    const files = fs.readdirSync(tempDir);
    const shpFile = files.find(f => f.endsWith('.shp'));
    const dbfFile = files.find(f => f.endsWith('.dbf'));
    const prjFile = files.find(f => f.endsWith('.prj'));

    if (!shpFile || !dbfFile) throw new Error('SHP 또는 DBF 파일이 없습니다.');

    const shpPath = path.join(tempDir, shpFile);
    const dbfPath = path.join(tempDir, dbfFile);
    const geojson = { type: 'FeatureCollection', features: [] };

    const source = await shapefile.open(shpPath, dbfPath, { encoding: 'windows-949' });
    let result = await source.read();
    while (!result.done) {
      geojson.features.push(result.value);
      result = await source.read();
    }

    let prjText = null;
    if (prjFile) {
      prjText = fs.readFileSync(path.join(tempDir, prjFile), 'utf8');
    }

    return { geojson, tempDir, prjText };
  });
};
