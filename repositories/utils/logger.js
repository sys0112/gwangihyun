// logger.js
const fs = require('fs');
const path = require('path');
const logDir = path.join(__dirname, '..', 'logs');

if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}

const logFile = path.join(logDir, 'queries.log');
const errorFile = path.join(logDir, 'errors.log');

function logQuery(query, params = []) {
    const line = `[${new Date().toISOString()}] QUERY: ${query} | PARAMS: ${JSON.stringify(params)}\n`;
    fs.appendFileSync(logFile, line);
}

function logError(context, error) {
    const line = `[${new Date().toISOString()}] ERROR in ${context}: ${error.stack || error.message || error}\n`;
    fs.appendFileSync(errorFile, line);
}

module.exports = { logQuery, logError };
