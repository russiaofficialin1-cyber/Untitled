'use strict';
/**
 * express-session store backed by the user_sessions table.
 * Stores sessions in MySQL so they survive restarts (no MemoryStore leak).
 */
const session = require('express-session');
const db = require('../db');

class MysqlStore extends session.Store {
  constructor(options = {}) {
    super();
    this.ttlMs = options.ttlMs || 1000 * 60 * 60 * 24 * 7;
    this.table = 'user_sessions';
  }

  _sid(sid) { return String(sid).slice(0, 128); }

  get(sid, cb) {
    db.one(
      `SELECT sess_data, expires_at FROM ${this.table} WHERE session_id = ? AND expires_at > UTC_TIMESTAMP()`,
      [this._sid(sid)]
    ).then((row) => {
      if (!row) return cb(null, null);
      try { cb(null, JSON.parse(row.sess_data)); } catch (_) { cb(null, null); }
    }).catch((err) => cb(err));
  }

  set(sid, sess, cb) {
    const expires = new Date(Date.now() + (sess.cookie && sess.cookie.maxAge ? sess.cookie.maxAge : this.ttlMs));
    const expiresUtc = expires.toISOString().slice(0, 19).replace('T', ' ');
    db.query(
      `INSERT INTO ${this.table} (session_id, sess_data, scope, user_id, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE sess_data = VALUES(sess_data), expires_at = VALUES(expires_at), updated_at = UTC_TIMESTAMP()`,
      [
        this._sid(sid),
        JSON.stringify(sess),
        (sess.admin && sess.admin.id) ? 'admin' : 'customer',
        (sess.admin && sess.admin.id) ? `A${sess.admin.id}` : (sess.userId ? `U${sess.userId}` : null),
        expiresUtc,
      ]
    ).then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }

  destroy(sid, cb) {
    db.query(`DELETE FROM ${this.table} WHERE session_id = ?`, [this._sid(sid)])
      .then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }

  touch(sid, sess, cb) {
    const expires = new Date(Date.now() + this.ttlMs).toISOString().slice(0, 19).replace('T', ' ');
    db.query(`UPDATE ${this.table} SET expires_at = ?, updated_at = UTC_TIMESTAMP() WHERE session_id = ?`, [expires, this._sid(sid)])
      .then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }

  /** Housekeeping: remove expired sessions. */
  async clean() {
    await db.query(`DELETE FROM ${this.table} WHERE expires_at <= UTC_TIMESTAMP()`);
  }
}

module.exports = MysqlStore;
