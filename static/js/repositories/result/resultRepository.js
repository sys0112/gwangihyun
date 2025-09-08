
// /static/js/repositories/result/resultRepository.js
// result_* 조회 IPC (alt 목록, pivot raw, 메타/가중치)
const { logQuery, logError } = require('../utils/logger');

module.exports = (db, ipcMain) => {
  // 대안 목록: 기간/수요처 필터에서 공통 alt_idx 세트
  ipcMain.handle('result:getAltList', (event, { sup_cd, fromYear, toYear } = {}) => {
    const PERIOD_RE = /^\d{4}$/;
    if (!['SUP001','SUP002','SUP003'].includes(String(sup_cd||''))) {
      return Promise.reject(new Error('sup_cd가 올바르지 않습니다.'));
    }
    if (!PERIOD_RE.test(String(fromYear||'')) || !PERIOD_RE.test(String(toYear||''))) {
      return Promise.reject(new Error('기간(연도)을 확인하세요.'));
    }
    const a = String(fromYear), b = String(toYear);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;

    const sql = `
      SELECT rd.alt_idx, MIN(ra.alt_label) AS alt_label
        FROM result_detail rd
        JOIN result_run rr ON rr.run_id = rd.run_id
        LEFT JOIN result_alt ra ON ra.run_id = rd.run_id AND ra.alt_idx = rd.alt_idx
       WHERE rr.sup_cd = ?
         AND rr.period BETWEEN ? AND ?
       GROUP BY rd.alt_idx
       ORDER BY rd.alt_idx
    `;
    const params = [ sup_cd, lo, hi ];
    logQuery(sql, params);
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) { logError('result:getAltList', err); return reject(err); }
        resolve(rows || []);
      });
    });
  });

  // 메타: 가장 최근 실행 1건 기준 (기간/수요처)
  ipcMain.handle('result:getRunMeta', (event, { sup_cd, fromYear, toYear } = {}) => {
    const PERIOD_RE = /^\d{4}$/;
    if (!['SUP001','SUP002','SUP003'].includes(String(sup_cd||''))) {
      return Promise.reject(new Error('sup_cd가 올바르지 않습니다.'));
    }
    if (!PERIOD_RE.test(String(fromYear||'')) || !PERIOD_RE.test(String(toYear||''))) {
      return Promise.reject(new Error('기간(연도)을 확인하세요.'));
    }
    const a = String(fromYear), b = String(toYear);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;

    const sql = `
      SELECT rr.transform, rr.weight_scheme, rr.wt_method
        FROM result_run rr
       WHERE rr.sup_cd = ?
         AND rr.period BETWEEN ? AND ?
       ORDER BY rr.arg_dt DESC
       LIMIT 1
    `;
    const params = [ sup_cd, lo, hi ];
    logQuery(sql, params);
    return new Promise((resolve, reject) => {
      db.get(sql, params, (err, row) => {
        if (err) { logError('result:getRunMeta', err); return reject(err); }
        resolve(row || null);
      });
    });
  });

  // 가중치 목록: 가장 최근 실행 1건 기준
  ipcMain.handle('result:getRunWeights', (event, { sup_cd, fromYear, toYear } = {}) => {
    const PERIOD_RE = /^\d{4}$/;
    if (!['SUP001','SUP002','SUP003'].includes(String(sup_cd||''))) {
      return Promise.reject(new Error('sup_cd가 올바르지 않습니다.'));
    }
    if (!PERIOD_RE.test(String(fromYear||'')) || !PERIOD_RE.test(String(toYear||''))) {
      return Promise.reject(new Error('기간(연도)을 확인하세요.'));
    }
    const a = String(fromYear), b = String(toYear);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;

    const sql = `
      WITH last_run AS (
        SELECT rr.run_id
          FROM result_run rr
         WHERE rr.sup_cd = ?
           AND rr.period BETWEEN ? AND ?
         ORDER BY rr.arg_dt DESC
         LIMIT 1
      )
      SELECT w.arg_id, a.arg_nm, w.weight
        FROM result_weight w
        JOIN last_run lr ON lr.run_id = w.run_id
        JOIN analysis_arg a ON a.arg_id = w.arg_id
       ORDER BY a.arg_nm
    `;
    const params = [ sup_cd, lo, hi ];
    logQuery(sql, params);
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) { logError('result:getRunWeights', err); return reject(err); }
        resolve(rows || []);
      });
    });
  });

  // 피벗용 raw: period × sgg_cd (alt 고정)
  // valueType: 'norm' | 'wt' | 'pct' -> 컬럼 매핑
  ipcMain.handle('result:getPivotRows', (event, { sup_cd, fromYear, toYear, alt_idx, valueType='norm' } = {}) => {
    const PERIOD_RE = /^\d{4}$/;
    if (!['SUP001','SUP002','SUP003'].includes(String(sup_cd||''))) {
      return Promise.reject(new Error('sup_cd가 올바르지 않습니다.'));
    }
    if (!PERIOD_RE.test(String(fromYear||'')) || !PERIOD_RE.test(String(toYear||''))) {
      return Promise.reject(new Error('기간(연도)을 확인하세요.'));
    }
    if (!Number.isFinite(Number(alt_idx))) {
      return Promise.reject(new Error('alt_idx가 올바르지 않습니다.'));
    }
    const a = String(fromYear), b = String(toYear);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;

    // 안전한 컬럼 매핑
    let col = 'norm_val';
    if (String(valueType)==='wt') col = 'wt_val';
    else if (String(valueType)==='pct') col = 'pct_val';

    const sql = `
      SELECT rr.period, rr.sgg_cd, rd.${'${col}'} AS val
        FROM result_detail rd
        JOIN result_run rr ON rr.run_id = rd.run_id
       WHERE rr.sup_cd = ?
         AND rr.period BETWEEN ? AND ?
         AND rd.alt_idx = ?
       ORDER BY rr.period, rr.sgg_cd
    `.replace('${col}', col); // 간단치환
    const params = [ sup_cd, lo, hi, Number(alt_idx) ];
    logQuery(sql, params);
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) { logError('result:getPivotRows', err); return reject(err); }
        resolve(rows || []);
      });
    });
  });
};
