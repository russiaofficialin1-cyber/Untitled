'use strict';
/**
 * End-to-end business workflow:
 * enquiry → quotation → order → 50% ADVANCE GATE → payment proof → manual verification →
 * production order → stage flow → cancellation restriction → inventory → quality/batch → emails.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

const EMAIL = `qa-flow-${h.UNIQUE}@example.com`;
const SUBJECT = `QA Workflow Enquiry ${h.UNIQUE}`;

let customerId = null;
let enquiryId = null;
let quoteId = null;
let orderId = null;
let paymentId = null;
let productionId = null;

test('customer enquiry reaches the CRM and admin enquiry view', async () => {
  const c = h.newClient();
  await h.verifiedCustomer(c, EMAIL);
  customerId = (await db.one('SELECT id FROM users WHERE email = ?', [EMAIL])).id;

  const res = await c.post('/enquiry', {
    body: {
      type: 'bulk',
      subject: SUBJECT,
      message: 'QA workflow test enquiry for bulk bottled water supply.',
      contact_name: 'QA Flow Tester',
      contact_email: EMAIL,
      contact_phone: '9800000002',
      company: 'QA Flow Co',
      city: 'Aligarh',
      pincode: '202001',
      quantity_hint: '500 cartons',
    },
    json: true,
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.ok);
  assert.match(res.body.reference, /^KFY-ENQ-\d{5}$/);

  enquiryId = (await db.one('SELECT id FROM enquiries WHERE subject = ?', [SUBJECT])).id;
  const lead = await db.one('SELECT id FROM crm_leads WHERE enquiry_id = ?', [enquiryId]);
  assert.ok(lead, 'CRM lead auto-created');

  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');
  const list = await admin.get('/admin/enquiries');
  assert.equal(list.status, 200);
  const detail = await admin.get(`/admin/enquiries/${enquiryId}`);
  assert.equal(detail.status, 200, 'enquiry detail renders with data');
  assert.match(detail.text, /QA Flow Tester/);
});

test('admin creates and sends a quotation from the enquiry', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const save = await admin.post('/admin/quotations/save', {
    form: {
      user_id: String(customerId),
      enquiryId: String(enquiryId),
      valid_until: '2027-03-31',
      'item_desc[]': '500 ml custom-label bottled water',
      'item_size[]': '2',
      'item_qty[]': '10',
      'item_price[]': '100',
      'item_label[]': 'full-colour',
      discount_type: 'percent',
      discount_value: '0',
      freight: '0',
      other_charges: '0',
      tax_rate: '0',
      terms: 'QA test terms',
      notes: 'QA test quotation',
    },
  });
  assert.equal(save.status, 302);
  quoteId = h.idFromLocation(save, /\/admin\/quotations\/(\d+)\/edit/);
  assert.ok(quoteId, 'redirected to quotation editor');

  const quote = await db.one('SELECT * FROM quotations WHERE id = ?', [quoteId]);
  assert.equal(quote.status, 'draft');
  assert.equal(Number(quote.subtotal), 1000, 'line totals computed (10 × ₹100)');
  assert.equal(Number(quote.total), 1000);

  const edit = await admin.get(`/admin/quotations/${quoteId}/edit`);
  assert.equal(edit.status, 200);

  const pdf = await admin.get(`/admin/quotations/${quoteId}/pdf`);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers['content-type'] || '', /pdf/);

  // Mark accepted, then convert to order (50% advance computed server-side).
  const resp = await admin.post(`/admin/quotations/${quoteId}/record-response`, { form: { decision: 'accepted' } });
  assert.equal(resp.status, 302);
  const created = await admin.post(`/admin/quotations/${quoteId}/create-order`, {});
  assert.equal(created.status, 302);
  orderId = h.idFromLocation(created, /\/admin\/orders\/(\d+)/);
  assert.ok(orderId, 'order created from accepted quotation');

  const order = await db.one('SELECT * FROM orders WHERE id = ?', [orderId]);
  assert.equal(order.status, 'advance_payment_pending');
  assert.equal(Number(order.advance_amount), 500, '50% of ₹1000');
  assert.equal(order.advance_verified_at, null);
  assert.ok(order.order_number.startsWith('KFY-ORD-'));

  const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
  assert.equal(items.length, 1);
  assert.equal(items[0].quantity, 10);

  const dup = await admin.post(`/admin/quotations/${quoteId}/create-order`, { json: true });
  assert.equal(dup.status, 409, 'one order per quotation');
});

test('HARD GATE: production is blocked until the 50% advance is verified', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  // No production order may be created.
  const po = await admin.post('/admin/production', { form: { orderId: String(orderId), plannedQty: '10' }, json: true });
  assert.equal(po.status, 409);
  assert.match(po.body.error, /50% advance/i);

  // No status transition into production either.
  const st = await admin.post(`/admin/orders/${orderId}/status`, { form: { status: 'production_pending' }, json: true });
  assert.ok([409, 422].includes(st.status), `transition blocked (got ${st.status})`);
  const still = await db.one('SELECT status, advance_verified_at FROM orders WHERE id = ?', [orderId]);
  assert.equal(still.status, 'advance_payment_pending');
  assert.equal(still.advance_verified_at, null);

  const detail = await admin.get(`/admin/orders/${orderId}`);
  assert.equal(detail.status, 200, 'order detail renders with items/history/payments');
});

test('customer submits advance payment proof — status stays unverified until admin checks it', async () => {
  const c = h.newClient();
  const login = await c.post('/login', { form: { email: EMAIL, password: 'Qa-Passw0rd-2026' } });
  assert.equal(login.status, 302);

  const mine = await c.get('/api/account/orders', { json: true });
  assert.equal(mine.status, 200);
  assert.ok(mine.body.items.some((o) => o.id === orderId), 'customer sees their order');

  const pay = await c.post('/api/account/payments', {
    fields: { orderId: String(orderId), amount: '500', method: 'upi', type: 'advance', referenceNo: `QA-REF-${h.UNIQUE}` },
    attach: [{ field: 'proof', data: h.PNG_1x1, filename: 'payment-proof.png' }],
    json: true,
  });
  assert.equal(pay.status, 200);
  assert.ok(pay.body.ok);
  paymentId = pay.body.paymentId;

  const payment = await db.one('SELECT * FROM payments WHERE id = ?', [paymentId]);
  assert.equal(payment.status, 'proof_submitted', 'uploading a screenshot never auto-marks payment received');
  const proof = await db.one('SELECT * FROM payment_proofs WHERE payment_id = ?', [paymentId]);
  assert.ok(proof && proof.file_path, 'proof file stored privately');

  const order = await db.one('SELECT status FROM orders WHERE id = ?', [orderId]);
  assert.equal(order.status, 'advance_payment_pending', 'order unchanged after proof upload');
});

test('admin verifies the payment → order unlocks production', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const list = await admin.get('/admin/payments');
  assert.equal(list.status, 200);

  const wrong = await admin.post(`/admin/payments/${paymentId}/verify`, { body: { decision: 'nonsense' }, json: true });
  assert.equal(wrong.status, 422);

  const verify = await admin.post(`/admin/payments/${paymentId}/verify`, { body: { decision: 'verified', note: 'QA verified' }, json: true });
  assert.equal(verify.status, 200);
  assert.equal(verify.body.status, 'verified');
  assert.equal(verify.body.orderAdvanceVerified, true, 'advance satisfied → order unlocked');

  const order = await db.one('SELECT status, advance_verified_at, advance_verified_by FROM orders WHERE id = ?', [orderId]);
  assert.equal(order.status, 'advance_verified');
  assert.ok(order.advance_verified_at);
  assert.ok(order.advance_verified_by);

  const tx = await db.all("SELECT * FROM payment_transactions WHERE payment_id = ? AND status = 'verified'", [paymentId]);
  assert.equal(tx.length, 1, 'transaction recorded with idempotency key');
  assert.ok(tx[0].idempotency_key);

  const again = await admin.post(`/admin/payments/${paymentId}/verify`, { body: { decision: 'verified' }, json: true });
  assert.equal(again.status, 409, 'double verification rejected');
});

test('production order created and stage flow mirrors onto the order status', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const create = await admin.post('/admin/production', { form: { orderId: String(orderId), plannedQty: '10', priority: 'normal' } });
  assert.equal(create.status, 302);
  const po = await db.one('SELECT * FROM production_orders WHERE order_id = ?', [orderId]);
  assert.ok(po, 'production order exists');
  assert.equal(po.status, 'planned');
  productionId = po.id;

  const order = await db.one('SELECT status FROM orders WHERE id = ?', [orderId]);
  assert.equal(order.status, 'production_pending', 'auto-advanced after production order creation');

  const dup = await admin.post('/admin/production', { form: { orderId: String(orderId), plannedQty: '10' }, json: true });
  assert.equal(dup.status, 409, 'no duplicate production orders');

  const page = await admin.get('/admin/production');
  assert.equal(page.status, 200);
  const detail = await admin.get(`/admin/production/${productionId}`);
  assert.equal(detail.status, 200, 'production detail renders');

  // Start production, then walk the stages: filling → capping → quality check.
  const start = await admin.post(`/admin/orders/${orderId}/status`, { form: { status: 'production_started' }, json: true });
  assert.equal(start.status, 200);

  const stages = await db.all('SELECT id, slug FROM production_stages ORDER BY sort_order');
  const bySlug = Object.fromEntries(stages.map((s) => [s.slug, s.id]));
  for (const [slug, orderStatus] of [['filling', 'filling'], ['capping', 'capping'], ['quality-check', 'quality_check']]) {
    const res = await admin.post(`/admin/production/${productionId}/stage`, {
      body: { stageId: String(bySlug[slug]), status: 'in_progress', qty: '10' },
      json: true,
    });
    assert.equal(res.status, 200, `stage ${slug} accepted`);
    const o = await db.one('SELECT status FROM orders WHERE id = ?', [orderId]);
    assert.equal(o.status, orderStatus, `stage ${slug} mirrors order → ${orderStatus}`);
  }

  const history = await db.all('SELECT to_status FROM order_status_history WHERE order_id = ? ORDER BY id', [orderId]);
  const chain = history.map((r) => r.to_status);
  assert.ok(chain.includes('advance_payment_pending'));
  assert.ok(chain.includes('advance_verified'));
  assert.ok(chain.includes('production_pending'));
  assert.ok(chain.includes('production_started'));
  assert.ok(chain.includes('quality_check'), 'full status history recorded');
});

test('cancellation is refused once production has started', async () => {
  const c = h.newClient();
  await c.post('/login', { form: { email: EMAIL, password: 'Qa-Passw0rd-2026' } });

  const res = await c.post(`/api/account/orders/${orderId}/cancellation`, {
    body: { reason: 'QA: customer changed their mind after production started' },
    json: true,
  });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /Production has started/i);
  const reqs = await db.all('SELECT * FROM order_cancellation_requests WHERE order_id = ?', [orderId]);
  assert.equal(reqs.length, 0, 'no cancellation request recorded when refused');
});

test('inventory: stock movements with insufficient-stock protection', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const sku = `QA-INV-${h.UNIQUE}`;
  const save = await admin.post('/admin/inventory/items', {
    form: { name: 'QA Caps 28mm', sku, unit: 'pcs', opening_stock: '100', reorder_level: '20', is_active: 'on' },
  });
  assert.equal(save.status, 302);
  const item = await db.one('SELECT * FROM inventory_items WHERE sku = ?', [sku]);
  assert.ok(item);
  assert.equal(Number(item.current_stock), 100);

  const out = await admin.post('/admin/inventory/movements', {
    form: { item_id: String(item.id), direction: 'out', qty: '30', reason: 'production', reference: `QA-${h.UNIQUE}` },
  });
  assert.equal(out.status, 302);
  const after = await db.one('SELECT current_stock FROM inventory_items WHERE id = ?', [item.id]);
  assert.equal(Number(after.current_stock), 70);

  const tooMuch = await admin.post('/admin/inventory/movements', {
    form: { item_id: String(item.id), direction: 'out', qty: '5000', reason: 'production' },
    json: true,
  });
  assert.equal(tooMuch.status, 409, 'negative stock blocked');
  const movement = await db.one('SELECT COUNT(*) AS c FROM stock_movements WHERE item_id = ?', [item.id]);
  assert.equal(movement.c, 1, 'only the valid movement persisted');

  const page = await admin.get('/admin/inventory');
  assert.equal(page.status, 200);
});

test('quality: batch creation, passing check, failing check quarantines the batch', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');

  const batchRes = await admin.post('/admin/quality/batches', {
    form: {
      production_order_id: String(productionId),
      bottle_size_id: '2',
      quantity_produced: '10',
      quantity_rejected: '1',
      source_note: 'QA test batch',
      notes: 'Automated QA batch',
    },
  });
  assert.equal(batchRes.status, 302);
  const batch = await db.one('SELECT * FROM production_batches WHERE production_order_id = ? ORDER BY id DESC LIMIT 1', [productionId]);
  assert.ok(batch);
  assert.match(batch.batch_number, /^KFY-BATCH-\d{4}-\d{4}$/);
  assert.ok(batch.best_before, 'best-before computed');

  const link = await db.one('SELECT * FROM batch_order_links WHERE batch_id = ? AND order_id = ?', [batch.id, orderId]);
  assert.ok(link, 'batch ↔ order traceability link');

  const pass = await admin.post('/admin/quality/checks', {
    form: { batch_id: String(batch.id), check_type: 'finished', result: 'pass', checked_by: 'QA Lab', lab_name: 'QA Testing Lab' },
  });
  assert.equal(pass.status, 302);

  const fail = await admin.post('/admin/quality/checks', {
    form: { batch_id: String(batch.id), check_type: 'periodic_micro', result: 'fail', checked_by: 'QA Lab', remarks: 'QA: simulated failure' },
  });
  assert.equal(fail.status, 302);
  const after = await db.one('SELECT status FROM production_batches WHERE id = ?', [batch.id]);
  assert.equal(after.status, 'quarantined', 'failed quality check quarantines the batch');

  const page = await admin.get('/admin/quality');
  assert.equal(page.status, 200);
});

test('order status changes email the customer and invoice is downloadable', async () => {
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');
  const mails = await db.all(
    "SELECT subject FROM email_logs WHERE recipient = ? AND subject LIKE '%Order KFY-ORD%update%'",
    [EMAIL]
  );
  assert.ok(mails.length >= 1, 'customer received order update emails');

  const c = h.newClient();
  await c.post('/login', { form: { email: EMAIL, password: 'Qa-Passw0rd-2026' } });
  const inv = await c.get(`/api/account/orders/${orderId}/invoice`, { json: true });
  assert.equal(inv.status, 200);
  assert.match(inv.headers['content-type'] || '', /pdf/, 'invoice is a PDF');
});
