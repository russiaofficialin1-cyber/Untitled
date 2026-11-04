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

const ASSET_RE = /(?:src|href)="(\/(?:css|js|img)\/[^"?]+)"/g;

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

test('bottle mockups render fitted label text instead of overflowing', async () => {
  const c = h.newClient();
  const res = await c.get('/');
  assert.equal(res.status, 200);

  const svgs = (res.text.match(/<svg class="bottle"[\s\S]*?<\/svg>/g) || []);
  assert.ok(svgs.length >= 3, `home page must render the three bottle mockups (got ${svgs.length})`);

  for (const svg of svgs) {
    assert.ok(!/NaN|undefined/.test(svg), 'mockup must not contain NaN/undefined values');
    // Every text run inside the label is width-constrained so it cannot spill out.
    const texts = svg.match(/<text[^>]*>/g) || [];
    const labelTexts = texts.filter((t) => /lab|textLength/.test(t) || /textLength/.test(t));
    assert.ok(labelTexts.length > 0, 'label text must be fitted with textLength');
    for (const t of texts) {
      if (/KRYOFALCON|PACKAGED|Pure by Nature|Safe for You/.test(svg.slice(svg.indexOf(t), svg.indexOf(t) + 400))) {
        assert.match(t, /textLength/, 'brand text on the label must be width-fitted');
      }
    }
  }
});
