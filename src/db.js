'use strict';
/**
 * MySQL 8.x connection pool for KRYOFALCON.
 * All queries in the application MUST use parameterised placeholders.
 */
const mysql = require('mysql2/promise');
const config = require('./config');
const logger = require('./logger');

let pool = null;

function getPool(dbName) {
  // DB_NAME may be overridden at runtime (e.g. --db=kryofalcon_test_db)
  const name = dbName || process.env.DB_NAME || config.db.name;
  if (!pool || pool.__dbName !== name) {
    if (pool) pool.end().catch(() => {});
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: name,
      waitForConnections: true,
      connectionLimit: config.db.connectionLimit,
      queueLimit: 0,
      timezone: 'Z', // application writes UTC
      charset: 'utf8mb4',
      decimalNumbers: true,
      namedPlaceholders: false,
      enableKeepAlive: true,
    });
    pool.__dbName = name;
  }
  return pool;
}

/** Run a single parameterised query. */
async function query(sql, params = []) {
  try {
    if (Array.isArray(params)) params = params.map((p) => (p === undefined ? null : p));
    const [rows] = await getPool().execute(sql, params);
    // mysql2 returns an array for SELECT but a ResultSetHeader object for
    // INSERT/UPDATE/DELETE. Wrap DML results so callers can uniformly use
    // `const [r] = await db.query('INSERT ...')` and read r.insertId/affectedRows.
    return Array.isArray(rows) ? rows : [rows];
  } catch (err) {
    logger.error('db_query_failed', { sql: sql.slice(0, 300), err: err.message });
    throw err;
  }
}

/** Run one query and return the first row (or null). */
async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length ? rows[0] : null;
}

/** Run a query and return all rows. */
async function all(sql, params = []) {
  return query(sql, params);
}

/** Execute inside a transaction; commits on success, rolls back on error. */
async function tx(fn) {
  const p = getPool();
  const conn = await p.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn({
      query: async (sql, params = []) => {
        if (Array.isArray(params)) params = params.map((p) => (p === undefined ? null : p));
        const [rows] = await conn.execute(sql, params);
        return Array.isArray(rows) ? rows : [rows];
      },
      one: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows.length ? rows[0] : null;
      },
    });
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    conn.release();
  }
}

/** UTC timestamp string accepted by MySQL DATETIME columns. */
function utcNow() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

module.exports = { getPool, query, one, all, tx, utcNow, mysql };
