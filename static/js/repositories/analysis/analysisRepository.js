// repositories/basinDetailRepository.js
const { logQuery, logError } = require('../utils/logger');


module.exports = (db, ipcMain) => {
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
        weightMode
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
        const statRows = await allAsync(db, `
           SELECT 
              *
            FROM analysis_value a
            JOIN (
              SELECT 
                arg_id,
                AVG(val) AS avg_value,
                CASE 
                  WHEN COUNT(*) > 1 THEN sqrt(AVG(val * val) - AVG(val) * AVG(val))
                  ELSE 0
                END AS stdev_value,
                MAX(val) AS max_value,
                MIN(val) AS min_value
              FROM analysis_value
              WHERE sup_cd = ?
                AND sgg_cd = ?
                AND period BETWEEN ? AND ?
                AND arg_id IN (${placeholders})
              GROUP BY arg_id
            ) stats
            ON a.arg_id = stats.arg_id
            WHERE a.sup_cd = ?
              AND a.sgg_cd = ?
              AND a.period BETWEEN ? AND ?
              AND a.arg_id IN (${placeholders})
        `, [
          // 서브쿼리 파라미터
          demand, sgg, startYear, endYear, ...selectedParams,
          // 바깥 WHERE절 파라미터
          demand, sgg, startYear, endYear, ...selectedParams
        ]);
          
        console.log(statRows, "ㅋㅋㅋㅋnezz");

        const statMap = {};
        statRows.forEach(r => {
          statMap[String(r.arg_id)] = {
            avg:  Number(r.avg_value || 0),
            stdev:Number(r.stdev_value || 0),
            max:  Number(r.max_value || 0),
            min:  Number(r.min_value || 0),
          };
        });
        console.log(statMap, "ㅋㅋㅋㅋnezz2");

  
        // 2) 대상 raw 행 조회
        const rawRows = await allAsync(db, `
          SELECT period, sup_cd, sgg_cd, arg_id, val
          FROM analysis_value
          WHERE sup_cd = ?
            AND sgg_cd = ?
            AND period BETWEEN ? AND ?
            AND arg_id IN (${placeholders})
          ORDER BY period, sgg_cd, arg_id
        `, [demand, sgg, startYear, endYear, ...selectedParams]);
        console.log(rawRows, "aaz");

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

        // 4) 기존 겹치는 키 삭제 후 insert (간단 수행)
          console.log("mm");
          // 1) 실행 헤더 1건 생성 (period는 대표 연도 하나를 사용: 가장 이른 연도)
          const baseKeys = [...perArg.keys()]; // '2023|SUP001|4182000000' 같은 값들
          if (baseKeys.length === 0) throw new Error('저장할 결과가 없습니다.');

          // baseKey에서 period만 추출해서 정렬
          const periods = baseKeys.map(k => k.split('|')[0]).map(Number).sort((a,b)=>a-b);
          console.log("mmpp", periods);
          const runPeriod = String(periods[0]); // 대표 period (가장 이른 연도)

          // 공통 코드/지역은 첫 baseKey에서 추출
          const [p0, sup0, sgg0] = baseKeys[0].split('|'); // ex) '2023','SUP001','4182000000'

          console.log("mm2");
          for (const runPeriod of periods) {
          const runRes = await runAsync(db, `
            INSERT INTO result_run (period, sup_cd, sgg_cd, transform, weight_scheme)
            VALUES (?, ?, ?, ?, ?)
          `, [runPeriod, sup0, sgg0, stdMethod, weightMode]);
          }
          console.log(runRes,"mm3");
          const run_id = runRes.lastID;

          // 2) 실행별 인자 가중치 스냅샷 저장
          // for (const [argIdStr, w] of Object.entries(weights || {})) {
          //   const arg_id = Number(argIdStr);
          //   await runAsync(db, `
          //     INSERT INTO result_weight (run_id, arg_id, weight)
          //     VALUES (?, ?, ?)
          //   `, [run_id, arg_id, Number(w)]);
          // }

          // 3) 대안 저장: baseKey별로 alt_idx 0,1,2… 증가
          //    alt_label 에는 구분이 가장 명확한 period를 넣어줌
          baseKeys.sort((a,b) => {
            const [pa, , ,] = a.split('|');
            const [pb, , ,] = b.split('|');
            return Number(pa) - Number(pb);
          });

          const altIndexByBaseKey = new Map();
          let altIdx = 0;
          for (const bk of baseKeys) {
            const [period] = bk.split('|');
            // alt_score는 perArg의 sum_weighted를 총점으로 예시 집계 (필요시 다른 규칙 적용)
            const altScore = Number(perArg.get(bk)?.sum_weighted ?? 0);

            await runAsync(db, `
              INSERT INTO result_alt (run_id, alt_idx, alt_label, alt_score)
              VALUES (?, ?, ?, ?)
            `, [run_id, altIdx, period, altScore]);

            altIndexByBaseKey.set(bk, altIdx);
            altIdx += 1;
          }

          // 4) 상세값 저장: pivot을 (run_id, alt_idx, arg_id) 단위로 풀어서 저장
          for (const [k, rec] of pivot) {
            // k: '2023|SUP001|4182000000|1'
            const parts = k.split('|');
            const baseKey = parts.slice(0, 3).join('|'); // '2023|SUP001|4182000000'
            const arg_id = Number(parts[3]);

            const norm = Number(rec.norm_val ?? 0);
            const wPct = Number(weights[arg_id] ?? 0);
            const wRatio = wPct / 100;
            const wt_val = norm * wRatio;

            const alt_idx = altIndexByBaseKey.get(baseKey);
            if (alt_idx == null) {
              throw new Error(`alt_idx 매핑 누락: ${baseKey}`);
            }

            await runAsync(db, `
              INSERT INTO result_detail (run_id, alt_idx, arg_id, norm_val, pct_val, wt_val)
              VALUES (?, ?, ?, ?, ?, ?)
            `, [run_id, alt_idx, arg_id, norm, wPct, wt_val]);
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
function allAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
  });
}
