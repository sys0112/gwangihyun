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

};
