'use strict';
/** Real bottle photographs per size, production status and Studio reference. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const h = require('./helpers');
const db = h.db;

test('all five bottle sizes exist and 200/750 stay awaiting a real photograph', async () => {
  const rows = await db.all('SELECT * FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY volume_ml');
  const volumes = rows.map((r) => Number(r.volume_ml));
  for (const v of [200, 250, 500, 750, 1000]) assert.ok(volumes.includes(v), `missing ${v} ml size`);

  const small = rows.find((r) => Number(r.volume_ml) === 200);
  const large = rows.find((r) => Number(r.volume_ml) === 750);
  assert.equal(small.image_status, 'awaiting_image');
  assert.equal(large.image_status, 'awaiting_image');
  assert.equal(small.image_path, null);
  assert.equal(large.image_path, null);
});

test('the 1 litre size uses the real product photo and 12 bottles per carton', async () => {
  const row = await db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 1000');
  assert.equal(row.image_path, '/media/carousel/KRYOFALCON-PRODUCT-BOTTLE-1L.png.jpeg');
  assert.equal(row.image_status, 'uploaded');
  assert.equal(Number(row.bottles_per_carton), 12);
  assert.ok(fs.existsSync('public' + row.image_path), 'photo file exists');
});

test('admin can upload, verify and remove a bottle photograph', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const page = await admin.get('/admin/bottle-sizes');
  assert.equal(page.status, 200);
  assert.match(page.text, /Bottle Sizes &amp; Images|Bottle Sizes & Images/);
  assert.match(page.text, /Awaiting image/);

  const size = await db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 200');
  const up = await admin.request('POST', `/admin/bottle-sizes/${size.id}/image`, {
    fields: { image_status: 'uploaded' },
    attach: [{ field: 'image', data: h.PNG_1x1, filename: 'bottle.png' }],
  });
  assert.equal(up.status, 302);
  let row = await db.one('SELECT image_path, image_status FROM bottle_sizes WHERE id = ?', [size.id]);
  assert.match(row.image_path, /^\/uploads\//);
  assert.equal(row.image_status, 'uploaded');

  const verify = await admin.request('POST', `/admin/bottle-sizes/${size.id}/image`, {
    form: { image_status: 'verified' },
  });
  assert.equal(verify.status, 302);
  row = await db.one('SELECT image_status, image_verified_at FROM bottle_sizes WHERE id = ?', [size.id]);
  assert.equal(row.image_status, 'verified');
  assert.ok(row.image_verified_at);

  const studio = await h.newClient().get('/studio');
  assert.match(studio.text, /bottle-image-map/);
  assert.ok(studio.text.includes('200 ml'));

  const remove = await admin.request('POST', `/admin/bottle-sizes/${size.id}/image`, {
    form: { remove_image: '1' },
  });
  assert.equal(remove.status, 302);
  row = await db.one('SELECT image_path, image_status FROM bottle_sizes WHERE id = ?', [size.id]);
  assert.equal(row.image_path, null);
  assert.equal(row.image_status, 'awaiting_image');
});

test('a non-image upload is rejected for a bottle photograph', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const size = await db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 750');
  const res = await admin.request('POST', `/admin/bottle-sizes/${size.id}/image`, {
    fields: { image_status: 'uploaded' },
    attach: [{ field: 'image', data: Buffer.from('%PDF-1.4 fake'), filename: 'fake.png' }],
  });
  assert.equal(res.status, 422);
  const row = await db.one('SELECT image_status FROM bottle_sizes WHERE id = ?', [size.id]);
  assert.equal(row.image_status, 'awaiting_image');
});
