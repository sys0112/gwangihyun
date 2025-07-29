// repositories/basinDetailRepository.js
const { logQuery } = require('../utils/logger');

module.exports = (db, ipcMain) => {
    ipcMain.handle('analysis:getRawData', () => {
        const query = 'SELECT * FROM raw_data';
        logQuery(query);
        return new Promise((resolve, reject) => {
            db.all(query, (err, rows) => {
                if (err) {
                    logError('analysis:getRawData', err);
                    reject(err);
                } else {
                    resolve(rows);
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

};
