'use strict';
/**
 * Automatic quotation engine: admin configuration, real arithmetic, saved
 * request, customer visibility, minimum cartons and honest pending states.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test('the quotation page loads with the saved minimum cartons', async () => {
  const c = h.newClient();
  const res = await c.get('/quotation');
  assert.equal(res.status, 200);
  assert.match(res.text, /Instant Quotation/);
  assert.match(res.text, /id="q-size"/);
  assert.match(res.text, /id="q-cartons"/);
});

test('a size without carton and price data shows the exact admin gaps, not a false total', async () => {
  const size = await h.db.one('SELECT id FROM bottle_sizes WHERE volume_ml = 200 AND deleted_at IS NULL');
  assert.ok(size, '200 ml exists');
  const res = await h.newClient().post('/api/quotation/estimate', {
    json: true,
    body: { sizeId: size.id, cartons: 20, pincode: '202001' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.ready, false);
  assert.equal(res.body.total, null);
  assert.ok(res.body.missing.some((m) => /Bottles per carton for 200 ml/.test(m)));
  assert.ok(res.body.missing.some((m) => /published filled product/.test(m)));
});

test('admin saves cartons per size and quotation settings, and the data persists', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const size = await h.db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 250 AND deleted_at IS NULL');
  const before = { carton: size.bottles_per_carton };

  const save = await admin.post('/admin/bottle-sizes/save', {
    form: {
      id: size.id, name: size.name, slug: size.slug, volume_ml: size.volume_ml,
      badge_text: size.badge_text || '', sort_order: size.sort_order, is_active: '1',
      bottles_per_carton: '24',
    },
  });
  assert.equal(save.status, 302);
  const after = await h.db.one('SELECT bottles_per_carton FROM bottle_sizes WHERE id = ?', [size.id]);
  assert.equal(Number(after.bottles_per_carton), 24, 'carton value persisted');

  const cfg = await admin.post('/admin/pricing/quotation-settings', {
    form: { min_cartons: '20', tax_rate: '18', valid_days: '7', tax_note: 'GST when configured' },
  });
  assert.equal(cfg.status, 302);
  const row = await h.db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'quotation_config'");
  const parsed = JSON.parse(row.setting_value);
  assert.equal(parsed.tax_rate, 18);
  assert.equal(parsed.min_cartons, 20);
});

test('the engine calculates goods, freight, tax and total from configured data, then saves a real quotation', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const size = await h.db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 250 AND deleted_at IS NULL');
  const product = await h.db.one('SELECT * FROM products WHERE bottle_size_id = ? AND product_kind = ? ORDER BY id LIMIT 1', [size.id, 'filled']);
  assert.ok(product, '250 ml product exists');
  const original = { ...product };
  await h.db.query("UPDATE products SET price_status='published', selling_price=10, discount_type=NULL, discount_value=NULL, customisation_price=2 WHERE id = ?", [product.id]);

  try {
    const estimate = await h.newClient().post('/api/quotation/estimate', {
      json: true,
      body: { sizeId: size.id, cartons: 20, pincode: '202001', customLabel: true },
    });
    assert.equal(estimate.status, 200);
    assert.equal(estimate.body.ready, true, JSON.stringify(estimate.body.missing));
    assert.equal(estimate.body.bottlesPerCarton, 24);
    assert.equal(estimate.body.bottles, 480);
    assert.equal(estimate.body.unitPrice, 10, 'published bottle price');
    assert.equal(estimate.body.customCost, 2, 'admin-configured custom label cost');
    assert.equal(estimate.body.goods, 5760);
    assert.equal(estimate.body.freight, 310, 'base 150 + 20 cartons × 8');
    assert.equal(estimate.body.taxRate, 18);
    assert.equal(estimate.body.tax, 1092.6);
    assert.equal(estimate.body.total, 7162.6);

    const customer = h.newClient();
    await h.verifiedCustomer(customer, `quote${h.UNIQUE}@example.com`);
    const saved = await customer.post('/api/quotation/request', {
      json: true,
      body: { sizeId: size.id, cartons: 20, pincode: '202001', customLabel: true },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.match(saved.body.quoteNumber, /^KFY-Q-\d{4}-\d{5}$/);

    const quote = await h.db.one('SELECT * FROM quotations WHERE id = ?', [saved.body.id]);
    assert.equal(quote.status, 'requested');
    assert.equal(Number(quote.total), 7162.6);
    assert.ok(quote.valid_until, 'validity saved');
    const item = await h.db.one('SELECT * FROM quotation_items WHERE quotation_id = ?', [saved.body.id]);
    assert.equal(Number(item.quantity), 20);
    assert.equal(item.unit, 'carton');
    const snap = await h.db.one('SELECT * FROM quotation_revisions WHERE quotation_id = ? AND revision = 1', [saved.body.id]);
    assert.ok(snap, 'historical snapshot saved');

    const mine = await customer.get('/api/account/quotations', { json: true });
    assert.equal(mine.status, 200);
    assert.ok(mine.body.items.some((q) => q.id === saved.body.id), 'customer dashboard lists the quotation');

    await h.db.query('UPDATE quotations SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [saved.body.id]);
  } finally {
    await h.db.query(
      `UPDATE products SET price_status=?, selling_price=?, discount_type=?, discount_value=?, customisation_price=? WHERE id=?`,
      [original.price_status, original.selling_price, original.discount_type, original.discount_value, original.customisation_price, original.id]
    );
    await h.db.query('UPDATE bottle_sizes SET bottles_per_carton = ? WHERE id = ?', [original.carton_qty === 24 ? 24 : (size.volume_ml === 1000 ? 12 : null), size.id]);
    await h.db.query(
      `INSERT INTO system_settings (setting_key, setting_value, group_name, description) VALUES ('quotation_config', ?, 'settings', 'Automatic quotation settings')
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [JSON.stringify({ min_cartons: 20, tax_rate: 0, valid_days: 7, tax_note: 'Tax applies only when the Admin sets a rate.' })]
    );
  }
});

test('a carton count below the minimum is rejected and an unknown PIN asks for manual confirmation', async () => {
  const size = await h.db.one('SELECT * FROM bottle_sizes WHERE volume_ml = 250 AND deleted_at IS NULL');
  const product = await h.db.one('SELECT * FROM products WHERE bottle_size_id = ? AND product_kind = ? ORDER BY id LIMIT 1', [size.id, 'filled']);
  const original = { ...product };
  await h.db.query("UPDATE products SET price_status='published', selling_price=10, customisation_price=NULL WHERE id = ?", [product.id]);
  try {
    const low = await h.newClient().post('/api/quotation/estimate', {
      json: true,
      body: { sizeId: size.id, cartons: 5, pincode: '202001' },
    });
    assert.equal(low.status, 200);
    assert.equal(low.body.ready, false);
    assert.equal(low.body.belowMinimum, true);
    assert.equal(low.body.total, null);

    const pin = await h.newClient().post('/api/quotation/estimate', {
      json: true,
      body: { sizeId: size.id, cartons: 20, pincode: '999999' },
    });
    assert.equal(pin.status, 200);
    assert.equal(pin.body.ready, false);
    assert.equal(pin.body.freight, null);
    assert.match(pin.body.pincodeMessage, /confirm delivery/i);
  } finally {
    await h.db.query('UPDATE products SET price_status=?, selling_price=?, customisation_price=? WHERE id=?',
      [original.price_status, original.selling_price, original.customisation_price, original.id]);
    await h.db.query('UPDATE bottle_sizes SET bottles_per_carton = NULL WHERE id = ?', [size.id]);
  }
});
