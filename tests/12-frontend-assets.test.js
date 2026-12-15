'use strict';
/**
 * Frontend delivery: every asset the public pages reference must actually be
 * served, and the preview must be embeddable in development.
 *
 * These tests exist because of two real regressions found only by opening the
 * site in a browser: a referenced vendor script that returned 404 (the studio
 * barcode silently stopped working) and a frame policy that made the whole app
 * blank inside the cloud preview panel.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Capture the file path even when the page adds a cache-busting ?v= query.
const ASSET_RE = /(?:src|href)="(\/(?:css|js|img)\/[^"?]+)(?:\?[^"]*)?"/g;

function assetRefs(html) {
  const out = new Set();
  let m;
  while ((m = ASSET_RE.exec(html)) !== null) out.add(m[1]);
  return [...out];
}

test('every asset referenced by the main public pages is served correctly', async () => {
  const c = h.newClient();
  const pages = ['/', '/products', '/studio', '/login'];
  const seen = new Set();

  for (const page of pages) {
    const res = await c.get(page);
    assert.equal(res.status, 200, `${page} must render`);
    for (const ref of assetRefs(res.text || '')) {
      if (seen.has(ref)) continue;
      seen.add(ref);
      const asset = await c.get(ref);
      assert.equal(asset.status, 200, `${ref} (referenced by ${page}) must be served — got ${asset.status}`);
      const type = String(asset.headers['content-type'] || '');
      assert.ok(!/text\/html/.test(type), `${ref} must not be served as HTML (got ${type})`);
      // Compression makes the HTTP body opaque here, so the content check is
      // done against the file that is actually served.
      const onDisk = path.join(PUBLIC_DIR, ref);
      assert.ok(fs.existsSync(onDisk), `${ref} must exist in public/`);
      assert.ok(fs.statSync(onDisk).size > 20, `${ref} must not be an empty file`);
    }
  }

  assert.ok(seen.size >= 6, `expected several assets, saw ${seen.size}`);
});

test('the design studio ships the barcode vendor script it references', async () => {
  const c = h.newClient();
  const res = await c.get('/js/vendor/JsBarcode.all.min.js');
  assert.equal(res.status, 200);
  assert.match(String(res.headers['content-type']), /javascript/);
  assert.match(res.text, /JsBarcode/);
});

test('development allows preview embedding without weakening production', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  const csp = String(res.headers['content-security-policy'] || '');

  assert.match(csp, /frame-ancestors/, 'CSP must state a frame policy');
  assert.match(csp, /style\.dev/, 'the preview origin must be allowed to frame the app');
  assert.ok(!/frame-ancestors 'none'/.test(csp), 'frame-ancestors must not block the preview panel');
  assert.equal(res.headers['x-frame-options'], undefined,
    'X-Frame-Options must be absent in development or it overrides the CSP frame policy');

  // Framing protection still applies to script injection surface.
  assert.match(csp, /script-src 'self'/, 'script sources stay restricted');
  assert.ok(!/unsafe-inline/.test(csp.split('script-src')[1] || ''), 'inline scripts stay blocked');
});

test('product artwork ships fitted bottle labels instead of overflowing', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.equal(res.status, 200);

  // The homepage shows the real bottle renders (product photography), not the
  // old inline vector drawings, so the artwork must be served and fitted.
  // Sizes with a real owner photograph show that photo; the other sizes keep
  // the fitted SVG artwork. Both are acceptable product artwork.
  const refs = new Set([
    ...(res.text.match(/\/img\/products\/bottle-(?:250ml|500ml|1litre)\.svg/g) || []),
    ...(res.text.match(/\/media\/products\/KRYOFALCON-PRODUCT-BOTTLE-[0-9]+ML\.jpg/g) || []),
  ]);
  assert.ok(refs.size >= 3, `home page must show every bottle size artwork (got ${refs.size})`);

  const GEOM = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'img/products/bottle-geometry.json'), 'utf8'));
  for (const key of ['250', '500', '1000']) {
    const file = path.join(PUBLIC_DIR, 'img/products', `bottle-${key === '1000' ? '1litre' : key + 'ml'}.svg`);
    assert.ok(fs.existsSync(file), `${path.basename(file)} must exist on disk`);
    const svg = fs.readFileSync(file, 'utf8');
    assert.ok(!/NaN|undefined/.test(svg), 'artwork must not contain NaN/undefined values');

    const texts = svg.match(/<text[^>]*>[^<]*<\/text>/g) || [];
    assert.ok(texts.length >= 4, 'label must carry the brand, descriptor and size');
    for (const t of texts) assert.match(t, /textLength=/, 'every label text run must be width-fitted');

    // The label box must sit inside the bottle body, never over the cap or foot.
    const g = GEOM[key];
    assert.ok(g, `geometry for ${key} ml must be published for the Studio`);
    assert.ok(g.labelY > g.shoulderY, 'label starts below the shoulder');
    assert.ok(g.labelY + g.labelHeight < g.base, 'label ends above the base');
    assert.ok(g.labelX > 0 && g.labelX + g.labelWidth < g.width, 'label stays inside the bottle width');
    const ratio = g.labelWidth / g.labelHeight;
    const canvasRatio = 600 / 860;
    assert.ok(Math.abs(ratio - canvasRatio) < 0.02,
      'label aspect must match the Studio canvas so artwork is not stretched');
  }

  // Every bottle shell used by the Studio mockup is served too.
  for (const f of ['bottle-250ml-shell.svg', 'bottle-500ml-shell.svg', 'bottle-1litre-shell.svg']) {
    assert.ok(fs.existsSync(path.join(PUBLIC_DIR, 'img/products', f)), `${f} must exist for the Studio mockup`);
  }
});
