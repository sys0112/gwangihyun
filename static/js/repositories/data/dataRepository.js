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
};
