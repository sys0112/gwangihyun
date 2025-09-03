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
const { PassThrough } = require('stream');
const iconv = require('iconv-lite'); 
require('iconv-lite/encodings');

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
    const rel = entry.path.replace(/^[/\\]+/, '');          // 선행 슬래시 제거
    const outPath = path.join(tmpDir, rel);
    if (entry.type === 'Directory') { fs.mkdirSync(outPath, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const content = await entry.buffer();
    fs.writeFileSync(outPath, content);
  }
  return tmpDir;
}

async function readShpIfExists(baseDir, baseName) {
  // 어떤 하위 폴더에 있어도 찾아냄
  const targets = [`${baseName}.shp`, `${baseName}.dbf`, `${baseName}.cpg`];
  const located = findFileRecursive(baseDir, targets);

  const shpPath = located[`${baseName}.shp`];
  const dbfPath = located[`${baseName}.dbf`];
  if (!shpPath || !dbfPath) return null;

  // ① .cpg → ② DBF 헤더의 LDID(바이트 29) → ③ 기본값 순으로 인코딩 결정
  const enc = resolveDbfEncoding(baseDir, baseName, located);

  // shapefile.read(shp, dbf, { encoding }) 로 명시
  return await shapefile.read(shpPath, dbfPath, { encoding: enc });
}

function resolveDbfEncoding(baseDir, baseName) {
  // 1) .cpg
  const cpg = path.join(baseDir, baseName + '.cpg');
  if (fs.existsSync(cpg)) {
    try {
      const raw = fs.readFileSync(cpg, 'utf8').trim().toUpperCase();
      const map = { 'UTF-8':'utf-8','UTF8':'utf-8','CP949':'cp949','MS949':'cp949','EUC-KR':'euc-kr','KSC5601':'euc-kr' };
      return map[raw] || raw.toLowerCase();
    } catch {}
  }
  // 2) DBF 헤더 LDID(29번째 바이트)
  const dbf = path.join(baseDir, baseName + '.dbf');
  if (fs.existsSync(dbf)) {
    try {
      const header = Buffer.alloc(32);
      const fd = fs.openSync(dbf, 'r');
      fs.readSync(fd, header, 0, 32, 0); fs.closeSync(fd);
      const ldid = header[29];
      const map = { 0x97:'cp949', 0x57:'windows-1252', 0x00:'utf-8' };
      if (map[ldid]) return map[ldid];
    } catch {}
  }
  // 3) 기본
  return 'utf-8';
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
  const pairs = [];
  const stack = [rootDir];
  while (stack.length) {
    const dir = stack.pop();
    const ents = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of ents) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) { stack.push(full); continue; }
      if (ent.isFile() && ent.name.toLowerCase().endsWith('.shp')) {
        const base = ent.name.slice(0, -4);
        const dbf = path.join(dir, base + '.dbf');
        if (fs.existsSync(dbf)) pairs.push({ shp: full, dbf });
      }
    }
  }
  return pairs;
}

// shapefile.read 결과의 features를 Point / LineString 으로 풀어서 수집
function normalizeToPointsAndLines(fc) {
  const points = [], lines = [];
  for (const ft of (fc?.features || [])) {
    const g = ft.geometry, p = ft.properties || {};
    if (!g) continue;
    if (g.type === 'Point') {
      points.push({ type:'Feature', geometry:g, properties:p });
    } else if (g.type === 'MultiPoint') {
      for (const c of g.coordinates) points.push({ type:'Feature', geometry:{type:'Point', coordinates:c}, properties:p });
    } else if (g.type === 'LineString') {
      lines.push({ type:'Feature', geometry:g, properties:p });
    } else if (g.type === 'MultiLineString') {
      for (const ls of g.coordinates) lines.push({ type:'Feature', geometry:{type:'LineString', coordinates:ls}, properties:p });
    }
  }
  return { points, lines };
}


// ─────────────────────────────────────────────────────────────────────────────
// GeoJSON -> Shapefile ZIP (DBF는 우리가 직접 인코딩해서 교체)
// encoding: 'UTF-8' 또는 'CP949' 등 (기본 UTF-8 권장)
// prjText: 프로젝트에서 쓰는 PRJ 문자열(예: local pix CRS, EPSG:3857 등)
// ─────────────────────────────────────────────────────────────────────────────
// GeoJSON -> Shapefile ZIP Buffer (DBF 재인코딩 + .cpg 동봉)
// GeoJSON -> Shapefile ZIP Buffer (DBF 재인코딩 + .cpg 동봉)
async function fcToZipBuffer(fc, typeName, { encoding = 'UTF-8', prjText = PRJ_LOCAL } = {}) {
  const norm = v => (v == null ? '' : String(v)).normalize('NFC');

  // 문자열 NFC 정규화
  const fcNorm = {
    type: 'FeatureCollection',
    features: (fc?.features || []).map(feat => ({
      type: 'Feature',
      geometry: feat.geometry,
      properties: Object.fromEntries(Object.entries(feat.properties || {}).map(([k, v]) => [
        k, typeof v === 'string' ? norm(v) : v
      ])),
    })),
  };

  // shp-write로 1차 zip (SHP/SHX/PRJ)
  const gtype = fcNorm?.features?.[0]?.geometry?.type;
  const types = {};
  if (gtype === 'Point') types.point = typeName;
  else if (gtype === 'LineString' || gtype === 'MultiLineString') types.line = typeName;
  else if (gtype === 'Polygon' || gtype === 'MultiPolygon') types.polygon = typeName;
  else throw new Error(`${typeName}: 지원하지 않는 geometry ${gtype}`);

  const ab = shpwrite.zip(fcNorm, { types, prj: prjText });
  const baseZipBuf = Buffer.isBuffer(ab) ? ab : Buffer.from(ab);

  // DBF 엔트리 이름 찾기
  const uz = await unzipper.Open.buffer(baseZipBuf);
  const dbfEntry = uz.files.find(x => x.path.toLowerCase().endsWith('.dbf')); // ★ endsWith(대소문자 주의)
  if (!dbfEntry) throw new Error('DBF 파일을 찾을 수 없습니다.');
  const dbfName  = dbfEntry.path.replace(/^[/\\]+/, '');
  const baseName = dbfName.slice(0, -4);

  // DBF를 우리가 원하는 인코딩으로 새로 생성
  const dbfBuf = buildDbfBuffer(fcNorm.features.map(f => f.properties), encoding);

  // 기존 zip에서 DBF만 교체 + .cpg 추가 → 새 zip(Buffer)
  const chunks = [];
  const out = new PassThrough();
  out.on('data', c => chunks.push(c));
  const zipped = new Promise((resolve, reject) => {
    out.on('finish', () => resolve(Buffer.concat(chunks)));
    out.on('error', reject);
  });

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', err => out.emit('error', err));
  archive.pipe(out);

  for (const entry of uz.files) {
    const name = entry.path.replace(/^[/\\]+/, '');
    if (name.toLowerCase().endsWith('.dbf')) continue; // DBF는 교체
    const content = await entry.buffer();
    archive.append(content, { name });
  }
  archive.append(dbfBuf, { name: dbfName });                         // 새 DBF
  archive.append(Buffer.from(encoding, 'utf8'), { name: `${baseName}.cpg` }); // .cpg
  await archive.finalize();

  return zipped; // Buffer
}
// DBF 버퍼 생성 (propsList: [{...}], encoding: 'CP949' | 'UTF-8' ...)
function buildDbfBuffer(propsList, encoding = 'UTF-8') {
  const rows = Array.isArray(propsList) ? propsList : [];

  const fieldNames = deduceFieldNames(rows);
  const fields = fieldNames.map((name) => {
    // 타입/길이 추정
    let type = 'C';
    let decimals = 0;
    let len = 0;

    // 숫자/실수/불리언 자동 판정
    for (const r of rows) {
      const v = r?.[name];
      if (v == null) continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        type = (Number.isInteger(v)) ? 'N' : 'F';
        decimals = Number.isInteger(v) ? 0 : 6;
        break;
      }
      if (typeof v === 'boolean') { type = 'L'; break; }
    }

    if (type === 'C') {
      // 문자열은 인코딩 후 최대 바이트 길이로 폭 결정(최대 254)
      let maxBytes = 0;
      for (const r of rows) {
        const s = (r?.[name] == null ? '' : String(r[name]).normalize('NFC'));
        const b = iconv.encode(s, encoding);
        if (b.length > maxBytes) maxBytes = b.length;
      }
      len = Math.min(Math.max(maxBytes + 2, 1), 254);
    } else if (type === 'N') {
      len = 18; decimals = 0;
    } else if (type === 'F') {
      len = 18; decimals = 6;
    } else if (type === 'L') {
      len = 1;  decimals = 0;
    }
    return { name, type, length: len, decimals };
  });

  // ── DBF 헤더/레코드 작성 ─────────────────────────────────
  const now = new Date();
  const year = now.getFullYear() - 1900, month = now.getMonth() + 1, day = now.getDate();
  const nFields   = fields.length;
  const nRecords  = rows.length;
  const headerLen = 32 + 32 * nFields + 1;
  const recordLen = 1 + fields.reduce((a,f)=>a+f.length,0);
  const totalLen  = headerLen + recordLen * nRecords + 1; // EOF

  const buf = Buffer.alloc(totalLen, 0x00);

  // 헤더(버전=0x03, 날짜, 레코드 수, 오프셋/레코드 길이)
  buf[0] = 0x03;
  buf[1] = year & 0xff; buf[2] = month & 0xff; buf[3] = day & 0xff;
  buf.writeUInt32LE(nRecords, 4);
  buf.writeUInt16LE(headerLen, 8);
  buf.writeUInt16LE(recordLen, 10);

  // ★ LDID(Code Page ID) — 인코딩별로 맞춰서 기록
  //   - CP949(EUC-KR/MS949 계열) : 0x97
  //   - UTF-8 : 공식 LDID 없음 → 0x00(미지정)로 두고 .cpg로 해결
  //   - CP1252 : 0x57
  const LDID_BY_ENCODING = {
    'CP949': 0x97, 'MS949': 0x97, 'EUC-KR': 0x97,
    'UTF-8': 0x00, 'UTF8': 0x00,
    'CP1252': 0x57, 'WINDOWS-1252': 0x57,
  };
  const ldid = LDID_BY_ENCODING[(encoding || '').toUpperCase()] ?? 0x00;
  buf[29] = ldid;  // ← 기존의 고정값 0x57을 대체!

  // 필드 디스크립터
  let off = 32;
  for (const f of fields) {
    const nm = Buffer.alloc(11, 0x00);
    nm.write(f.name.substring(0, 10), 0, 'ascii'); // 필드명은 ASCII 10자 제한
    nm.copy(buf, off);
    buf[off + 11] = f.type.charCodeAt(0);
    buf[off + 16] = f.length & 0xff;
    buf[off + 17] = f.decimals & 0xff;
    off += 32;
  }
  buf[off] = 0x0D; off += 1;

  // 레코드
  for (const r of rows) {
    buf[off] = 0x20; // not deleted
    let p = off + 1;
    for (const f of fields) {
      const w = f.length;
      if (f.type === 'C') {
        const s = (r?.[f.name] == null ? '' : String(r[f.name]).normalize('NFC'));
        let b = iconv.encode(s, encoding);
        if (b.length > w) b = b.slice(0, w);
        b.copy(buf, p);
        if (b.length < w) buf.fill(0x20, p + b.length, p + w);
      } else if (f.type === 'N' || f.type === 'F') {
        let v = r?.[f.name];
        if (typeof v !== 'number' || Number.isNaN(v)) {
          buf.fill(0x20, p, p + w);
        } else {
          const str   = (f.type === 'F') ? v.toFixed(f.decimals) : Math.trunc(v).toString();
          const ascii = Buffer.from(str, 'ascii');
          const pad   = Math.max(0, w - ascii.length);
          if (pad) buf.fill(0x20, p, p + pad);
          if (ascii.length <= w) ascii.copy(buf, p + pad);
        }
      } else if (f.type === 'L') {
        buf[p] = (r?.[f.name]) ? 0x54 /*T*/ : 0x46 /*F*/;
        if (w > 1) buf.fill(0x20, p + 1, p + w);
      } else {
        buf.fill(0x20, p, p + w);
      }
      p += w;
    }
    off += recordLen;
  }
  buf[off] = 0x1A; // EOF
  return buf;
}


function deduceFieldNames(rows) {
  if (!rows.length) return [];
  const set = new Set(Object.keys(rows[0] || {}));
  for (const r of rows.slice(1)) for (const k of Object.keys(r || {})) set.add(k);
  return Array.from(set);
}

function inferEpsgFromPrj(prjText) {
  if (!prjText) return 'EPSG:4326';
  const s = prjText.toUpperCase();

  // 흔한 표기들 우선
  if (s.includes('WEB MERCATOR') || s.includes('3857') || s.includes('MERCATOR_AUXILIARY_SPHERE')) return 'EPSG:3857';
  if (s.includes('WGS_84') || s.includes('GCS_WGS_1984')) return 'EPSG:4326';

  // Korea 2000 (GRS80)
  if (s.includes('KOREA 2000') || s.includes('GRS 80') || s.includes('GRS80')) {
    // 중앙대역 단서(central/127)
    if (s.includes('CENTRAL') || s.includes('127')) return 'EPSG:5186'; // Central Belt 2010
    return 'EPSG:5179'; // Unified CS
  }

  // Korean 1985 / Bessel (Modified Central Belt)
  if (s.includes('BESSEL') || s.includes('KOREAN 1985') || s.includes('TOKYO')) {
    return 'EPSG:5174';
  }

  // 그 외: 한국 TM로 가정
  return 'EPSG:5179';
}

function isClearlyMeters(geojson) {
  try {
    const any = geojson?.features?.[0]?.geometry?.coordinates;
    const findNum = (a) => Array.isArray(a) ? findNum(a[0]) : (typeof a === 'number' ? a : null);
    const v = findNum(any);
    return Number.isFinite(v) && Math.abs(v) > 1000; // 경도/위도(도)는 수천까지 가지 않음
  } catch { return false; }
}
// ─────────────────────────────────────────────────────────────────────────────
// 여러 레이어 ZIP 버퍼를 하나의 ZIP으로 병합 (각 레이어 .cpg 누락 시 보강)
// defaultEncoding: 병합 후 누락된 .cpg에 써줄 인코딩 문자열
// ─────────────────────────────────────────────────────────────────────────────
// 여러 ZIP 버퍼를 하나의 ZIP 파일로 병합 + 누락된 .cpg 보강
// 여러 레이어 ZIP 버퍼를 하나의 ZIP 파일로 병합 + 누락된 .cpg 보강
async function mergeZipsToSingleZip(targetPath, zipBuffersOrPromises, defaultEncoding = 'UTF-8') {
  const zipBuffers = await Promise.all(zipBuffersOrPromises);

  await new Promise((resolve, reject) => {
    const output  = fs.createWriteStream(targetPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    (async () => {
      const bases = new Set();
      const existing = new Set();

      for (const zbuf of zipBuffers) {
        const uz = await unzipper.Open.buffer(zbuf); // 반드시 Buffer
        for (const entry of uz.files) {
          const name  = entry.path.replace(/^[/\\]+/, '');
          const lname = name.toLowerCase();
          existing.add(lname);

          const content = await entry.buffer();
          archive.append(content, { name });

          if (lname.endsWith('.dbf')) bases.add(name.slice(0, -4));
        }
      }
      // 누락된 .cpg 보강
      for (const base of bases) {
        const cpg = `${base}.cpg`;
        if (!existing.has(cpg.toLowerCase())) {
          archive.append(Buffer.from(defaultEncoding, 'utf8'), { name: cpg });
        }
      }

      await archive.finalize();
    })().catch(reject);
  });
}
function findCaseInsensitive(dir, filename) {
  const files = fs.readdirSync(dir);
  const lower = filename.toLowerCase();
  const hit = files.find(f => f.toLowerCase() === lower);
  return hit ? path.join(dir, hit) : null;
}

function resolveExistingDir(app, dir) {
  const cand = [];
  // 1) 절대경로 그대로
  if (path.isAbsolute(dir)) cand.push(dir);
  // 2) 앱 루트 기준
  try { cand.push(path.resolve(app.getAppPath(), dir)); } catch {}
  // 3) 현재 작업 디렉토리 기준
  cand.push(path.resolve(process.cwd(), dir));
  // 4) 이 파일 기준 상위 몇 단계
  cand.push(path.resolve(__dirname, '../../..', dir));
  // 5) resourcesPath 기준(패키징 대비)
  if (process.resourcesPath) cand.push(path.resolve(process.resourcesPath, dir));

  const tried = [];
  for (const d of cand) {
    const abs = path.normalize(d);
    if (tried.includes(abs)) continue;
    tried.push(abs);
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) return { dir: abs, tried };
    } catch {}
  }
  return { dir: null, tried };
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

    // const zipBuffers = [];

    const layerZips = [];

    if (pointsGeoJSON?.features?.length) {
      const allPoint = pointsGeoJSON.features.every(f => f?.geometry?.type === 'Point');
      if (!allPoint) throw new Error('nodes 레이어는 Point만 포함해야 합니다.');
      const zipNodes = await fcToZipBuffer(pointsGeoJSON, 'nodes', { encoding: 'CP949', prjText: PRJ_LOCAL });
      layerZips.push(zipNodes);
    }

    if (linesGeoJSON?.features?.length) {
      const allLine = linesGeoJSON.features.every(f => f?.geometry?.type === 'LineString');
      if (!allLine) throw new Error('lines 레이어는 LineString만 포함해야 합니다.');
      const zipLines = await fcToZipBuffer(linesGeoJSON, 'lines', { encoding: 'CP949', prjText: PRJ_LOCAL });
      layerZips.push(zipLines);
    }

    if (!layerZips.length) throw new Error('빈 레이어입니다. 내보낼 피처가 없습니다.');
    await mergeZipsToSingleZip(filePath, layerZips, 'CP949');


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
    const pairs = findAllShpPairs(tmpDir);
    if (!pairs.length) {
      return {
        ok: true,
        nodesGeoJSON: { type:'FeatureCollection', features:[] },
        linesGeoJSON: { type:'FeatureCollection', features:[] }
      };
    }

    const allPoints = [];
    const allLines  = [];
    for (const { shp, dbf } of pairs) {
      try {
        const baseDir = path.dirname(shp);
        const baseName = path.basename(shp, '.shp');
        const encoding = resolveDbfEncoding(baseDir, baseName);

        // 인코딩을 명시해서 읽기 (shp, dbf 둘 다 넘김)
        let fc;
        try {
          fc = await shapefile.read(shp, dbf, { encoding });
          if (!fc || !fc.features) {
            try { fc = await shapefile.read(shp, dbf, { encoding: 'cp949' }); } catch {}
            if (!fc || !fc.features) { try { fc = await shapefile.read(shp, dbf, { encoding: 'utf-8' }); } catch {} }
          }
        } catch (e) {
          // Unknown encoding 등으로 바로 예외가 난 경우
          try { fc = await shapefile.read(shp, dbf, { encoding: 'euc-kr' }); } catch {}
          if (!fc || !fc.features) { try { fc = await shapefile.read(shp, dbf, { encoding: 'utf-8' }); } catch {} }
        }
        if (!fc || !fc.features) continue;

        const { points, lines } = normalizeToPointsAndLines(fc);
        allPoints.push(...points);   // ✅ 올바른 push (스프레드)
        allLines.push(...lines);     // ✅ 올바른 push (스프레드)
      } catch (e) {
        console.warn('SHP read failed:', e?.message || e);
      }
    }

    return {
      ok: true,
      nodesGeoJSON: { type:'FeatureCollection', features: allPoints },
      linesGeoJSON: { type:'FeatureCollection', features: allLines }
    };
  });

  ipcMain.handle('shapefile:readShpDir', async (_evt, { dir, base }) => {
    if (!dir || !base) throw new Error('dir/base가 필요합니다.');
    const { dir: root, tried } = resolveExistingDir(app, dir);
    if (!root) {
      throw new Error(`디렉터리를 찾을 수 없습니다: ${dir}\nTried:\n - ${tried.join('\n - ')}`);
    }
    const shp = findCaseInsensitive(root, `${base}.shp`);
    const dbf = findCaseInsensitive(root, `${base}.dbf`);
    if (!shp || !dbf) throw new Error(`SHP/DBF를 찾을 수 없습니다: ${dir}/${base}.*`);

    // DBF 인코딩 추정: cp949 → euc-kr → utf-8 순으로 시도
    async function readWith(enc) {
      try { return await shapefile.read(shp, dbf, { encoding: enc }); }
      catch { return null; }
    }
    let fc = await readWith('cp949') || await readWith('euc-kr') || await readWith('utf-8') || await shapefile.read(shp, dbf);
    if (!fc || !fc.features) throw new Error('Shapefile 읽기 실패 또는 빈 레이어');

    let prjText = null;
    const prj = findCaseInsensitive(root, `${base}.prj`);
    if (prj && fs.existsSync(prj)) {
      try { prjText = fs.readFileSync(prj, 'utf8'); } catch {}
    }

    // ★ PRJ → EPSG 추정
    let dataProj = inferEpsgFromPrj(prjText);

    // ★ PRJ가 부정확하거나 누락된 경우 좌표값 힌트로 보정
    if (dataProj === 'EPSG:4326' && isClearlyMeters(fc)) {
      dataProj = 'EPSG:5179'; // 한국 TM로 보정
    }

    return { ok: true, fc, prjText, dataProj };  // ★ EPSG 함께 반환
  });
};
