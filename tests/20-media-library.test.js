'use strict';
/** Centralized Image Library: upload, metadata, usage guard, safe replace, delete, permissions. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const db = h.db;

async function adminClient() {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302);
  return c;
}

test('image library requires an admin session', async () => {
  const guest = h.newClient();
  const res = await guest.get('/admin/image-library');
  assert.equal(res.status, 302);
  assert.match(h.locationOf(res), /\/admin\/login/);
});

test('upload stores the file with category, title and alt text', async () => {
  const admin = await adminClient();
  const page = await admin.get('/admin/image-library');
  assert.equal(page.status, 200);
  assert.match(page.text, /Image Library/);

  const title = `QA Library ${h.UNIQUE}`;
  const res = await admin.request('POST', '/admin/image-library/upload', {
    fields: { title, category: 'website-banners', alt_text: 'QA alt text', description: 'QA description' },
    attach: [{ field: 'file', data: h.PNG_1x1, filename: 'qa-library.png' }],
  });
  assert.equal(res.status, 302);

  const row = await db.one("SELECT * FROM uploaded_files WHERE purpose = 'library' AND title = ? ORDER BY id DESC LIMIT 1", [title]);
  assert.ok(row, 'library row created');
  assert.equal(row.category, 'website-banners');
  assert.equal(row.alt_text, 'QA alt text');
  assert.match(row.file_path, /^uploads\//);
  assert.ok(fs.existsSync(path.resolve(row.file_path.replace(/^\/+/, ''))), 'file exists on disk');

  const list = await admin.get(`/admin/image-library?q=${encodeURIComponent(title)}`);
  assert.match(list.text, new RegExp(title));
  assert.match(list.text, /unused/);
});

test('an image used by a website section cannot be deleted', async () => {
  const admin = await adminClient();
  const row = await db.one("SELECT * FROM uploaded_files WHERE purpose = 'library' AND title LIKE 'QA Library %' ORDER BY id DESC LIMIT 1");
  const [poster] = await db.query(
    "INSERT INTO posters (title, description, image_path, placement, status) VALUES (?, 'QA usage', ?, 'gallery', 'draft')",
    [`QA Poster ${h.UNIQUE}`, row.file_path]
  );

  const res = await admin.request('POST', `/admin/image-library/${row.id}/delete`, {});
  assert.equal(res.status, 302);
  const still = await db.one('SELECT deleted_at FROM uploaded_files WHERE id = ?', [row.id]);
  assert.equal(still.deleted_at, null, 'used image is not deleted');
  assert.ok(fs.existsSync(path.resolve(row.file_path.replace(/^\/+/, ''))), 'used file is not removed');

  const list = await admin.get('/admin/image-library');
  assert.match(list.text, /Cannot delete/);
  assert.match(list.text, /Poster/);

  // Replace: every reference moves to the new file, old row is archived.
  const replace = await admin.request('POST', `/admin/image-library/${row.id}/replace`, {
    fields: {},
    attach: [{ field: 'file', data: h.PNG_1x1, filename: 'qa-replacement.png' }],
  });
  assert.equal(replace.status, 302);

  const old = await db.one('SELECT deleted_at FROM uploaded_files WHERE id = ?', [row.id]);
  assert.ok(old.deleted_at, 'old library row archived');
  const posterRow = await db.one('SELECT image_path FROM posters WHERE id = ?', [poster.insertId]);
  const replacement = await db.one("SELECT * FROM uploaded_files WHERE purpose = 'library' AND id <> ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1", [row.id]);
  assert.equal(posterRow.image_path, replacement.file_path, 'poster now points to the replacement');
});

test('an unused image can be deleted and its file removed', async () => {
  const admin = await adminClient();
  const res = await admin.request('POST', '/admin/image-library/upload', {
    fields: { title: `QA Unused ${h.UNIQUE}`, category: 'other' },
    attach: [{ field: 'file', data: h.PNG_1x1, filename: 'qa-unused.png' }],
  });
  assert.equal(res.status, 302);
  const row = await db.one("SELECT * FROM uploaded_files WHERE purpose = 'library' AND title = ? ORDER BY id DESC LIMIT 1", [`QA Unused ${h.UNIQUE}`]);
  assert.ok(row);

  const del = await admin.request('POST', `/admin/image-library/${row.id}/delete`, {});
  assert.equal(del.status, 302);
  const gone = await db.one('SELECT deleted_at FROM uploaded_files WHERE id = ?', [row.id]);
  assert.ok(gone.deleted_at);
  assert.equal(fs.existsSync(path.resolve(row.file_path.replace(/^\/+/, ''))), false, 'unused file removed');
});
