'use strict';
/**
 * Website films: the owner's two advertisement MP4 files, their real paths,
 * the home-page sections that show them, and the admin controls behind them.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const LUXURY = 'public/media/video/KRYOFALCON-LUXURY-WATER-AD-01.mp4';
const HOTEL = 'public/media/video/KRYOFALCON-FIVE-STAR-HOTEL-AD-02.mp4';

function isMp4(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(12);
  fs.readSync(fd, head, 0, 12, 0);
  fs.closeSync(fd);
  return head.toString('ascii', 4, 8) === 'ftyp';
}

test('the two advertisement videos are the real uploaded MP4 files', async () => {
  for (const rel of [LUXURY, HOTEL]) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `${rel} must be committed`);
    assert.ok(fs.statSync(full).size > 1_000_000, `${rel} must be the real film`);
    assert.ok(isMp4(full), `${rel} must be an MP4 container`);
  }
  const c = h.newClient();
  for (const rel of [LUXURY, HOTEL]) {
    const res = await c.get('/' + rel.replace(/^public\//, ''));
    assert.equal(res.status, 200, `${rel} must be served`);
    assert.match(String(res.headers['content-type']), /video\/mp4/);
  }
});

test('both films are seeded once and point at the served files', async () => {
  const rows = await h.db.all('SELECT * FROM site_videos ORDER BY sort_order');
  const paths = rows.map((r) => r.file_path);
  assert.ok(paths.includes('/media/video/KRYOFALCON-LUXURY-WATER-AD-01.mp4'), 'luxury film row exists');
  assert.ok(paths.includes('/media/video/KRYOFALCON-FIVE-STAR-HOTEL-AD-02.mp4'), 'hotel film row exists');
});

test('the home page shows both films in their sections, muted autoplay on view and looped', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.equal(res.status, 200);
  const html = res.text;

  const brandStart = html.indexOf('id="brand-film"');
  const hotelStart = html.indexOf('id="hotel-film"');
  assert.ok(brandStart > -1, 'brand film section must render');
  assert.ok(hotelStart > -1, 'hospitality film section must render');
  assert.ok(brandStart < hotelStart, 'brand film appears before the hospitality film');

  const brandSection = html.slice(brandStart, html.indexOf('</section>', brandStart));
  const hotelSection = html.slice(hotelStart, html.indexOf('</section>', hotelStart));
  assert.match(brandSection, /src="\/media\/video\/KRYOFALCON-LUXURY-WATER-AD-01\.mp4"/);
  assert.match(hotelSection, /src="\/media\/video\/KRYOFALCON-FIVE-STAR-HOTEL-AD-02\.mp4"/);
  for (const section of [brandSection, hotelSection]) {
    assert.match(section, /<video[^>]*controls/, 'native play/pause controls');
    assert.match(section, /preload="none"/, 'no download until the section is near the viewport');
    assert.match(section, /playsinline/);
    assert.match(section, /data-autoplay="1"/, 'starts when the section becomes visible');
    assert.match(section, /data-loop="1"/, 'loops continuously');
    assert.match(section, /\bmuted\b/, 'starts muted so the browser allows autoplay');
    assert.match(section, /data-film-sound/, 'accessible sound toggle');
    assert.doesNotMatch(section, /\sautoplay[\s>=]/, 'no sound-on autoplay attribute');
  }
  // The intro film is untouched by this module.
  assert.match(html, /data-intro-video/);
});

test('the admin Films page lists both films and requires admin access', async () => {
  const anon = h.newClient();
  const denied = await anon.get('/admin/videos');
  assert.equal(denied.status, 302, 'anonymous visitors are redirected to admin login');

  const c = h.newClient();
  await h.adminLogin(c);
  const res = await c.get('/admin/videos');
  assert.equal(res.status, 200);
  assert.match(res.text, /KRYOFALCON-LUXURY-WATER-AD-01\.mp4/);
  assert.match(res.text, /KRYOFALCON-FIVE-STAR-HOTEL-AD-02\.mp4/);
  assert.match(res.text, /action="\/admin\/videos\/save"/);
});

test('hiding a film removes its section from the home page and showing restores it', async () => {
  const row = await h.db.one("SELECT id FROM site_videos WHERE file_path LIKE '%LUXURY-WATER%'");
  assert.ok(row, 'luxury film must exist');
  const c = h.newClient();
  await h.adminLogin(c);

  const hide = await c.post(`/admin/videos/${row.id}/toggle`);
  assert.equal(hide.status, 302);
  const afterHide = await h.newClient().get('/');
  assert.doesNotMatch(afterHide.text, /KRYOFALCON-LUXURY-WATER-AD-01\.mp4/, 'hidden film must not render');
  assert.match(afterHide.text, /KRYOFALCON-FIVE-STAR-HOTEL-AD-02\.mp4/, 'the other film stays');

  await c.post(`/admin/videos/${row.id}/toggle`);
  const afterShow = await h.newClient().get('/');
  assert.match(afterShow.text, /KRYOFALCON-LUXURY-WATER-AD-01\.mp4/);
});

test('a film cannot be saved with a path that does not exist', async () => {
  const c = h.newClient();
  await h.adminLogin(c);
  const before = (await h.db.one('SELECT COUNT(*) AS c FROM site_videos')).c;
  const res = await c.post('/admin/videos/save', {
    form: { title: 'Broken path test', section_key: 'general', file_path: '/media/video/does-not-exist.mp4', is_active: 'on' },
  });
  assert.ok([302, 422].includes(res.status), `unexpected status ${res.status}`);
  const after = (await h.db.one('SELECT COUNT(*) AS c FROM site_videos')).c;
  assert.equal(after, before, 'no row may be created for a missing file');
  const broken = await h.db.one("SELECT id FROM site_videos WHERE file_path = '/media/video/does-not-exist.mp4'");
  assert.equal(broken, null);
});

test('a visible film cannot be deleted until it is hidden', async () => {
  const row = await h.db.one("SELECT id, is_active FROM site_videos WHERE file_path LIKE '%FIVE-STAR%'");
  assert.ok(row && row.is_active === 1, 'hotel film starts visible');
  const c = h.newClient();
  await h.adminLogin(c);
  await c.post(`/admin/videos/${row.id}/delete`);
  const still = await h.db.one('SELECT id FROM site_videos WHERE id = ?', [row.id]);
  assert.ok(still, 'an active film must survive a delete request');
});
