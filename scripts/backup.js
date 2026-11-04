#!/usr/bin/env node
'use strict';
/**
 * KRYOFALCON backup & restore CLI.
 *
 *   node scripts/backup.js                         Dump the configured database into backups/
 *   node scripts/backup.js --db kryofalcon_test_db Dump a specific database
 *   node scripts/backup.js --app                   Archive application source (no secrets/deps)
 *   node scripts/backup.js --list                  Show backup files + recent backup_logs rows
 *   node scripts/backup.js --restore <file> --into <database> [--yes]
 *
 * Safety rules:
 *   - Restore NEVER runs without an explicit --into target database.
 *   - Restore asks for confirmation on a TTY, otherwise requires --yes.
 *   - Retention pruning only ever deletes files this script created.
 *   - Only the database named on the command line is ever touched.
 *   - Client passwords travel via the MYSQL_PWD environment variable, never argv.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../src/config');
const db = require('../src/db');

const ROOT = config.root;
const BACKUP_DIR = path.resolve(ROOT, config.backup.dir);
const DUMP_RE = /^[\w.-]+-\d{4}-\d{2}-\d{2}T[\w-]+\.sql$/;
const APP_RE = /^app-\d{4}-\d{2}-\d{2}T[\w-]+\.tar\.gz$/;

/* ------------------------------- helpers ------------------------------- */

function findTool(name) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const local = path.join(ROOT, 'tools', 'mysql', 'bin', name + ext);
  if (fs.existsSync(local)) return local;
  return name; // fall back to PATH (production hosts install mysql-client)
}

function clientEnv() {
  return { ...process.env, MYSQL_PWD: config.db.password };
}

function connArgs() {
  return ['-h', config.db.host, '-P', String(config.db.port), '-u', config.db.user];
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: clientEnv(), ...opts });
  if (r.error) throw new Error(`Cannot run ${cmd}: ${r.error.message}`);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').trim().slice(0, 800);
    throw new Error(`${path.basename(cmd)} failed (exit ${r.status}): ${detail || 'no output'}`);
  }
  return r;
}

function say(msg, json) {
  if (json) process.stderr.write(msg + '\n');
  else console.log(msg);
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function tableCount(dbName) {
  const r = run(findTool('mysql'), [
    '--no-defaults', ...connArgs(), '-N', '-B', '-e',
    `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${dbName}' AND table_type = 'BASE TABLE'`,
  ]);
  return parseInt(String(r.stdout).trim(), 10) || 0;
}

function checkDatabase() {
  run(findTool('mysql'), ['--no-defaults', ...connArgs(), '-e', 'SELECT 1']);
}

async function logBackup({ kind, file, size, status, checksum, note }) {
  try {
    await db.query(
      `INSERT INTO backup_logs (kind, file_name, size_bytes, status, checksum, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [kind, path.basename(file || ''), size || 0, status, checksum || null, note ? String(note).slice(0, 400) : null]
    );
  } catch (err) {
    process.stderr.write(`warning: could not write backup_logs row: ${err.message}\n`);
  }
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/* ------------------------------- actions ------------------------------- */

function dumpDatabase(dbName, json) {
  checkDatabase();
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `${dbName}-${stamp()}.sql`);
  say(`Dumping ${dbName} → ${path.relative(ROOT, file)} ...`, json);
  run(findTool('mysqldump'), [
    '--no-defaults', ...connArgs(),
    '--single-transaction', '--no-tablespaces', '--routines', '--triggers',
    '--add-drop-table', '--result-file', file, dbName,
  ]);
  const stat = fs.statSync(file);
  const head = fs.readFileSync(file, 'utf8').slice(0, 200000);
  if (stat.size < 500 || !head.includes('CREATE TABLE')) {
    throw new Error(`Dump verification failed: ${file} does not look like a valid SQL dump.`);
  }
  const checksum = sha256File(file);
  const tables = tableCount(dbName);
  say(`OK — ${tables} tables, ${stat.size} bytes, sha256 ${checksum.slice(0, 16)}…`, json);
  return {
    action: 'backup', database: dbName, file: path.relative(ROOT, file),
    sizeBytes: stat.size, checksum, tables,
  };
}

function archiveApp(json) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `app-${stamp()}.tar.gz`);
  say(`Archiving application source → ${path.relative(ROOT, file)} ...`, json);
  run('tar', [
    '-czf', file,
    '--exclude=node_modules', '--exclude=tools', '--exclude=data',
    '--exclude=logs', '--exclude=backups', '--exclude=.git',
    '--exclude=.env', '--exclude=mysql.sock', '--exclude=' + path.basename(config.upload.dir),
    '-C', ROOT, '.',
  ]);
  const stat = fs.statSync(file);
  if (stat.size < 1000) throw new Error('App archive verification failed: archive is suspiciously small.');
  const checksum = sha256File(file);
  // Secrets must never end up inside an archive.
  const listing = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' });
  if (listing.status === 0 && /(^|\/)\.env$/.test(String(listing.stdout))) {
    throw new Error('App archive verification failed: .env must not be included.');
  }
  say(`OK — ${stat.size} bytes, sha256 ${checksum.slice(0, 16)}…`, json);
  return { action: 'app', file: path.relative(ROOT, file), sizeBytes: stat.size, checksum };
}

function confirm(question) {
  if (process.stdin.isTTY) {
    process.stderr.write(`${question} [y/N] `);
    const buf = Buffer.alloc(1);
    try { fs.readSync(0, buf, 0, 1, null); } catch (_) { /* EOF */ }
    process.stderr.write('\n');
    return String(buf).trim().toLowerCase() === 'y';
  }
  return false;
}

function restore(file, into, yes, json) {
  const abs = path.resolve(ROOT, file);
  if (!fs.existsSync(abs)) throw new Error(`Backup file not found: ${file}`);
  if (!/^[\w]+$/.test(into)) throw new Error('--into must be a plain database name (letters, digits, underscore).');
  if (!yes && !confirm(`Restore will OVERWRITE every table in "${into}". Continue?`)) {
    throw new Error('Restore cancelled — pass --yes to confirm non-interactively.');
  }
  checkDatabase();
  const sql = fs.readFileSync(abs);
  say(`Restoring ${path.relative(ROOT, abs)} → ${into} ...`, json);
  run(findTool('mysql'), ['--no-defaults', ...connArgs(), into], { input: sql });
  const tables = tableCount(into);
  if (tables < 1) throw new Error('Restore verification failed: target database has no tables.');
  say(`OK — ${into} now has ${tables} tables.`, json);
  return { action: 'restore', file: path.relative(ROOT, abs), into, tables };
}

function pruneOld(json) {
  const days = config.backup.retentionDays;
  if (!Number.isFinite(days) || days <= 0) return { pruned: 0, policy: 'disabled' };
  const cutoff = Date.now() - days * 86400000;
  let pruned = 0;
  for (const name of fs.readdirSync(BACKUP_DIR)) {
    if (!DUMP_RE.test(name) && !APP_RE.test(name)) continue; // only our own files
    const full = path.join(BACKUP_DIR, name);
    try {
      if (fs.statSync(full).mtimeMs < cutoff) { fs.unlinkSync(full); pruned++; }
    } catch (_) { /* raced with another process */ }
  }
  if (pruned) say(`Retention: pruned ${pruned} backup file(s) older than ${days} days.`, json);
  return { pruned, policy: `${days}d` };
}

async function listBackups(json) {
  checkDatabase();
  const files = fs.existsSync(BACKUP_DIR)
    ? fs.readdirSync(BACKUP_DIR).filter((f) => DUMP_RE.test(f) || APP_RE.test(f)).sort().reverse()
    : [];
  const rows = await db.all(
    'SELECT kind, file_name, size_bytes, status, checksum, created_at FROM backup_logs ORDER BY id DESC LIMIT 15'
  );
  if (json) return { action: 'list', files, logs: rows };
  console.log('Backup files:');
  files.forEach((f) => console.log('  ' + f));
  console.log('\nRecent backup_logs:');
  rows.forEach((r) => console.log(`  ${r.created_at}  ${r.kind.padEnd(8)} ${r.status.padEnd(10)} ${r.file_name} (${r.size_bytes} B)`));
  return { action: 'list', files, logs: rows };
}

/* --------------------------------- CLI --------------------------------- */

function parseArgs(argv) {
  const opts = { db: null, restore: null, into: null, yes: false, app: false, list: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') opts.db = argv[++i];
    else if (a === '--restore') opts.restore = argv[++i];
    else if (a === '--into') opts.into = argv[++i];
    else if (a === '--app') opts.app = true;
    else if (a === '--list') opts.list = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--yes' || a === '-y') opts.yes = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else throw new Error(`Unknown argument: ${a} (run with --help)`);
  }
  return opts;
}

const HELP = `KRYOFALCON backup CLI
  node scripts/backup.js                        dump configured DB into ${config.backup.dir}/
  node scripts/backup.js --db <name>            dump a specific database
  node scripts/backup.js --app                  archive app source (excludes .env, node_modules, tools)
  node scripts/backup.js --list                 list backup files and recent backup_logs
  node scripts/backup.js --restore <file> --into <db> [--yes]
  flags: --json (machine-readable output)  retention: BACKUP_RETENTION_DAYS=${config.backup.retentionDays}`;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log(HELP); return; }

  const json = opts.json;
  let result;

  if (opts.restore) {
    result = restore(opts.restore, opts.into || '', opts.yes, json);
    await logBackup({ kind: 'restore', file: result.file, size: 0, status: 'completed', note: `restored into ${result.into} (${result.tables} tables)` });
  } else if (opts.list) {
    result = await listBackups(json);
  } else {
    const dbName = opts.db || config.db.name;
    result = dumpDatabase(dbName, json);
    await logBackup({ kind: 'database', file: result.file, size: result.sizeBytes, status: 'completed', checksum: result.checksum, note: `${result.tables} tables` });
    if (opts.app) {
      const app = archiveApp(json);
      await logBackup({ kind: 'app', file: app.file, size: app.sizeBytes, status: 'completed', checksum: app.checksum, note: 'application source archive' });
      result = { ...result, app };
    }
    result.prune = pruneOld(json);
  }

  if (json) console.log(JSON.stringify({ ok: true, ...result }));
}

main()
  .then(async () => { await db.getPool().end(); process.exit(0); })
  .catch(async (err) => {
    process.stderr.write(`backup error: ${err.message}\n`);
    try { await logBackup({ kind: 'error', file: '', size: 0, status: 'failed', note: err.message }); } catch (_) { /* ignore */ }
    try { await db.getPool().end(); } catch (_) { /* ignore */ }
    process.exit(1);
  });
