'use strict';
/**
 * KRYOFALCON migration runner.
 * Applies database/migrations/*.sql in filename order inside one session,
 * recording each applied file in schema_migrations. Never drops or overwrites
 * an existing database — it only creates missing objects (IF NOT EXISTS).
 *
 * Usage:
 *   node database/migrate.js                 # migrate the .env database
 *   node database/migrate.js --db=kryofalcon_test_db
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('../src/config');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

function targetDb() {
  const arg = process.argv.find((a) => a.startsWith('--db='));
  if (arg) return arg.split('=')[1];
  return process.env.DB_NAME || 'kryofalcon_db';
}

async function main() {
  const dbName = targetDb();
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'kryofalcon_user',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    charset: 'utf8mb4',
    multipleStatements: false,
    timezone: 'Z',
  });

  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(190) NOT NULL,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_migration_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  `);

  const [appliedRows] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => r.name));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const statements = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      try {
        await conn.query(stmt);
      } catch (err) {
        console.error(`Migration ${file} failed: ${err.message}`);
        console.error(`Statement: ${stmt.slice(0, 200)}...`);
        process.exitCode = 1;
        await conn.end();
        return;
      }
    }
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    ran += 1;
    console.log(`applied  ${file}`);
  }

  const [tables] = await conn.query(
    "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = ?", [dbName]
  );
  console.log(`\nDatabase "${dbName}": ${ran} new migration(s) applied, ${tables[0].c} tables present.`);
  await conn.end();
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
