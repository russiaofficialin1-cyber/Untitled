'use strict';
/** Customer portal API — everything scoped to the signed-in customer. */
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const config = require('../../config');
const { requireCustomer } = require('../../middleware/auth');
const { validate, str, email: vEmail, phone: vPhone, pincode: vPin, int: vInt, sanitizeText } = require('../../middleware/validate');
const { audit, inr, canTransition } = require('../../lib/utils');
const { isValidUsername, isUsernameAvailable } = require('../../lib/uid');
const geo = require('../../lib/geo');
const { quotationPdf, invoicePdf } = require('../../lib/pdf');
const { upload, verifyUpload } = require('../../middleware/uploads');
const emailLib = require('../../lib/email');

const router = express.Router();
router.use(requireCustomer);

function uid(req) { return req.session.userId; }

/* ------------------------------ Profile ------------------------------ */

router.get('/me', async (req, res, next) => {
  try {
    const user = await db.one('SELECT id, uid, username, email, status, email_verified_at, created_at, last_login_at FROM users WHERE id = ?', [uid(req)]);
    const profile = await db.one(
      `SELECT p.*, c.name AS category_name FROM user_profiles p
       LEFT JOIN customer_categories c ON c.id = p.category_id WHERE p.user_id = ?`, [uid(req)]);
    res.json({ ok: true, user, profile });
  } catch (err) { next(err); }
});

/** Username availability check (signed-in customers only). */
router.get('/username-available', async (req, res, next) => {
  try {
    const candidate = String(req.query.u || '').trim().toLowerCase();
    if (!isValidUsername(candidate)) {
      return res.json({ ok: true, available: false, reason: '3–30 letters, numbers, dot, dash or underscore; start and end with a letter or number' });
    }
    res.json({ ok: true, available: await isUsernameAvailable(candidate, uid(req)) });
  } catch (err) { next(err); }
});

function normalizedAddress(input) {
  const country = input.country ? (geo.countryByName(input.country) || geo.countryByCode(input.country)) : geo.countryByCode('IN');
  if (!country) throw Object.assign(new Error('Select a valid country from the list.'), { status: 422 });
  let state = input.state ? String(input.state).trim() : '';
  const countryStates = geo.statesForCountryCode(country.code);
  if (state && countryStates.length) {
    const canonical = geo.canonicalState(country.code, state);
    if (!canonical) throw Object.assign(new Error(`Select a valid state or province for ${country.name}.`), { status: 422 });
    state = canonical;
  }
  const check = geo.validatePostalCode(country.code, input.pincode || '');
  if (!check.ok) throw Object.assign(new Error(check.message), { status: 422 });
  return { country: country.name, state, pincode: check.value };
}

router.put('/me', async (req, res, next) => {
  try {
    const data = validate(req.body, {
      full_name: (v) => str(v, { max: 160, min: 2, required: true }),
      first_name: (v) => str(v, { max: 80 }),
      last_name: (v) => str(v, { max: 80 }),
      username: (v) => str(v, { max: 30 }),
      phone: vPhone,
      country_code: (v) => {
        const s = String(v || '+91').trim();
        if (!/^\+\d{1,4}$/.test(s)) return { error: 'valid country calling code' };
        return { value: s };
      },
      company_name: (v) => str(v, { max: 190 }),
      website: (v) => str(v, { max: 190 }),
      category: (v) => str(v, { max: 80 }),
      address_line1: (v) => str(v, { max: 255 }),
      address_line2: (v) => str(v, { max: 255 }),
      city: (v) => str(v, { max: 120 }),
      state: (v) => str(v, { max: 120 }),
      country: (v) => str(v, { max: 120 }),
      pincode: (v) => str(v, { max: 20 }),
    });

    const geoAddress = normalizedAddress({ country: data.country, state: data.state, pincode: data.pincode });

    if (data.username) {
      const candidate = data.username.toLowerCase();
      if (!isValidUsername(candidate)) {
        return res.status(422).json({ ok: false, error: 'Username: 3–30 letters, numbers, dot, dash or underscore; start and end with a letter or number.' });
      }
      if (!(await isUsernameAvailable(candidate, uid(req)))) {
        return res.status(409).json({ ok: false, error: 'That username is already taken.' });
      }
      await db.query('UPDATE users SET username = ? WHERE id = ?', [candidate, uid(req)]);
    }

    await db.query(
      `INSERT INTO user_profiles (user_id, full_name, first_name, last_name, phone, country_code, company_name, website, category_id,
         address_line1, address_line2, city, state, country, pincode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM customer_categories WHERE slug = ? LIMIT 1), ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), first_name = VALUES(first_name), last_name = VALUES(last_name),
         phone = VALUES(phone), country_code = VALUES(country_code), company_name = VALUES(company_name), website = VALUES(website),
         category_id = VALUES(category_id), address_line1 = VALUES(address_line1), address_line2 = VALUES(address_line2),
         city = VALUES(city), state = VALUES(state), country = VALUES(country), pincode = VALUES(pincode)`,
      [uid(req), data.full_name, data.first_name || null, data.last_name || null, data.phone || null,
        data.country_code || '+91', data.company_name || null, data.website || null, data.category || null,
        data.address_line1 || null, data.address_line2 || null, data.city || null,
        geoAddress.state || null, geoAddress.country, geoAddress.pincode || null]
    );
    await audit({ actorType: 'customer', actorId: uid(req), action: 'profile_update', ip: req.ip });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Profile photo ------------------------------ */

router.post('/me/avatar', (req, res, next) => {
  upload.single('avatar')(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      if (!req.file) return res.status(422).json({ ok: false, error: 'Choose an image file.' });
      await verifyUpload({ allowed: ['image'], purpose: 'avatar' })(req, res, async (e) => {
        if (e) throw e;
        await db.query(
          `INSERT INTO user_profiles (user_id, avatar_path) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE avatar_path = VALUES(avatar_path)`,
          [uid(req), req.file.relPath]
        );
        await audit({ actorType: 'customer', actorId: uid(req), action: 'avatar_update', ip: req.ip });
        res.json({ ok: true, path: req.file.relPath });
      });
    } catch (e) { next(e); }
  });
});

router.delete('/me/avatar', async (req, res, next) => {
  try {
    await db.query('UPDATE user_profiles SET avatar_path = NULL WHERE user_id = ?', [uid(req)]);
    await audit({ actorType: 'customer', actorId: uid(req), action: 'avatar_remove', ip: req.ip });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Addresses ------------------------------ */

router.get('/addresses', async (req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM user_addresses WHERE user_id = ? AND deleted_at IS NULL ORDER BY is_default DESC, id DESC', [uid(req)]);
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.post('/addresses', async (req, res, next) => {
  try {
    const data = validate(req.body, {
      label: (v) => ({ value: ['Home', 'Office', 'Warehouse', 'Site', 'Other'].includes(v) ? v : 'Home' }),
      contact_name: (v) => str(v, { max: 160 }),
      phone: vPhone,
      country: (v) => str(v, { max: 120 }),
      address_line1: (v) => str(v, { max: 255, required: true }),
      address_line2: (v) => str(v, { max: 255 }),
      city: (v) => str(v, { max: 120, required: true }),
      state: (v) => str(v, { max: 120 }),
      pincode: (v) => str(v, { max: 20, required: true }),
      is_default: (v) => ({ value: v === true || v === 'true' || v === '1' }),
    });
    const geoAddress = normalizedAddress({ country: data.country, state: data.state, pincode: data.pincode });
    if (!geoAddress.state) {
      return res.status(422).json({ ok: false, error: 'Enter or select the state, province or region.' });
    }
    if (data.is_default) await db.query('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [uid(req)]);
    const [r] = await db.query(
      'INSERT INTO user_addresses (user_id, label, contact_name, phone, address_line1, address_line2, city, state, country, pincode, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [uid(req), data.label, data.contact_name || null, data.phone || null, data.address_line1, data.address_line2 || null,
        data.city, geoAddress.state, geoAddress.country, geoAddress.pincode, data.is_default ? 1 : 0]
    );
    res.json({ ok: true, id: r.insertId });
  } catch (err) { next(err); }
});

router.put('/addresses/:id', async (req, res, next) => {
  try {
    const addr = await db.one('SELECT * FROM user_addresses WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.params.id, uid(req)]);
    if (!addr) return res.status(404).json({ ok: false, error: 'Address not found.' });
    const data = validate(req.body, {
      label: (v) => ({ value: ['Home', 'Office', 'Warehouse', 'Site', 'Other'].includes(v) ? v : addr.label }),
      contact_name: (v) => str(v, { max: 160 }),
      phone: vPhone,
      country: (v) => str(v, { max: 120 }),
      address_line1: (v) => str(v, { max: 255, required: true }),
      address_line2: (v) => str(v, { max: 255 }),
      city: (v) => str(v, { max: 120, required: true }),
      state: (v) => str(v, { max: 120 }),
      pincode: (v) => str(v, { max: 20, required: true }),
      is_default: (v) => ({ value: v === true || v === 'true' || v === '1' }),
    });
    const geoAddress = normalizedAddress({
      country: data.country || addr.country || 'India',
      state: data.state || addr.state,
      pincode: data.pincode,
    });
    if (data.is_default) await db.query('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [uid(req)]);
    await db.query(
      `UPDATE user_addresses SET label=?, contact_name=?, phone=?, address_line1=?, address_line2=?, city=?, state=?, country=?, pincode=?, is_default=? WHERE id=? AND user_id=?`,
      [data.label, data.contact_name || null, data.phone || null, data.address_line1, data.address_line2 || null,
        data.city, geoAddress.state, geoAddress.country, geoAddress.pincode, data.is_default ? 1 : 0, req.params.id, uid(req)]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/addresses/:id', async (req, res, next) => {
  try {
    await db.query('UPDATE user_addresses SET deleted_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ?', [req.params.id, uid(req)]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Logo library ------------------------------ */

router.get('/logos', async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT id, original_name, file_path, mime_type, created_at FROM uploaded_files
       WHERE owner_type = 'customer' AND owner_id = ? AND purpose = 'logo' AND deleted_at IS NULL ORDER BY id DESC`,
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.post('/logos', (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      await verifyUpload({ allowed: ['image'], purpose: 'logo' })(req, res, async (e) => {
        if (e) throw e;
        res.json({ ok: true, id: req.file.recordId, path: req.file.relPath, name: req.file.originalname });
      });
    } catch (e) { next(e); }
  });
});

router.delete('/logos/:id', async (req, res, next) => {
  try {
    await db.query("UPDATE uploaded_files SET deleted_at = UTC_TIMESTAMP() WHERE id = ? AND owner_type = 'customer' AND owner_id = ? AND purpose = 'logo'",
      [req.params.id, uid(req)]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Enquiries ------------------------------ */

router.get('/enquiries', async (req, res, next) => {
  try {
    const rows = await db.all(
      'SELECT id, type, subject, status, created_at FROM enquiries WHERE user_id = ? ORDER BY id DESC LIMIT 100',
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.get('/enquiries/:id', async (req, res, next) => {
  try {
    const e = await db.one('SELECT * FROM enquiries WHERE id = ? AND user_id = ?', [req.params.id, uid(req)]);
    if (!e) return res.status(404).json({ ok: false, error: 'Enquiry not found.' });
    const messages = await db.all('SELECT sender_type, message, created_at FROM enquiry_messages WHERE enquiry_id = ? ORDER BY id', [e.id]);
    res.json({ ok: true, enquiry: e, messages });
  } catch (err) { next(err); }
});

router.post('/enquiries/:id/messages', async (req, res, next) => {
  try {
    const e = await db.one('SELECT id FROM enquiries WHERE id = ? AND user_id = ?', [req.params.id, uid(req)]);
    if (!e) return res.status(404).json({ ok: false, error: 'Enquiry not found.' });
    const message = validate(req.body, { message: (v) => str(sanitizeText(v), { max: 4000, min: 2, required: true }) });
    await db.query('INSERT INTO enquiry_messages (enquiry_id, sender_type, sender_id, message) VALUES (?, "customer", ?, ?)',
      [e.id, uid(req), message.message]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Quotations ------------------------------ */

router.get('/quotations', async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT id, quote_number, status, total, currency, valid_until, revision, created_at, responded_at
       FROM quotations WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC`,
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.get('/quotations/:id', async (req, res, next) => {
  try {
    const q = await db.one('SELECT * FROM quotations WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.params.id, uid(req)]);
    if (!q) return res.status(404).json({ ok: false, error: 'Quotation not found.' });
    const items = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order, id', [q.id]);
    res.json({ ok: true, quotation: q, items });
  } catch (err) { next(err); }
});

router.post('/quotations/:id/respond', async (req, res, next) => {
  try {
    const q = await db.one('SELECT * FROM quotations WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.params.id, uid(req)]);
    if (!q) return res.status(404).json({ ok: false, error: 'Quotation not found.' });
    if (!['sent', 'viewed'].includes(q.status)) return res.status(409).json({ ok: false, error: 'This quotation is no longer awaiting a response.' });
    const decision = ['accepted', 'rejected'].includes(req.body.decision) ? req.body.decision : null;
    if (!decision) return res.status(422).json({ ok: false, error: 'Decision must be accepted or rejected.' });
    const comments = sanitizeText(req.body.comments) || null;
    await db.query('UPDATE quotations SET status = ?, responded_at = UTC_TIMESTAMP(), notes = ? WHERE id = ?',
      [decision, comments, q.id]);
    await audit({ actorType: 'customer', actorId: uid(req), action: `quotation_${decision}`, entityId: q.id, ip: req.ip });
    if (decision === 'accepted') {
      // Advance payment step opens automatically.
      const [r] = await db.query(
        `INSERT INTO orders (order_number, user_id, quotation_id, status, subtotal, discount_amount, tax_amount, other_charges, total,
            advance_percent, advance_amount, balance_amount, delivery_charge)
         VALUES (?, ?, ?, 'advance_payment_pending', ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [await nextOrderNumber(), uid(req), q.id, q.subtotal, q.discount_amount, q.tax_amount, q.other_charges, q.total,
          50, Number((q.total * 0.5).toFixed(2)), Number((q.total - q.total * 0.5).toFixed(2))]
      );
      const items = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ?', [q.id]);
      for (const it of items) {
        await db.query(
          'INSERT INTO order_items (order_id, bottle_size_id, description, quantity, unit_price, amount) VALUES (?, ?, ?, ?, ?, ?)',
          [r.insertId, it.bottle_size_id, it.description, it.quantity, it.unit_price, it.amount]
        );
      }
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, NULL, ?, ?, "customer", ?)',
        [r.insertId, 'advance_payment_pending', `Quotation ${q.quote_number} accepted`, uid(req)]);
      await emailLib.sendMail({
        to: req.session.user.email,
        ...emailLib.brandLayout('Quotation accepted', `Your quotation ${q.quote_number} has been accepted. Please upload proof of the 50% advance payment from your dashboard — production begins after verification.`),
      });
      return res.json({ ok: true, decision, orderId: r.insertId, message: 'Quotation accepted — please upload proof of the 50% advance payment.' });
    }
    res.json({ ok: true, decision, message: 'Quotation declined. Our team can prepare a revision if you need one.' });
  } catch (err) { next(err); }
});

async function nextOrderNumber() {
  const row = await db.one("SELECT order_number FROM orders WHERE order_number LIKE 'KFY-ORD-%' ORDER BY id DESC LIMIT 1");
  let seq = 1;
  if (row) { const m = row.order_number.match(/(\d+)$/); if (m) seq = parseInt(m[1], 10) + 1; }
  return `KFY-ORD-${new Date().getUTCFullYear()}-${String(seq).padStart(5, '0')}`;
}

router.get('/quotations/:id/pdf', async (req, res, next) => {
  try {
    const q = await db.one(
      `SELECT q.*, u.email AS customer_email, p.full_name AS customer_name, p.company_name AS customer_company
       FROM quotations q JOIN users u ON u.id = q.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE q.id = ? AND q.user_id = ? AND q.deleted_at IS NULL`,
      [req.params.id, uid(req)]
    );
    if (!q) return res.status(404).json({ ok: false, error: 'Quotation not found.' });
    const items = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order, id', [q.id]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${q.quote_number}.pdf"`);
    const doc = quotationPdf(q, items);
    doc.pipe(res);
    doc.end();
  } catch (err) { next(err); }
});

/* ------------------------------ Orders ------------------------------ */

router.get('/orders', async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT id, order_number, status, total, advance_amount, advance_verified_at, created_at, updated_at
       FROM orders WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC`,
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    const o = await db.one('SELECT * FROM orders WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.params.id, uid(req)]);
    if (!o) return res.status(404).json({ ok: false, error: 'Order not found.' });
    const [items, history, payments, shipments, batch] = await Promise.all([
      db.all('SELECT * FROM order_items WHERE order_id = ?', [o.id]),
      db.all('SELECT from_status, to_status, note, actor_type, created_at FROM order_status_history WHERE order_id = ? ORDER BY id', [o.id]),
      db.all('SELECT id, type, amount, method, reference_no, status, paid_at, verified_at, created_at FROM payments WHERE order_id = ? ORDER BY id', [o.id]),
      db.all('SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC', [o.id]),
      db.one(`SELECT b.batch_number, b.manufactured_on, b.best_before FROM batch_order_links l
              JOIN production_batches b ON b.id = l.batch_id WHERE l.order_id = ? LIMIT 1`, [o.id]),
    ]);
    res.json({ ok: true, order: o, items, history, payments, shipments, batch });
  } catch (err) { next(err); }
});

router.get('/orders/:id/invoice', async (req, res, next) => {
  try {
    const o = await db.one(
      `SELECT o.*, u.email AS customer_email, p.full_name AS customer_name
       FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE o.id = ? AND o.user_id = ? AND o.deleted_at IS NULL`,
      [req.params.id, uid(req)]
    );
    if (!o) return res.status(404).json({ ok: false, error: 'Order not found.' });
    const [items, payments] = await Promise.all([
      db.all('SELECT * FROM order_items WHERE order_id = ?', [o.id]),
      db.all('SELECT * FROM payments WHERE order_id = ? ORDER BY id', [o.id]),
    ]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${o.order_number}-invoice.pdf"`);
    const doc = invoicePdf(o, items, payments);
    doc.pipe(res);
    doc.end();
  } catch (err) { next(err); }
});

router.post('/orders/:id/cancellation', async (req, res, next) => {
  try {
    const o = await db.one('SELECT * FROM orders WHERE id = ? AND user_id = ?', [req.params.id, uid(req)]);
    if (!o) return res.status(404).json({ ok: false, error: 'Order not found.' });
    if (o.status === 'cancelled') return res.status(409).json({ ok: false, error: 'This order is already cancelled.' });
    if (['production_started', 'filling', 'capping', 'quality_check', 'packaging', 'dispatch_ready', 'dispatched', 'delivered'].includes(o.status)) {
      return res.status(409).json({ ok: false, error: 'Production has started — normal cancellation is not accepted once custom printing begins. Please raise a complaint if there is a production issue.' });
    }
    const reason = validate(req.body, { reason: (v) => str(sanitizeText(v), { max: 1000, min: 5, required: true }) });
    const existing = await db.one("SELECT id FROM order_cancellation_requests WHERE order_id = ? AND status = 'pending'", [o.id]);
    if (existing) return res.status(409).json({ ok: false, error: 'A cancellation request is already under review.' });
    await db.query('INSERT INTO order_cancellation_requests (order_id, user_id, reason) VALUES (?, ?, ?)', [o.id, uid(req), reason.reason]);
    await audit({ actorType: 'customer', actorId: uid(req), action: 'cancellation_requested', entityId: o.id, ip: req.ip });
    res.json({ ok: true, message: 'Cancellation requested — our team will review it against the published policy and confirm in writing.' });
  } catch (err) { next(err); }
});

router.post('/orders/:id/repeat', async (req, res, next) => {
  try {
    const o = await db.one('SELECT * FROM orders WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.params.id, uid(req)]);
    if (!o) return res.status(404).json({ ok: false, error: 'Order not found.' });
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
    const summary = items.map((i) => `${i.description} × ${i.quantity}`).join('\n');
    const [r] = await db.query(
      `INSERT INTO enquiries (user_id, type, subject, message, contact_name, contact_email, source)
       VALUES (?, 'bulk', ?, ?, (SELECT full_name FROM user_profiles WHERE user_id = ? LIMIT 1), ?, 'repeat-order')`,
      [uid(req), `Repeat order (ref ${o.order_number})`, `Repeat of ${o.order_number}:\n${summary}`, uid(req), req.session.user.email]
    );
    res.json({ ok: true, message: 'Repeat request sent — we will prepare a fresh quotation.', enquiryId: r.insertId });
  } catch (err) { next(err); }
});

/* ------------------------------ Payments ------------------------------ */

router.get('/payments', async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT p.id, p.type, p.amount, p.method, p.reference_no, p.status, p.paid_at, p.verified_at, o.order_number
       FROM payments p LEFT JOIN orders o ON o.id = p.order_id
       WHERE p.user_id = ? ORDER BY p.id DESC`,
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

function paymentProofUpload(req, res, next) {
  upload.single('proof')(req, res, (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    next();
  });
}

router.post('/payments',
  paymentProofUpload,
  // Verify the file signature and record the upload BEFORE the handler runs.
  // Calling this middleware inside the handler without awaiting its callback
  // let the response race the payment_proofs insert.
  verifyUpload({ allowed: ['image', 'document'], purpose: 'payment_proof' }),
  async (req, res, next) => {
  try {
    const orderId = parseInt(req.body.orderId, 10);
    const amount = Number(req.body.amount);
    const method = ['bank_transfer', 'upi', 'cheque', 'cash', 'other'].includes(req.body.method) ? req.body.method : 'other';
    const type = ['advance', 'balance', 'full'].includes(req.body.type) ? req.body.type : 'advance';
    if (!orderId || !Number.isFinite(amount) || amount <= 0) {
      return res.status(422).json({ ok: false, error: 'Valid order and amount are required.' });
    }
    const order = await db.one('SELECT * FROM orders WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [orderId, uid(req)]);
    if (!order) return res.status(404).json({ ok: false, error: 'Order not found.' });

    const [r] = await db.query(
      `INSERT INTO payments (order_id, user_id, type, amount, method, reference_no, paid_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'proof_submitted')`,
      [orderId, uid(req), type, amount, method, String(req.body.referenceNo || '').slice(0, 120) || null,
        req.body.paidAt ? String(req.body.paidAt).slice(0, 10) : null]
    );
    if (req.file) {
      const rel = req.file.relPath || path.relative(config.root, req.file.path).split(path.sep).join('/');
      await db.query('INSERT INTO payment_proofs (payment_id, file_path, original_name) VALUES (?, ?, ?)',
        [r.insertId, rel, String(req.file.originalname).slice(0, 255)]);
    }
    await audit({ actorType: 'customer', actorId: uid(req), action: 'payment_proof_submitted', entityId: r.insertId, summary: `Order ${order.order_number}`, ip: req.ip });
    // NOTE: status remains proof_submitted — verification is manual by admin only.
    res.json({ ok: true, message: 'Payment proof submitted. Our team verifies every payment manually — the status will update after verification.', paymentId: r.insertId });
  } catch (e) { next(e); }
});

/* ------------------------------ Complaints & support ------------------------------ */

router.get('/complaints', async (req, res, next) => {
  try {
    const rows = await db.all(
      'SELECT complaint_no, category, subject, status, resolution, created_at FROM product_complaints WHERE user_id = ? ORDER BY id DESC',
      [uid(req)]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.post('/complaints', async (req, res, next) => {
  try {
    const data = validate(req.body, {
      category: (v) => ({ value: ['product', 'delivery', 'service', 'billing'].includes(v) ? v : 'product' }),
      subject: (v) => str(v, { max: 255, min: 4, required: true }),
      description: (v) => str(sanitizeText(v), { max: 5000, min: 10, required: true }),
      orderId: vInt({ fallback: null }),
      batchNumber: (v) => str(v, { max: 60 }),
    });
    const seq = (await db.one('SELECT COUNT(*) AS c FROM product_complaints')).c + 1;
    const complaintNo = `KFY-CMP-${new Date().getUTCFullYear()}-${String(seq).padStart(5, '0')}`;
    let batchId = null;
    if (data.batchNumber) {
      const b = await db.one('SELECT id FROM production_batches WHERE batch_number = ?', [data.batchNumber]);
      batchId = b ? b.id : null;
    }
    await db.query(
      `INSERT INTO product_complaints (user_id, order_id, batch_id, complaint_no, category, subject, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [uid(req), data.orderId || null, batchId, complaintNo, data.category, data.subject, data.description]
    );
    await emailLib.sendMail({
      to: req.session.user.email,
      ...emailLib.brandLayout('Complaint received', `Your complaint ${complaintNo} has been recorded. We investigate every complaint against the production batch and respond in writing.`),
    });
    res.json({ ok: true, complaintNo });
  } catch (err) { next(err); }
});

router.post('/support', async (req, res, next) => {
  try {
    const data = validate(req.body, {
      topic: (v) => ({ value: ['support', 'callback', 'complaint', 'feedback'].includes(v) ? v : 'support' }),
      subject: (v) => str(v, { max: 255, required: true }),
      message: (v) => str(sanitizeText(v), { max: 4000, min: 5, required: true }),
    });
    const profile = await db.one('SELECT full_name, phone FROM user_profiles WHERE user_id = ?', [uid(req)]);
    await db.query(
      'INSERT INTO support_requests (user_id, name, email, phone, topic, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uid(req), profile && profile.full_name ? profile.full_name : req.session.user.email, req.session.user.email,
        profile ? profile.phone : null, data.topic, data.subject, data.message]
    );
    res.json({ ok: true, message: 'Request received — our team will respond on business days.' });
  } catch (err) { next(err); }
});

/* ------------------------------ Notifications & feedback ------------------------------ */

router.get('/notifications', async (req, res, next) => {
  try {
    const rows = await db.all('SELECT id, title, body, link, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', [uid(req)]);
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.post('/notifications/read', async (req, res, next) => {
  try {
    await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [uid(req)]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/feedback', async (req, res, next) => {
  try {
    const data = validate(req.body, {
      rating: vInt({ required: true, min: 1, max: 5 }),
      comment: (v) => str(sanitizeText(v), { max: 2000 }),
      orderId: vInt({ fallback: null }),
    });
    await db.query('INSERT INTO customer_feedback (user_id, order_id, rating, comment, is_published) VALUES (?, ?, ?, ?, 0)',
      [uid(req), data.orderId, data.rating, data.comment || null]);
    res.json({ ok: true, message: 'Thank you for your feedback.' });
  } catch (err) { next(err); }
});

module.exports = router;
