'use strict';
/**
 * Permanent customer UID and username helpers.
 *
 * UID format: U + exactly five digits + M   (example U48291M)
 * Generated on the server only; uniqueness is enforced by the database
 * unique key and re-tried on a collision.
 */
const db = require('../db');

const UID_RE = /^U\d{5}M$/;
const USERNAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,28}[a-zA-Z0-9]$/;

function randomUid() {
  return `U${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}M`;
}

/** Return a UID that does not exist yet (max 20 attempts). */
async function generateUniqueUid() {
  for (let i = 0; i < 20; i += 1) {
    const uid = randomUid();
    const row = await db.one('SELECT id FROM users WHERE uid = ? LIMIT 1', [uid]);
    if (!row) return uid;
  }
  throw new Error('Could not allocate a unique customer UID.');
}

function isValidUid(value) {
  return UID_RE.test(String(value || ''));
}

function isValidUsername(value) {
  return USERNAME_RE.test(String(value || ''));
}

async function isUsernameAvailable(username, exceptUserId = null) {
  const row = await db.one(
    'SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id <> ? LIMIT 1',
    [username, exceptUserId || 0]
  );
  return !row;
}

module.exports = {
  UID_RE,
  USERNAME_RE,
  randomUid,
  generateUniqueUid,
  isValidUid,
  isValidUsername,
  isUsernameAvailable,
};
