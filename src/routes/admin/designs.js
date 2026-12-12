'use strict';
/** Admin design module: template library management + design review workflow. */
const express = require('express');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const emailLib = require('../../lib/email');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ---------------------------- Template library ---------------------------- */

router.get('/templates', requirePermission('templates.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 24 });
    const where = ['t.deleted_at IS NULL'];
    const params = [];
    if (req.query.category) { where.push('c.slug = ?'); params.push(req.query.category); }
    if (req.query.status) { where.push('t.status = ?'); params.push(req.query.status); }
    if (req.query.q) { where.push('t.name LIKE ?'); params.push(`%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM design_templates t LEFT JOIN template_categories c ON c.id = t.category_id WHERE ${where.join(' AND ')}`, params)).c;
    const templates = await db.all(
      `SELECT t.id, t.name, t.slug, t.status, t.is_featured, t.usage_count, t.sort_order, t.thumbnail_svg,
              c.name AS category_name, c.slug AS category_slug, t.updated_at
       FROM design_templates t LEFT JOIN template_categories c ON c.id = t.category_id
       WHERE ${where.join(' AND ')} ORDER BY t.sort_order, t.id LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    const categories = await db.all('SELECT * FROM template_categories ORDER BY sort_order');
    res.render('admin/templates', { title: 'Template Library', templates, categories, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/templates/new', requirePermission('templates.create'), async (req, res, next) => {
  try {
    const [categories, sizes] = await Promise.all([
      db.all('SELECT * FROM template_categories ORDER BY sort_order'),
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
    ]);
    res.render('admin/template-form', { title: 'New Template', t: null, categories, sizes });
  } catch (err) { next(err); }
});

router.get('/templates/:id/edit', requirePermission('templates.edit'), async (req, res, next) => {
  try {
    const t = await db.one('SELECT * FROM design_templates WHERE id = ?', [req.params.id]);
    if (!t) return res.status(404).render('admin/error', { title: 'Not found', message: 'Template not found.', admin: req.session.admin });
    t.design_spec = typeof t.design_spec === 'string' ? JSON.stringify(JSON.parse(t.design_spec), null, 1) : t.design_spec;
    const categories = await db.all('SELECT * FROM template_categories ORDER BY sort_order');
    const sizes = await db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order');
    res.render('admin/template-form', { title: `Edit — ${t.name}`, t, categories, sizes });
  } catch (err) { next(err); }
});

router.post('/templates/save', requirePermission(['templates.create', 'templates.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 190, required: true }),
      slug: (v) => str(v, { max: 220, required: true }).value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
      category_id: vInt({ fallback: null }),
      description: (v) => str(v, { max: 500 }),
      status: oneOf(['published', 'draft', 'archived'], { fallback: 'draft' }),
      is_featured: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
      sort_order: vInt({ fallback: 0 }),
      design_spec: (v) => {
        if (!v) return { error: 'design specification is required' };
        try {
          const spec = JSON.parse(v);
          if (!spec.canvas) return { error: 'spec must contain canvas dimensions' };
          return { value: JSON.stringify(spec) };
        } catch (_) { return { error: 'invalid JSON' }; }
      },
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE design_templates SET name=?, slug=?, category_id=?, description=?, status=?, is_featured=?, sort_order=?, design_spec=? WHERE id=?',
        [data.name, data.slug, data.category_id, data.description, data.status, data.is_featured, data.sort_order, data.design_spec, id]);
      await adminLog(req.session.admin, 'template_update', 'design_template', id, data.name, req);
      flash(req, 'Template updated.');
    } else {
      const [r] = await db.query('INSERT INTO design_templates (name, slug, category_id, description, status, is_featured, sort_order, design_spec) VALUES (?,?,?,?,?,?,?,?)',
        [data.name, data.slug, data.category_id, data.description, data.status, data.is_featured, data.sort_order, data.design_spec]);
      await adminLog(req.session.admin, 'template_create', 'design_template', r.insertId, data.name, req);
      flash(req, 'Template created.');
    }
    res.redirect('/admin/templates');
  } catch (err) { next(err); }
});

router.post('/templates/:id/duplicate', requirePermission('templates.create'), async (req, res, next) => {
  try {
    const t = await db.one('SELECT * FROM design_templates WHERE id = ?', [req.params.id]);
    if (!t) return res.status(404).json({ ok: false, error: 'Not found.' });
    const [r] = await db.query(
      `INSERT INTO design_templates (category_id, name, slug, description, design_spec, applicable_sizes, style_tags, thumbnail_svg, status, is_featured, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?)`,
      [t.category_id, `${t.name} (copy)`.slice(0, 190), `${t.slug}-copy-${Date.now()}`.slice(0, 220), t.description,
        typeof t.design_spec === 'string' ? t.design_spec : JSON.stringify(t.design_spec),
        t.applicable_sizes, t.style_tags, t.thumbnail_svg, t.sort_order]
    );
    await adminLog(req.session.admin, 'template_duplicate', 'design_template', r.insertId, t.name, req);
    res.redirect(`/admin/templates/${r.insertId}/edit`);
  } catch (err) { next(err); }
});

router.post('/templates/:id/toggle-status', requirePermission('templates.edit'), async (req, res, next) => {
  try {
    const t = await db.one('SELECT status FROM design_templates WHERE id = ?', [req.params.id]);
    const nextStatus = t.status === 'published' ? 'draft' : 'published';
    await db.query('UPDATE design_templates SET status = ? WHERE id = ?', [nextStatus, req.params.id]);
    await adminLog(req.session.admin, 'template_status', 'design_template', req.params.id, nextStatus, req);
    res.json({ ok: true, status: nextStatus });
  } catch (err) { next(err); }
});

router.post('/templates/:id/feature', requirePermission('templates.edit'), async (req, res, next) => {
  try {
    const t = await db.one('SELECT is_featured FROM design_templates WHERE id = ?', [req.params.id]);
    await db.query('UPDATE design_templates SET is_featured = ? WHERE id = ?', [t.is_featured ? 0 : 1, req.params.id]);
    res.json({ ok: true, isFeatured: !t.is_featured });
  } catch (err) { next(err); }
});

router.post('/templates/:id/delete', requirePermission('templates.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE design_templates SET deleted_at = UTC_TIMESTAMP(), status = "archived" WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'template_delete', 'design_template', req.params.id, null, req);
    flash(req, 'Template archived.');
    res.redirect('/admin/templates');
  } catch (err) { next(err); }
});

router.post('/template-categories/save', requirePermission(['templates.create', 'templates.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120, required: true }),
      slug: (v) => str(v, { max: 140, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: (v) => str(v, { max: 400 }),
      sort_order: vInt({ fallback: 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE template_categories SET name=?, slug=?, description=?, sort_order=? WHERE id=?',
        [data.name, data.slug, data.description, data.sort_order, id]);
    } else {
      await db.query('INSERT INTO template_categories (name, slug, description, sort_order) VALUES (?,?,?,?)',
        [data.name, data.slug, data.description, data.sort_order]);
    }
    res.redirect('/admin/templates');
  } catch (err) { next(err); }
});

/* ---------------------------- Design reviews ---------------------------- */

const REVIEW_ACTIONS = {
  start: { to: 'in_review', action: 'in_review', who: 'admin' },
  changes: { to: 'changes_requested', action: 'requested_changes', who: 'admin' },
  ready: { to: 'ready_for_approval', action: 'ready', who: 'admin' },
  reject: { to: 'archived', action: 'rejected', who: 'admin' },
};

router.get('/designs', requirePermission('designs.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const where = ['d.deleted_at IS NULL'];
    const params = [];
    if (req.query.status) { where.push('d.status = ?'); params.push(req.query.status); }
    if (req.query.q) { where.push('(d.title LIKE ? OR u.email LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM custom_designs d JOIN users u ON u.id = d.user_id WHERE ${where.join(' AND ')}`, params)).c;
    const designs = await db.all(
      `SELECT d.id, d.title, d.status, d.locked_at, d.submitted_at, d.updated_at, u.email AS customer_email,
              bs.name AS size_name, t.name AS template_name,
              (SELECT v.version_no FROM design_versions v WHERE v.design_id = d.id ORDER BY v.version_no DESC LIMIT 1) AS latest_version
       FROM custom_designs d
       JOIN users u ON u.id = d.user_id
       LEFT JOIN bottle_sizes bs ON bs.id = d.bottle_size_id
       LEFT JOIN design_templates t ON t.id = d.template_id
       WHERE ${where.join(' AND ')} ORDER BY d.submitted_at DESC, d.updated_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.render('admin/designs', { title: 'Design Reviews', designs, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/designs/:id', requirePermission('designs.view'), async (req, res, next) => {
  try {
    const design = await db.one(
      `SELECT d.*, u.email AS customer_email, bs.name AS size_name, bs.label_width_mm, bs.label_height_mm,
              bs.label_bleed_mm, bs.label_safe_mm, bs.print_spec_status, bs.print_spec_note, t.name AS template_name
       FROM custom_designs d JOIN users u ON u.id = d.user_id
       LEFT JOIN bottle_sizes bs ON bs.id = d.bottle_size_id
       LEFT JOIN design_templates t ON t.id = d.template_id
       WHERE d.id = ?`,
      [req.params.id]
    );
    if (!design) return res.status(404).render('admin/error', { title: 'Not found', message: 'Design not found.', admin: req.session.admin });
    design.design_spec = typeof design.design_spec === 'string' ? JSON.parse(design.design_spec) : design.design_spec;
    const [versions, approvals, labelVersions] = await Promise.all([
      db.all('SELECT * FROM design_versions WHERE design_id = ? ORDER BY version_no DESC', [design.id]),
      db.all('SELECT a.*, u.email AS actor_email FROM design_approvals a LEFT JOIN users u ON u.id = a.actor_id WHERE a.design_id = ? ORDER BY a.id DESC', [design.id]),
      db.all('SELECT id, version_no, artwork_file, profile_version_id, created_at FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL ORDER BY version_no DESC', [design.id]),
    ]);

    // What would block Save Label right now: label size, company profile,
    // and customer contact details inside the label text.
    const labelLib = require('../../lib/label');
    const { readProfile } = require('./companyProfile');
    const profile = await readProfile();
    const contacts = labelLib.findCustomerContact(design.design_spec);
    const missingProfile = labelLib.profileIssues(profile);
    const hasSize = !!(design.label_width_mm && design.label_height_mm);
    const geometry = labelLib.validateGeometry({
      widthMm: design.label_width_mm, heightMm: design.label_height_mm,
      bleedMm: design.label_bleed_mm, safeMm: design.label_safe_mm,
    });
    const labelBlockers = [];
    if (!hasSize) labelBlockers.push('Label print size is not configured (Admin → Bottle Sizes).');
    geometry.errors.forEach((e) => labelBlockers.push(e));
    missingProfile.forEach((m) => labelBlockers.push(`Company profile missing: ${m}.`));
    contacts.forEach((c) => labelBlockers.push(`Customer ${c.label} in label text: ${c.value}`));

    const production = labelLib.productionIssues(profile, design, geometry);
    const productionOwner = [...new Set([
      ...production.owner,
      ...(design.locked_at ? [] : ['The customer has not yet approved and locked the final artwork.']),
    ])];
    const productionTechnical = [...new Set([
      ...production.technical,
      ...labelBlockers.filter((b) => !production.owner.includes(b)),
      ...(labelVersions.length ? [] : ['No print-ready PDF has been saved for this design.']),
    ])];
    const productionReady = productionOwner.length === 0 && productionTechnical.length === 0;

    res.render('admin/design-detail', {
      title: `Design #${design.id} — ${design.title}`, design, versions, approvals,
      labelVersions, labelBlockers, labelReady: labelBlockers.length === 0,
      geometry, productionOwner, productionTechnical, productionReady,
    });
  } catch (err) { next(err); }
});

router.post('/designs/:id/review', requirePermission('designs.edit'), async (req, res, next) => {
  try {
    const action = REVIEW_ACTIONS[req.body.action];
    if (!action) return res.status(422).json({ ok: false, error: 'Unknown review action.' });
    const design = await db.one('SELECT * FROM custom_designs WHERE id = ?', [req.params.id]);
    if (!design) return res.status(404).json({ ok: false, error: 'Design not found.' });
    if (design.locked_at && req.body.action !== 'start') {
      return res.status(409).json({ ok: false, error: 'Design is approved and locked.' });
    }
    const comments = sanitizeText(req.body.comments) || null;
    await db.query('UPDATE custom_designs SET status = ? WHERE id = ?', [action.to, design.id]);
    const latest = await db.one('SELECT id FROM design_versions WHERE design_id = ? ORDER BY version_no DESC LIMIT 1', [design.id]);
    await db.query('INSERT INTO design_approvals (design_id, version_id, action, actor_type, comments) VALUES (?, ?, ?, "admin", ?)',
      [design.id, latest ? latest.id : null, action.action, comments]);
    await adminLog(req.session.admin, `design_${action.action}`, 'custom_design', design.id, design.title, req);

    // Notify the customer (email failure never breaks the flow)
    const customer = await db.one('SELECT email FROM users WHERE id = ?', [design.user_id]);
    const messages = {
      in_review: ['Your design is under review', 'Our team has started reviewing your design.'],
      requested_changes: ['Design corrections requested', `Our team reviewed your design and requested corrections${comments ? `: ${comments}` : ''}. Open the Studio to edit and resubmit.`],
      ready: ['Your artwork is ready for final approval', 'Corrections are complete. Open your design and press "Approve final artwork" to lock it for production.'],
      rejected: ['Design closed', `Your design submission was closed${comments ? `: ${comments}` : ''}. You can duplicate it and start again.`],
    };
    const m = messages[req.body.action];
    if (m && customer) {
      await emailLib.sendMail({ to: customer.email, ...emailLib.brandLayout(m[0], `${m[1]}<br><br>Design: ${design.title}`) });
    }
    res.json({ ok: true, status: action.to });
  } catch (err) { next(err); }
});

module.exports = router;
