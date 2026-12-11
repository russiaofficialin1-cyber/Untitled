'use strict';
/** Admin: customers, CRM follow-up, distributors & dealers. */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ============================== CUSTOMERS ============================== */

router.get('/customers', requirePermission('customers.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['u.deleted_at IS NULL'];
    const params = [];
    if (req.query.q) {
      where.push('(u.uid LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR p.full_name LIKE ? OR p.company_name LIKE ? OR p.phone LIKE ?)');
      const like = `%${req.query.q}%`;
      params.push(like, like, like, like, like, like);
    }
    if (req.query.status) { where.push('u.status = ?'); params.push(req.query.status); }
    if (req.query.verified === 'yes') where.push('u.email_verified_at IS NOT NULL');
    if (req.query.verified === 'no') where.push('u.email_verified_at IS NULL');
    if (req.query.country) { where.push('p.country = ?'); params.push(req.query.country); }
    if (req.query.city) { where.push('p.city = ?'); params.push(req.query.city); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')}`, params)).c;
    const customers = await db.all(
      `SELECT u.id, u.uid, u.username, u.email, u.status, u.email_verified_at, u.created_at, u.last_login_at,
              p.full_name, p.phone, p.country_code, p.company_name, p.avatar_path, p.city, p.state, p.country, c.name AS category_name,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.deleted_at IS NULL) AS order_count,
              (SELECT COUNT(*) FROM custom_designs d WHERE d.user_id = u.id AND d.deleted_at IS NULL) AS design_count
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN customer_categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')} ORDER BY u.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    // Dashboard counters for the User Management header.
    const stats = await db.one(
      `SELECT COUNT(*) AS total,
              SUM(email_verified_at IS NOT NULL) AS verified,
              SUM(email_verified_at IS NULL) AS unverified,
              SUM(status = 'active') AS active,
              SUM(status = 'blocked') AS blocked
       FROM users WHERE deleted_at IS NULL`
    );
    const adminCount = (await db.one("SELECT COUNT(*) AS c FROM admins WHERE deleted_at IS NULL")).c;
    res.render('admin/customers', { title: 'User Management', customers, stats, adminCount, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

/* CSV export of the authorised customer directory (safe columns only). */
router.get('/customers/export.csv', requirePermission('customers.view'), async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT u.uid, u.username, u.email, u.status, u.email_verified_at, u.created_at,
              p.full_name, p.phone, p.country_code, p.company_name, p.city, p.state, p.country
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.deleted_at IS NULL ORDER BY u.id DESC LIMIT 10000`
    );
    const cell = (v) => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['UID', 'Username', 'Full name', 'Email', 'Verified', 'Phone code', 'Phone', 'Company', 'City', 'State', 'Country', 'Status', 'Registered'];
    const lines = [header.join(',')].concat(rows.map((r) => [
      r.uid, r.username, r.full_name, r.email, r.email_verified_at ? 'yes' : 'no', r.country_code, r.phone,
      r.company_name, r.city, r.state, r.country, r.status, r.created_at,
    ].map(cell).join(',')));
    await adminLog(req.session.admin, 'customers_export', 'user', null, `${rows.length} rows`, req);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="kryofalcon-customers-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\n'));
  } catch (err) { next(err); }
});

router.get('/customers/:id', requirePermission('customers.view'), async (req, res, next) => {
  try {
    const customer = await db.one(
      `SELECT u.*, p.full_name, p.first_name, p.last_name, p.phone, p.country_code, p.avatar_path,
              p.company_name, p.website, p.gstin, p.address_line1, p.address_line2, p.city, p.state, p.country, p.pincode,
              c.name AS category_name, c.slug AS category_slug
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN customer_categories c ON c.id = p.category_id WHERE u.id = ?`,
      [req.params.id]
    );
    if (!customer) return res.status(404).render('admin/error', { title: 'Not found', message: 'Customer not found.', admin: req.session.admin });
    const [addresses, designs, orders, quotations, enquiries, complaints, notes] = await Promise.all([
      db.all('SELECT * FROM user_addresses WHERE user_id = ? AND deleted_at IS NULL', [customer.id]),
      db.all('SELECT id, title, status, locked_at, updated_at FROM custom_designs WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 20', [customer.id]),
      db.all('SELECT id, order_number, status, total, created_at FROM orders WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 20', [customer.id]),
      db.all('SELECT id, quote_number, status, total, created_at FROM quotations WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 20', [customer.id]),
      db.all('SELECT id, type, subject, status, created_at FROM enquiries WHERE user_id = ? ORDER BY id DESC LIMIT 20', [customer.id]),
      db.all('SELECT complaint_no, subject, status, created_at FROM product_complaints WHERE user_id = ? ORDER BY id DESC LIMIT 20', [customer.id]),
      db.all('SELECT n.*, a.full_name AS admin_name FROM crm_notes n LEFT JOIN admins a ON a.id = n.admin_id WHERE n.customer_id = ? ORDER BY n.id DESC LIMIT 30', [customer.id]),
    ]);
    res.render('admin/customer-detail', { title: customer.email, customer, addresses, designs, orders, quotations, enquiries, complaints, notes });
  } catch (err) { next(err); }
});

router.post('/customers/:id/status', requirePermission('customers.edit'), async (req, res, next) => {
  try {
    const status = ['active', 'blocked', 'pending'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    await db.query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'customer_status', 'user', req.params.id, status, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/customers/:id/note', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const note = validate(req.body, { note: (v) => str(sanitizeText(v), { max: 2000, min: 2, required: true }) });
    await db.query('INSERT INTO crm_notes (customer_id, admin_id, note) VALUES (?, ?, ?)', [req.params.id, req.session.admin.id, note.note]);
    flash(req, 'Note added.');
    res.redirect(`/admin/customers/${req.params.id}`);
  } catch (err) { next(err); }
});

/* ================================ CRM ================================ */

router.get('/crm', requirePermission('crm.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 25 });
    const where = ['1=1'];
    const params = [];
    if (req.query.stage) { where.push('l.stage = ?'); params.push(req.query.stage); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM crm_leads l WHERE ${where.join(' AND ')}`, params)).c;
    const [leads, remindersDue, feedback, wonCount] = await Promise.all([
      db.all(`SELECT l.*, a.full_name AS assignee FROM crm_leads l LEFT JOIN admins a ON a.id = l.assigned_to
              WHERE ${where.join(' AND ')} ORDER BY (l.next_followup_at IS NULL), l.next_followup_at, l.id DESC LIMIT ? OFFSET ?`,
        [...params, limit, (page - 1) * limit]),
      db.all(`SELECT r.*, u.email AS customer_email FROM crm_reminders r LEFT JOIN users u ON u.id = r.customer_id
              WHERE r.status = 'pending' AND r.remind_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY) ORDER BY r.remind_at LIMIT 30`),
      db.all('SELECT f.*, u.email, o.order_number FROM customer_feedback f LEFT JOIN users u ON u.id = f.user_id LEFT JOIN orders o ON o.id = f.order_id ORDER BY f.id DESC LIMIT 20'),
      db.one("SELECT COUNT(*) AS c FROM crm_leads WHERE stage = 'won'"),
    ]);
    const admins = await db.all('SELECT id, full_name FROM admins WHERE status = "active" AND deleted_at IS NULL');
    res.render('admin/crm', { title: 'CRM & Follow-up', leads, remindersDue, feedback, wonCount: wonCount.c, admins, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.post('/crm/leads', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 160, required: true }),
      email: (v) => str(v, { max: 190 }),
      phone: (v) => str(v, { max: 25 }),
      company: (v) => str(v, { max: 190 }),
      source: (v) => str(v, { max: 60, fallback: 'manual' }),
      category: (v) => str(v, { max: 60 }),
      value_estimate: (v) => ({ value: v ? Number(v) : null }),
      assigned_to: vInt({ fallback: null }),
      next_followup_at: (v) => ({ value: v || null }),
      notes: (v) => str(sanitizeText(v), { max: 2000 }),
    });
    await db.query(
      `INSERT INTO crm_leads (name, email, phone, company, source, category, value_estimate, assigned_to, next_followup_at, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [data.name, data.email || null, data.phone || null, data.company || null, data.source, data.category || null,
        data.value_estimate, data.assigned_to, data.next_followup_at, data.notes || null]
    );
    await adminLog(req.session.admin, 'lead_create', 'crm_lead', null, data.name, req);
    flash(req, 'Lead created.');
    res.redirect('/admin/crm');
  } catch (err) { next(err); }
});

router.post('/crm/leads/:id', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const stage = ['new', 'contacted', 'qualified', 'quotation', 'won', 'lost'].includes(req.body.stage) ? req.body.stage : null;
    const lead = await db.one('SELECT * FROM crm_leads WHERE id = ?', [req.params.id]);
    if (!lead) return res.status(404).json({ ok: false, error: 'Lead not found.' });
    await db.query('UPDATE crm_leads SET stage = ?, assigned_to = ?, next_followup_at = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
      [stage || lead.stage, req.body.assignedTo ? parseInt(req.body.assignedTo, 10) : lead.assigned_to,
        req.body.nextFollowup || lead.next_followup_at, lead.id]);
    if (req.body.note) {
      await db.query('INSERT INTO crm_notes (lead_id, admin_id, note) VALUES (?, ?, ?)', [lead.id, req.session.admin.id, String(req.body.note).slice(0, 2000)]);
    }
    await adminLog(req.session.admin, 'lead_update', 'crm_lead', lead.id, stage, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/crm/reminders', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      remind_at: (v) => str(v, { max: 30, required: true }),
      lead_id: vInt({ fallback: null }),
      customer_id: vInt({ fallback: null }),
      note: (v) => str(v, { max: 500 }),
    });
    await db.query('INSERT INTO crm_reminders (lead_id, customer_id, admin_id, remind_at, title, note) VALUES (?,?,?,?,?,?)',
      [data.lead_id, data.customer_id, req.session.admin.id, data.remind_at.replace('T', ' ').slice(0, 19), data.title, data.note || null]);
    flash(req, 'Reminder set.');
    res.redirect('/admin/crm');
  } catch (err) { next(err); }
});

router.post('/crm/reminders/:id/done', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    await db.query("UPDATE crm_reminders SET status = 'done' WHERE id = ?", [req.params.id]);
    res.redirect('/admin/crm');
  } catch (err) { next(err); }
});

router.post('/crm/feedback/:id/publish', requirePermission('crm.edit'), async (req, res, next) => {
  try {
    const f = await db.one('SELECT is_published FROM customer_feedback WHERE id = ?', [req.params.id]);
    await db.query('UPDATE customer_feedback SET is_published = ? WHERE id = ?', [f.is_published ? 0 : 1, req.params.id]);
    flash(req, f.is_published ? 'Feedback hidden.' : 'Feedback published to website.');
    res.redirect('/admin/crm');
  } catch (err) { next(err); }
});

/* ==================== DISTRIBUTORS & DEALERS ==================== */

router.get('/dealers', requirePermission('dealers.view'), async (req, res, next) => {
  try {
    const [distributors, applications, territories] = await Promise.all([
      db.all('SELECT * FROM distributors WHERE deleted_at IS NULL ORDER BY id DESC'),
      db.all('SELECT da.*, u.email AS account_email FROM dealer_applications da LEFT JOIN users u ON u.id = da.user_id ORDER BY da.id DESC LIMIT 100'),
      db.all('SELECT t.*, d.business_name, z.name AS zone_name FROM territory_assignments t JOIN distributors d ON d.id = t.distributor_id LEFT JOIN delivery_zones z ON z.id = t.zone_id ORDER BY t.id DESC'),
    ]);
    const docs = await db.all(
      `SELECT dd.*, d.business_name, da.business_name AS app_business FROM dealer_documents dd
       LEFT JOIN distributors d ON d.id = dd.distributor_id
       LEFT JOIN dealer_applications da ON da.id = dd.application_id ORDER BY dd.id DESC LIMIT 50`
    );
    const zones = await db.all('SELECT id, name FROM delivery_zones ORDER BY sort_order');
    res.render('admin/dealers', { title: 'Dealers & Distributors', distributors, applications, territories, docs, zones, query: req.query });
  } catch (err) { next(err); }
});

router.post('/dealers/distributors', requirePermission('dealers.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      business_name: (v) => str(v, { max: 190, required: true }),
      owner_name: (v) => str(v, { max: 160, required: true }),
      email: (v) => str(v, { max: 190, required: true }),
      phone: (v) => str(v, { max: 25, required: true }),
      address: (v) => str(v, { max: 400 }),
      city: (v) => str(v, { max: 120 }),
      state: (v) => str(v, { max: 120, fallback: 'Uttar Pradesh' }),
      pincode: (v) => str(v, { max: 6 }),
      gstin: (v) => str(v, { max: 20 }),
      credit_terms: (v) => str(v, { max: 120 }),
      notes: (v) => str(sanitizeText(v), { max: 2000 }),
      status: oneOf(['enquiry', 'approved', 'active', 'suspended', 'rejected'], { fallback: 'enquiry' }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE distributors SET business_name=?, owner_name=?, email=?, phone=?, address=?, city=?, state=?, pincode=?, gstin=?, credit_terms=?, notes=?, status=? WHERE id=?',
        [data.business_name, data.owner_name, data.email, data.phone, data.address || null, data.city || null, data.state,
          data.pincode || null, data.gstin || null, data.credit_terms || null, data.notes || null, data.status, id]);
    } else {
      await db.query('INSERT INTO distributors (business_name, owner_name, email, phone, address, city, state, pincode, gstin, credit_terms, notes, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [data.business_name, data.owner_name, data.email, data.phone, data.address || null, data.city || null, data.state,
          data.pincode || null, data.gstin || null, data.credit_terms || null, data.notes || null, data.status]);
    }
    await adminLog(req.session.admin, 'distributor_save', 'distributor', id, data.business_name, req);
    flash(req, 'Distributor saved.');
    res.redirect('/admin/dealers');
  } catch (err) { next(err); }
});

router.post('/dealers/applications/:id', requirePermission('dealers.edit'), async (req, res, next) => {
  try {
    const status = ['submitted', 'under_review', 'approved', 'rejected'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    const app = await db.one('SELECT * FROM dealer_applications WHERE id = ?', [req.params.id]);
    await db.query('UPDATE dealer_applications SET status = ?, admin_note = ?, decided_by = ?, decided_at = IF(? IN ("approved","rejected"), UTC_TIMESTAMP(), decided_at) WHERE id = ?',
      [status, sanitizeText(req.body.note) || app.admin_note, req.session.admin.id, status, app.id]);
    await adminLog(req.session.admin, 'dealer_application', 'dealer_application', app.id, `${app.business_name}: ${status}`, req);
    flash(req, `Application ${status}.`);
    res.redirect('/admin/dealers');
  } catch (err) { next(err); }
});

router.post('/dealers/territories', requirePermission('dealers.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      distributor_id: vInt({ required: true, min: 1 }),
      zone_id: vInt({ fallback: null }),
      area_name: (v) => str(v, { max: 190, required: true }),
      pincode_from: (v) => str(v, { max: 6 }),
      pincode_to: (v) => str(v, { max: 6 }),
      is_exclusive: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
      notes: (v) => str(v, { max: 400 }),
    });
    await db.query('INSERT INTO territory_assignments (distributor_id, zone_id, area_name, pincode_from, pincode_to, is_exclusive, notes) VALUES (?,?,?,?,?,?,?)',
      [data.distributor_id, data.zone_id, data.area_name, data.pincode_from || null, data.pincode_to || null, data.is_exclusive.value ? 1 : 0, data.notes || null]);
    flash(req, 'Territory assigned.');
    res.redirect('/admin/dealers');
  } catch (err) { next(err); }
});

router.post('/dealers/documents/:id/verify', requirePermission('dealers.edit'), async (req, res, next) => {
  try {
    const status = ['pending', 'verified', 'rejected'].includes(req.body.status) ? req.body.status : 'pending';
    await db.query('UPDATE dealer_documents SET verification_status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'dealer_document_verify', 'dealer_document', req.params.id, status, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
