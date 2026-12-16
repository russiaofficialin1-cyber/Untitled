'use strict';
/**
 * Backup & restore: the CLI must produce a verified SQL dump, restore it into a
 * separate scratch database without touching anything else, refuse unsafe
 * restores, log both operations, and keep secrets out of app archives.
 *
 * The restore half needs a scratch database the app user can write to. On a
 * standard MySQL install the test provisions it with root; if root is not
 * reachable without a password (managed hosting), the restore test reports
 * itself as skipped instead of pretending to pass.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const db = h.db;

const ROOT = path.resolve(__dirname, '..');
const SCRATCH_DB = 'kryofalcon_restore_check';
const LOCAL_SOCKET = '/tmp/kfy9.sock';
const DUMP_RE = /^kryofalcon_test_db-\d{4}-\d{2}-\d{2}T[\w-]+\.sql$/;
const APP_RE = /^app-\d{4}-\d{2}-\d{2}T[\w-]+\.tar\.gz$/;

const MYSQL = fs.existsSync(path.join(ROOT, 'tools', 'mysql', 'bin', 'mysql'))
  ? path.join(ROOT, 'tools', 'mysql', 'bin', 'mysql')
  : 'mysql';
const SOCKET = path.join(ROOT, 'tools', 'mysql.sock');
// A freshly extracted workspace has no mysql.sock at that path. If the
// bundled server is running, use its socket for root operations.
const ROOT_SOCKET = fs.existsSync(SOCKET) ? SOCKET : LOCAL_SOCKET;
const LIB = path.join(ROOT, 'tools', 'lib');
const BIN = path.join(ROOT, 'tools', 'mysql', 'bin');
const MYSQL_LIB_ENV = { ...process.env, LD_LIBRARY_PATH: LIB };

/** Admin SQL through the local MySQL root account (socket, no password). */
function rootSql(sql) {
  const args = ['--no-defaults', '-u', 'root', `--socket=${ROOT_SOCKET}`, '-e', sql];
  const client = fs.existsSync(path.join(BIN, 'mysql')) ? path.join(BIN, 'mysql') : 'mysql';
  const env = client !== 'mysql' ? MYSQL_LIB_ENV : { ...process.env };
  return spawnSync(client, args, { encoding: 'utf8', env });
}

function provisionScratch() {
  const r = rootSql(
    `DROP DATABASE IF EXISTS ${SCRATCH_DB};
     CREATE DATABASE ${SCRATCH_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
     GRANT ALL PRIVILEGES ON \`${SCRATCH_DB}\`.* TO 'kryofalcon_user'@'127.0.0.1';`
  );
  return r.status === 0 ? null : (r.stderr || r.stdout || '').trim();
}

function dropScratch() {
  rootSql(`DROP DATABASE IF EXISTS ${SCRATCH_DB}`);
}

/** Run scripts/backup.js as a child process with --json and parse its result. */
function backup(args, expectFailure = false) {
  const env = { ...process.env, DB_NAME: 'kryofalcon_test_db', NODE_ENV: 'test', LD_LIBRARY_PATH: LIB };
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backup.js'), ...args, '--json'], {
    cwd: ROOT, encoding: 'utf8', env, timeout: 120000,
  });
  if (r.error) throw r.error;
  if (expectFailure) {
    assert.notEqual(r.status, 0, `expected failure, got exit 0 (stdout: ${r.stdout})`);
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  }
  assert.equal(r.status, 0, `backup.js ${args.join(' ')} failed:\n${r.stderr}`);
  return JSON.parse(r.stdout);
}

/** The dump produced (or reused) by the first test. */
let dumpFile = '';
const createdFiles = [];

test('backup produces a verified SQL dump of the test database', async () => {
  const res = backup(['--db', 'kryofalcon_test_db']);
  createdFiles.push(path.join(ROOT, res.file));

  const abs = path.join(ROOT, res.file);
  dumpFile = abs; // later tests reuse this dump
  assert.match(path.basename(abs), DUMP_RE, 'dump file name carries database and timestamp');
  assert.ok(fs.existsSync(abs), 'dump file exists');
  assert.ok(res.tables >= 90, `dump reports the full schema (got ${res.tables} tables)`);
  assert.equal(res.checksum, crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex'), 'checksum matches file');

  const sql = fs.readFileSync(abs, 'utf8');
  assert.ok(sql.includes('CREATE TABLE'), 'dump contains CREATE TABLE statements');
  assert.ok(sql.includes('DROP TABLE IF EXISTS'), 'dump is restorable (drops tables first)');
  // Statement-level checks only: ordinary row data may legitimately contain
  // words like "create user" inside a permission key or a CMS paragraph.
  assert.ok(!/^\s*(CREATE|DROP)\s+(DATABASE|SCHEMA)\b/im.test(sql), 'dump must never carry DATABASE-level statements');
  assert.ok(!/^\s*(GRANT|REVOKE|CREATE\s+USER|ALTER\s+USER)\b/im.test(sql), 'dump must not contain grants or users');

  const row = await db.one(
    "SELECT COUNT(*) AS c FROM backup_logs WHERE kind = 'database' AND status = 'completed' AND file_name = ?",
    [path.basename(abs)]
  );
  assert.equal(row.c, 1, 'backup_logs records the completed database backup');
  assert.ok(res.sizeBytes > 100000, `dump size is realistic (got ${res.sizeBytes} bytes)`);
});

test('restore rebuilds the full schema in a separate scratch database', async (t) => {
  const failure = provisionScratch();
  if (failure) {
    t.skip(`root MySQL access unavailable, cannot provision ${SCRATCH_DB}: ${failure.slice(0, 200)}`);
    return;
  }

  try {
    // A row created through the real app proves data (not just schema) round-trips.
    const marker = `QA-BACKUP-${h.UNIQUE}`;
    const c = h.newClient();
    const created = await c.post('/enquiry', {
      body: {
        type: 'general',
        subject: marker,
        message: 'Backup round-trip probe.',
        contact_name: 'QA Backup',
        contact_email: `qa-backup-${h.UNIQUE}@example.com`,
      },
      json: true,
    });
    assert.equal(created.status, 200, 'marker enquiry accepted');

    // Dump again so the marker is definitely inside the file under test.
    const fresh = backup(['--db', 'kryofalcon_test_db']);
    createdFiles.push(path.join(ROOT, fresh.file));

    const res = backup(['--restore', fresh.file, '--into', SCRATCH_DB, '--yes']);
    assert.equal(res.into, SCRATCH_DB);
    assert.ok(res.tables >= 90, `restore recreated the schema (got ${res.tables} tables)`);

    const markerRow = await db.one(
      `SELECT COUNT(*) AS c FROM ${SCRATCH_DB}.enquiries WHERE subject = ?`, [marker]
    );
    assert.ok(markerRow.c >= 1, 'restored database contains the app-created enquiry');

    const admin = await db.one(`SELECT email FROM ${SCRATCH_DB}.admins ORDER BY id LIMIT 1`);
    assert.equal(admin.email, h.TEST_ADMIN.email, 'restored admin account intact');

    const logged = await db.one(
      "SELECT COUNT(*) AS c FROM backup_logs WHERE kind = 'restore' AND status = 'completed' AND note LIKE ?",
      [`%${SCRATCH_DB}%`]
    );
    assert.ok(logged.c >= 1, 'restore is recorded in backup_logs');

    // The live test database must be untouched by the restore.
    const live = await db.one(
      "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = 'kryofalcon_test_db' AND table_type = 'BASE TABLE'"
    );
    assert.ok(live.c >= 90, 'source database remains intact');
  } finally {
    dropScratch();
  }
});

test('restore refuses to run without an explicit target database', () => {
  assert.ok(dumpFile, 'a dump exists from the earlier test');
  const out = backup(['--restore', dumpFile, '--yes'], true);
  assert.match(out.stderr, /--into/i, 'error explains that --into is required');
});

test('restore refuses to overwrite when confirmation is missing', () => {
  const out = backup(['--restore', dumpFile, '--into', SCRATCH_DB], true);
  assert.match(out.stderr, /cancelled|--yes/i, 'restore requires confirmation');
});

test('application archive includes source but excludes secrets and dependencies', () => {
  const res = backup(['--app']);
  const abs = path.join(ROOT, res.app.file);
  createdFiles.push(abs);
  assert.match(path.basename(abs), APP_RE, 'archive name carries timestamp');
  assert.ok(fs.existsSync(abs), 'archive exists');
  assert.ok(res.app.sizeBytes > 1000, 'archive is not empty');

  const listing = execFileSync('tar', ['-tzf', abs], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const entries = listing.split('\n').filter(Boolean);
  assert.ok(entries.some((e) => /(^\.\/)?package\.json$/.test(e)), 'package.json archived');
  assert.ok(entries.some((e) => /src\/app\.js$/.test(e)), 'application source archived');
  assert.ok(!entries.some((e) => /(^\.\/)?\.env$/.test(e)), '.env must never be archived');
  assert.ok(!entries.some((e) => e.includes('node_modules/')), 'node_modules excluded');
  assert.ok(!entries.some((e) => /(^\.\/)?backups\//.test(e)), 'previous backups excluded');
});

test('retention only ever deletes files the backup tool created', async () => {
  const dir = path.join(ROOT, 'backups');
  const foreign = path.join(dir, 'do-not-delete-me.txt');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(foreign, 'user file');

  const old = path.join(dir, `kryofalcon_test_db-2020-01-01T00-00-00-000Z.sql`);
  fs.writeFileSync(old, 'CREATE TABLE t (id INT);');
  const ancient = new Date(Date.now() - 400 * 86400000);
  fs.utimesSync(old, ancient, ancient);

  try {
    backup(['--db', 'kryofalcon_test_db']);
    assert.ok(!fs.existsSync(old), 'expired dump pruned by retention policy');
    assert.ok(fs.existsSync(foreign), 'unrelated file in backups/ untouched');
  } finally {
    fs.rmSync(foreign, { force: true });
    fs.rmSync(old, { force: true });
  }
});

test.after(() => {
  for (const f of createdFiles) fs.rmSync(f, { force: true });
});
