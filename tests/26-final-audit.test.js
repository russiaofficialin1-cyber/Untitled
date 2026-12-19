'use strict';
/** Final audit: 2-second slider, clickable product cards, honest copy, image ratios, motion. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const h = require('./helpers');
const db = h.db;

test('the homepage slider uses a 2000 ms interval in the page, script, Admin and database', async () => {
  const client = h.newClient();
  const home = await client.get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /data-interval="2000"/);
  assert.doesNotMatch(home.text, /data-interval="5000"/);
  assert.doesNotMatch(home.text, /data-visible-desktop|data-visible-tablet/);

  const js = fs.readFileSync('public/js/carousel.js', 'utf8');
  assert.match(js, /\|\|\s*2000\)/, 'script fallback is 2000 ms');
  assert.doesNotMatch(js, /\|\|\s*5000\)/, 'no 5000 ms fallback remains');

  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'carousel_config'");
  assert.equal(JSON.parse(row.setting_value).interval, 2000, 'test database interval is 2000');

  const admin = h.newClient();
  await h.adminLogin(admin);
  const page = await admin.get('/admin/carousel');
  assert.equal(page.status, 200);
  assert.match(page.text, /name="interval"[^>]*value="2000"/);
  assert.match(page.text, /2000 = one photograph shown for two seconds/);
});

test('all five bottle cards open their own detail page and offer a quotation action', async () => {
  const client = h.newClient();
  const home = await client.get('/');
  assert.equal(home.status, 200);
  assert.doesNotMatch(home.text, /grid-5/, 'five bottles are no longer forced into one row');

  const products = await db.all(
    `SELECT p.slug, p.name, bs.image_path
       FROM products p JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
      WHERE p.is_available = 1 AND p.deleted_at IS NULL
      ORDER BY p.sort_order, p.id`
  );
  assert.equal(products.length, 5, 'five official bottle products are public');

  for (const p of products) {
    assert.ok(home.text.includes(`href="/products/${p.slug}"`), `home links to ${p.slug}`);
    assert.ok(home.text.includes(`/enquiry?type=bulk&amp;product=${p.slug}`), `home offers a quote for ${p.slug}`);

    const detail = await client.get(`/products/${p.slug}`);
    assert.equal(detail.status, 200, `${p.slug} detail page renders`);
    assert.ok(detail.text.includes(`src="${p.image_path}"`), `${p.slug} shows its own bottle photograph`);
    assert.match(detail.text, /Bulk quote/, 'detail page has a quotation action');
    assert.match(detail.text, /Customise this bottle/, 'detail page leads to the Studio');
  }

  const productsPage = await client.get('/products');
  assert.equal(productsPage.status, 200);
  assert.equal((productsPage.text.match(/class="card product-card"/g) || []).length, 5, 'only the five real bottle products are listed');

  const css = fs.readFileSync('public/css/kfy.css', 'utf8');
  assert.match(css, /\.product-card \.card-title a::after\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0/,
    'the whole product card is a click target');
  assert.match(css, /\.product-actions\s*\{[^}]*z-index:\s*2/,
    'card action buttons sit above the click overlay');
});

test('a product quote link pre-fills the enquiry form with that bottle', async () => {
  const res = await h.newClient().get('/enquiry?type=bulk&product=kryofalcon-water-500ml');
  assert.equal(res.status, 200);
  assert.match(res.text, /Quotation request — KRYOFALCON Packaged Drinking Water 500 ml/);
  assert.match(res.text, /Please send a quotation for KRYOFALCON Packaged Drinking Water 500 ml\./);
  assert.match(res.text, /<option value="bulk" selected>/);
});

test('unverified treatment, testing and facility claims are not published', async () => {
  const client = h.newClient();
  const home = await client.get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Verified facts only\. Nothing assumed\./);
  assert.match(home.text, /Pending owner confirmation/);
  assert.doesNotMatch(home.text, /describe the process actually followed/i);
  assert.doesNotMatch(home.text, /permeate passes|RO membranes|UV &amp; ozone|Every batch is (recorded|documented)/i);

  for (const slug of ['purification-process', 'quality-testing', 'manufacturing-facility', 'packaged-drinking-water']) {
    const res = await client.get('/' + slug);
    assert.equal(res.status, 200, `/${slug} renders`);
    assert.match(res.text, /pending owner confirmation/i, `/${slug} marks missing facts as pending`);
    assert.doesNotMatch(res.text, /Reverse Osmosis\) treatment|applies ultraviolet treatment|each batch is recorded|every batch is recorded|Tested, recorded, traceable|Multi-stage treatment, documented at every step|A plant built for purity/i,
      `/${slug} does not present an unconfirmed treatment or facility claim as fact`);
  }

  const faq = await client.get('/faq');
  assert.equal(faq.status, 200);
  assert.match(faq.text, /pending owner confirmation/i);
  assert.doesNotMatch(faq.text, /passed through filtration, membrane \(RO\) treatment/i);
});

test('image markup and studio wording stay honest about proportions and 2D preview', async () => {
  const client = h.newClient();
  const home = await client.get('/');
  assert.match(home.text, /src="\/media\/products\/KRYOFALCON-PRODUCT-BOTTLE-500ML\.jpg"/, 'the custom branding section shows a real bottle photograph');
  assert.doesNotMatch(home.text, /media\/label\/KRYOFALCON-LABEL-DESIGN-01\.png/, 'standalone label artwork is not shown on the public homepage');
  assert.match(home.text, /width="896" height="1120"/, 'bottle photographs use their real 896x1120 size');
  assert.match(home.text, /object-fit:\s*contain|kfy\.css\?v=33/, 'updated stylesheet is loaded');

  const studio = await client.get('/studio');
  assert.equal(studio.status, 200);
  assert.doesNotMatch(studio.text, /\b3D\b|three-dimensional/i, 'the 2D preview is not called 3D');
  assert.match(studio.text, /2D bottle preview/);
  assert.match(studio.text, /brand-wordmark/, 'plain text wordmark appears in the Studio while the official logo is pending');
  assert.doesNotMatch(studio.text, /logo-dark\.svg|emblem-solid\.svg|\/img\/logo\.svg/, 'old temporary logos are removed');
});

test('motion assets and cache version are served', async () => {
  const client = h.newClient();
  const home = await client.get('/');
  assert.match(home.text, /\/css\/kfy\.css\?v=33/);
  assert.match(home.text, /\/js\/animations\.js\?v=27/);
  assert.match(home.text, /\/js\/carousel\.js\?v=24/);

  const js = await client.get('/js/animations.js?v=27');
  assert.equal(js.status, 200);
  for (const name of ['initPageAnimations', 'initHeroAnimations', 'initScrollReveals', 'initMaskReveals', 'initParallax', 'initProductAnimations', 'initWaterEffects', 'initNavigationAnimations', 'cleanupAnimations']) {
    assert.ok(js.text.includes(name), `${name} utility exists`);
  }
  assert.match(js.text, /prefers-reduced-motion: reduce/);

  const css = await client.get('/css/kfy.css?v=33');
  assert.equal(css.status, 200);
  assert.match(css.text, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css.text, /\.kfy-reveal-in/);
  assert.match(css.text, /\.hero::after/);
  assert.match(css.text, /kfySpotlight/);
  assert.match(css.text, /kfyRippleDrift/);
  assert.match(css.text, /data-reveal="mask"/);
  assert.match(css.text, /data-parallax/);
  assert.match(css.text, /\.cinematic-section/);
  assert.match(css.text, /kfyCinemaIn/);
  assert.match(css.text, /\.brand-wordmark-tag/);
  assert.match(home.text, /\/media\/video\/KRYOFALCON-SIGNATURE-LUXURY-HERO-01\.mp4/);
  assert.match(home.text, /\/media\/video\/KRYOFALCON-FALCON-LEGACY-HOMEPAGE-02\.mp4/);
  assert.match(home.text, /\/media\/video\/KRYOFALCON-FALCON-WATERFALL-CINEMATIC-02\.mp4/);
});

test('homepage carousel keeps rotating without hover and never pauses on pointer rest', async () => {
  const js = fs.readFileSync('public/js/carousel.js', 'utf8');
  assert.doesNotMatch(js, /mouseenter|mouseleave/, 'hover must not pause the rotation');
  assert.match(js, /userPaused/, 'a voluntary pause/play control exists');
  assert.match(js, /setTimeout\(/, 'rotation uses a timer');
  const home = await h.newClient().get('/');
  assert.match(home.text, /data-carousel-toggle/, 'the gallery shows a pause control');
  const css = fs.readFileSync('public/css/kfy.css', 'utf8');
  assert.match(css, /\.carousel-track\s*\{[^}]*aspect-ratio:\s*16 \/ 9/, 'the gallery stage has a fixed shape (no layout jump)');
});

test('layout stability: lazy artwork is reserved, anchors clear the header and dark sections stay readable', async () => {
  const css = fs.readFileSync('public/css/kfy.css', 'utf8');
  assert.match(css, /scroll-padding-top:\s*calc\(var\(--kfy-header-h\)/, 'anchors scroll clear of the sticky header');
  assert.doesNotMatch(css, /\.site-header\s*\{[^}]*backdrop-filter/, 'the sticky header does not run a backdrop blur');
  assert.match(css, /\.hero::after\s*\{[^}]*\}/, 'the hero light pool rule stays in the stylesheet');
  assert.doesNotMatch(css, /img\[loading="lazy"\]\s*\{[^}]*content-visibility/, 'lazy images are not collapsed to zero height');
  assert.match(css, /\.hero,\s*\.page-hero,\s*\.section-dark[^{]*\{[^}]*--muted-ink:\s*#/, 'dark surfaces keep light muted text');
  assert.match(css, /\.steps li\s*\{[^}]*color:\s*var\(--text/, 'numbered steps use dark text on light pages');
  assert.match(css, /\.section-dark \.steps li\s*\{\s*color:\s*var\(--silver\)/, 'numbered steps stay light on dark sections');
  assert.match(css, /@media \(min-width: 1280px\) and \(max-width: 1439px\)/, '1280px laptops keep the full desktop menu with tighter spacing');
  assert.match(css, /@media \(max-width: 1279px\)/, 'the desktop navigation collapses before it can overflow');
  assert.match(css, /\.hero-caption\s*\{[^}]*z-index:\s*3/, 'the hero caption sits above the hero image');
  assert.match(css, /overflow-x:\s*clip/, 'sticky header stays reliable without horizontal scrolling');
  const home = await h.newClient().get('/');
  assert.match(home.text, /class="kfy-support-label-text"/, 'the support button keeps a compact mobile label');
  assert.match(home.text, /href="\/delivery-check"[^>]*>Check Delivery<\/a>/, 'the utility bar keeps the Check Delivery link');
  assert.ok(home.text.indexOf('<section class="hero"') < home.text.indexOf('class="hero-media"'), 'the hero film sits inside the hero section so its scrim cannot cover the utility bar');
  const heroOpen = home.text.indexOf('<section class="hero"');
  const heroClose = home.text.indexOf('</section>', heroOpen);
  assert.ok(home.text.indexOf('class="hero-media"') < heroClose, 'the hero film closes with the hero section');
  assert.match(home.text, /mailto:support@kryofalcon\.com/, 'the utility bar keeps the support email link');
  assert.match(css, /\.topbar\s*\{[^}]*background:\s*#050f1c/, 'the utility bar keeps its solid dark navy background');
  assert.match(css, /\.topbar\s*\{[^}]*color:\s*#e8eff7/, 'the utility bar text is light and readable');
  const studioCss = fs.readFileSync('public/css/studio.css', 'utf8');
  assert.match(studioCss, /@media \(max-width: 980px\)[\s\S]*?\.studio-side\s*\{[^}]*position:\s*static/, 'the Studio panel is static on small screens');
  assert.match(studioCss, /\.studio-side\s*\{[^}]*top:\s*var\(--kfy-header-h/, 'the Studio panel sticks below the site header');
});
