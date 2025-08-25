// repositories/basinDetailRepository.js
const { logQuery, logError } = require('../utils/logger');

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

    ipcMain.handle('save-zscore', async (event, data, tableName) => {
        const filePath = path.join(__dirname, 'data.db');
        //if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      
        const db = new sqlite3.Database(filePath);
      
        return new Promise((resolve, reject) => {
          const keys = Object.keys(data[0]);
          const dropSQL = `DROP TABLE IF EXISTS "${tableName}";`;
          const createSQL = `CREATE TABLE "${tableName}" (${keys.map(k => `"${k}" TEXT`).join(', ')});`;
          const insertSQL = `INSERT INTO "${tableName}"  (${keys.map(k => `"${k}"`).join(', ')}) VALUES (${keys.map(() => '?').join(', ')});`;
      
          db.serialize(() => {
            db.run(dropSQL);
            db.run(createSQL);
            const stmt = db.prepare(insertSQL);
            data.forEach(row => stmt.run(keys.map(k => row[k])));
            stmt.finalize();
            db.close(() => resolve('완료'));
          });
        });
    });
    ipcMain.handle('save-rescaling', async (event, data, tableName) => {
        const filePath = path.join(__dirname, 'aaa.db');
        const db = new sqlite3.Database(filePath);
      
        return new Promise((resolve, reject) => {
          const keys = Object.keys(data[0]);
          const dropSQL = `DROP TABLE IF EXISTS "${tableName}";`;
          const createSQL = `CREATE TABLE "${tableName}" (${keys.map(k => `"${k}" TEXT`).join(', ')});`;
          const insertSQL = `INSERT INTO "${tableName}" (${keys.map(k => `"${k}"`).join(', ')}) VALUES (${keys.map(() => '?').join(', ')});`;
      
          db.serialize(() => {
            db.run(dropSQL);
            db.run(createSQL);
            const stmt = db.prepare(insertSQL);
            data.forEach(row => stmt.run(keys.map(k => row[k])));
            stmt.finalize();
            db.close(() => resolve('완료'));
          });
        });
    });
    ipcMain.handle('calculate-final-score', async (event, count) => {
        const filePath = path.join(__dirname, 'aaa.db');
        console.log("DB Path:", filePath);
        const db = new sqlite3.Database(filePath);
      
        const fullTableNames = [
          'sample1Eco_zscore',
          'sample1Ener_zscore',
          'sample1FAI_zscore',
          'sample1MVul_zscore',
          'sample1Rel_zscore',
          'sample1Res_zscore',
          'sample1TRel_zscore',
          'sample1Tn_zscore',
          'sample1Vul_zscore'
        ];
      
         // ✅ 입력된 개수만큼 자르기
        const tableNames = fullTableNames.slice(0, parseInt(count || fullTableNames.length));
      
      
        return new Promise((resolve, reject) => {
          db.serialize(() => {
            db.all(`SELECT * FROM "${tableNames[0]}"`, async (err, baseRows) => {
              if (err) return reject(err);
      
              const result = [];
      
              // 숫자만 평균낼 컬럼 추출
              const valueKeys = Object.keys(baseRows[0]).filter(
                k => !['year', '년도', 'name'].includes(k.toLowerCase())
              );
      
              for (let i = 0; i < baseRows.length; i++) {
                // const newRow = { year: baseRows[i].year ?? baseRows[i].년도 ?? '', name: baseRows[i].name ?? '' };
                const row = baseRows[i];
                const yearKey = Object.keys(row).find(k => k.toLowerCase() === 'year');
      
                const newRow = {
                  year: row[yearKey] ?? ''
                };
      
                for (const col of valueKeys) {
                  let sum = 0;
                  //let count = 0;
      
                  for (const table of tableNames) {
                    const value = await new Promise((res) => {
                      db.get(`SELECT "${col}" FROM "${table}" LIMIT 1 OFFSET ${i}`, (e, r) => {
                        if (e || !r || r[col] == null) res(0);
                        else res(parseFloat(r[col]) || 0);
                      });
                    });
                    sum += value;
                  }
      
                  //newRow[col] = (count === 0 ? 0 : (sum / count)).toFixed(6);
                  newRow[col] = (sum / tableNames.length).toFixed(6);
                }
      
                result.push(newRow);
              }
      
              // 테이블 저장
              const allKeys = Object.keys(result[0]);
              const dropSQL = `DROP TABLE IF EXISTS sample1_final_score;`;
              const createSQL = `CREATE TABLE sample1_final_score (${allKeys.map(k => `"${k}" TEXT`).join(', ')});`;
              const insertSQL = `INSERT INTO sample1_final_score (${allKeys.map(k => `"${k}"`).join(', ')}) VALUES (${allKeys.map(() => '?').join(', ')});`;
      
              // db.run(dropSQL);
              // db.run(createSQL);
              // const stmt = db.prepare(insertSQL);
              // result.forEach(r => stmt.run(allKeys.map(k => r[k])));
              // stmt.finalize();
      
              // db.close(err => {
              //   if (err) reject(err);
              //   else resolve('sample1_final_score 저장 완료');
              // });
              db.run(dropSQL, () => {
                db.run(createSQL, () => {
                  const stmt = db.prepare(insertSQL);
                  for (const r of result) {
                    stmt.run(allKeys.map(k => r[k]));
                  }
                  stmt.finalize(() => {
                    db.close(err => {
                      if (err) reject(err);
                      else resolve(`sample1_final_score 저장 완료 (${tableNames.length}개 사용)`);
                    });
                  });
                });
              });
            });
          });
        });
    });
    ipcMain.handle('calculate-final-score-rescaled', async (event, count) => {
        const filePath = path.join(__dirname, 'aaa.db');
        console.log("DB Path:", filePath);
        const db = new sqlite3.Database(filePath);
      
        const fullTableNames = [
          'sample1Eco_rescaling',
          'sample1Ener_rescaling',
          'sample1FAI_rescaling',
          'sample1MVul_rescaling',
          'sample1Rel_rescaling',
          'sample1Res_rescaling',
          'sample1TRel_rescaling',
          'sample1Tn_rescaling',
          'sample1Vul_rescaling'
        ];
      
        // ✅ 입력된 개수만큼 자르기
        const tableNames = fullTableNames.slice(0, parseInt(count || fullTableNames.length));
      
      
        return new Promise((resolve, reject) => {
          db.serialize(() => {
            db.all(`SELECT * FROM "${tableNames[0]}"`, async (err, baseRows) => {
              if (err) return reject(err);
      
              const result = [];
      
              // 숫자만 평균낼 컬럼 추출
              const valueKeys = Object.keys(baseRows[0]).filter(
                k => !['year', '년도', 'name'].includes(k.toLowerCase())
              );
      
              for (let i = 0; i < baseRows.length; i++) {
                // const newRow = { year: baseRows[i].year ?? baseRows[i].년도 ?? '', name: baseRows[i].name ?? '' };
                const row = baseRows[i];
                const yearKey = Object.keys(row).find(k => k.toLowerCase() === 'year');
      
                const newRow = {
                  year: row[yearKey] ?? ''
                };
      
                for (const col of valueKeys) {
                  let sum = 0;
                  //let count = 0;
      
                  for (const table of tableNames) {
                    const value = await new Promise((res) => {
                      db.get(`SELECT "${col}" FROM "${table}" LIMIT 1 OFFSET ${i}`, (e, r) => {
                        if (e || !r || r[col] == null) res(0);
                        else res(parseFloat(r[col]) || 0);
                      });
                    });
                    sum += value;
                    //count++;
                  }
      
                  //newRow[col] = (count === 0 ? 0 : (sum / count)).toFixed(6);
                  newRow[col] = (sum / tableNames.length).toFixed(6);
                }
      
                result.push(newRow);
              }
      
              // 테이블 저장
              const allKeys = Object.keys(result[0]);
              const dropSQL = `DROP TABLE IF EXISTS sample1_final_score_rescaled;`;
              const createSQL = `CREATE TABLE sample1_final_score_rescaled (${allKeys.map(k => `"${k}" TEXT`).join(', ')});`;
              const insertSQL = `INSERT INTO sample1_final_score_rescaled (${allKeys.map(k => `"${k}"`).join(', ')}) VALUES (${allKeys.map(() => '?').join(', ')});`;
      
              // db.run(dropSQL);
              // db.run(createSQL);
              // const stmt = db.prepare(insertSQL);
              // result.forEach(r => stmt.run(allKeys.map(k => r[k])));
              // stmt.finalize();
      
              // db.close(err => {
              //   if (err) reject(err);
              //   else resolve('sample1_final_score 저장 완료');
              // });
              db.run(dropSQL, () => {
                db.run(createSQL, () => {
                  const stmt = db.prepare(insertSQL);
                  for (const r of result) {
                    stmt.run(allKeys.map(k => r[k]));
                  }
                  stmt.finalize(() => {
                    db.close(err => {
                      if (err) reject(err);
                      else resolve(`sample1_final_score_rescaled 저장 완료 (${tableNames.length}개 사용)`);
                    });
                  });
                });
              });
            });
          });
        });
    });

};
