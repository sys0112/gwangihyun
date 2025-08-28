// repositories/basinDetailRepository.js
const { logQuery, logError } = require('../utils/logger');

const PARAM_COL_MAP = {
  '01': 'param_rel',
  '02': 'param_time_rel',
  '03': 'param_res',
  '04': 'param_vul',
  '05': 'param_max_vul',
  '06': 'param_economics',
  '07': 'param_energy_use',
  '08': 'param_t_n',
  '09': 'param_fai',
};

module.exports = (db, ipcMain) => {
    ipcMain.handle('analysis:getRawData', () => {
        const query = 'SELECT * FROM raw_data';
        logQuery(query);
        return new Promise((resolve, reject) => {
            db.all(query, (err, rows) => {
                if (err) {
                    //console.error('analysis:getRawData', err);
                    logError('analysis:getRawData', err);
                    reject(err);
                } else {
                    resolve(rows);
                    console.error('테이블 raw_data', rows);
                }
            });
        });
    });

    ipcMain.handle('analysis:getCategoryData', () => {
        const query = 'SELECT * FROM category_data';
        logQuery(query);
        return new Promise((resolve, reject) => {
            db.all(query, (err, rows) => {
                if (err) {
                    logError('analysis:getCategoryData', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    });

    ipcMain.handle('analysis:getWeightData', () => {
        const query = 'SELECT * FROM weight_data';
        logQuery(query);
        return new Promise((resolve, reject) => {
            db.all(query, (err, rows) => {
                if (err) {
                    logError('analysis:getWeightData', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    });

    ipcMain.handle('analysis:getSggList', () => {
        const query = `
          SELECT bjcd, name
            FROM sgg
           ORDER BY name
        `;
        return new Promise((resolve, reject) => {
          db.all(query, (err, rows) => {
            if (err) {
              console.error('analysis:getSggList error:', err);
              reject(err);
            } else {
              resolve(rows);
            }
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
        paramMethod = []  // ['01','03', ...]  ← 체크된 것만
      } = results || {};
  
      if (!demand || !startYear || !endYear || !sgg || !stdMethod || !paramMethod.length) {
        throw new Error('필수 조회 조건이 누락되었습니다.');
      }
  
     
      // 선택된 param만 처리
      const selectedParams = paramMethod.filter(p => PARAM_COL_MAP[p]);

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

      console.log("ㅋㅋㅋㅋ");
      try {
        // 1) 통계값(평균/표준편차/최대/최소) — param별로 한 번에
        const placeholders = selectedParams.map(() => '?').join(',');

        console.log({
          demand, sgg, startYear, endYear, selectedParams
        });
        const statRows = await allAsync(db, `
           SELECT 
              *
            FROM analysis a
            JOIN (
              SELECT 
                param,
                AVG(value) AS avg_value,
                CASE 
                  WHEN COUNT(*) > 1 THEN sqrt(AVG(value * value) - AVG(value) * AVG(value))
                  ELSE 0
                END AS stdev_value,
                MAX(value) AS max_value,
                MIN(value) AS min_value
              FROM analysis
              WHERE supplier_code = ?
                AND sgg_code = ?
                AND period BETWEEN ? AND ?
                AND param IN (${placeholders})
              GROUP BY param
            ) stats
            ON a.param = stats.param
            WHERE a.supplier_code = ?
              AND a.sgg_code = ?
              AND a.period BETWEEN ? AND ?
              AND a.param IN (${placeholders})
        `, [
          // 서브쿼리 파라미터
          demand, sgg, startYear, endYear, ...selectedParams,
          // 바깥 WHERE절 파라미터
          demand, sgg, startYear, endYear, ...selectedParams
        ]);
          
        console.log(statRows, "ㅋㅋㅋㅋnezz");

        const statMap = {};
        statRows.forEach(r => {
          statMap[String(r.param).padStart(2, '0')] = {
            avg:  Number(r.avg_value || 0),
            stdev:Number(r.stdev_value || 0),
            max:  Number(r.max_value || 0),
            min:  Number(r.min_value || 0),
          };
        });
        console.log(statMap, "ㅋㅋㅋㅋnezz2");

  
        // 2) 대상 raw 행 조회
        const rawRows = await allAsync(db, `
          SELECT period, supplier_code, alt_code, sgg_code, param, value
          FROM analysis
          WHERE supplier_code = ?
            AND sgg_code = ?
            AND period BETWEEN ? AND ?
            AND param IN (${placeholders})
          ORDER BY period, alt_code, sgg_code, param
        `, [demand, sgg, startYear, endYear, ...selectedParams]);
  
        // 3) (period, supplier_code, alt_code, sgg_code) 키로 피벗
        const pivot = new Map(); // key -> rowObj
  
        for (const row of rawRows) {
          const key = `${row.period}|${row.supplier_code}|${row.sgg_code}`;
          const pcode = String(row.param).padStart(2, '0');
          const stats = statMap[pcode] || { avg:0, stdev:0, max:0, min:0 };
  
          // Z-score / Rescaling 계산
          let calc = 0;
          if (stdMethod === 'Z-score') {
            calc = (stats.stdev === 0) ? 0 : (Number(row.value) - stats.avg) / stats.stdev;
          } else if (stdMethod === 'Rescaling') {
            const range = (stats.max - stats.min);
            calc = (range === 0) ? 0 : (Number(row.value) - stats.min) / range;
          } else {
            calc = 0;
          }
  
          // 행 준비
          if (!pivot.has(key)) {
            pivot.set(key, {
              period: row.period,
              supplier_code: row.supplier_code,
              sgg_code: row.sgg_code,
              std1_dtype: stdMethod,
              weight_dtype: stdMethod
              // param 컬럼들은 필요 시 채워짐
            });
          }
  
          // param 코드 → 컬럼명 매핑 후 값 세팅
          const col = PARAM_COL_MAP[pcode];
          if (col) {
            pivot.get(key)[col] = calc;
          }
        }
        console.log("ㅋㅋ대안이다", pivot);
  
        // 4) 기존 겹치는 키 삭제 후 insert (간단 수행)
        const rowsToInsert = [...pivot.values()];
        for (const r of rowsToInsert) {
          await runAsync(db, `
            DELETE FROM result
            WHERE period = ? AND supplier_code = ? AND sgg_code = ? AND std1_dtype= ? AND weight_dtype= ?
          `, [r.period, r.supplier_code, r.sgg_code, r.std1_dtype, r.weight_dtype]);
  
          // INSERT 컬럼/값 동적 구성
          const baseCols = ['period','supplier_code','sgg_code','std1_dtype'];
          const valueCols = Object.keys(PARAM_COL_MAP).map(p => PARAM_COL_MAP[p]);
          const allCols = [...baseCols, ...valueCols];
  
          const placeholdersAll = allCols.map(() => '?').join(',');
          const values = allCols.map(c => (c in r ? r[c] : null));

          console.log("인서트문ㅋ", placeholdersAll, values);
  
          await runAsync(db, `
            INSERT INTO result (${allCols.join(',')})
            VALUES (${placeholdersAll})
          `, values);
            
          const rawRows = await allAsync(db, `
            SELECT *
            FROM result
            WHERE supplier_code = ?
              AND sgg_code = ?
              AND period BETWEEN ? AND ?
              AND weight_dtype = ?
          `, [demand, sgg, startYear, endYear, stdMethod]);
        }
  
        await runAsync(db, 'COMMIT');
        return { ok:true, inserted: rowsToInsert.length, params: selectedParams };
  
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
