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
      await runAsync(db, `
        CREATE TABLE IF NOT EXISTS result (
          period INTEGER,
          supplier_code TEXT,
          alt_code TEXT,
          sgg_code TEXT,
  
          param_rel REAL,
          param_time_rel REAL,
          param_res REAL,
          param_vul REAL,
          param_max_vul REAL,
          param_economics REAL,
          param_energy_use REAL,
          param_t_n REAL,
          param_fai REAL
        )
      `);
  
      await runAsync(db, 'BEGIN');

      console.log("ㅋㅋㅋㅋ");
      try {
        // 1) 통계값(평균/표준편차/최대/최소) — param별로 한 번에
        const placeholders = selectedParams.map(() => '?').join(',');
        const statRows = await allAsync(db, `
          SELECT 
            param,
            AVG(value) AS avg_value,
            /* 표준편차: sqrt(E[x^2]-E[x]^2) */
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
        `, [demand, sgg, startYear, endYear, ...selectedParams]);
          
        console.log(statRows, "ㅋㅋㅋㅋ");

        const statMap = {};
        statRows.forEach(r => {
          statMap[String(r.param).padStart(2, '0')] = {
            avg:  Number(r.avg_value || 0),
            stdev:Number(r.stdev_value || 0),
            max:  Number(r.max_value || 0),
            min:  Number(r.min_value || 0),
          };
        });
  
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
          const key = `${row.period}|${row.supplier_code}|${row.alt_code}|${row.sgg_code}`;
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
              alt_code: row.alt_code,
              sgg_code: row.sgg_code,
              // param 컬럼들은 필요 시 채워짐
            });
          }
  
          // param 코드 → 컬럼명 매핑 후 값 세팅
          const col = PARAM_COL_MAP[pcode];
          if (col) {
            pivot.get(key)[col] = calc;
          }
        }
  
        // 4) 기존 겹치는 키 삭제 후 insert (간단 수행)
        const rowsToInsert = [...pivot.values()];
        for (const r of rowsToInsert) {
          await runAsync(db, `
            DELETE FROM result
            WHERE period = ? AND supplier_code = ? AND alt_code = ? AND sgg_code = ?
          `, [r.period, r.supplier_code, r.alt_code, r.sgg_code]);
  
          // INSERT 컬럼/값 동적 구성
          const baseCols = ['period','supplier_code','alt_code','sgg_code'];
          const valueCols = Object.keys(PARAM_COL_MAP).map(p => PARAM_COL_MAP[p]);
          const allCols = [...baseCols, ...valueCols];
  
          const placeholdersAll = allCols.map(() => '?').join(',');
          const values = allCols.map(c => (c in r ? r[c] : null));
  
          await runAsync(db, `
            INSERT INTO result (${allCols.join(',')})
            VALUES (${placeholdersAll})
          `, values);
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
