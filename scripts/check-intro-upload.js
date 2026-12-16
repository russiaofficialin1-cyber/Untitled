'use strict';
/**
 * Local end-to-end check of the admin intro video/poster upload endpoints.
 * Uses the dev admin account from the gitignored credentials file; prints only
 * status codes and stored paths, never the credentials themselves.
 */
const fs = require('fs');
const path = require('path');

const base = 'http://127.0.0.1:3000';
const cookies = {};

function store(res) {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of list) {
    const kv = c.split(';')[0];
    const i = kv.indexOf('=');
    if (i > 0) cookies[kv.slice(0, i)] = kv.slice(i + 1);
  }
}
const jar = () => Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');

async function main() {
  const lines = fs.readFileSync('logs/dev-admin-credentials.txt', 'utf8').split(/\r?\n/);
  const email = (lines[0].match(/[\w.+-]+@[\w.-]+/) || [])[0];
  const pass = (lines[2] || '').trim();
  if (!email || !pass) throw new Error('dev credentials file not in the expected format');

  let r = await fetch(`${base}/admin/login`);
  store(r);
  const csrf = cookies.kfy_csrf;
  r = await fetch(`${base}/admin/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar(), 'x-csrf-token': csrf },
    body: new URLSearchParams({ email, password: pass, _csrf: csrf }),
  });
  store(r);
  console.log('login status', r.status, '->', r.headers.get('location'));

  const token = () => cookies.kfy_csrf;

  // 1. real video upload
  const buf = fs.readFileSync(path.join('public/media/video/kryofalcon-cinematic-intro-10s.mp4'));
  const fd = new FormData();
  fd.append('video', new Blob([buf], { type: 'video/mp4' }), 'intro-test.mp4');
  r = await fetch(`${base}/admin/settings/intro-video`, { method: 'POST', redirect: 'manual', headers: { cookie: jar(), 'x-csrf-token': token() }, body: fd });
  store(r);
  console.log('video upload status', r.status, '->', r.headers.get('location'));

  // 2. fake video must be rejected (no ftyp/EBML signature)
  const bad = new FormData();
  bad.append('video', new Blob([Buffer.from('this is not a video at all')], { type: 'video/mp4' }), 'fake.mp4');
  r = await fetch(`${base}/admin/settings/intro-video`, { method: 'POST', redirect: 'manual', headers: { cookie: jar(), 'x-csrf-token': token() }, body: bad });
  store(r);
  console.log('reject fake status', r.status);

  // 3. poster upload
  const poster = fs.readFileSync(path.join('public/media/video/kryofalcon-intro-poster.jpg'));
  const pf = new FormData();
  pf.append('poster', new Blob([poster], { type: 'image/jpeg' }), 'poster.jpg');
  r = await fetch(`${base}/admin/settings/intro-poster`, { method: 'POST', redirect: 'manual', headers: { cookie: jar(), 'x-csrf-token': token() }, body: pf });
  store(r);
  console.log('poster upload status', r.status, '->', r.headers.get('location'));

  // 4. read back what the site will use
  r = await fetch(`${base}/`, { headers: { cookie: jar() } });
  const html = await r.text();
  const vid = (html.match(/data-intro-video[^>]*src="([^"]+)"/) || [])[1];
  const pos = (html.match(/poster="([^"]+)"/) || [])[1];
  console.log('homepage video src  ->', vid);
  console.log('homepage poster src ->', pos);
  console.log('homepage intro class ->', (html.match(/id="kfy-intro" class="([^"]+)"/) || [])[1]);
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
