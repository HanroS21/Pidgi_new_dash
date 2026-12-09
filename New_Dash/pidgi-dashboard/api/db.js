const mysql = require('mysql2/promise');

/** One connection pool from DB_HOST, DB_USER, DB_PASSWORD, DB_NAME. */
function createPool() {
  return mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'pidgi_dashboard',
    dateStrings: true, // keep stat_date as stored (YYYY-MM-DD), no timezone shifts
  });
}

module.exports = { createPool };
