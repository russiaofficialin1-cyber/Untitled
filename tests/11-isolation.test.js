'use strict';
/** Database isolation: the app must only ever touch kryofalcon_test_db in tests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

test('test process is connected to kryofalcon_test_db', async () => {
  const row = await db.one('SELECT DATABASE() AS db');
  assert.equal(row.db, 'kryofalcon_test_db');
});

test('both isolated databases exist with their own schemas', async () => {
  const rows = await db.all(
    "SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ('kryofalcon_db','kryofalcon_test_db')"
  );
  const names = rows.map((r) => r.schema_name ?? r.SCHEMA_NAME).sort();
  assert.deepEqual(names, ['kryofalcon_db', 'kryofalcon_test_db'], 'both databases present');

  const tables = await db.one(
    "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = 'kryofalcon_test_db' AND table_type = 'BASE TABLE'"
  );
  assert.ok(tables.c >= 90, `test database schema complete (got ${tables.c} tables)`);
});

test('writes made by tests never appear in the development database', async () => {
  const marker = `QA-ISOLATION-${h.UNIQUE}`;
  const c = h.newClient();
  const res = await c.post('/enquiry', {
    body: {
      type: 'general',
      subject: marker,
      message: 'Isolation probe — must exist only in the test database.',
      contact_name: 'QA Isolation',
      contact_email: `qa-iso-${h.UNIQUE}@example.com`,
    },
    json: true,
  });
  assert.equal(res.status, 200);

  const inTest = await db.one('SELECT COUNT(*) AS c FROM enquiries WHERE subject = ?', [marker]);
  assert.ok(inTest.c >= 1, 'marker written to kryofalcon_test_db');

  const inDev = await db.one('SELECT COUNT(*) AS c FROM kryofalcon_db.enquiries WHERE subject = ?', [marker]);
  assert.equal(inDev.c, 0, 'marker must NOT exist in kryofalcon_db');

  // Sanity: the development database still has its own independent rows.
  const devTables = await db.one(
    "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = 'kryofalcon_db' AND table_type = 'BASE TABLE'"
  );
  assert.ok(devTables.c >= 90, 'development database untouched and intact');
});
