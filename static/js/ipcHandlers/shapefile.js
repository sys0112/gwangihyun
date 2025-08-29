// static/js/ipcHandlers/shapefile.js
const fs = require('fs');
const path = require('path');
const os = require('os');
const { dialog } = require('electron');
const shpwrite = require('shp-write');
const archiver = require('archiver');
const unzipper = require('unzipper');
const shapefile = require('shapefile');
const tmp = require('tmp');

// const PRJ_LOCAL = `PROJCS["Canvas_Local_CS",
//     GEOGCS["GCS_Undefined",DATUM["D_Undefined",
//     SPHEROID["Undefined",6378137,298.257223563]],
//     PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],
//     PROJECTION["Identity"],UNIT["unknown",1]]`;

const PRJ_LOCAL = `PROJCS["WGS_84_Pseudo_Mercator",
  GEOGCS["GCS_WGS_1984",
    DATUM["D_WGS_1984",
      SPHEROID["WGS_1984",6378137,298.257223563]],
    PRIMEM["Greenwich",0],
    UNIT["Degree",0.0174532925199433]],
  PROJECTION["Mercator_Auxiliary_Sphere"],
  PARAMETER["False_Easting",0],
  PARAMETER["False_Northing",0],
  PARAMETER["Central_Meridian",0],
  PARAMETER["Standard_Parallel_1",0],
  UNIT["Meter",1],
  AUTHORITY["EPSG","3857"]]`;

/* ===== (저장) 기존 구현: fcToZipBuffer / mergeZipsToSingleZip / exportEditedShapefile ===== */
// ... (당신이 이전에 적용한 저장용 코드 그대로 둡니다.)

/* ===== (불러오기) ZIP → 임시폴더로 풀고 *.shp 읽어 GeoJSON 반환 ===== */
async function unzipToTempDir(zipPath) {
  const tmpDir = tmp.dirSync({ unsafeCleanup: true }).name;
  const uz = await unzipper.Open.file(zipPath);
  for (const entry of uz.files) {
    // 맨 앞 슬래시 제거 + OS경로 정규화
    const rel = entry.path.replace(/^[/\\]+/, '');
    const outPath = path.join(tmpDir, rel);
    if (entry.type === 'Directory') {
      fs.mkdirSync(outPath, { recursive: true });
      continue; // 디렉터리는 쓰기 스킵
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const content = await entry.buffer();
    fs.writeFileSync(outPath, content);
  }
  return tmpDir;
}

async function readShpIfExists(baseDir, baseName) {
  // 어떤 하위 폴더에 있어도 찾아냄
  const targets = [`${baseName}.shp`, `${baseName}.dbf`];
  const located = findFileRecursive(baseDir, targets);
  const shpPath = located[`${baseName}.shp`];
  const dbfPath = located[`${baseName}.dbf`];
  if (!shpPath || !dbfPath) return null;
  return await shapefile.read(shpPath);
}

// 재귀적으로 파일 찾기
function findFileRecursive(rootDir, targets /* string[] */) {
  const want = new Set(targets.map(t => t.toLowerCase()));
  const found = {};
  const stack = [rootDir];

  while (stack.length) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else {
        const bn = ent.name.toLowerCase();
        if (want.has(bn) && !found[bn]) {
          found[bn] = full;
        }
      }
    }
  }
  return found; // 예: { 'nodes.shp': '.../layers/nodes.shp', 'nodes.dbf': '...' }
}
// 재귀 탐색으로 .shp / .dbf 쌍 전부 찾기
function findAllShpPairs(rootDir) {
  const files = [];
  const stack = [rootDir];

  while (stack.length) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.shp')) {
        const base = ent.name.slice(0, -4); // remove .shp
        const dbf = path.join(dir, base + '.dbf');
        if (fs.existsSync(dbf)) files.push({ shp: full, dbf });
      }
    }
  }
  return files; // [{shp, dbf}, ...]
}

// shapefile.read 결과의 features를 Point / LineString 으로 풀어서 수집
function normalizeToPointsAndLines(fc) {
  const points = [];
  const lines  = [];
  const feats = (fc && Array.isArray(fc.features)) ? fc.features : [];

  for (const f of feats) {
    if (!f || !f.geometry) continue;
    const g = f.geometry;
    const props = f.properties || {};

    if (g.type === 'Point') {
      points.push({ type:'Feature', geometry:{ type:'Point', coordinates:g.coordinates }, properties: props });
    } else if (g.type === 'MultiPoint') {
      for (const c of (g.coordinates || [])) {
        points.push({ type:'Feature', geometry:{ type:'Point', coordinates:c }, properties: props });
      }
    } else if (g.type === 'LineString') {
      lines.push({ type:'Feature', geometry:{ type:'LineString', coordinates:g.coordinates }, properties: props });
    } else if (g.type === 'MultiLineString') {
      for (const arr of (g.coordinates || [])) {
        lines.push({ type:'Feature', geometry:{ type:'LineString', coordinates:arr }, properties: props });
      }
    }
    // Polygon/MultiPolygon 등은 현재 무시 (원하면 외곽선으로 변환 가능)
  }

  return { points, lines };
}

/** FeatureCollection → SHP ZIP(Buffer)
 *  typeName은 파일명(prefix) 역할 (nodes / lines 등)
 *  fc은 반드시 단일 지오메트리 타입(전부 Point 또는 전부 LineString)이어야 함
 */
function fcToZipBuffer(fc, typeName) {
  // shpwrite.zip(geojson, { types, folder?, prj? })
  // types 매핑으로 생성될 파일명을 우리가 원하는 이름으로 지정
  const type = fc?.features?.[0]?.geometry?.type;
  if (!type) throw new Error(`${typeName}: geometry type을 찾을 수 없습니다.`);

  const isPoint = type === 'Point';
  const isLine  = type === 'LineString' || type === 'MultiLineString';
  const isPoly  = type === 'Polygon' || type === 'MultiPolygon';

  const types = {};
  if (isPoint) types.point = typeName;
  else if (isLine) types.line = typeName;
  else if (isPoly) types.polygon = typeName;
  else throw new Error(`${typeName}: 지원하지 않는 타입 ${type}`);

  // 일부 환경에서 prj가 zip에 들어가지 않기도 하므로, 후처리로 항상 추가할 것
  const ab = shpwrite.zip(fc, { types, prj: PRJ_LOCAL });
  // ab는 ArrayBuffer 또는 Uint8Array 일 수 있음 → Node Buffer 변환
  const buf = Buffer.isBuffer(ab) ? ab : Buffer.from(ab);
  return buf;
}

/** 여러 개의 SHP ZIP(Buffer)을 하나의 최종 ZIP 파일로 합치기
 *  내부 파일명을 그대로 쓰되, 이미 우리가 types로 파일명(prefix)을 지정했으므로
 *  nodes.shp / lines.shp 형태로 들어옴
 */
async function mergeZipsToSingleZip(targetPath, zipBuffers) {
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(targetPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    (async () => {
      for (const zbuf of zipBuffers) {
        // 버퍼에서 ZIP을 연 다음, 엔트리들을 그대로 최종 zip에 append
        const uz = await unzipper.Open.buffer(zbuf);
        for (const entry of uz.files) {
          // 항목명 예: nodes.shp, nodes.shx, nodes.dbf, nodes.prj
          const content = await entry.buffer();
          archive.append(content, { name: entry.path });
        }
      }
      // 혹시 prj가 누락된 경우를 대비해 보정(이미 zip에 있으면 skip)
      // (선택: 필요시 구현) — 보통 위에서 prj 옵션 줬기 때문에 들어옵니다.

      await archive.finalize();
    })().catch(reject);
  });
}

module.exports = function registerShapefileHandlers(ipcMain, app) {
  ipcMain.handle('shapefile:exportEditedShapefile', async (_evt, payload) => {
    const { pointsGeoJSON, linesGeoJSON } = payload || {};
    if (!pointsGeoJSON && !linesGeoJSON) throw new Error('내보낼 데이터가 없습니다.');

    // 저장 경로
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Shapefile ZIP 저장',
      defaultPath: 'diagram_shapefiles.zip',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    });
    if (canceled || !filePath) return;

    const zipBuffers = [];

    if (pointsGeoJSON?.features?.length) {
      // 안전장치: 전부 Point인지 확인
      const allPoint = pointsGeoJSON.features.every(f => f?.geometry?.type === 'Point');
      if (!allPoint) throw new Error('nodes 레이어는 Point만 포함해야 합니다.');
      zipBuffers.push(fcToZipBuffer(pointsGeoJSON, 'nodes'));
    }

    if (linesGeoJSON?.features?.length) {
      // 안전장치: 전부 LineString인지 확인
      const allLine = linesGeoJSON.features.every(f => f?.geometry?.type === 'LineString');
      if (!allLine) throw new Error('lines 레이어는 LineString만 포함해야 합니다.');
      zipBuffers.push(fcToZipBuffer(linesGeoJSON, 'lines'));
    }

    if (!zipBuffers.length) throw new Error('빈 레이어입니다. 내보낼 피처가 없습니다.');

    await mergeZipsToSingleZip(filePath, zipBuffers);

    return { saved: true, path: filePath };
  });

  // ===== 불러오기 핸들러 =====
  ipcMain.handle('shapefile:loadZip', async (_evt, providePath) => {
    let zipPath = providePath;
    if (!zipPath) {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Shapefile ZIP 선택',
        filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
        properties: ['openFile']
      });
      if (canceled || !filePaths?.length) return;
      zipPath = filePaths[0];
    }

    const tmpDir = await unzipToTempDir(zipPath);

    // ✅ 모든 shp/dbf 쌍 자동 탐색
    const pairs = findAllShpPairs(tmpDir);
    if (!pairs.length) {
      return {
        ok: true,
        nodesGeoJSON: { type:'FeatureCollection', features:[] },
        linesGeoJSON: { type:'FeatureCollection', features:[] },
        debug: { msg: 'No SHP+DBF pairs found' }
      };
    }

    // ✅ 전부 읽어서 Point/LineString으로 분류 후 합치기
    const allPoints = [];
    const allLines  = [];
    for (const { shp, dbf } of pairs) {
      try {
        const fc = await shapefile.read(shp); // 인코딩 이슈가 있으면 cpg 필요
        const { points, lines } = normalizeToPointsAndLines(fc);
        allPoints.push(...points);
        allLines.push(...lines);
      } catch (e) {
        // 읽기 실패 파일은 건너뜀 (필요 시 로그에 추가)
      }
    }

    return {
      ok: true,
      nodesGeoJSON: { type:'FeatureCollection', features: allPoints },
      linesGeoJSON: { type:'FeatureCollection', features: allLines }
    };
  });

};
