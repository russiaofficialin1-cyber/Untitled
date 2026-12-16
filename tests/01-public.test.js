'use strict';
/** Public website: pages, SEO files, security headers, studio meta, render time. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test('homepage renders with brand identity and CSP', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /KRYOFALCON/);
  const csp = res.headers['content-security-policy'] || '';
  assert.match(csp, /script-src/);
  assert.match(csp, /'self'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/); // no inline scripts
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.ok(res.headers['referrer-policy'], 'referrer-policy header present');
});

test('core public pages return 200', async () => {
  const c = h.newClient();
  const pages = ['/products', '/industries', '/contact', '/faq', '/delivery-check', '/login', '/register'];
  for (const p of pages) {
    const res = await c.get(p);
    assert.equal(res.status, 200, `${p} should render (got ${res.status})`);
  }
});

test('robots.txt and sitemap.xml are served', async () => {
  const c = h.newClient();
  const robots = await c.get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.text, /User-agent:/);
  assert.match(robots.text, /Disallow: \/admin/);
  assert.match(robots.text, /Sitemap: \S*\/sitemap\.xml/);
  const sitemap = await c.get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.text, /<url>/);
});

test('customer dashboard redirects anonymous visitors to login', async () => {
  const c = h.newClient();
  const res = await c.get('/dashboard');
  assert.equal(res.status, 302);
  assert.equal(h.locationOf(res), '/login');
});

test('studio meta exposes the five configured bottle sizes and 24 template categories', async () => {
  const c = h.newClient();
  const res = await c.get('/api/studio/meta', { json: true });
  assert.equal(res.status, 200);
  const body = res.body;
  assert.ok(body.ok);
  const volumes = body.sizes.map((s) => s.volume_ml);
  assert.deepEqual([...volumes].sort((a, b) => a - b), [200, 250, 500, 750, 1000], '200/250/500/750/1L configured');
  assert.equal(body.categories.length, 24, '24 template categories');
  assert.equal(body.palette.navy, '#0a1b33');
  assert.ok(body.fonts.length >= 5);
});

test('homepage renders within a sane time budget', async () => {
  const c = h.newClient();
  await c.get('/'); // warm
  const t0 = Date.now();
  const res = await c.get('/');
  const ms = Date.now() - t0;
  assert.equal(res.status, 200);
  assert.ok(ms < 5000, `homepage took ${ms}ms (limit 5000ms)`);
});
