'use strict';
/** Admin sales: enquiries, quotations, orders, payments (manual verification). */
const express = require('express');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, decimal: vDec, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, audit, pagination, pageMeta, nextNumber, canTransition, ORDER_FLOW, inr } = require('../../lib/utils');
const { quotationPdf, invoicePdf } = require('../../lib/pdf');
const { upload, verifyUpload } = require('../../middleware/uploads');
const emailLib = require('../../lib/email');
const pricing = require('../../lib/pricing');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ============================== ENQUIRIES ============================== */

router.get('/enquiries', requirePermission('enquiries.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['1=1'];
    const params = [];
    if (req.query.status) { where.push('e.status = ?'); params.push(req.query.status); }
    if (req.query.type) { where.push('e.type = ?'); params.push(req.query.type); }
    if (req.query.q) { where.push('(e.subject LIKE ? OR e.contact_name LIKE ? OR e.contact_email LIKE ?)');
      params.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM enquiries e WHERE ${where.join(' AND ')}`, params)).c;
    const enquiries = await db.all(
      `SELECT e.*, c.name AS category_name FROM enquiries e
       LEFT JOIN customer_categories c ON c.id = e.category_id
       WHERE ${where.join(' AND ')} ORDER BY e.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.render('admin/enquiries', { title: 'Enquiries', enquiries, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/enquiries/:id', requirePermission('enquiries.view'), async (req, res, next) => {
  try {
    const enquiry = await db.one(
      `SELECT e.*, c.name AS category_name, u.email AS account_email FROM enquiries e
       LEFT JOIN customer_categories c ON c.id = e.category_id
       LEFT JOIN users u ON u.id = e.user_id WHERE e.id = ?`,
      [req.params.id]
    );
    if (!enquiry) return res.status(404).render('admin/error', { title: 'Not found', message: 'Enquiry not found.', admin: req.session.admin });
    const [messages, attachments, quotations] = await Promise.all([
      db.all('SELECT * FROM enquiry_messages WHERE enquiry_id = ? ORDER BY id', [enquiry.id]),
      db.all('SELECT * FROM enquiry_attachments WHERE enquiry_id = ?', [enquiry.id]),
      db.all('SELECT id, quote_number, status, total, created_at FROM quotations WHERE enquiry_id = ? ORDER BY id DESC', [enquiry.id]),
    ]);
    res.render('admin/enquiry-detail', { title: `Enquiry — ${enquiry.subject}`, enquiry, messages, attachments, quotations });
  } catch (err) { next(err); }
});

router.post('/enquiries/:id/status', requirePermission('enquiries.edit'), async (req, res, next) => {
  try {
    const status = ['new', 'in_progress', 'quoted', 'converted', 'closed', 'spam'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    await db.query('UPDATE enquiries SET status = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'enquiry_status', 'enquiry', req.params.id, status, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/enquiries/:id/reply', requirePermission('enquiries.edit'), async (req, res, next) => {
  try {
    const message = validate(req.body, { message: (v) => str(sanitizeText(v), { max: 4000, min: 2, required: true }) });
    const enquiry = await db.one('SELECT * FROM enquiries WHERE id = ?', [req.params.id]);
    await db.query('INSERT INTO enquiry_messages (enquiry_id, sender_type, sender_id, message) VALUES (?, "admin", ?, ?)',
      [enquiry.id, req.session.admin.id, message.message]);
    await emailLib.sendMail({
      to: enquiry.contact_email,
      ...emailLib.brandLayout('Update on your enquiry', `Regarding: ${enquiry.subject}<br><br>${message.message.replace(/</g, '&lt;')}`),
    });
    await adminLog(req.session.admin, 'enquiry_reply', 'enquiry', enquiry.id, null, req);
    flash(req, 'Reply sent.');
    res.redirect(`/admin/enquiries/${enquiry.id}`);
  } catch (err) { next(err); }
});

router.post('/enquiries/:id/attachment', requirePermission('enquiries.edit'), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      await verifyUpload({ allowed: ['image', 'document'], purpose: 'enquiry' })(req, res, async (e) => {
        if (e) throw e;
        const rel = require('path').relative(config.root, req.file.path).split(require('path').sep).join('/');
        await db.query('INSERT INTO enquiry_attachments (enquiry_id, file_path, original_name) VALUES (?, ?, ?)',
          [req.params.id, rel, String(req.file.originalname).slice(0, 255)]);
        res.json({ ok: true });
      });
    } catch (e) { next(e); }
  });
});

router.post('/enquiries/:id/lead', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const e = await db.one('SELECT * FROM enquiries WHERE id = ?', [req.params.id]);
    const exists = await db.one('SELECT id FROM crm_leads WHERE enquiry_id = ?', [e.id]);
    if (!exists) {
      await db.query('INSERT INTO crm_leads (enquiry_id, name, email, phone, company, source, category, stage) VALUES (?,?,?,?,?,?,?, "new")',
        [e.id, e.contact_name, e.contact_email, e.contact_phone, e.company, 'enquiry', null]);
      flash(req, 'Lead created in CRM.');
    }
    res.redirect('/admin/crm');
  } catch (err) { next(err); }
});

/* ============================== QUOTATIONS ============================== */

async function computeTotals(input) {
  let subtotal = 0;
  for (const it of input.items) subtotal += Number(it.amount || 0);
  const discountAmount = input.discount_type === 'flat'
    ? Math.min(Number(input.discount_value || 0), subtotal)
    : subtotal * (Number(input.discount_value || 0) / 100);
  const afterDiscount = subtotal - discountAmount;
  const other = Number(input.other_charges || 0);
  const tax = (afterDiscount + Number(input.freight || 0) + other) * (Number(input.tax_rate || 0) / 100);
  return {
    subtotal: Number(subtotal.toFixed(2)),
    discount_amount: Number(discountAmount.toFixed(2)),
    tax_amount: Number(tax.toFixed(2)),
    total: Number((afterDiscount + Number(input.freight || 0) + other + tax).toFixed(2)),
  };
}

router.get('/quotations', requirePermission('quotations.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['q.deleted_at IS NULL'];
    const params = [];
    if (req.query.status) { where.push('q.status = ?'); params.push(req.query.status); }
    if (req.query.q) { where.push('(q.quote_number LIKE ? OR u.email LIKE ? OR p.full_name LIKE ?)');
      params.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM quotations q JOIN users u ON u.id = q.user_id LEFT JOIN user_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')}`, params)).c;
    const quotations = await db.all(
      `SELECT q.id, q.quote_number, q.status, q.total, q.revision, q.valid_until, q.created_at, q.sent_at, q.responded_at,
              u.email AS customer_email, p.full_name AS customer_name
       FROM quotations q JOIN users u ON u.id = q.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY q.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.render('admin/quotations', { title: 'Quotations', quotations, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/quotations/new', requirePermission('quotations.create'), async (req, res, next) => {
  try {
    const [sizes, users] = await Promise.all([
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all(`SELECT u.id, u.email, p.full_name, p.company_name FROM users u
              LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.status = 'active' AND u.deleted_at IS NULL ORDER BY u.id DESC LIMIT 200`),
    ]);
    const enquiry = req.query.enquiryId ? await db.one('SELECT * FROM enquiries WHERE id = ?', [req.query.enquiryId]) : null;
    res.render('admin/quotation-form', { title: 'New Quotation', quote: null, items: [], sizes, users, enquiry });
  } catch (err) { next(err); }
});

router.get('/quotations/:id/edit', requirePermission('quotations.edit'), async (req, res, next) => {
  try {
    const quote = await db.one(
      `SELECT q.*, u.email AS customer_email, p.full_name AS customer_name FROM quotations q
       JOIN users u ON u.id = q.user_id LEFT JOIN user_profiles p ON p.user_id = u.id WHERE q.id = ? AND q.deleted_at IS NULL`,
      [req.params.id]
    );
    if (!quote) return res.status(404).render('admin/error', { title: 'Not found', message: 'Quotation not found.', admin: req.session.admin });
    const [items, sizes, users, revisions] = await Promise.all([
      db.all('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order, id', [quote.id]),
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all(`SELECT u.id, u.email, p.full_name, p.company_name FROM users u
              LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.status = 'active' AND u.deleted_at IS NULL ORDER BY u.id DESC LIMIT 200`),
      db.all('SELECT id, revision, reason, created_at FROM quotation_revisions WHERE quotation_id = ? ORDER BY revision DESC', [quote.id]),
    ]);
    res.render('admin/quotation-form', { title: `Edit — ${quote.quote_number}`, quote, items, sizes, users, enquiry: null, revisions });
  } catch (err) { next(err); }
});

router.post('/quotations/save', requirePermission(['quotations.create', 'quotations.edit']), async (req, res, next) => {
  try {
    const body = req.body;
    const items = (Array.isArray(body.item_desc) ? body.item_desc : []).map((desc, i) => ({
      description: String(desc).slice(0, 255),
      bottle_size_id: body.item_size && body.item_size[i] ? parseInt(body.item_size[i], 10) || null : null,
      quantity: Math.max(1, parseInt(body.item_qty && body.item_qty[i], 10) || 1),
      unit_price: Math.max(0, Number(body.item_price && body.item_price[i]) || 0),
      label_type: body.item_label && body.item_label[i] ? String(body.item_label[i]).slice(0, 80) : null,
      sort_order: i,
    })).filter((it) => it.description.trim());
    if (!items.length) throw Object.assign(new Error('Add at least one line item.'), { status: 422, fields: { items: 'required' } });
    for (const it of items) it.amount = Number((it.quantity * it.unit_price).toFixed(2));

    const input = {
      items,
      discount_type: body.discount_type === 'flat' ? 'flat' : 'percent',
      discount_value: Number(body.discount_value) || 0,
      freight: Number(body.freight) || 0,
      other_charges: Number(body.other_charges) || 0,
      tax_rate: Number(body.tax_rate) || 0,
    };
    const totals = await computeTotals(input);
    const userId = parseInt(body.user_id, 10);
    if (!userId) throw Object.assign(new Error('Select a customer.'), { status: 422, fields: { user_id: 'required' } });
    const otherLabel = String(body.other_charges_label || '').slice(0, 120) || null;

    const id = body.id ? parseInt(body.id, 10) : null;
    if (id) {
      const existing = await db.one('SELECT * FROM quotations WHERE id = ? AND deleted_at IS NULL', [id]);
      if (!existing) return res.status(404).render('admin/error', { title: 'Not found', message: 'Quotation not found.', admin: req.session.admin });
      // Snapshot previous revision before changing a sent quote
      if (['sent', 'viewed'].includes(existing.status)) {
        const snapshot = await db.one('SELECT * FROM quotations WHERE id = ?', [id]);
        const snapItems = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ?', [id]);
        await db.query('INSERT INTO quotation_revisions (quotation_id, revision, snapshot, reason, created_by) VALUES (?, ?, ?, ?, ?)',
          [id, existing.revision, JSON.stringify({ quote: snapshot, items: snapItems }), 'Revised by admin', req.session.admin.id]);
        await db.query('UPDATE quotations SET revision = revision + 1 WHERE id = ?', [id]);
      }
      await db.query(
        `UPDATE quotations SET user_id=?, valid_until=?, subtotal=?, discount_type=?, discount_value=?, discount_amount=?,
           freight=?, other_charges=?, other_charges_label=?, tax_rate=?, tax_amount=?, total=?, terms=?, notes=?, status=? WHERE id=?`,
        [userId, body.valid_until || null, totals.subtotal, input.discount_type, input.discount_value, totals.discount_amount,
          input.freight, input.other_charges, otherLabel, input.tax_rate, totals.tax_amount, totals.total,
          sanitizeText(body.terms) || null, sanitizeText(body.notes) || null, existing.status === 'draft' ? 'draft' : existing.status, id]
      );
      await db.query('DELETE FROM quotation_items WHERE quotation_id = ?', [id]);
      for (const it of items) {
        await db.query('INSERT INTO quotation_items (quotation_id, bottle_size_id, description, label_type, quantity, unit_price, amount, sort_order) VALUES (?,?,?,?,?,?,?,?)',
          [id, it.bottle_size_id, it.description, it.label_type, it.quantity, it.unit_price, it.amount, it.sort_order]);
      }
      await adminLog(req.session.admin, 'quotation_update', 'quotation', id, null, req);
      flash(req, 'Quotation saved.');
      return res.redirect(`/admin/quotations/${id}/edit`);
    }

    const quoteNumber = await nextNumber('quotations', 'quote_number', 'KFY-Q');
    const [r] = await db.query(
      `INSERT INTO quotations (quote_number, enquiry_id, user_id, status, valid_until, subtotal, discount_type, discount_value,
         discount_amount, freight, other_charges, other_charges_label, tax_rate, tax_amount, total, terms, notes, created_by)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [quoteNumber, body.enquiryId ? parseInt(body.enquiryId, 10) : null, userId, body.valid_until || null,
        totals.subtotal, input.discount_type, input.discount_value, totals.discount_amount, input.freight,
        input.other_charges, otherLabel, input.tax_rate, totals.tax_amount, totals.total,
        sanitizeText(body.terms) || null, sanitizeText(body.notes) || null, req.session.admin.id]
    );
    for (const it of items) {
      await db.query('INSERT INTO quotation_items (quotation_id, bottle_size_id, description, label_type, quantity, unit_price, amount, sort_order) VALUES (?,?,?,?,?,?,?,?)',
        [r.insertId, it.bottle_size_id, it.description, it.label_type, it.quantity, it.unit_price, it.amount, it.sort_order]);
    }
    if (body.enquiryId) await db.query("UPDATE enquiries SET status = 'quoted' WHERE id = ?", [body.enquiryId]);
    await adminLog(req.session.admin, 'quotation_create', 'quotation', r.insertId, quoteNumber, req);
    flash(req, 'Quotation created.');
    res.redirect(`/admin/quotations/${r.insertId}/edit`);
  } catch (err) { next(err); }
});

router.post('/quotations/:id/send', requirePermission('quotations.edit'), async (req, res, next) => {
  try {
    const q = await db.one(
      `SELECT q.*, u.email FROM quotations q JOIN users u ON u.id = q.user_id WHERE q.id = ? AND q.deleted_at IS NULL`,
      [req.params.id]
    );
    if (!q) return res.status(404).json({ ok: false, error: 'Not found.' });
    await db.query("UPDATE quotations SET status = 'sent', sent_at = UTC_TIMESTAMP() WHERE id = ?", [q.id]);
    await emailLib.sendMail({
      to: q.email,
      ...emailLib.brandLayout(
        `Quotation ${q.quote_number}`,
        `Your quotation <strong>${q.quote_number}</strong> (Revision ${q.revision}) for ${inr(q.total)} is ready. Review and accept it from your dashboard${q.valid_until ? ` — valid until ${q.valid_until}` : ''}.`,
        'View quotation',
        `${config.app.url}/dashboard/quotations/${q.id}`
      ),
    });
    await adminLog(req.session.admin, 'quotation_send', 'quotation', q.id, q.quote_number, req);
    flash(req, `Quotation emailed to ${q.email}.`);
    res.redirect(`/admin/quotations/${q.id}/edit`);
  } catch (err) { next(err); }
});

router.get('/quotations/:id/pdf', requirePermission('quotations.view'), async (req, res, next) => {
  try {
    const q = await db.one(
      `SELECT q.*, u.email AS customer_email, p.full_name AS customer_name, p.company_name AS customer_company
       FROM quotations q JOIN users u ON u.id = q.user_id LEFT JOIN user_profiles p ON p.user_id = u.id WHERE q.id = ?`,
      [req.params.id]
    );
    if (!q) return res.status(404).json({ ok: false, error: 'Not found.' });
    const items = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order, id', [q.id]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${q.quote_number}.pdf"`);
    const doc = quotationPdf(q, items);
    doc.pipe(res);
    doc.end();
  } catch (err) { next(err); }
});

router.post('/quotations/:id/record-response', requirePermission('quotations.edit'), async (req, res, next) => {
  try {
    const decision = ['accepted', 'rejected'].includes(req.body.decision) ? req.body.decision : null;
    if (!decision) return res.status(422).json({ ok: false, error: 'Choose accepted or rejected.' });
    const q = await db.one('SELECT * FROM quotations WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    await db.query('UPDATE quotations SET status = ?, responded_at = UTC_TIMESTAMP() WHERE id = ?', [decision, q.id]);
    if (decision === 'accepted' && !q.enquiry_id) { /* conversion order created by customer accept or manually below */ }
    await adminLog(req.session.admin, `quotation_${decision}`, 'quotation', q.id, q.quote_number, req);
    flash(req, `Quotation marked ${decision}.`);
    res.redirect(`/admin/quotations/${q.id}/edit`);
  } catch (err) { next(err); }
});

router.post('/quotations/:id/create-order', requirePermission('orders.view'), async (req, res, next) => {
  try {
    const q = await db.one('SELECT * FROM quotations WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!q || q.status !== 'accepted') return res.status(409).json({ ok: false, error: 'Only accepted quotations convert to orders.' });
    const exists = await db.one('SELECT id FROM orders WHERE quotation_id = ?', [q.id]);
    if (exists) return res.status(409).json({ ok: false, error: 'An order already exists for this quotation.' });
    const row = await db.one("SELECT order_number FROM orders WHERE order_number LIKE 'KFY-ORD-%' ORDER BY id DESC LIMIT 1");
    let seq = 1;
    if (row) { const m = row.order_number.match(/(\d+)$/); if (m) seq = parseInt(m[1], 10) + 1; }
    const orderNumber = `KFY-ORD-${new Date().getUTCFullYear()}-${String(seq).padStart(5, '0')}`;
    const [r] = await db.query(
      `INSERT INTO orders (order_number, user_id, quotation_id, status, subtotal, discount_amount, tax_amount, other_charges, total,
        advance_percent, advance_amount, balance_amount)
       VALUES (?, ?, ?, 'advance_payment_pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderNumber, q.user_id, q.id, q.subtotal, q.discount_amount, q.tax_amount, q.other_charges, q.total,
        50, Number((q.total * 0.5).toFixed(2)), Number((q.total * 0.5).toFixed(2))]
    );
    const items = await db.all('SELECT * FROM quotation_items WHERE quotation_id = ?', [q.id]);
    for (const it of items) {
      await db.query('INSERT INTO order_items (order_id, bottle_size_id, description, quantity, unit_price, amount) VALUES (?,?,?,?,?,?)',
        [r.insertId, it.bottle_size_id, it.description, it.quantity, it.unit_price, it.amount]);
    }
    await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, NULL, ?, ?, "admin", ?)',
      [r.insertId, 'advance_payment_pending', `Created from quotation ${q.quote_number}`, req.session.admin.id]);
    await adminLog(req.session.admin, 'order_create', 'order', r.insertId, orderNumber, req);
    flash(req, `Order ${orderNumber} created — awaiting 50% advance verification.`);
    res.redirect(`/admin/orders/${r.insertId}`);
  } catch (err) { next(err); }
});

/* ================================ ORDERS ================================ */

router.get('/orders', requirePermission('orders.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['o.deleted_at IS NULL'];
    const params = [];
    if (req.query.status) { where.push('o.status = ?'); params.push(req.query.status); }
    if (req.query.q) { where.push('(o.order_number LIKE ? OR u.email LIKE ? OR p.full_name LIKE ?)');
      params.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN user_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')}`, params)).c;
    const orders = await db.all(
      `SELECT o.id, o.order_number, o.status, o.total, o.advance_amount, o.advance_verified_at, o.created_at, o.updated_at,
              u.email AS customer_email, p.full_name AS customer_name
       FROM orders o JOIN users u ON u.id = o.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY o.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.render('admin/orders', { title: 'Orders', orders, meta: pageMeta(total, { page, limit }), query: req.query, ORDER_FLOW });
  } catch (err) { next(err); }
});

router.get('/orders/:id', requirePermission('orders.view'), async (req, res, next) => {
  try {
    const order = await db.one(
      `SELECT o.*, u.email AS customer_email, p.full_name AS customer_name, p.phone AS customer_phone
       FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE o.id = ? AND o.deleted_at IS NULL`,
      [req.params.id]
    );
    if (!order) return res.status(404).render('admin/error', { title: 'Not found', message: 'Order not found.', admin: req.session.admin });
    const [items, history, payments, shipments, prodOrders, cancelReqs, batch] = await Promise.all([
      db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]),
      db.all('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id', [order.id]),
      db.all('SELECT * FROM payments WHERE order_id = ? ORDER BY id', [order.id]),
      db.all('SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC', [order.id]),
      db.all('SELECT * FROM production_orders WHERE order_id = ? ORDER BY id DESC', [order.id]),
      db.all('SELECT * FROM order_cancellation_requests WHERE order_id = ? ORDER BY id DESC', [order.id]),
      db.one(`SELECT b.batch_number, b.status FROM batch_order_links l JOIN production_batches b ON b.id = l.batch_id WHERE l.order_id = ? LIMIT 1`, [order.id]),
    ]);
    const paymentsWithProofs = [];
    for (const p of payments) {
      const proofs = await db.all('SELECT file_path, original_name FROM payment_proofs WHERE payment_id = ?', [p.id]);
      paymentsWithProofs.push({ ...p, proofs });
    }
    res.render('admin/order-detail', {
      title: `Order ${order.order_number}`, order, items, history, payments: paymentsWithProofs,
      shipments, prodOrders, cancelReqs, batch, ORDER_FLOW,
      nextStatuses: ORDER_FLOW[order.status] || [],
    });
  } catch (err) { next(err); }
});

router.post('/orders/:id/status', requirePermission('orders.edit'), async (req, res, next) => {
  try {
    const order = await db.one('SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    const to = String(req.body.status || '');
    if (!canTransition(order.status, to)) {
      return res.status(422).json({ ok: false, error: `Invalid transition ${order.status} → ${to}.` });
    }
    // HARD BUSINESS RULE: production cannot start before verified advance.
    if (to === 'production_pending' && !order.advance_verified_at) {
      return res.status(409).json({ ok: false, error: 'Cannot enter production: the 50% advance payment has not been verified yet.' });
    }
    const note = sanitizeText(req.body.note) || null;
    const extra = {};
    if (to === 'production_started') { extra.production_start_at = 'UTC_TIMESTAMP()'; }
    if (to === 'dispatched') { extra.dispatch_at = 'UTC_TIMESTAMP()'; }
    if (to === 'delivered') { extra.delivered_at = 'UTC_TIMESTAMP()'; }
    const extraSql = Object.keys(extra).map((k) => `, ${k} = ${extra[k]}`).join('');
    await db.query(`UPDATE orders SET status = ?${extraSql} WHERE id = ?`, [to, order.id]);
    await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, ?, ?, ?, "admin", ?)',
      [order.id, order.status, to, note, req.session.admin.id]);
    await adminLog(req.session.admin, 'order_status', 'order', order.id, `${order.status} → ${to}`, req);
    const customer = await db.one('SELECT email FROM users WHERE id = ?', [order.user_id]);
    if (customer) {
      await emailLib.sendMail({
        to: customer.email,
        ...emailLib.brandLayout(`Order ${order.order_number} update`, `Your order status is now: <strong>${to.replace(/_/g, ' ')}</strong>.`),
      });
    }
    res.json({ ok: true, status: to });
  } catch (err) { next(err); }
});

router.post('/orders/:id/cancellation', requirePermission('orders.cancel'), async (req, res, next) => {
  try {
    const decision = ['approved', 'rejected'].includes(req.body.decision) ? req.body.decision : null;
    if (!decision) return res.status(422).json({ ok: false, error: 'Invalid decision.' });
    const reqRow = await db.one("SELECT * FROM order_cancellation_requests WHERE order_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", [req.params.id]);
    if (!reqRow) return res.status(404).json({ ok: false, error: 'No pending cancellation request.' });
    const order = await db.one('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    const adminNote = sanitizeText(req.body.note) || null;
    await db.query('UPDATE order_cancellation_requests SET status = ?, admin_note = ?, decided_by = ?, decided_at = UTC_TIMESTAMP() WHERE id = ?',
      [decision, adminNote, req.session.admin.id, reqRow.id]);
    if (decision === 'approved') {
      if (['production_started', 'filling', 'capping', 'quality_check', 'packaging', 'dispatch_ready', 'dispatched', 'delivered'].includes(order.status)) {
        return res.status(409).json({ ok: false, error: 'Production already started — cancellation cannot be approved at this stage.' });
      }
      await db.query("UPDATE orders SET status = 'cancelled', cancelled_at = UTC_TIMESTAMP(), cancel_reason = ? WHERE id = ?", [adminNote || 'Approved by admin', order.id]);
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, ?, "cancelled", ?, "admin", ?)',
        [order.id, order.status, `Cancellation approved${adminNote ? `: ${adminNote}` : ''}`, req.session.admin.id]);
    } else {
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, ?, ?, ?, "admin", ?)',
        [order.id, order.status, order.status, `Cancellation rejected${adminNote ? `: ${adminNote}` : ''}`, req.session.admin.id]);
    }
    await adminLog(req.session.admin, `cancellation_${decision}`, 'order', order.id, null, req);
    flash(req, `Cancellation ${decision}.`);
    res.redirect(`/admin/orders/${order.id}`);
  } catch (err) { next(err); }
});

/* ================================ PAYMENTS ================================ */

router.get('/payments', requirePermission('payments.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['1=1'];
    const params = [];
    if (req.query.status) { where.push('p.status = ?'); params.push(req.query.status); }
    if (req.query.q) { where.push('(o.order_number LIKE ? OR u.email LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM payments p LEFT JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.user_id WHERE ${where.join(' AND ')}`, params)).c;
    const payments = await db.all(
      `SELECT p.*, o.order_number, u.email AS customer_email,
              (SELECT COUNT(*) FROM payment_proofs pp WHERE pp.payment_id = p.id) AS proof_count
       FROM payments p LEFT JOIN orders o ON o.id = p.order_id
       JOIN users u ON u.id = p.user_id
       WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.render('admin/payments', { title: 'Payments', payments, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/payments/:id', requirePermission('payments.view'), async (req, res, next) => {
  try {
    const payment = await db.one(
      `SELECT p.*, o.order_number, u.email AS customer_email FROM payments p
       LEFT JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
      [req.params.id]
    );
    if (!payment) return res.status(404).json({ ok: false, error: 'Not found.' });
    const proofs = await db.all('SELECT * FROM payment_proofs WHERE payment_id = ?', [payment.id]);
    res.json({ ok: true, payment, proofs });
  } catch (err) { next(err); }
});

router.post('/payments/:id/verify', requirePermission('payments.verify'), async (req, res, next) => {
  try {
    const decision = ['verified', 'rejected'].includes(req.body.decision) ? req.body.decision : null;
    if (!decision) return res.status(422).json({ ok: false, error: 'Invalid decision.' });
    const p = await db.one('SELECT * FROM payments WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ ok: false, error: 'Payment not found.' });
    if (p.status === 'verified') return res.status(409).json({ ok: false, error: 'Payment already verified.' });
    const note = sanitizeText(req.body.note) || null;
    await db.query('UPDATE payments SET status = ?, verified_by = ?, verified_at = UTC_TIMESTAMP(), verify_note = ? WHERE id = ?',
      [decision, req.session.admin.id, note, p.id]);
    await db.query(
      `INSERT INTO payment_transactions (payment_id, order_id, provider, mode, event_type, idempotency_key, amount, status)
       VALUES (?, ?, 'manual', 'live', ?, ?, ?, ?)`,
      [p.id, p.order_id, `admin_${decision}`, `MAN-${p.id}-${Date.now()}`, p.amount, decision]
    );
    let orderAdvanceVerified = false;
    if (decision === 'verified' && p.order_id && p.type === 'advance') {
      const order = await db.one('SELECT * FROM orders WHERE id = ?', [p.order_id]);
      const verifiedTotal = (await db.one("SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE order_id = ? AND status = 'verified'", [p.order_id])).s;
      if (order && verifiedTotal >= Number(order.advance_amount) - 0.01) {
        await db.query("UPDATE orders SET advance_verified_at = UTC_TIMESTAMP(), advance_verified_by = ? WHERE id = ?",
          [req.session.admin.id, order.id]);
        await db.query("UPDATE orders SET status = 'advance_verified' WHERE id = ? AND status = 'advance_payment_pending'", [order.id]);
        await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, "advance_payment_pending", "advance_verified", "50% advance verified", "admin", ?)',
          [order.id, req.session.admin.id]);
        orderAdvanceVerified = true;
      }
    }
    await adminLog(req.session.admin, `payment_${decision}`, 'payment', p.id, inr(p.amount), req);
    const customer = p.user_id ? await db.one('SELECT email FROM users WHERE id = ?', [p.user_id]) : null;
    if (customer) {
      await emailLib.sendMail({
        to: customer.email,
        ...emailLib.brandLayout(
          decision === 'verified' ? 'Payment verified' : 'Payment update',
          decision === 'verified'
            ? `Your payment of ${inr(p.amount)} has been verified.${p.order_id ? ` Order ${(await db.one('SELECT order_number FROM orders WHERE id = ?', [p.order_id])).order_number} can now move to production.` : ''}`
            : `Your payment of ${inr(p.amount)} could not be verified.${note ? ` Note: ${note}` : ''} Please contact support with additional details.`
        ),
      });
    }
    res.json({ ok: true, status: decision, orderAdvanceVerified });
  } catch (err) { next(err); }
});

module.exports = router;
