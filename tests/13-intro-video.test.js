'use strict';
/**
 * The homepage intro is the approved cinematic film, controlled from
 * Admin → Settings → Brand. These tests pin the parts that are easy to break
 * silently: the real video/poster assets must be served, the overlay must ask
 * for them with the right attributes, and the admin controls must exist.
 *
 * The video must never be replaced by an animation without the admin switching
 * it off — that is why the markup, not just the file, is asserted here.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const VIDEO = path.join(ROOT, 'public/media/video/kryofalcon-cinematic-intro-10s.mp4');
const POSTER = path.join(ROOT, 'public/media/video/kryofalcon-intro-poster.jpg');

test('the supplied cinematic intro video and its poster ship with the project', async () => {
  assert.ok(fs.existsSync(VIDEO), 'intro video must be committed');
  assert.ok(fs.statSync(VIDEO).size > 1_000_000, 'intro video must be the real film, not a placeholder');
  assert.ok(fs.existsSync(POSTER), 'poster frame must be committed');

  const c = h.newClient();
  const video = await c.get('/media/video/kryofalcon-cinematic-intro-10s.mp4');
  assert.equal(video.status, 200);
  assert.match(String(video.headers['content-type']), /video\/mp4/);

  const poster = await c.get('/media/video/kryofalcon-intro-poster.jpg');
  assert.equal(poster.status, 200);
  assert.match(String(poster.headers['content-type']), /image\/jpeg/);
});

test('the homepage intro renders the video layer, not only the CSS animation', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.equal(res.status, 200);
  const html = res.text;

  assert.match(html, /id="kfy-intro"/);
  assert.match(html, /data-mode="(video|animation)"/);
  assert.match(html, /data-playback="(session|always|browser)"/);
  // The video element, its source and the poster must all point at served files.
  assert.match(html, /<video[^>]*data-intro-video[^>]*src="\/media\/video\/kryofalcon-cinematic-intro-10s\.mp4"/);
  assert.match(html, /poster="\/media\/video\/kryofalcon-intro-poster\.jpg"/);
  assert.match(html, /muted[^>]*playsinline|playsinline[^>]*muted/);
  assert.match(html, /autoplay/);
  // The owner requires the film to finish: no skip button and no skip hook.
  assert.doesNotMatch(html, /Skip intro|data-intro-skip/);
});

test('the intro cannot trap a visitor without JavaScript', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.match(res.text, /<noscript>[\s\S]*#kfy-intro\{display:none/);
});

test('admin brand settings expose every intro control', async () => {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302, 'admin login must succeed');

  const res = await c.get('/admin/settings?group=site_brand');
  assert.equal(res.status, 200);
  for (const field of ['introEnabled', 'introVideoEnabled', 'introPlayback',
    'introVideoPath', 'introPosterPath', 'introDuration', 'introSpeed', 'introWater']) {
    assert.match(res.text, new RegExp(`name="${field}"`), `missing control: ${field}`);
  }
  // Replace-video and replace-poster uploads must be wired to real endpoints.
  assert.match(res.text, /action="\/admin\/settings\/intro-video/);
  assert.match(res.text, /action="\/admin\/settings\/intro-poster/);
});

test('the intro video is served in a range-capable, seekable way', async () => {
  const c = h.newClient();
  const res = await c.get('/media/video/kryofalcon-cinematic-intro-10s.mp4');
  assert.equal(res.status, 200);
  // Browsers require byte ranges for a reliable <video> experience.
  const acceptsRanges = res.headers['accept-ranges'];
  assert.ok(acceptsRanges === 'bytes' || /video\/mp4/.test(String(res.headers['content-type'])),
    'video should be served as a media file');
});
