'use strict';
/** Catalogue & pricing: product API, price-on-request rule, bottle sizes, delivery calculator. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

test('product list never exposes a fake ₹0 price', async () => {
  const c = h.newClient();
  const res = await c.get('/api/products?limit=48', { json: true });
  assert.equal(res.status, 200);
  assert.ok(res.body.ok);
  assert.ok(res.body.meta.total >= 1, 'seeded products exist');
  for (const p of res.body.items) {
    assert.ok(['published', 'on_request'].includes(p.price.state), `${p.name}: valid price state`);
    if (p.price.state === 'on_request') assert.equal(p.price.value, null, 'on-request carries no value');
    if (p.price.state === 'published') assert.ok(p.price.value > 0, `${p.name}: published price must be > 0`);
    assert.notEqual(p.price.label, '₹0');
  }
});

test('product detail returns media, slabs and a price preview', async () => {
  const c = h.newClient();
  const list = await c.get('/api/products?limit=1', { json: true });
  const slug = list.body.items[0].slug;
  const res = await c.get(`/api/products/${slug}`, { json: true });
  assert.equal(res.status, 200);
  assert.ok(res.body.ok);
  assert.equal(res.body.product.slug, slug);
  assert.ok(Array.isArray(res.body.product.media));
  assert.ok(res.body.product.moqPricePreview !== undefined);
});

test('public product page renders', async () => {
  const c = h.newClient();
  const list = await c.get('/api/products?limit=1', { json: true });
  const res = await c.get(`/products/${list.body.items[0].slug}`);
  assert.equal(res.status, 200);
});

test('admin can add and archive a bottle size without code changes', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const save = await admin.post('/admin/bottle-sizes/save', {
    form: { name: 'QA 750 ml', slug: `qa750${h.UNIQUE}`, volume_ml: '750', badge_text: 'QA', sort_order: '95', is_active: 'on' },
  });
  assert.equal(save.status, 302);
  const row = await db.one('SELECT id, is_active FROM bottle_sizes WHERE slug = ?', [`qa750${h.UNIQUE}`]);
  assert.ok(row && row.is_active === 1);

  // Immediately visible to the Studio API — no code changes.
  const meta = await h.newClient().get('/api/studio/meta', { json: true });
  assert.ok(meta.body.sizes.some((s) => s.volume_ml === 750), 'new size visible in Studio meta');

  const del = await admin.post(`/admin/bottle-sizes/${row.id}/delete`, {});
  assert.equal(del.status, 302);
  const after = await h.newClient().get('/api/studio/meta', { json: true });
  assert.ok(!after.body.sizes.some((s) => s.volume_ml === 750), 'archived size hidden again');
  const archived = await db.one('SELECT deleted_at FROM bottle_sizes WHERE id = ?', [row.id]);
  assert.ok(archived.deleted_at, 'soft-deleted, not dropped');
});

test('delivery calculator: invalid PIN, unknown PIN (manual quote) and rated PIN', async () => {
  const c = h.newClient();

  const invalid = await c.post('/api/delivery/estimate', { body: { pincode: '12', cartons: 5 }, json: true });
  assert.equal(invalid.status, 200);
  assert.equal(invalid.body.ok, false);
  assert.equal(invalid.body.available, false);

  const unknown = await c.post('/api/delivery/estimate', { body: { pincode: '999999', cartons: 5 }, json: true });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.ok, true);
  assert.equal(unknown.body.available, false);
  assert.equal(unknown.body.manualQuote, true, 'manual quotation fallback instead of invented distance');

  const pin = await db.one(
    `SELECT p.pincode FROM delivery_pincodes p
     JOIN delivery_cities c ON c.id = p.city_id
     JOIN delivery_rates r ON r.zone_id = c.zone_id AND r.is_active = 1
     WHERE p.is_active = 1 LIMIT 1`
  );
  const rated = await c.post('/api/delivery/estimate', {
    body: { pincode: pin.pincode, cartons: 10, weightKg: 120, transportType: 'standard' },
    json: true,
  });
  assert.equal(rated.status, 200);
  assert.equal(rated.body.ok, true);
  assert.ok(rated.body.available === true || rated.body.manualQuote === true, 'zone resolved or manual quote offered');
  if (rated.body.available) {
    assert.ok(Number.isFinite(rated.body.estimatedCharge) && rated.body.estimatedCharge >= 0, 'numeric freight estimate');
    assert.ok(rated.body.etaDays, 'ETA band returned');
  }
});

test('cart requires a signed-in customer', async () => {
  const c = h.newClient();
  const res = await c.get('/api/cart', { json: true });
  assert.equal(res.status, 401);
  const post = await c.post('/api/cart/items', { body: { productId: 1, qty: 1 }, json: true });
  assert.equal(post.status, 401);
});
