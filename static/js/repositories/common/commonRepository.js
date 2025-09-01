const { logQuery } = require('../utils/logger');

module.exports = (db, ipcMain) => {
    // 시군구 셀렉트박스 조회
    ipcMain.handle('common:getSggList', () => {
        const query = `
          SELECT bjcd, name
            FROM sgg
           ORDER BY name
        `;
        logQuery(query);
        return new Promise((resolve, reject) => {
            db.all(query, (err, rows) => {
                if (err) {
                    logError('common:getSggList', err);
                    reject(err);
                } else {
                    resolve(rows);
                    console.error('common:getSggList', rows);
                }
            });
        });
    });
};