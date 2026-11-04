'use strict';
/**
 * Custom Bottle Design Studio API.
 * - Template library browsing (168 editable templates)
 * - Draft/version lifecycle: draft -> submitted -> in_review ->
 *   changes_requested | ready_for_approval -> approved (locked)
 * - Artwork & preview uploads (magic-byte validated)
 * - QR generation for label placement (no paid services)
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const db = require('../../db');
const config = require('../../config');
const { requireCustomer } = require('../../middleware/auth');
const { validate, str, int: vInt, sanitizeText } = require('../../middleware/validate');
const { audit } = require('../../lib/utils');
const emailLib = require('../../lib/email');
const { upload, verifyUpload } = require('../../middleware/uploads');

const router = express.Router();

/* ------------------------------ Studio meta ------------------------------ */

router.get('/meta', async (req, res, next) => {
  try {
    const [sizes, variants, categories, settings] = await Promise.all([
      db.all('SELECT id, name, slug, volume_ml, badge_text, mockup_height, label_width_mm, label_height_mm FROM bottle_sizes WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT id, variant_kind, name, value, bottle_size_id FROM bottle_variants WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT id, name, slug FROM template_categories WHERE is_active = 1 ORDER BY sort_order'),
      db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'design_config'"),
    ]);
    res.json({
      ok: true,
      sizes, variants, categories,
      fonts: ['Georgia', 'Palatino Linotype', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Arial', 'Courier New'],
      designConfig: settings && settings.setting_value ? JSON.parse(settings.setting_value) : {},
      palette: {
        navy: '#0a1b33', black: '#071426', gold: '#c9a227', goldLight: '#e6c65c',
        silver: '#c0c6cf', ice: '#8fd3e8', white: '#ffffff',
      },
    });
  } catch (err) { next(err); }
});

/* ------------------------------ Templates ------------------------------ */

router.get('/templates', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(60, Math.max(1, parseInt(req.query.limit, 10) || 24));
    const where = ["t.status = 'published'", 't.deleted_at IS NULL'];
    const params = [];
    if (req.query.category) { where.push('c.slug = ?'); params.push(String(req.query.category)); }
    if (req.query.featured === '1') where.push('t.is_featured = 1');
    if (req.query.q) { where.push('(t.name LIKE ? OR t.description LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM design_templates t LEFT JOIN template_categories c ON c.id = t.category_id WHERE ${where.join(' AND ')}`, params)).c;
    const rows = await db.all(
      `SELECT t.id, t.name, t.slug, t.description, t.is_featured, t.usage_count, t.thumbnail_svg,
              t.style_tags, c.name AS category_name, c.slug AS category_slug
       FROM design_templates t LEFT JOIN template_categories c ON c.id = t.category_id
       WHERE ${where.join(' AND ')} ORDER BY t.is_featured DESC, t.sort_order, t.id LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.json({ ok: true, items: rows, meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (err) { next(err); }
});

router.get('/templates/:id', async (req, res, next) => {
  try {
    const t = await db.one(
      `SELECT t.*, c.name AS category_name, c.slug AS category_slug FROM design_templates t
       LEFT JOIN template_categories c ON c.id = t.category_id WHERE t.id = ? AND t.deleted_at IS NULL`,
      [req.params.id]
    );
    if (!t || t.status !== 'published') return res.status(404).json({ ok: false, error: 'Template not found.' });
    t.design_spec = typeof t.design_spec === 'string' ? JSON.parse(t.design_spec) : t.design_spec;
    await db.query('UPDATE design_templates SET usage_count = usage_count + 1 WHERE id = ?', [t.id]);
    res.json({ ok: true, template: t });
  } catch (err) { next(err); }
});

/* ------------------------------ QR ------------------------------ */

router.get('/qr', async (req, res, next) => {
  try {
    const text = String(req.query.text || '').slice(0, 300);
    if (!text) return res.status(422).json({ ok: false, error: 'No QR data supplied.' });
    const size = Math.min(400, Math.max(64, parseInt(req.query.size, 10) || 200));
    const dataUrl = await QRCode.toDataURL(text, { width: size, margin: 1, color: { dark: '#0a1b33', light: '#ffffff' } });
    res.json({ ok: true, dataUrl });
  } catch (err) { next(err); }
});

/* ------------------------------ Designs ------------------------------ */

const SPEC_LIMIT = 200 * 1024; // 200KB design JSON

function parseSpec(spec) {
  if (typeof spec === 'string') spec = JSON.parse(spec);
  const json = JSON.stringify(spec);
  if (json.length > SPEC_LIMIT) throw Object.assign(new Error('Design is too large.'), { status: 422 });
  if (!spec || typeof spec !== 'object' || !spec.canvas) throw Object.assign(new Error('Invalid design specification.'), { status: 422 });
  return spec;
}

router.get('/designs', requireCustomer, async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT d.id, d.title, d.status, d.locked_at, d.created_at, d.updated_at,
              bs.name AS size_name, bs.slug AS size_slug, t.name AS template_name,
              (SELECT preview_file FROM design_versions v WHERE v.design_id = d.id ORDER BY version_no DESC LIMIT 1) AS last_preview
       FROM custom_designs d
       LEFT JOIN bottle_sizes bs ON bs.id = d.bottle_size_id
       LEFT JOIN design_templates t ON t.id = d.template_id
       WHERE d.user_id = ? AND d.deleted_at IS NULL ORDER BY d.updated_at DESC`,
      [req.session.userId]
    );
    res.json({ ok: true, items: rows });
  } catch (err) { next(err); }
});

router.post('/designs', requireCustomer, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      bottleSizeId: vInt({ required: true, min: 1 }),
      templateId: vInt({ fallback: null }),
      shapeKey: (v) => str(v, { max: 60 }),
      capColor: (v) => str(v, { max: 20 }),
      labelFormat: (v) => str(v, { max: 60 }),
    });
    let spec = null;
    if (req.body.spec) spec = parseSpec(req.body.spec);
    if (data.templateId) {
      const t = await db.one("SELECT design_spec FROM design_templates WHERE id = ? AND status = 'published' AND deleted_at IS NULL", [data.templateId]);
      if (!t) return res.status(404).json({ ok: false, error: 'Template not found.' });
      if (!spec) spec = typeof t.design_spec === 'string' ? JSON.parse(t.design_spec) : t.design_spec;
    }
    if (!spec) {
      spec = { version: 1, canvas: { width: 600, height: 860 }, background: { type: 'gradient', colors: ['#0a1b33', '#12314f'] },
        border: { style: 'single', color: '#c9a227', width: 4, inset: 18 }, motifs: [], decorativeLines: [],
        texts: [{ id: 'brand', role: 'brand', text: '{{business_name}}', x: 0.5, y: 0.35, size: 48, font: 'Georgia', weight: 'bold', color: '#c9a227', align: 'center' }],
        images: [], qr: { enabled: false }, barcode: { enabled: false } };
    }
    const [r] = await db.query(
      `INSERT INTO custom_designs (user_id, bottle_size_id, template_id, title, design_spec, shape_key, cap_color, label_format, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [req.session.userId, data.bottleSizeId, data.templateId, data.title, JSON.stringify(spec),
        data.shapeKey || null, data.capColor || null, data.labelFormat || null]
    );
    await db.query('INSERT INTO design_versions (design_id, version_no, design_spec, note, created_by) VALUES (?, 1, ?, ?, "customer")',
      [r.insertId, JSON.stringify(spec), 'Initial version']);
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'design_create', entityId: r.insertId, summary: data.title, ip: req.ip });
    res.json({ ok: true, id: r.insertId });
  } catch (err) { next(err); }
});

async function loadOwnDesign(req) {
  const d = await db.one('SELECT * FROM custom_designs WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!d || d.user_id !== req.session.userId) return null;
  return d;
}

router.get('/designs/:id', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    const [versions, approvals, size] = await Promise.all([
      db.all('SELECT id, version_no, note, preview_file, artwork_file, is_approved, created_at FROM design_versions WHERE design_id = ? ORDER BY version_no DESC', [d.id]),
      db.all('SELECT action, actor_type, comments, created_at FROM design_approvals WHERE design_id = ? ORDER BY id DESC LIMIT 20', [d.id]),
      db.one('SELECT name, label_width_mm, label_height_mm, mockup_height FROM bottle_sizes WHERE id = ?', [d.bottle_size_id]),
    ]);
    d.design_spec = typeof d.design_spec === 'string' ? JSON.parse(d.design_spec) : d.design_spec;
    res.json({ ok: true, design: d, versions, approvals, size });
  } catch (err) { next(err); }
});

router.put('/designs/:id', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    if (d.locked_at || d.status === 'approved') {
      return res.status(409).json({ ok: false, error: 'This design is approved and locked. Duplicate it to make further edits.' });
    }
    if (!['draft', 'changes_requested', 'in_review', 'submitted'].includes(d.status)) {
      return res.status(409).json({ ok: false, error: 'This design cannot be edited in its current state.' });
    }
    const updates = {};
    if (req.body.title) updates.title = String(req.body.title).slice(0, 190);
    if (req.body.spec) updates.design_spec = JSON.stringify(parseSpec(req.body.spec));
    if (req.body.shapeKey != null) updates.shape_key = String(req.body.shapeKey).slice(0, 60);
    if (req.body.capColor != null) updates.cap_color = String(req.body.capColor).slice(0, 20);
    if (req.body.labelFormat != null) updates.label_format = String(req.body.labelFormat).slice(0, 60);
    if (!Object.keys(updates).length) return res.json({ ok: true, unchanged: true });
    const cols = Object.keys(updates);
    await db.query(`UPDATE custom_designs SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...cols.map((c) => updates[c]), d.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/designs/:id/versions', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    if (d.locked_at) return res.status(409).json({ ok: false, error: 'Approved designs are locked.' });
    const spec = parseSpec(req.body.spec || d.design_spec);
    const note = sanitizeText(req.body.note) || null;
    const latest = await db.one('SELECT MAX(version_no) AS v FROM design_versions WHERE design_id = ?', [d.id]);
    const versionNo = (latest.v || 0) + 1;

    let previewFile = null;
    if (typeof req.body.preview === 'string' && req.body.preview.startsWith('data:image/png;base64,')) {
      const buf = Buffer.from(req.body.preview.slice('data:image/png;base64,'.length), 'base64');
      if (buf.length > 3 * 1024 * 1024) return res.status(422).json({ ok: false, error: 'Preview image too large (max 3MB).' });
      if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
        return res.status(422).json({ ok: false, error: 'Preview must be a PNG image.' });
      }
      const dir = path.join(config.root, config.upload.dir, new Date().toISOString().slice(0, 7));
      fs.mkdirSync(dir, { recursive: true });
      const fname = `preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
      fs.writeFileSync(path.join(dir, fname), buf);
      previewFile = `${config.upload.dir}/${new Date().toISOString().slice(0, 7)}/${fname}`.replace(/\\/g, '/');
    }

    await db.query('INSERT INTO design_versions (design_id, version_no, design_spec, preview_file, note, created_by) VALUES (?, ?, ?, ?, ?, "customer")',
      [d.id, versionNo, JSON.stringify(spec), previewFile, note]);
    await db.query('UPDATE custom_designs SET design_spec = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', [JSON.stringify(spec), d.id]);
    res.json({ ok: true, versionNo, previewFile });
  } catch (err) { next(err); }
});

router.get('/designs/:id/versions', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    const versions = await db.all(
      'SELECT id, version_no, note, preview_file, artwork_file, is_approved, created_at FROM design_versions WHERE design_id = ? ORDER BY version_no DESC',
      [d.id]
    );
    res.json({ ok: true, versions });
  } catch (err) { next(err); }
});

router.post('/designs/:id/submit', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    if (!['draft', 'changes_requested'].includes(d.status)) {
      return res.status(409).json({ ok: false, error: 'This design is already under review.' });
    }
    const comments = sanitizeText(req.body.comments) || null;
    await db.query("UPDATE custom_designs SET status = 'submitted', submitted_at = UTC_TIMESTAMP() WHERE id = ?", [d.id]);
    const latest = await db.one('SELECT MAX(version_no) AS v FROM design_versions WHERE design_id = ?', [d.id]);
    const version = await db.one('SELECT id FROM design_versions WHERE design_id = ? AND version_no = ?', [d.id, latest.v || 1]);
    await db.query('INSERT INTO design_approvals (design_id, version_id, action, actor_type, actor_id, comments) VALUES (?, ?, "submitted", "customer", ?, ?)',
      [d.id, version ? version.id : null, req.session.userId, comments]);
    const brandRow = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_brand'");
    const notifyEmail = brandRow && brandRow.setting_value
      ? (JSON.parse(brandRow.setting_value).supportEmail || config.app.supportEmail)
      : config.app.supportEmail;
    await emailLib.sendMail({
      to: notifyEmail,
      ...emailLib.brandLayout('Design submitted for review', `A customer design (#${d.id}: ${d.title}) is awaiting review.`),
    });
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'design_submit', entityId: d.id, ip: req.ip });
    res.json({ ok: true, status: 'submitted' });
  } catch (err) { next(err); }
});

router.post('/designs/:id/approve', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    if (d.status !== 'ready_for_approval') {
      return res.status(409).json({ ok: false, error: 'Our team has not marked this artwork ready for your final approval yet.' });
    }
    await db.query("UPDATE custom_designs SET status = 'approved', locked_at = UTC_TIMESTAMP() WHERE id = ?", [d.id]);
    const latest = await db.one('SELECT MAX(version_no) AS v FROM design_versions WHERE design_id = ?', [d.id]);
    await db.query('UPDATE design_versions SET is_approved = 1 WHERE design_id = ? AND version_no = ?', [d.id, latest.v || 1]);
    const version = await db.one('SELECT id FROM design_versions WHERE design_id = ? AND version_no = ?', [d.id, latest.v || 1]);
    await db.query('INSERT INTO design_approvals (design_id, version_id, action, actor_type, actor_id, comments) VALUES (?, ?, "approved", "customer", ?, ?)',
      [d.id, version ? version.id : null, req.session.userId, 'Final artwork approved by customer']);
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'design_approve', entityId: d.id, summary: 'Artwork locked', ip: req.ip });
    res.json({ ok: true, status: 'approved', lockedAt: new Date().toISOString() });
  } catch (err) { next(err); }
});

/** Duplicate an approved/design into a fresh editable draft. */
router.post('/designs/:id/duplicate', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    const [r] = await db.query(
      `INSERT INTO custom_designs (user_id, bottle_size_id, template_id, title, design_spec, shape_key, cap_color, label_format, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [req.session.userId, d.bottle_size_id, d.template_id, `${d.title} (copy)`.slice(0, 190), d.design_spec, d.shape_key, d.cap_color, d.label_format]
    );
    await db.query('INSERT INTO design_versions (design_id, version_no, design_spec, note, created_by) VALUES (?, 1, ?, "Duplicated", "customer")',
      [r.insertId, d.design_spec]);
    res.json({ ok: true, id: r.insertId });
  } catch (err) { next(err); }
});

/* ------------------------- Artwork & previews ------------------------- */

router.post('/artwork', requireCustomer, (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      const designId = parseInt(req.body.designId, 10);
      const versionId = req.body.versionId ? parseInt(req.body.versionId, 10) : null;
      if (!designId) return res.status(422).json({ ok: false, error: 'designId is required.' });
      const d = await db.one('SELECT * FROM custom_designs WHERE id = ? AND deleted_at IS NULL', [designId]);
      if (!d || d.user_id !== req.session.userId) return res.status(404).json({ ok: false, error: 'Design not found.' });

      await verifyUpload({ allowed: ['image'], purpose: 'artwork' })(req, res, async (e) => {
        if (e) throw e;
        const rel = path.relative(config.root, req.file.path).split(path.sep).join('/');
        let target = versionId;
        if (!target) {
          const latest = await db.one('SELECT MAX(version_no) AS v FROM design_versions WHERE design_id = ?', [designId]);
          const v = await db.one('SELECT id FROM design_versions WHERE design_id = ? AND version_no = ?', [designId, latest.v || 1]);
          target = v ? v.id : null;
        }
        if (target) await db.query('UPDATE design_versions SET artwork_file = ? WHERE id = ? AND design_id = ?', [rel, target, designId]);
        res.json({ ok: true, file: rel });
      });
    } catch (e) { next(e); }
  });
});

/** Download a version's preview or artwork (owner only). */
router.get('/designs/:id/files/:versionId/:kind', requireCustomer, async (req, res, next) => {
  try {
    const d = await loadOwnDesign(req);
    if (!d) return res.status(404).json({ ok: false, error: 'Design not found.' });
    const v = await db.one('SELECT * FROM design_versions WHERE id = ? AND design_id = ?', [req.params.versionId, d.id]);
    if (!v) return res.status(404).json({ ok: false, error: 'Version not found.' });
    const rel = req.params.kind === 'artwork' ? v.artwork_file : v.preview_file;
    if (!rel) return res.status(404).json({ ok: false, error: 'No file for this version yet.' });
    const abs = path.join(config.root, rel);
    if (!abs.startsWith(path.join(config.root))) return res.status(400).json({ ok: false, error: 'Invalid path.' });
    if (!fs.existsSync(abs)) return res.status(404).json({ ok: false, error: 'File missing.' });
    res.download(abs, `${d.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-v${v.version_no}-${req.params.kind}.png`);
  } catch (err) { next(err); }
});

module.exports = router;
