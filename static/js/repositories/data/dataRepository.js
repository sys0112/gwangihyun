// /static/js/repositories/data/dataRepository.js
// analysis_arg / analysis_value IPC + 스키마 ensure
const { logQuery, logError } = require('../utils/logger');

function ensureSchema(db) {
  const ddls = [
    `PRAGMA foreign_keys = ON`,
    `CREATE TABLE IF NOT EXISTS analysis_arg (
       arg_id      INTEGER PRIMARY KEY AUTOINCREMENT,
       arg_nm      TEXT NOT NULL UNIQUE,
       unit        TEXT,
       description TEXT
     )`,
    `CREATE TABLE IF NOT EXISTS analysis_value (
       id      INTEGER PRIMARY KEY AUTOINCREMENT,
       period  TEXT NOT NULL
               CHECK (length(period)=4 AND period GLOB '[0-9][0-9][0-9][0-9]'),
       sup_cd  TEXT NOT NULL CHECK (sup_cd IN ('SUP001','SUP002','SUP003')),
       arg_id  INTEGER NOT NULL REFERENCES analysis_arg(arg_id),
       sgg_cd  TEXT NOT NULL REFERENCES sgg(bjcd),
       val     REAL NOT NULL
     )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS ux_analysis_value
       ON analysis_value(period, sup_cd, arg_id, sgg_cd)`,
    `CREATE INDEX IF NOT EXISTS ix_analysis_value_sgg
       ON analysis_value(sgg_cd, period, sup_cd)`,
    `CREATE INDEX IF NOT EXISTS ix_analysis_value_arg
       ON analysis_value(arg_id, period, sup_cd)`
  ];
  db.serialize(() => {
    ddls.forEach(sql => {
      logQuery(sql);
      db.run(sql, [], err => { if (err) logError('schema', err); });
    });
  });
}

module.exports = (db, ipcMain) => {
//   ensureSchema(db);

  // 목록
  ipcMain.handle('data:getArgs', (event, { search = '', limit = 100, offset = 0 } = {}) => {
    const params = [];
    let where = '';
    if (search && String(search).trim()) {
      where = 'WHERE arg_nm LIKE ?';
      params.push(`%${search.trim()}%`);
    }
    const query = `
      SELECT arg_id, arg_nm, unit, description
        FROM analysis_arg
        ${where}
       ORDER BY arg_id
       LIMIT ? OFFSET ?
    `;
    params.push(Number(limit) || 100, Number(offset) || 0);
    logQuery(query, params);
    return new Promise((resolve, reject) => {
      db.all(query, params, (err, rows) => {
        if (err) { logError('data:getArgs', err); return reject(err); }
        resolve(rows || []);
      });
    });
  });

  // 개수
  ipcMain.handle('data:getArgsCount', (event, { search = '' } = {}) => {
    const params = [];
    let where = '';
    if (search && String(search).trim()) {
      where = 'WHERE arg_nm LIKE ?';
      params.push(`%${search.trim()}%`);
    }
    const query = `SELECT COUNT(1) AS cnt FROM analysis_arg ${where}`;
    logQuery(query, params);
    return new Promise((resolve, reject) => {
      db.get(query, params, (err, row) => {
        if (err) { logError('data:getArgsCount', err); return reject(err); }
        resolve(row?.cnt ?? 0);
      });
    });
  });

  // 추가
  ipcMain.handle('data:addArg', (event, { arg_nm, unit = null, description = null } = {}) => {
    if (!arg_nm || !String(arg_nm).trim()) {
      return Promise.reject(new Error('arg_nm is required'));
    }
    const params = [arg_nm.trim(), unit || null, description || null];
    const query = `INSERT INTO analysis_arg(arg_nm, unit, description) VALUES (?, ?, ?)`;
    logQuery(query, params);
    return new Promise((resolve, reject) => {
      db.run(query, params, function (err) {
        if (err) {
          logError('data:addArg', err);
          const msg = String(err.message || err || '');
          if (msg.includes('UNIQUE')) return reject(new Error(`중복된 인자명입니다: ${arg_nm}`));
          return reject(err);
        }
        resolve({ arg_id: this.lastID, arg_nm, unit, description });
      });
    });
  });

  // 수정
  ipcMain.handle('data:updateArg', (event, { arg_id, arg_nm, unit = null, description = null } = {}) => {
    if (!arg_id) return Promise.reject(new Error('arg_id is required'));
    if (!arg_nm || !String(arg_nm).trim()) {
      return Promise.reject(new Error('arg_nm is required'));
    }
    const params = [arg_nm.trim(), unit || null, description || null, arg_id];
    const query = `
      UPDATE analysis_arg
         SET arg_nm = ?, unit = ?, description = ?
       WHERE arg_id = ?
    `;
    logQuery(query, params);
    return new Promise((resolve, reject) => {
      db.run(query, params, function (err) {
        if (err) {
          logError('data:updateArg', err);
          const msg = String(err.message || err || '');
          if (msg.includes('UNIQUE')) return reject(new Error(`중복된 인자명입니다: ${arg_nm}`));
          return reject(err);
        }
        resolve({ updated: this.changes > 0 });
      });
    });
  });

  // 삭제 (값에서 사용 중이면 차단)
  ipcMain.handle('data:deleteArgs', (event, { ids = [] } = {}) => {
    const arr = (Array.isArray(ids) ? ids : [])
      .map(n => Number(n)).filter(n => Number.isFinite(n));
    if (!arr.length) return Promise.resolve({ deleted: 0 });

    return new Promise((resolve, reject) => {
      db.serialize(() => {
        const placeholders = arr.map(() => '?').join(',');
        const checkQuery = `
          SELECT arg_id, COUNT(1) AS used
            FROM analysis_value
           WHERE arg_id IN (${placeholders})
           GROUP BY arg_id
        `;
        logQuery(checkQuery, arr);
        db.all(checkQuery, arr, (err, rows) => {
          if (err) { logError('data:deleteArgs.check', err); return reject(err); }
          const blocked = (rows || []).filter(r => r.used > 0).map(r => r.arg_id);
          if (blocked.length) {
            return reject(new Error(`다음 인자는 값(analysis_value)에 사용 중이라 삭제할 수 없습니다: ${blocked.join(', ')}`));
          }
          const delQuery = `DELETE FROM analysis_arg WHERE arg_id IN (${placeholders})`;
          logQuery(delQuery, arr);
          db.run('BEGIN', beginErr => {
            if (beginErr) { logError('data:deleteArgs.begin', beginErr); return reject(beginErr); }
            db.run(delQuery, arr, function (delErr) {
              if (delErr) {
                logError('data:deleteArgs.delete', delErr);
                db.run('ROLLBACK', () => reject(delErr));
              } else {
                db.run('COMMIT', commitErr => {
                  if (commitErr) { logError('data:deleteArgs.commit', commitErr); return reject(commitErr); }
                  resolve({ deleted: this.changes || 0 });
                });
              }
            });
          });
        });
      });
    });
  });

  ipcMain.handle('data:saveValuesBulk', (event, { arg_id, sup_cd, items = [] } = {}) => {
    // 유효성
    if (!Number.isFinite(Number(arg_id))) {
      return Promise.reject(new Error('arg_id가 올바르지 않습니다.'));
    }
    if (!['SUP001','SUP002','SUP003'].includes(String(sup_cd))) {
      return Promise.reject(new Error('sup_cd가 올바르지 않습니다.'));
    }
    const PERIOD_RE = /^\d{4}$/;

    // 정제: 숫자 값만, period 4자리만
    const rows = (Array.isArray(items) ? items : [])
      .map(it => ({
        period: String(it.period || ''),
        sgg_cd: String(it.sgg_cd || ''),
        val: Number(it.val),
      }))
      .filter(it => PERIOD_RE.test(it.period) && it.sgg_cd && Number.isFinite(it.val));

    if (!rows.length) {
      return Promise.resolve({ inserted: 0, updated: 0, total: 0 });
    }

    const sql = `
      INSERT INTO analysis_value (period, sup_cd, arg_id, sgg_cd, val)
      VALUES (?,?,?,?,?)
      ON CONFLICT(period, sup_cd, arg_id, sgg_cd)
      DO UPDATE SET val = excluded.val
    `;

    logQuery(`BEGIN; -- saveValuesBulk (${rows.length})`);
    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN', beginErr => {
          if (beginErr) { logError('data:saveValuesBulk.begin', beginErr); return reject(beginErr); }

          let inserted = 0, updated = 0;

          // 순차 실행
          let p = Promise.resolve();
          rows.forEach(r => {
            const params = [r.period, sup_cd, Number(arg_id), r.sgg_cd, r.val];
            p = p.then(() => new Promise((res, rej) => {
              logQuery(sql, params);
              db.run(sql, params, function(err) {
                if (err) return rej(err);
                // node-sqlite3: insert면 lastID 설정, upsert-update면 lastID 없음
                if (this.lastID) inserted++;
                else updated++;
                res();
              });
            }));
          });

          p.then(() => {
            db.run('COMMIT', commitErr => {
              if (commitErr) { logError('data:saveValuesBulk.commit', commitErr); return reject(commitErr); }
              resolve({ inserted, updated, total: rows.length });
            });
          }).catch(e => {
            logError('data:saveValuesBulk.run', e);
            db.run('ROLLBACK', () => reject(e));
          });
        });
      });
    });
  });

  /**
   * 분석값 조회
   * @param {number} arg_id     인자 ID
   * @param {string} sup_cd     'SUP001'|'SUP002'|'SUP003'
   * @param {string} fromYear   'YYYY'
   * @param {string} toYear     'YYYY'
   * @param {string[]} sgg_list 선택 SGG bjcd 배열 (없으면 전체)
   * @returns [{ period:'YYYY', sgg_cd:'##########', val:number }]
   */
  ipcMain.handle('data:getValues', (event, {
    arg_id, sup_cd, fromYear, toYear, sgg_list = []
  } = {}) => {
    const PERIOD_RE = /^\d{4}$/;
    const okArg  = Number.isFinite(Number(arg_id));
    const okFrom = PERIOD_RE.test(String(fromYear||''));
    const okTo   = PERIOD_RE.test(String(toYear||''));
    if (!okArg)  return Promise.reject(new Error('arg_id가 올바르지 않습니다.'));
    if (!okFrom || !okTo) return Promise.reject(new Error('기간(YYYY)을 확인하세요.'));

    const a = String(fromYear), b = String(toYear);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;

    const params = [ Number(arg_id), lo, hi ];
    let where = `WHERE arg_id = ? AND period BETWEEN ? AND ?`;
    if (sup_cd && ['SUP001','SUP002','SUP003'].includes(String(sup_cd))) {
      where += ` AND sup_cd = ?`;
      params.push(String(sup_cd));
    }

    if (Array.isArray(sgg_list) && sgg_list.length) {
      const ph = sgg_list.map(()=>'?').join(',');
      where += ` AND sgg_cd IN (${ph})`;
      params.push(...sgg_list.map(String));
    }
    const sql = `
      SELECT period, sgg_cd, sup_cd, val
        FROM analysis_value
        ${where}
       ORDER BY period, sgg_cd, sup_cd
    `;
    logQuery(sql, params);
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) { logError('data:getValues', err); return reject(err); }
        resolve(rows || []);
      });
    });
  });
};
