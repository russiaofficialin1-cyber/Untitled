'use strict';
/**
 * Admin Licenses & Compliance Documents.
 * The owner uploads REAL certificates here later; every field can stay
 * pending until then. Nothing is ever invented or auto-published.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const { upload } = require('../../middleware/uploads');
const { sniff } = require('../../middleware/uploads');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

router.get('/', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 25 });
    const where = ['d.deleted_at IS NULL'];
    const params = [];
    if (req.query.category) { where.push('c.slug = ?'); params.push(req.query.category); }
    if (req.query.status) { where.push('d.status = ?'); params.push(req.query.status); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM compliance_documents d LEFT JOIN compliance_categories c ON c.id = d.category_id WHERE ${where.join(' AND ')}`, params)).c;
    const [docs, categories, expiring] = await Promise.all([
      db.all(
        `SELECT d.*, c.name AS category_name, c.slug AS category_slug, a.full_name AS uploader
         FROM compliance_documents d
         LEFT JOIN compliance_categories c ON c.id = d.category_id
         LEFT JOIN admins a ON a.id = d.uploaded_by
         WHERE ${where.join(' AND ')} ORDER BY c.sort_order, d.id DESC LIMIT ? OFFSET ?`,
        [...params, limit, (page - 1) * limit]
      ),
      db.all('SELECT * FROM compliance_categories WHERE is_active = 1 ORDER BY sort_order'),
      db.all(`SELECT d.*, c.name AS category_name FROM compliance_documents d
              LEFT JOIN compliance_categories c ON c.id = d.category_id
              WHERE d.expiry_date IS NOT NULL AND d.deleted_at IS NULL
                AND d.expiry_date BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL 90 DAY)
              ORDER BY d.expiry_date`),
    ]);
    const expired = await db.all(`SELECT d.*, c.name AS category_name FROM compliance_documents d
      LEFT JOIN compliance_categories c ON c.id = d.category_id
      WHERE d.expiry_date IS NOT NULL AND d.expiry_date < UTC_DATE() AND d.deleted_at IS NULL ORDER BY d.expiry_date`);
    // Coverage checklist: is each category filled?
    const coverage = await db.all(
      `SELECT c.name, c.slug, COUNT(d.id) AS doc_count
       FROM compliance_categories c LEFT JOIN compliance_documents d
         ON d.category_id = c.id AND d.deleted_at IS NULL
       WHERE c.is_active = 1 GROUP BY c.id ORDER BY c.sort_order`
    );
    res.render('admin/compliance', { title: 'Licenses & Compliance Documents', docs, categories, expiring, expired, coverage, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

const ALLOWED = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

router.post('/save', requirePermission(['cms.create', 'cms.edit']), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      const data = validate(req.body, {
        category_id: (v) => ({ value: v ? parseInt(v, 10) : null }),
        title: (v) => str(v, { max: 190, required: true }),
        licence_number: (v) => str(v, { max: 120 }),
        issuing_authority: (v) => str(v, { max: 190 }),
        issue_date: (v) => ({ value: v || null }),
        expiry_date: (v) => ({ value: v || null }),
        status: oneOf(['draft', 'published', 'archived'], { fallback: 'draft' }),
        is_public: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
        verification_note: (v) => str(v, { max: 400 }),
        notes: (v) => str(sanitizeText(v), { max: 4000 }),
      });

      let fileRecord = null;
      if (req.file) {
        // Magic-byte validation: PDF / PNG / JPEG / WEBP / GIF only.
        const head = Buffer.alloc(16);
        const fd = fs.openSync(req.file.path, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
        const sig = sniff(head);
        if (!sig || !ALLOWED[sig.mime]) {
          fs.unlinkSync(req.file.path);
          return res.status(422).json({ ok: false, error: 'Only PDF, PNG, JPG, WEBP or GIF documents are allowed.' });
        }
        fileRecord = {
          file_path: path.relative(config.root, req.file.path).split(path.sep).join('/'),
          mime_type: sig.mime,
          original_name: String(req.file.originalname).slice(0, 255),
        };
      }

      const id = req.body.id ? parseInt(req.body.id, 10) : null;
      if (id) {
        const existing = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [id]);
        if (!existing) return res.status(404).json({ ok: false, error: 'Document not found.' });
        await db.query(
          `UPDATE compliance_documents SET category_id=?, title=?, licence_number=?, issuing_authority=?, issue_date=?,
             expiry_date=?, status=?, is_public=?, verification_note=?, notes=?,
             file_path=COALESCE(?, file_path), mime_type=COALESCE(?, mime_type), original_name=COALESCE(?, original_name)
           WHERE id=?`,
          [data.category_id, data.title, data.licence_number || null, data.issuing_authority || null, data.issue_date,
            data.expiry_date, data.status, data.is_public.value ? 1 : 0, data.verification_note || null, data.notes || null,
            fileRecord ? fileRecord.file_path : null, fileRecord ? fileRecord.mime_type : null, fileRecord ? fileRecord.original_name : null,
            id]
        );
        await db.query('INSERT INTO compliance_document_history (document_id, action, file_path, original_name, note, actor_id) VALUES (?, ?, ?, ?, ?, ?)',
          [id, fileRecord ? 'replaced' : 'edited', fileRecord ? fileRecord.file_path : null, fileRecord ? fileRecord.original_name : null,
            fileRecord ? 'File replaced' : 'Metadata updated', req.session.admin.id]);
        await adminLog(req.session.admin, 'compliance_update', 'compliance_document', id, data.title, req);
        flash(req, 'Document updated.');
      } else {
        const [r] = await db.query(
          `INSERT INTO compliance_documents (category_id, title, licence_number, issuing_authority, issue_date, expiry_date,
             file_path, mime_type, original_name, status, is_public, verification_note, notes, uploaded_by)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [data.category_id, data.title, data.licence_number || null, data.issuing_authority || null, data.issue_date,
            data.expiry_date, fileRecord ? fileRecord.file_path : null, fileRecord ? fileRecord.mime_type : null,
            fileRecord ? fileRecord.original_name : null, data.status, data.is_public.value ? 1 : 0,
            data.verification_note || null, data.notes || null, req.session.admin.id]
        );
        await db.query('INSERT INTO compliance_document_history (document_id, action, file_path, original_name, actor_id) VALUES (?, "uploaded", ?, ?, ?)',
          [r.insertId, fileRecord ? fileRecord.file_path : null, fileRecord ? fileRecord.original_name : null, req.session.admin.id]);
        await adminLog(req.session.admin, 'compliance_upload', 'compliance_document', r.insertId, data.title, req);
        flash(req, 'Document uploaded.');
      }
      res.redirect('/admin/compliance');
    } catch (e) { next(e); }
  });
});

router.post('/:id/status', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const status = ['draft', 'published', 'archived'].includes(req.body.status) ? req.body.status : 'draft';
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!doc) return res.status(404).json({ ok: false, error: 'Not found.' });
    if (status === 'published' && !doc.file_path && !doc.licence_number) {
      return res.status(422).json({ ok: false, error: 'Upload the actual document (or enter a verified licence number) before publishing. Nothing unverified goes public.' });
    }
    await db.query('UPDATE compliance_documents SET status = ? WHERE id = ?', [status, doc.id]);
    await db.query('INSERT INTO compliance_document_history (document_id, action, note, actor_id) VALUES (?, ?, ?, ?)',
      [doc.id, status, `Status → ${status}`, req.session.admin.id]);
    await adminLog(req.session.admin, 'compliance_status', 'compliance_document', doc.id, status, req);
    res.json({ ok: true, status });
  } catch (err) { next(err); }
});

router.post('/:id/public', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!doc) return res.status(404).json({ ok: false, error: 'Not found.' });
    if (!doc.is_public && (doc.status !== 'published' || !doc.file_path)) {
      return res.status(422).json({ ok: false, error: 'A document must be published with its file before it can be displayed publicly.' });
    }
    await db.query('UPDATE compliance_documents SET is_public = ? WHERE id = ?', [doc.is_public ? 0 : 1, doc.id]);
    await db.query('INSERT INTO compliance_document_history (document_id, action, note, actor_id) VALUES (?, ?, ?, ?)',
      [doc.id, doc.is_public ? 'hidden_public' : 'shown_public', doc.is_public ? 'Removed from website' : 'Displayed on website', req.session.admin.id]);
    res.json({ ok: true, isPublic: !doc.is_public });
  } catch (err) { next(err); }
});

router.get('/:id/download', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!doc || !doc.file_path) return res.status(404).json({ ok: false, error: 'No file uploaded for this document.' });
    const abs = path.join(config.root, doc.file_path);
    if (!abs.startsWith(path.join(config.root)) || !fs.existsSync(abs)) return res.status(404).json({ ok: false, error: 'File missing on disk.' });
    await db.query('INSERT INTO compliance_document_history (document_id, action, actor_id) VALUES (?, "downloaded", ?)', [doc.id, req.session.admin.id]);
    res.download(abs, (doc.original_name || `compliance-${doc.id}`).replace(/[^\w.\- ]/g, '_'));
  } catch (err) { next(err); }
});

router.get('/:id/history', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const rows = await db.all(
      'SELECT h.*, a.full_name FROM compliance_document_history h LEFT JOIN admins a ON a.id = h.actor_id WHERE h.document_id = ? ORDER BY h.id DESC',
      [req.params.id]
    );
    res.json({ ok: true, history: rows });
  } catch (err) { next(err); }
});

router.post('/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE compliance_documents SET deleted_at = UTC_TIMESTAMP(), status = "archived", is_public = 0 WHERE id = ?', [req.params.id]);
    await db.query('INSERT INTO compliance_document_history (document_id, action, actor_id) VALUES (?, "deleted", ?)', [req.params.id, req.session.admin.id]);
    await adminLog(req.session.admin, 'compliance_delete', 'compliance_document', req.params.id, null, req);
    flash(req, 'Document archived (recoverable record retained).', 'info');
    res.redirect('/admin/compliance');
  } catch (err) { next(err); }
});

router.post('/categories/save', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120, required: true }),
      slug: (v) => str(v, { max: 140, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      sort_order: (v) => ({ value: parseInt(v, 10) || 0 }),
    });
    await db.query('INSERT IGNORE INTO compliance_categories (name, slug, sort_order) VALUES (?,?,?)',
      [data.name, data.slug, data.sort_order]);
    flash(req, 'Category saved.');
    res.redirect('/admin/compliance');
  } catch (err) { next(err); }
});

module.exports = router;
