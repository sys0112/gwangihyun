// repositories/basinDetailRepository.js
const { logQuery, logError } = require('../utils/logger');

module.exports = (db, ipcMain) => {
  // ✅ 대안 번호 기본값: MAX(alt_idx)+1
  ipcMain.handle('alt:getNextIndex', async () => {
    const row = await getAsync(db, `SELECT COALESCE(MAX(alt_idx)+1, 1) AS next_idx FROM result_alt`);
    return row || { next_idx: 1 };
  });
 
  ipcMain.handle('result:raw-data', async () => {
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM analysis_value', (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  });

  ipcMain.handle('result:getArgs', async () => {
    return new Promise((resolve, reject) => {
      db.all('SELECT arg_id, arg_nm FROM analysis_arg ORDER BY arg_id', (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  });
  // ... (다른 핸들러 생략)

  // ✅ 그리드 행을 공통 포맷으로 변환
  // 공통 포맷: { period: 'YYYY', sup_cd: 'SUP001', sgg_cd: '4182000000', arg_id: number, val: number }
  function normalizeGridRows(gridRows = [], paramMethod = []) {
    const out = [];

    const isVertical = (row) =>
      row && ('period' in row || 'sup_cd' in row || 'sgg_cd' in row || 'arg_id' in row || 'val' in row);

    const first = gridRows[0] || {};
    const looksVertical = isVertical(first);

    if (looksVertical) {
      // (A) 기존 세로형 그대로 사용
      for (const r of gridRows) {
        const v = Number(r.val);
        if (!Number.isFinite(v)) continue;
        const argId = Number(r.arg_id);
        if (!Number.isFinite(argId)) continue;
        out.push({
          period: String(r.period).padStart(4, '0'),
          sup_cd: String(r.sup_cd),
          sgg_cd: String(r.sgg_cd),
          arg_id: argId,
          val: v,
        });
      }
      return out;
    }

    // (B) 새 그리드형: Year + 여러 SUPxxx_bjcd 컬럼
    // Arg/arg_id가 안 오면 선택 인자(paramMethod)로 보정:
    // - paramMethod가 단 하나면 그 값 사용
    // - 여러 개인데 arg_id 정보가 없으면 오류
    const singleArgId = (paramMethod && paramMethod.length === 1) ? Number(paramMethod[0]) : null;

    const SUP_COL_RE = /^(SUP\d{3})_(\d{10})$/; // field: SUP001_4182000000
    for (const r of gridRows) {
      const year = r.Year ?? r.period ?? r.year;
      const period = String(year ?? '').padStart(4, '0');

      // 행에 arg 식별자가 있으면 우선 사용(프론트가 넣어줄 수도 있음)
      // 예: r.arg_id 또는 r.Arg
      const rowArgId = Number(r.arg_id ?? r.Arg ?? NaN);
      const argIdResolved =
        Number.isFinite(rowArgId) ? rowArgId :
        Number.isFinite(singleArgId) ? singleArgId : NaN;

      // arg_id를 확정할 수 없으면(선택 인자가 여러 개인데 행에 식별이 없음) 스킵
      if (!Number.isFinite(argIdResolved)) {
        // 필요하면 throw로 바꿀 수 있음
        // throw new Error('여러 인자 선택 시 각 행의 arg_id(또는 Arg) 지정이 필요합니다.');
        continue;
      }

      // 동적 열들만 순회하여 값이 있는 칸을 raw 행으로 변환
      for (const key of Object.keys(r)) {
        if (key === 'Year' || key === 'period' || key === 'year' || key === 'arg_id' || key === 'Arg') continue;
        const m = key.match(SUP_COL_RE);
        if (!m) continue; // SUPxxx_bjcd 형태가 아닌 컬럼은 무시

        const sup_cd = m[1];
        const sgg_cd = m[2];
        const v = Number(r[key]);
        if (!Number.isFinite(v)) continue;

        out.push({
          period,
          sup_cd,
          sgg_cd,
          arg_id: argIdResolved,
          val: v,
        });
      }
    }
    return out;
  }

  ipcMain.handle('result:getDetailGrid', async (_evt, { run_id, alt_idx, arg_dt } = {}) => {
    // run_id 없으면 최신 실행으로
     // 우선순위: (1) arg_dt로 묶음 조회 → (2) run_id 단일 조회 → (3) 최신 arg_dt 묶음
  const params = [];
  let where = '';
  if (arg_dt) {
    where = ' WHERE rr.arg_dt = ? ';
    params.push(arg_dt);
  } else if (run_id) {
    where = ' WHERE rd.run_id = ? ';
    params.push(run_id);
  } else {
    const row = await getAsync(db, 'SELECT MAX(arg_dt) AS last_dt FROM result_run');
    if (!row?.last_dt) return [];
    where = ' WHERE rr.arg_dt = ? ';
    params.push(row.last_dt);
  }

  if (Number.isFinite(Number(alt_idx))) {
    where += ' AND rd.alt_idx = ? ';
    params.push(Number(alt_idx));
  }

  const sql = `
    SELECT rd.run_id, rd.alt_idx,
           rr.period, rr.sup_cd, rr.sgg_cd,
           rd.arg_id, rd.wt_val
      FROM result_detail rd
      JOIN result_run rr ON rr.run_id = rd.run_id
      ${where}
     ORDER BY rr.period, rr.sup_cd, rr.sgg_cd, rd.arg_id
  `;
  const rows = await allAsync(db, sql, params);
  return rows;
  });

  ipcMain.handle('result:run', async (_evt, results) => {
    const {
      demand,            // supplier_code (선택조건)
      startYear,
      endYear,
      sgg,               // sgg_code (선택조건)
      stdMethod,         // 'Z-score' | 'Rescaling'
      paramMethod = [],  // ['1','2', ...] 선택 인자들
      weights = {},      // { [arg_id]: pct, ... }
      weightMode,
      gridRows = [],     // 🔹 프론트 그리드 데이터 (세로형 또는 새 그리드형)
      // 수기 입력 대안
      alt_idx: altIdxFromClient,
      alt_label: altLabelFromClient,
    } = results || {};

    // if (!stdMethod || !weightMode) {
    //   throw new Error('필수 조회 조건이 누락되었습니다.(stdMethod/weightMode)');
    // }
    // if (!paramMethod.length) {
    //   throw new Error('선택된 인자가 없습니다.');
    // }

    // 0) gridRows를 공통 포맷으로 정규화
    const rawRows = normalizeGridRows(gridRows, paramMethod);
    // console.log(rawRows,"rowrow");
    if (!rawRows.length) {
      throw new Error('유효한 입력 데이터가 없습니다. (gridRows 정규화 결과 0건)');
    }

    // 1) 인자별 통계 (모집단 표준편차)
    const grouped = {}; // arg_id -> { n,sum,sumsq,max,min }
    for (const r of rawRows) {
      const id = String(r.arg_id);
      const v = Number(r.val);
      if (!Number.isFinite(v)) continue;
      if (!grouped[id]) grouped[id] = { n:0, sum:0, sumsq:0, max:-Infinity, min:Infinity };
      const g = grouped[id];
      g.n += 1;
      g.sum += v;
      g.sumsq += v*v;
      if (v > g.max) g.max = v;
      if (v < g.min) g.min = v;
    }
    
    const statMap = {}; // { [arg_id]: {avg, stdev, max, min, count} }
    for (const [id, g] of Object.entries(grouped)) {
      const avg = g.sum / g.n;
      const varP = g.sumsq / g.n - avg*avg;
      const stdev = g.n > 1 ? Math.sqrt(Math.max(0, varP)) : 0;
      statMap[id] = {
        avg:   +avg.toFixed(4),
        stdev: +stdev.toFixed(4),
        max:   g.max,
        min:   g.min,
        count: g.n,
      };
    }
    
    console.log(rawRows,"row7");
    // 2) 표준화 계산 + 피벗 키 구성
    const pivot = new Map(); // 'period|sup|sgg|arg_id' -> { period,sup_cd,sgg_cd,transform,norm_val }
    for (const row of rawRows) {
      const key = `${row.period}|${row.sup_cd}|${row.sgg_cd}|${row.arg_id}`;
      const stats = statMap[String(row.arg_id)] || { avg:0, stdev:0, max:0, min:0 };
      let calc = 0;
      if (stdMethod === 'Z-score') {
        calc = (stats.stdev === 0) ? 0 : (Number(row.val) - stats.avg) / stats.stdev;
      } else if (stdMethod === 'Rescaling') {
        const range = (stats.max - stats.min);
        calc = (range === 0) ? 0 : (Number(row.val) - stats.min) / range;
      }
      if (!pivot.has(key)) {
        pivot.set(key, {
          period: row.period,
          sup_cd: row.sup_cd,
          sgg_cd: row.sgg_cd,
          transform: stdMethod,
        });
      }
      pivot.get(key).norm_val = calc;
    }

    // 3) baseKey(= period|sup|sgg) 별 가중 합산
    const perArg = new Map(); // baseKey -> { sum_weighted }
    for (const [k, rec] of pivot) {
      const [p, sup, sggCode, argStr] = k.split('|');
      const arg_id = Number(argStr);
      const baseKey = `${p}|${sup}|${sggCode}`;
      const norm = Number(rec.norm_val ?? 0);
      const wPct = Number(weights[arg_id] ?? 0);
      const wRatio = wPct / 100;

      if (!perArg.has(baseKey)) perArg.set(baseKey, { sum_weighted: 0 });
      perArg.get(baseKey).sum_weighted += norm * wRatio;
    }

    // 4) DB 저장 트랜잭션
    function pad2(n){ return String(n).padStart(2,'0'); }
    function toLocalTS(d=new Date()){
      const y=d.getFullYear(), m=pad2(d.getMonth()+1), D=pad2(d.getDate());
      const h=pad2(d.getHours()), M=pad2(d.getMinutes()), s=pad2(d.getSeconds());
      return `${y}-${m}-${D} ${h}:${M}:${s}`;
    }
    const argDt = toLocalTS();

    await runAsync(db, 'BEGIN');
    try {
      // alt_idx 고정값 계산(이번 실행 공통)
      // ✅ 프론트에서 받은 alt_idx/alt_label 우선 사용
      // ✅ 자동증가 제거: alt_idx는 필수(이름에서 숫자 파싱해 전달)
     const alt_idx = Number(altIdxFromClient);
     if (!Number.isFinite(alt_idx)) {
       throw new Error('대안 번호(alt_idx)가 필요합니다. "대안 3"처럼 이름 끝에 번호를 포함해 주세요.');
     }
      const alt_label = (altLabelFromClient && String(altLabelFromClient).trim().length)
        ? String(altLabelFromClient).trim()
        : `대안 ${alt_idx}`;

      let lastRunId = null;
      for (const [k, rec] of pivot) {
        // k: 'period|SUP001|4182000000|1'
        const [p, sup, sggCode, argStr] = k.split('|');
        const period = String(p).padStart(4, '0');
        const arg_id = Number(argStr);
        const norm = Number(rec.norm_val ?? 0);
        const wPct = Number(weights[arg_id] ?? 0);

        // 4-1) result_run
        const runRes = await runAsync(db, `
          INSERT INTO result_run (period, sup_cd, sgg_cd, transform, weight_scheme, wt_method, arg_dt)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [period, sup, sggCode, stdMethod, weightMode, null, argDt]);

        const run_id = runRes.lastID;
        lastRunId = run_id;

        // 4-2) result_weight (해당 baseKey의 합산 점수 저장)
        const baseKey = `${p}|${sup}|${sggCode}`;
        const sumWeighted = Number(perArg.get(baseKey)?.sum_weighted ?? 0);

        await runAsync(db, `
          INSERT INTO result_weight (run_id, arg_id, weight)
          VALUES (?, ?, ?)
        `, [run_id, arg_id, sumWeighted]);

        // 4-3) result_alt
        await runAsync(db, `
          INSERT INTO result_alt (run_id, alt_idx, alt_label, alt_score)
          VALUES (?, ?, ?, ?)
        `, [run_id, alt_idx, alt_label, sumWeighted]);

        // 4-4) result_detail
        await runAsync(db, `
          INSERT INTO result_detail (run_id, alt_idx, arg_id, norm_val, pct_val, wt_val)
          VALUES (?, ?, ?, ?, ?, ?)
        `, [run_id, alt_idx, arg_id, norm, wPct, sumWeighted]);
      }

      await runAsync(db, 'COMMIT');

      return {
        ok: true,
        last_run_id: lastRunId,
        alt_idx,
        detail_rows: pivot.size,
        arg_dt: argDt
      };
    } catch (e) {
      await runAsync(db, 'ROLLBACK');
      throw e;
    }
  });
};

// 아래 유틸은 기존 그대로 유지
function runAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err){ err ? reject(err) : resolve(this); });
  });
}
function getAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
  });
}
function allAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
  });
}
