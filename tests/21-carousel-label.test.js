'use strict';
/** Owner's carousel images, wedding film and label reference artwork. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const db = h.db;

test('the owner carousel images exist as distinct files', async () => {
  const rows = await db.all('SELECT * FROM carousel_items WHERE deleted_at IS NULL ORDER BY sort_order');
  assert.ok(rows.length >= 10, `expected at least 10 seeded images, got ${rows.length}`);
  const seen = new Set();
  for (const row of rows) {
    const rel = 'public/' + row.file_path.replace(/^\/+/, '');
    assert.ok(fs.existsSync(rel), `missing file ${row.file_path}`);
    const size = fs.statSync(rel).size;
    assert.ok(size > 1000, `${row.file_path} looks empty`);
    const key = `${size}:${row.file_path}`;
    assert.ok(!seen.has(key));
    seen.add(key);
    assert.match(rel, /public[\\/]media[\\/]carousel[\\/]/);
  }
});

/** The homepage slider markup only, so a photo used in a page section does not confuse the check. */
function sliderHtml(html) {
  const start = html.indexOf('data-carousel-track');
  if (start < 0) return '';
  const end = html.indexOf('data-carousel-next', start);
  return html.slice(start, end < 0 ? undefined : end);
}

test('the homepage renders the carousel from the database', async () => {
  const client = h.newClient();
  const res = await client.get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /id="photo-carousel"/);
  assert.match(res.text, /data-carousel-track/);
  // Five seconds per photograph, and only one photograph visible at a time.
  assert.match(res.text, /data-interval="5000"/);
  assert.ok(!/data-visible-desktop/.test(res.text), 'the slider is not a multi-image strip');
  assert.match(res.text, /js\/carousel\.js/);
  const rows = await db.all('SELECT file_path FROM carousel_items WHERE is_active = 1 AND deleted_at IS NULL LIMIT 3');
  for (const row of rows) assert.ok(sliderHtml(res.text).includes(row.file_path), `slider includes ${row.file_path}`);

  const figures = sliderHtml(res.text).match(/class="carousel-item( is-active)?"/g) || [];
  assert.ok(figures.length >= 5, `expected at least five slides, got ${figures.length}`);
  assert.equal(figures.filter((f) => f.includes('is-active')).length, 1, 'exactly one photograph is active');
});

test('hiding a carousel image removes it from the homepage', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const page = await admin.get('/admin/carousel');
  assert.equal(page.status, 200);
  assert.match(page.text, /Homepage Carousel/);

  const item = await db.one('SELECT * FROM carousel_items WHERE deleted_at IS NULL ORDER BY id DESC LIMIT 1');
  await admin.request('POST', `/admin/carousel/${item.id}/update`, {
    form: { title: item.title, alt_text: item.alt_text || '', link_url: item.link_url || '', sort_order: String(item.sort_order), is_active: '0' },
  });
  const hidden = await db.one('SELECT is_active FROM carousel_items WHERE id = ?', [item.id]);
  assert.equal(hidden.is_active, 0);

  const home = await h.newClient().get('/');
  assert.ok(!sliderHtml(home.text).includes(item.file_path), 'hidden image is not in the slider');

  await admin.request('POST', `/admin/carousel/${item.id}/update`, {
    form: { title: item.title, alt_text: item.alt_text || '', link_url: item.link_url || '', sort_order: String(item.sort_order), is_active: '1' },
  });
  const back = await h.newClient().get('/');
  assert.ok(sliderHtml(back.text).includes(item.file_path), 'image returns to the slider when visible again');
});

test('carousel rotation settings save and reach the homepage', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const save = await admin.request('POST', '/admin/carousel/config', {
    form: { autoplay: '0', interval: '7000' },
  });
  assert.equal(save.status, 302);
  const home = await h.newClient().get('/');
  assert.match(home.text, /data-autoplay="0"/);
  assert.match(home.text, /data-interval="7000"/);
  assert.match(home.text, /class="carousel-item is-active"/);

  // Restore the owner's five-second rotation.
  await admin.request('POST', '/admin/carousel/config', {
    form: { autoplay: '1', interval: '5000' },
  });
});

test('the wedding film is integrated and the duplicate hotel file is gone', async () => {
  const file = path.resolve('public/media/video/KRYOFALCON-WEDDING-CELEBRATION-AD-03.mp4');
  assert.ok(fs.existsSync(file));
  assert.ok(fs.statSync(file).size > 100000);
  assert.ok(!fs.existsSync('KRYOFALCON-FIVE-STAR-HOTEL-AD-03.mp4.mp4'), 'duplicate upload removed');

  const row = await db.one("SELECT * FROM site_videos WHERE section_key = 'wedding_events'");
  assert.ok(row, 'wedding film seeded');
  assert.equal(row.file_path, '/media/video/KRYOFALCON-WEDDING-CELEBRATION-AD-03.mp4');

  const home = await h.newClient().get('/');
  assert.match(home.text, /id="wedding-film"/);
  assert.ok(home.text.includes(row.file_path));
});

test('the label reference artwork is shown in the studio, separate from the bottle', async () => {
  const file = path.resolve('public/media/label/KRYOFALCON-LABEL-DESIGN-01.png');
  assert.ok(fs.existsSync(file), 'label reference exists at the owner\'s exact .png name');
  const head = fs.readFileSync(file).subarray(0, 8);
  assert.deepEqual([...head], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'the file is a real PNG, not a renamed JPEG');
  const page = await h.newClient().get('/studio');
  assert.equal(page.status, 200);
  assert.match(page.text, /id="label-reference"/);
  assert.ok(page.text.includes('/media/label/KRYOFALCON-LABEL-DESIGN-01.png'));
  assert.match(page.text, /not treated as a final print-ready file/i);
});
