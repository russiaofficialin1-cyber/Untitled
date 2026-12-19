'use strict';
/**
 * Performance, genuine product imagery and dropdown UX regressions.
 * These pin the owner-requested fixes:
 *  - smooth scrolling: no permanent backdrop blur, no continuous CSS animation
 *    loops on the hero/ripple layers, no scroll-frame parallax writes;
 *  - videos pause off-screen and in hidden tabs; only one plays at a time;
 *  - only the five real bottle products are public, with their own photographs;
 *  - standalone label artwork is not shown as a product on public pages;
 *  - the Design Studio label reference still works.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./helpers');
const db = h.db;

test('the five real bottle products are the only public products', async () => {
  const rows = await db.all(
    `SELECT p.slug, p.name, bs.volume_ml, bs.image_path
       FROM products p JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
      WHERE p.is_available = 1 AND p.deleted_at IS NULL
      ORDER BY bs.volume_ml`
  );
  assert.deepEqual(rows.map((r) => Number(r.volume_ml)), [200, 250, 500, 750, 1000], 'exactly five real sizes');

  const c = h.newClient();
  const page = await c.get('/products');
  assert.equal(page.status, 200);
  const cards = page.text.match(/class="card product-card"/g) || [];
  assert.equal(cards.length, 5, 'the products page lists exactly five bottles');
  for (const r of rows) {
    assert.ok(page.text.includes(`src="${r.image_path}"`), `products page shows ${r.volume_ml} ml photograph`);
    assert.ok(page.text.includes(`/products/${r.slug}`), `products page links to ${r.slug}`);
  }
  // Hidden studio shape references are no longer purchasable products.
  for (const slug of ['bottle-shape-classic-cylindrical', 'customised-filled-bottle']) {
    const detail = await c.get('/products/' + slug);
    assert.equal(detail.status, 404, `${slug} is not a public product`);
  }
  // No fake bottle SVGs or label artwork remain in the public product pages.
  const home = await c.get('/');
  const sizesSection = (home.text.match(/<section class="section" id="sizes">[\s\S]*?<\/section>/) || [''])[0];
  assert.ok(sizesSection.length > 100, 'homepage bottle section renders');
  assert.doesNotMatch(sizesSection, /\/img\/products\/bottle-(250ml|500ml|1litre)\.svg/, 'homepage bottle cards use only real photographs');
  assert.doesNotMatch(home.text, /\/media\/label\/KRYOFALCON-LABEL-DESIGN-01\.png/, 'homepage has no standalone label artwork');
  const productList = await c.get('/products');
  assert.doesNotMatch(productList.text, /\/img\/products\/bottle-(250ml|500ml|1litre)\.svg/, 'products page has no drawn bottle mockups');
  assert.doesNotMatch(productList.text, /\/media\/label\/KRYOFALCON-LABEL-DESIGN-01\.png/, 'products page has no standalone label artwork');
});

test('each of the five detail pages shows its own real photograph, never label artwork', async () => {
  const c = h.newClient();
  const rows = await db.all(
    `SELECT p.slug, bs.volume_ml, bs.image_path
       FROM products p JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
      WHERE p.is_available = 1 AND p.deleted_at IS NULL ORDER BY bs.volume_ml`
  );
  for (const r of rows) {
    const res = await c.get('/products/' + r.slug);
    assert.equal(res.status, 200, `${r.slug} renders`);
    assert.match(res.text, new RegExp(`id="main-product-art" src="${r.image_path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`), `${r.slug} main image is its real photo`);
    assert.ok(res.text.includes(r.image_path), `${r.slug} shows its photo`);
    assert.doesNotMatch(res.text, /\/media\/label\/KRYOFALCON-LABEL-DESIGN-01\.png/, `${r.slug} has no standalone label image`);
    assert.doesNotMatch(res.text, /\/img\/products\/bottle-(250ml|500ml|1litre)\.svg/, `${r.slug} has no drawn bottle mockup`);
  }
  // Design Studio keeps its legitimate label reference for editing.
  const studio = await c.get('/studio');
  assert.equal(studio.status, 200);
  assert.match(studio.text, /id="label-reference"/);
  assert.ok(studio.text.includes('/media/label/KRYOFALCON-LABEL-DESIGN-01.png'));
});

test('performance: no permanent blur, no endless decorative CSS loops and no scroll parallax writes', async () => {
  const css = fs.readFileSync('public/css/kfy.css', 'utf8');
  assert.doesNotMatch(css, /\.site-header\s*\{[^}]*backdrop-filter/, 'sticky header has no backdrop blur');
  assert.doesNotMatch(css, /\.carousel-nav\s*\{[^}]*backdrop-filter/, 'carousel buttons have no backdrop blur');
  assert.doesNotMatch(css, /\.hero::after\s*\{[^}]*animation:\s*kfy/, 'hero light pool is static');
  assert.doesNotMatch(css, /\.hero-figure img\s*\{[^}]*animation:\s*kfy/, 'hero bottle does not float continuously');
  assert.doesNotMatch(css, /\.hero h1 em\s*\{[^}]*animation:\s*kfy/, 'headline sheen is static');
  assert.doesNotMatch(css, /\.cinematic-ripples\s*\{[^}]*animation:\s*kfy/, 'cinematic ripples are static');
  assert.doesNotMatch(css, /\.film-section\.has-water::before\s*\{[^}]*animation:\s*kfy/, 'film water layer is static');

  const anim = fs.readFileSync('public/js/animations.js', 'utf8');
  assert.match(anim, /function initParallax\(\)\s*\{\s*return \[\];/, 'scroll parallax is disabled');
  assert.doesNotMatch(anim, /setProperty\('--kfy-parallax'/, 'no per-frame parallax style writes on scroll');

  const videos = fs.readFileSync('public/js/site-videos.js', 'utf8');
  assert.match(videos, /visibilitychange/, 'videos pause when the tab is hidden');
  assert.match(videos, /pagehide/, 'videos pause when the page is left');
  assert.match(videos, /function pauseOthers/, 'only one film plays at a time');
  assert.match(videos, /IntersectionObserver/, 'films start and pause by visibility');
});

test('registration dropdowns are keyboard usable search-inside controls with sync logic', async () => {
  const c = h.newClient();
  const res = await c.get('/register');
  assert.equal(res.status, 200);
  assert.match(res.text, /role="listbox" id="reg-country-list"/);
  assert.match(res.text, /role="listbox" id="reg-phone-code-list"/);
  assert.match(res.text, /role="listbox" id="reg-state-select-list"/);
  assert.match(res.text, /aria-haspopup="listbox"/);
  const regJs = fs.readFileSync('public/js/register.js', 'utf8');
  for (const token of ['ArrowDown', 'ArrowUp', 'Escape', 'aria-activedescendant', 'search.focus()', 'countryCombo.opts.onSelect', 'codeCombo.opts.onSelect']) {
    assert.ok(regJs.includes(token), `register.js handles ${token}`);
  }
  const css = fs.readFileSync('public/css/kfy.css', 'utf8');
  assert.match(css, /\.kfy-combo-menu\s*\{/, 'dropdown panel styles exist');
  assert.match(css, /\.kfy-combo-search\s*\{/, 'in-dropdown search styles exist');
});
