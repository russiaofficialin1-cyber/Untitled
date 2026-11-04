'use strict';
/**
 * Set (or reset) a KRYOFALCON admin password.
 *
 * Usage:
 *   node scripts/set-admin-password.js <email> [password]
 *
 * - If the password argument is omitted, a strong random one is generated and printed once.
 * - Only touches the `admins` table of the configured KRYOFALCON database
 *   (DB_NAME from .env / environment). Never touches any other database.
 * - Clears must_change_password so the admin can sign in immediately.
 */
require('dotenv').config();
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const db = require(path.join(__dirname, '..', 'src', 'db'));

async function main() {
  const email = (process.argv[2] || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: node scripts/set-admin-password.js <email> [password]');
    process.exit(1);
  }
  const password = process.argv[3] || crypto.randomBytes(12).toString('base64url');
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    console.error('Password must be at least 10 characters and contain letters and numbers.');
    process.exit(1);
  }

  const admin = await db.one('SELECT id, full_name FROM admins WHERE email = ? AND deleted_at IS NULL', [email]);
  if (!admin) {
    console.error(`No admin account found for ${email} in ${process.env.DB_NAME || 'kryofalcon_db'}.`);
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 12);
  await db.query('UPDATE admins SET password_hash = ?, must_change_password = 0 WHERE id = ?', [hash, admin.id]);
  console.log(`Password updated for ${email} (${admin.full_name}).`);
  console.log('Password (shown once, store it in your password manager):');
  console.log(`  ${password}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
