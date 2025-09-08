// repositories/basinDetailRepository.js
const { logQuery, logError } = require('../utils/logger');


module.exports = (db, ipcMain) => {
    //   ensureSchema(db);
    
    // 목록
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

    ipcMain.handle('result:run', async (_evt, results) => {
      const {
        demand,        // = supplier_code
        startYear,
        endYear,
        sgg,           // = sgg_code
        stdMethod,     // 'Z-score' | 'Rescaling'
        paramMethod = [],  // ['01','03', ...]  ← 체크된 것만
        weights = {},
        weightMode,
        gridRows =[]
      } = results || {};
  
      if (!demand || !startYear || !endYear || !sgg || !stdMethod || !weightMode || !paramMethod.length) {
        throw new Error('필수 조회 조건이 누락되었습니다.');
      }
  
     
      // 선택된 param만 처리
      const selectedParams = paramMethod;

      console.log("selectedParams//", selectedParams);
  
      // 0) result 테이블 준비 (없으면 생성)
      // await runAsync(db, `
      //   CREATE TABLE IF NOT EXISTS result (
      //     id                INTEGER PRIMARY KEY,

      //     -- 분석 범위(기간)
      //     period      TEXT NOT NULL
      //                       CHECK (length(period)=4 AND period GLOB '[0-9][0-9][0-9][0-9]'),

      //     -- 기준 코드 (analysis 테이블과 동일 규칙)
      //     supplier_code     TEXT NOT NULL CHECK (supplier_code IN ('01','02','03')), 
      //     alt_code          TEXT NOT NULL CHECK (alt_code      IN ('01','02','03')),
      //     sgg_code          TEXT NOT NULL REFERENCES sgg(bjcd),
          
      //     param_rel          REAL NOT NULL,
      //     param_time_rel     REAL NOT NULL,
      //     param_res         REAL NOT NULL,
      //     param_vul         REAL NOT NULL,
      //     param_max_vul     REAL NOT NULL,
      //     param_economics     REAL NOT NULL,
      //     param_energy_use     REAL NOT NULL,
      //     param_t_n           REAL NOT NULL,
      //     param_fai           REAL NOT NULL,
          
      //     -- 표준화 결과
      //     std1_dtype        TEXT NOT NULL CHECK (std1_dtype IN ('ZSCORE','RESCALE')),
          
      //     -- 가중치 결과
      //     weight_dtype        TEXT NOT NULL CHECK (weight_dtype IN ('ZSCORE','RESCALE')),
      //     final_value        REAL NOT NULL,

      //       -- 처음/수정 분석 시간 (날짜시간 문자열, YYYY-MM-DD HH:MM:SS 형태)
      //     updated_dt      DATETIME NOT NULL DEFAULT (datetime('now','localtime'))
      //   );
      // `);
  
      await runAsync(db, 'BEGIN');

      try {
        // 1) 통계값(평균/표준편차/최대/최소) — param별로 한 번에
        const placeholders = selectedParams.map(() => '?').join(',');

        console.log({
          demand, sgg, startYear, endYear, selectedParams
        });
        const statRows = gridRows;

        console.log(statRows, "1step");

        const grouped = {}; // arg_id → 누적값들
        for (const r of statRows) {
          const id = String(r.arg_id);
          const v  = Number(r.val);
          if (!Number.isFinite(v)) continue;
        
          if (!grouped[id]) grouped[id] = { n:0, sum:0, sumsq:0, max:-Infinity, min:Infinity };
          const g = grouped[id];
          g.n += 1;
          g.sum += v;
          g.sumsq += v * v;
          if (v > g.max) g.max = v;
          if (v < g.min) g.min = v;
        }
        
        // 🔢 SQL과 동일(모집단) 표준편차: sqrt(E[x^2] - E[x]^2)
        const statMap = {};  // { "1": {avg, stdev, max, min, count}, ... }
        for (const [id, g] of Object.entries(grouped)) {
          const avg   = g.sum / g.n;
          const varP  = g.sumsq / g.n - avg * avg;
          const stdev = g.n > 1 ? Math.sqrt(Math.max(0, varP)) : 0;
        
          statMap[id] = {
            avg:   +avg.toFixed(4),
            stdev: +stdev.toFixed(4),
            max:   g.max,
            min:   g.min,
            count: g.n,
          };
        }
        
        console.log(statMap,"2step"); 

  
        // 2) 대상 raw 행 조회
        const rawRows = gridRows;
        console.log(rawRows, "3step");

        // 3) (period, supplier_code, alt_code, sgg_code) 키로 피벗
        const pivot = new Map(); // key -> rowObj
        for (const row of rawRows) {
          const key = `${row.period}|${row.sup_cd}|${row.sgg_cd}|${row.arg_id}`;   
          const pcode = String(row.arg_id);
          const stats = statMap[pcode] || { avg:0, stdev:0, max:0, min:0 };
  
          // Z-score / Rescaling 계산
          let calc = 0;
          if (stdMethod === 'Z-score') {
            calc = (stats.stdev === 0) ? 0 : (Number(row.val) - stats.avg) / stats.stdev;
          } else if (stdMethod === 'Rescaling') {
            const range = (stats.max - stats.min);
            calc = (range === 0) ? 0 : (Number(row.val) - stats.min) / range;
          } else {
            calc = 0;
          }
  
          // 행 준비
          if (!pivot.has(key)) {
            pivot.set(key, {
              period: row.period,
              sup_cd: row.sup_cd,
              sgg_cd: row.sgg_cd,
              transform: stdMethod
              // param 컬럼들은 필요 시 채워짐
            });
          }

          // param 코드 → 컬럼명 매핑 후 값 세팅
          const col = 'norm_val';
          if (col) {
            pivot.get(key)[col] = calc;
          }

        }
        console.log("대안p", pivot);
        console.log("가중p", weights);
        
        const perArg = new Map();

        for (const [k, rec] of pivot) {
          // k = '2023|SUP001|4182000000|1'
          const parts = k.split('|');
          const argId = Number(parts[3]); // 마지막이 arg_id
          const baseKey = parts.filter((_, i) => i !== 3).join('|');
          console.log(baseKey,"baseKey ㅋ");

          const norm = Number(rec.norm_val ?? 0);
          const w = Number(weights[argId] ?? 0);  // 퍼센트 값(예: 50)
          console.log(w,"퍼센티지 ㅋ");
          const wRatio = w / 100;

          if (!perArg.has(baseKey)) {
            perArg.set(baseKey, { baseKey: baseKey, sum_weighted: 0, sum_raw: 0, weight: w });
          }
          const acc = perArg.get(baseKey);

          // 가중합(일반적으로 곱해서 더함)
          acc.sum_weighted += norm * wRatio;
          // 참고용 원시합
          //acc.sum_raw += norm;
        }
                
        console.log('arg_id 별 결과:', perArg);

        function pad2(n){ return String(n).padStart(2,'0'); }
        function toLocalTS(d=new Date()){
          const y=d.getFullYear(), m=pad2(d.getMonth()+1), D=pad2(d.getDate());
          const h=pad2(d.getHours()), M=pad2(d.getMinutes()), s=pad2(d.getSeconds());
          return `${y}-${m}-${D} ${h}:${M}:${s}`;
        }
        const argDt = toLocalTS();

        // pivot: Map('period|SUP|SGG|arg_id' -> { period, sup_cd, sgg_cd, transform, norm_val })
        const runIdByKey = new Map(); // 'period|SUP|SGG|arg_id' -> run_id
        const row = await getAsync(db, `SELECT COALESCE(MAX(alt_idx) + 1, 0) AS next_idx FROM result_alt`);
        const alt_idx = row?.next_idx ?? 0;  // ✅ 이번 실행 고정 alt_idx
        for (const [k, rec] of pivot) {
          // k 예: '2023|SUP001|4182000000|1'
          const [p, sup, sggCode, argStr] = k.split('|');
          const period = String(p).padStart(4, '0');
          const arg_id = Number(argStr);
          const norm = Number(rec.norm_val ?? 0);
          const w = Number(weights[arg_id] ?? 0);

          // 1) result_run: arg_id 포함해서 행 생성
          const runRes = await runAsync(db, `
            INSERT INTO result_run (period, sup_cd, sgg_cd, transform, weight_scheme, wt_method, arg_dt)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [period, sup, sggCode, stdMethod, weightMode, null, argDt]);

          const run_id = runRes.lastID;
          runIdByKey.set(k, run_id);

          // 2) result_weight: run_id/arg_id에 대해 weight = baseKey의 sum_weighted
          //    baseKey = 'period|SUP|SGG'
          const baseKey = `${p}|${sup}|${sggCode}`;
          const sumWeighted = Number(perArg.get(baseKey)?.sum_weighted ?? 0);

          await runAsync(db, `
            INSERT INTO result_weight (run_id, arg_id, weight)
            VALUES (?, ?, ?)
          `, [run_id, arg_id, sumWeighted]);

          await runAsync(db, `
            INSERT INTO result_alt (run_id, alt_idx, alt_label, alt_score)
            VALUES (?, ?, ?, ?)
          `, [run_id, alt_idx, argDt, sumWeighted]);

          await runAsync(db, `
            INSERT INTO result_detail (run_id, alt_idx, arg_id, norm_val, pct_val, wt_val)
            VALUES (?, ?, ?, ?, ?, ?)
          `, [run_id, alt_idx, arg_id, norm, w, sumWeighted]);
        }

          await runAsync(db, 'COMMIT');

          // 선택적으로, 결과 요약 리턴
          return {
            ok: true,
            run_id,
            run_period: runPeriod,
            alt_count: altIdx,
            detail_rows: pivot.size
          };
  
      } catch (e) {
        await runAsync(db, 'ROLLBACK');
        throw e;
      }
      
    });

};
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
