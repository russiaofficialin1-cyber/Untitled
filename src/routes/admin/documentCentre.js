'use strict';
/**
 * Admin Document Centre — private document vault.
 *
 * Security model:
 *  - files are written to storage/documents/ (outside the public web root) and
 *    are NEVER served by express.static;
 *  - every read goes through GET /admin/document-centre/:id/download which
 *    requires an authenticated admin session plus cms.view permission;
 *  - uploads are validated by magic bytes (a .pdf that is really a script is
 *    refused) and randomised on disk;
 *  - downloads, uploads, replacements, verifications and deletions are all
 *    written to document_access_logs and the admin activity log;
 *  - paths are resolved and checked to stay inside the vault (no traversal).
 *
 * Nothing is invented: document slots explain what a document is and whether it
 * may be required, but a document only becomes "verified" when an admin uploads
 * the real file and marks it verified.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { adminLog } = require('../../lib/utils');
const { sniff } = require('../../middleware/uploads');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

const VAULT = path.join(config.root, 'storage', 'documents');
fs.mkdirSync(VAULT, { recursive: true });

const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const sub = new Date().toISOString().slice(0, 7);
    const dir = path.join(VAULT, sub);
    try { fs.mkdirSync(dir, { recursive: true }); cb(null, dir); } catch (err) { cb(err); }
  },
  filename(req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase().slice(0, 6);
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${/^\.[a-z0-9]{1,6}$/.test(ext) ? ext : ''}`);
  },
});
const docUpload = multer({
  storage,
  limits: { fileSize: config.upload.maxBytes, files: 1, fields: 40 },
  fileFilter(req, file, cb) {
    if (/\.svg$/i.test(file.originalname) || file.mimetype === 'image/svg+xml') {
      return cb(new Error('SVG files are not accepted for private documents.'));
    }
    cb(null, true);
  },
});

function vaultPath(relative) {
  if (!relative) return null;
  const abs = path.resolve(config.root, relative);
  if (!abs.startsWith(path.resolve(VAULT))) return null; // traversal / legacy path
  return abs;
}

function checkFile(file) {
  const head = Buffer.alloc(16);
  const fd = fs.openSync(file.path, 'r');
  try { fs.readSync(fd, head, 0, 16, 0); } finally { fs.closeSync(fd); }
  return sniff(head);
}

async function logAccess(req, documentId, action, note) {
  try {
    await db.query(
      'INSERT INTO document_access_logs (document_id, admin_id, action, note, ip) VALUES (?, ?, ?, ?, ?)',
      [documentId, req.session.admin ? req.session.admin.id : null, action, note ? String(note).slice(0, 300) : null, req.ip || null]
    );
  } catch (_) { /* logging must never break the request */ }
}

async function entityList() {
  return db.all('SELECT * FROM legal_entities WHERE deleted_at IS NULL ORDER BY is_primary DESC, name');
}

async function reminderSetting() {
  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'document_centre'");
  let parsed = {};
  if (row && row.setting_value) { try { parsed = JSON.parse(row.setting_value); } catch (_) { parsed = {}; } }
  const days = Number(parsed.reminderDays);
  return Number.isFinite(days) && days >= 7 && days <= 365 ? Math.round(days) : 60;
}

/* ------------------------------ Dashboard ------------------------------ */

router.get('/', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const reminderDays = await reminderSetting();
    const where = ['d.deleted_at IS NULL'];
    const params = [];
    if (req.query.entity) { where.push('d.entity_id = ?'); params.push(parseInt(req.query.entity, 10) || 0); }
    if (req.query.category) { where.push('c.slug = ?'); params.push(req.query.category); }
    if (req.query.verification === 'verified') where.push('d.is_verified = 1');
    if (req.query.verification === 'pending') where.push('d.is_verified = 0');
    if (req.query.verification === 'file') where.push('d.file_path IS NOT NULL');
    if (req.query.verification === 'missing') where.push('d.file_path IS NULL');
    if (req.query.q) {
      where.push('(d.title LIKE ? OR d.reference_number LIKE ? OR d.original_name LIKE ?)');
      const like = `%${String(req.query.q).slice(0, 90)}%`;
      params.push(like, like, like);
    }

    const [docs, entities, categories, slots, stats, expiring, expired, recentLogs] = await Promise.all([
      db.all(
        `SELECT d.*, c.name AS category_name, c.slug AS category_slug, e.name AS entity_name, s.name AS slot_name,
                a.full_name AS uploader
         FROM compliance_documents d
         LEFT JOIN compliance_categories c ON c.id = d.category_id
         LEFT JOIN legal_entities e ON e.id = d.entity_id
         LEFT JOIN document_slots s ON s.id = d.slot_id
         LEFT JOIN admins a ON a.id = d.uploaded_by
         WHERE ${where.join(' AND ')}
         ORDER BY (d.file_path IS NULL) DESC, d.updated_at DESC LIMIT 200`,
        params
      ),
      entityList(),
      db.all('SELECT * FROM compliance_categories WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT s.*, c.name AS category_name FROM document_slots s LEFT JOIN compliance_categories c ON c.slug = s.category_key WHERE s.is_active = 1 ORDER BY s.category_key, s.sort_order'),
      db.one(`SELECT
          COUNT(*) AS total,
          SUM(file_path IS NOT NULL) AS uploaded,
          SUM(file_path IS NULL) AS missing,
          SUM(is_verified = 1) AS verified,
          SUM(is_verified = 0) AS pending,
          SUM(expiry_date IS NOT NULL AND expiry_date < UTC_DATE()) AS expired,
          SUM(expiry_date IS NOT NULL AND expiry_date BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL ? DAY)) AS expiring
        FROM compliance_documents WHERE deleted_at IS NULL`, [reminderDays]),
      db.all(`SELECT d.id, d.title, d.expiry_date, e.name AS entity_name FROM compliance_documents d
              LEFT JOIN legal_entities e ON e.id = d.entity_id
              WHERE d.expiry_date IS NOT NULL AND d.deleted_at IS NULL
                AND d.expiry_date BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL ? DAY)
              ORDER BY d.expiry_date LIMIT 20`, [reminderDays]),
      db.all(`SELECT d.id, d.title, d.expiry_date FROM compliance_documents d
              WHERE d.expiry_date IS NOT NULL AND d.expiry_date < UTC_DATE() AND d.deleted_at IS NULL
              ORDER BY d.expiry_date LIMIT 20`),
      db.all(`SELECT l.*, d.title, a.full_name AS admin_name FROM document_access_logs l
              LEFT JOIN compliance_documents d ON d.id = l.document_id
              LEFT JOIN admins a ON a.id = l.admin_id
              ORDER BY l.id DESC LIMIT 12`),
    ]);

    // Slot coverage: which defined document types already have a file.
    const filled = new Set(docs.filter((d) => d.slot_id && d.file_path).map((d) => d.slot_id));
    const coverage = slots.map((s) => ({ ...s, filled: filled.has(s.id) }));

    res.render('admin/document-centre', {
      title: 'Document Centre',
      docs, entities, categories, coverage, stats: stats || {}, expiring, expired, recentLogs,
      reminderDays, query: req.query,
      allowedTypes: ALLOWED,
    });
  } catch (err) { next(err); }
});

/* ---------------------------- Legal entities ---------------------------- */

router.get('/entities', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const entities = await entityList();
    const counts = await db.all(
      `SELECT entity_id, COUNT(*) AS total, SUM(file_path IS NOT NULL) AS uploaded
       FROM compliance_documents WHERE deleted_at IS NULL GROUP BY entity_id`
    );
    res.render('admin/document-entities', { title: 'Legal Entities', entities, counts, query: req.query });
  } catch (err) { next(err); }
});

router.post('/entities/save', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const b = req.body;
    const name = String(b.name || '').trim().slice(0, 190);
    if (!name) {
      flash(req, 'Enter the legal entity name.', 'error');
      return res.redirect('/admin/document-centre/entities');
    }
    const entityType = ['proprietorship', 'partnership', 'llp', 'private_limited', 'other'].includes(b.entity_type)
      ? b.entity_type : 'proprietorship';
    const status = ['not_registered', 'in_progress', 'registered'].includes(b.registration_status)
      ? b.registration_status : 'not_registered';
    const values = [
      name, entityType, status,
      String(b.pan || '').trim().toUpperCase().slice(0, 20) || null,
      String(b.cin || '').trim().toUpperCase().slice(0, 30) || null,
      String(b.gstin || '').trim().toUpperCase().slice(0, 20) || null,
      String(b.registered_address || '').trim().slice(0, 400) || null,
      String(b.contact_email || '').trim().slice(0, 190) || null,
      String(b.contact_phone || '').trim().slice(0, 30) || null,
      b.registration_date || null,
      String(b.notes || '').trim().slice(0, 4000) || null,
    ];
    const id = b.id ? parseInt(b.id, 10) : null;
    if (id) {
      await db.query(
        `UPDATE legal_entities SET name=?, entity_type=?, registration_status=?, pan=?, cin=?, gstin=?,
           registered_address=?, contact_email=?, contact_phone=?, registration_date=?, notes=? WHERE id=? AND deleted_at IS NULL`,
        [...values, id]
      );
      await adminLog(req.session.admin, 'entity_update', 'legal_entity', id, name, req);
      flash(req, 'Legal entity updated.');
    } else {
      const [r] = await db.query(
        `INSERT INTO legal_entities (name, entity_type, registration_status, pan, cin, gstin, registered_address,
           contact_email, contact_phone, registration_date, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        values
      );
      await adminLog(req.session.admin, 'entity_create', 'legal_entity', r.insertId, name, req);
      flash(req, 'Legal entity added. Upload its documents in the Document Centre.');
    }
    res.redirect('/admin/document-centre/entities');
  } catch (err) { next(err); }
});

router.post('/entities/:id/primary', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const entity = await db.one('SELECT * FROM legal_entities WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!entity) return res.status(404).json({ ok: false, error: 'Not found.' });
    await db.query('UPDATE legal_entities SET is_primary = 0');
    await db.query('UPDATE legal_entities SET is_primary = 1 WHERE id = ?', [id]);
    await adminLog(req.session.admin, 'entity_primary', 'legal_entity', id, entity.name, req);
    flash(req, `${entity.name} is now the primary entity.`);
    res.redirect('/admin/document-centre/entities');
  } catch (err) { next(err); }
});

router.post('/entities/:id/delete', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const entity = await db.one('SELECT * FROM legal_entities WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!entity) return res.status(404).json({ ok: false, error: 'Not found.' });
    const used = await db.one('SELECT COUNT(*) AS c FROM compliance_documents WHERE entity_id = ? AND deleted_at IS NULL', [id]);
    if (used.c > 0) {
      flash(req, 'Move or delete this entity\'s documents before removing the entity. Nothing was changed.', 'error');
      return res.redirect('/admin/document-centre/entities');
    }
    await db.query('UPDATE legal_entities SET deleted_at = UTC_TIMESTAMP(), is_primary = 0 WHERE id = ?', [id]);
    await adminLog(req.session.admin, 'entity_delete', 'legal_entity', id, entity.name, req);
    flash(req, 'Legal entity removed (documents were unaffected).');
    res.redirect('/admin/document-centre/entities');
  } catch (err) { next(err); }
});

/* --------------------------- Slot catalogue --------------------------- */

router.get('/slots', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const [slots, categories, entities] = await Promise.all([
      db.all(`SELECT s.*, c.name AS category_name FROM document_slots s
              LEFT JOIN compliance_categories c ON c.slug = s.category_key
              WHERE s.is_active = 1 ORDER BY s.category_key, s.sort_order, s.id`),
      db.all('SELECT * FROM compliance_categories WHERE is_active = 1 ORDER BY sort_order'),
      entityList(),
    ]);
    const uploaded = await db.all(
      `SELECT slot_id, COUNT(*) AS c FROM compliance_documents
       WHERE slot_id IS NOT NULL AND file_path IS NOT NULL AND deleted_at IS NULL GROUP BY slot_id`
    );
    const haveFiles = new Map(uploaded.map((r) => [r.slot_id, r.c]));
    res.render('admin/document-slots', { title: 'Document Types', slots, categories, entities, haveFiles, query: req.query });
  } catch (err) { next(err); }
});

/** Admin-defined category (beyond the seeded set). */
router.post('/categories/save', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim().slice(0, 120);
    if (!name) {
      flash(req, 'Enter a category name.', 'error');
      return res.redirect('/admin/document-centre/slots');
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140)
      || `category-${Date.now()}`;
    const max = await db.one('SELECT COALESCE(MAX(sort_order), 0) AS m FROM compliance_categories');
    await db.query(
      'INSERT INTO compliance_categories (name, slug, sort_order) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)',
      [name, slug, (max.m || 0) + 10]
    );
    await adminLog(req.session.admin, 'doc_category_create', 'compliance_category', slug, name, req);
    flash(req, 'Category saved.');
    res.redirect('/admin/document-centre/slots');
  } catch (err) { next(err); }
});

/** Admin-defined document type. */
router.post('/slots/save', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const b = req.body;
    const name = String(b.name || '').trim().slice(0, 190);
    const category = String(b.category_key || '').trim().slice(0, 60);
    if (!name || !category) {
      flash(req, 'A document type needs a name and a category.', 'error');
      return res.redirect('/admin/document-centre/slots');
    }
    const slug = String(b.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)
      || `doc-${Date.now()}`;
    const applicability = ['mandatory', 'conditional', 'optional'].includes(b.applicability) ? b.applicability : 'conditional';
    const max = await db.one('SELECT COALESCE(MAX(sort_order), 0) AS m FROM document_slots WHERE category_key = ?', [category]);
    await db.query(
      `INSERT INTO document_slots (category_key, slug, name, what_it_is, why_required, issued_by, applicability,
         applies_to, where_to_get, needs_issue_date, needs_expiry, sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE name = VALUES(name)`,
      [category, slug, name,
        String(b.what_it_is || '').slice(0, 600) || null,
        String(b.why_required || '').slice(0, 600) || null,
        String(b.issued_by || '').slice(0, 190) || null,
        applicability,
        String(b.applies_to || '').slice(0, 240) || null,
        String(b.where_to_get || '').slice(0, 300) || null,
        b.needs_issue_date === 'on' ? 1 : 0,
        b.needs_expiry === 'on' ? 1 : 0,
        (max.m || 0) + 10]
    );
    await adminLog(req.session.admin, 'doc_slot_create', 'document_slot', slug, name, req);
    flash(req, 'Document type saved.');
    res.redirect('/admin/document-centre/slots');
  } catch (err) { next(err); }
});

/* ------------------------------- Upload ------------------------------- */

router.post('/upload', requirePermission('cms.edit'), (req, res, next) => {
  docUpload.single('file')(req, res, async (err) => {
    if (err) {
      flash(req, `Upload failed: ${err.message}`, 'error');
      return res.redirect('/admin/document-centre');
    }
    try {
      const b = req.body;
      const title = String(b.title || '').trim().slice(0, 190);
      if (!title) {
        if (req.file) { try { fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ } }
        flash(req, 'Give the document a title before uploading.', 'error');
        return res.redirect('/admin/document-centre');
      }
      let fileRecord = null;
      if (req.file) {
        const sig = checkFile(req.file);
        if (!sig || !ALLOWED.includes(sig.mime)) {
          try { fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ }
          flash(req, 'That file is not a real PDF, PNG, JPG, WEBP or GIF. Nothing was saved.', 'error');
          return res.redirect('/admin/document-centre');
        }
        fileRecord = {
          file_path: path.relative(config.root, req.file.path).split(path.sep).join('/'),
          mime_type: sig.mime,
          original_name: String(req.file.originalname || '').slice(0, 255),
          file_size: req.file.size,
        };
      }
      const entityId = b.entity_id ? parseInt(b.entity_id, 10) : null;
      const categoryId = b.category_id ? parseInt(b.category_id, 10) : null;
      const slotId = b.slot_id ? parseInt(b.slot_id, 10) : null;
      const id = b.id ? parseInt(b.id, 10) : null;

      if (id) {
        const existing = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [id]);
        if (!existing) {
          if (fileRecord) { try { fs.unlinkSync(vaultPath(fileRecord.file_path)); } catch (_) { /* ignore */ } }
          flash(req, 'Document not found.', 'error');
          return res.redirect('/admin/document-centre');
        }
        await db.query(
          `UPDATE compliance_documents SET entity_id=?, category_id=?, slot_id=?, title=?, reference_number=?,
             issuing_authority=?, issue_date=?, expiry_date=?, notes=?,
             file_path=COALESCE(?, file_path), mime_type=COALESCE(?, mime_type),
             original_name=COALESCE(?, original_name), file_size=COALESCE(?, file_size),
             is_verified = CASE WHEN ? IS NULL THEN is_verified ELSE 0 END
           WHERE id=?`,
          [entityId, categoryId, slotId, title,
            String(b.reference_number || '').trim().slice(0, 120) || null,
            String(b.issuing_authority || '').trim().slice(0, 190) || null,
            b.issue_date || null, b.expiry_date || null,
            String(b.notes || '').slice(0, 4000) || null,
            fileRecord ? fileRecord.file_path : null,
            fileRecord ? fileRecord.mime_type : null,
            fileRecord ? fileRecord.original_name : null,
            fileRecord ? fileRecord.file_size : null,
            fileRecord ? 1 : null,
            id]
        );
        await db.query(
          'INSERT INTO compliance_document_history (document_id, action, file_path, original_name, note, actor_id) VALUES (?,?,?,?,?,?)',
          [id, fileRecord ? 'replaced' : 'edited', fileRecord ? fileRecord.file_path : null,
            fileRecord ? fileRecord.original_name : null, fileRecord ? 'New version uploaded' : 'Metadata updated',
            req.session.admin.id]
        );
        await logAccess(req, id, fileRecord ? 'replace' : 'edit', title);
        await adminLog(req.session.admin, 'document_update', 'compliance_document', id, title, req);
        flash(req, fileRecord ? 'New document version saved.' : 'Document details updated.');
        return res.redirect(`/admin/document-centre/${id}`);
      }

      const [r] = await db.query(
        `INSERT INTO compliance_documents (entity_id, category_id, slot_id, title, reference_number, licence_number,
           issuing_authority, issue_date, expiry_date, file_path, mime_type, original_name, file_size,
           status, is_public, notes, uploaded_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',0,?,?)`,
        [entityId, categoryId, slotId, title,
          String(b.reference_number || '').trim().slice(0, 120) || null,
          String(b.reference_number || '').trim().slice(0, 120) || null,
          String(b.issuing_authority || '').trim().slice(0, 190) || null,
          b.issue_date || null, b.expiry_date || null,
          fileRecord ? fileRecord.file_path : null, fileRecord ? fileRecord.mime_type : null,
          fileRecord ? fileRecord.original_name : null, fileRecord ? fileRecord.file_size : null,
          String(b.notes || '').slice(0, 4000) || null, req.session.admin.id]
      );
      await db.query(
        'INSERT INTO compliance_document_history (document_id, action, file_path, original_name, actor_id) VALUES (?,?,?,?,?)',
        [r.insertId, 'uploaded', fileRecord ? fileRecord.file_path : null,
          fileRecord ? fileRecord.original_name : null, req.session.admin.id]
      );
      await logAccess(req, r.insertId, 'upload', title);
      await adminLog(req.session.admin, 'document_upload', 'compliance_document', r.insertId, title, req);
      flash(req, fileRecord ? 'Document uploaded to the private vault.' : 'Document record created (no file yet).');
      res.redirect(`/admin/document-centre/${r.insertId}`);
    } catch (e) { next(e); }
  });
});

/* ----------------------------- Document view ----------------------------- */

router.get('/:id', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const doc = await db.one(
      `SELECT d.*, c.name AS category_name, e.name AS entity_name, s.name AS slot_name, a.full_name AS uploader
       FROM compliance_documents d
       LEFT JOIN compliance_categories c ON c.id = d.category_id
       LEFT JOIN legal_entities e ON e.id = d.entity_id
       LEFT JOIN document_slots s ON s.id = d.slot_id
       LEFT JOIN admins a ON a.id = d.uploaded_by
       WHERE d.id = ? AND d.deleted_at IS NULL`, [id]
    );
    if (!doc) return next();
    const [history, accessLogs, entities, categories, slots] = await Promise.all([
      db.all('SELECT * FROM compliance_document_history WHERE document_id = ? ORDER BY id DESC LIMIT 50', [id]),
      db.all(`SELECT l.*, a.full_name AS admin_name FROM document_access_logs l
              LEFT JOIN admins a ON a.id = l.admin_id WHERE l.document_id = ? ORDER BY l.id DESC LIMIT 25`, [id]),
      entityList(),
      db.all('SELECT * FROM compliance_categories WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT * FROM document_slots WHERE is_active = 1 ORDER BY category_key, sort_order'),
    ]);
    const slot = doc.slot_id ? slots.find((s) => s.id === doc.slot_id) : null;
    res.render('admin/document-detail', {
      title: doc.title, doc, history, accessLogs, entities, categories, slots, slot,
    });
  } catch (err) { next(err); }
});

router.post('/:id/verify', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!doc) return res.status(404).json({ ok: false, error: 'Not found.' });
    const verify = req.body.verified === '1';
    if (verify && !doc.file_path) {
      flash(req, 'Upload the actual document before marking it verified.', 'error');
      return res.redirect(`/admin/document-centre/${id}`);
    }
    await db.query(
      'UPDATE compliance_documents SET is_verified = ?, verified_at = ?, verified_by = ? WHERE id = ?',
      [verify ? 1 : 0, verify ? new Date() : null, verify ? req.session.admin.id : null, id]
    );
    await db.query('INSERT INTO compliance_document_history (document_id, action, note, actor_id) VALUES (?,?,?,?)',
      [id, verify ? 'verified' : 'unverified', verify ? 'Checked against the original' : 'Verification removed', req.session.admin.id]);
    await logAccess(req, id, verify ? 'verify' : 'unverify', doc.title);
    await adminLog(req.session.admin, verify ? 'document_verify' : 'document_unverify', 'compliance_document', id, doc.title, req);
    flash(req, verify ? 'Document marked verified.' : 'Verification removed.');
    res.redirect(`/admin/document-centre/${id}`);
  } catch (err) { next(err); }
});

router.post('/:id/delete', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!doc) return res.status(404).json({ ok: false, error: 'Not found.' });
    // Soft delete: the record, versions and files stay recoverable on disk.
    await db.query('UPDATE compliance_documents SET deleted_at = UTC_TIMESTAMP(), status = "archived" WHERE id = ?', [id]);
    await db.query('INSERT INTO compliance_document_history (document_id, action, note, actor_id) VALUES (?,?,?,?)',
      [id, 'deleted', 'Archived from the Document Centre', req.session.admin.id]);
    await logAccess(req, id, 'delete', doc.title);
    await adminLog(req.session.admin, 'document_delete', 'compliance_document', id, doc.title, req);
    flash(req, 'Document archived. Its file and version history were retained.');
    res.redirect('/admin/document-centre');
  } catch (err) { next(err); }
});

/** Authorised, logged download of a private document. */
router.get('/:id/download', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const doc = await db.one('SELECT * FROM compliance_documents WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!doc || !doc.file_path) return next();
    const abs = vaultPath(doc.file_path);
    if (!abs || !fs.existsSync(abs)) {
      flash(req, 'The stored file could not be found on disk. Re-upload the document.', 'error');
      return res.redirect(`/admin/document-centre/${id}`);
    }
    await logAccess(req, id, 'download', doc.title);
    await adminLog(req.session.admin, 'document_download', 'compliance_document', id, doc.title, req);
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${String(doc.original_name || `document-${id}`).replace(/[^\w.\-]+/g, '_')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    fs.createReadStream(abs).pipe(res);
  } catch (err) { next(err); }
});

/** Configurable expiry reminder window. */
router.post('/settings', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(7, parseInt(req.body.reminderDays, 10) || 60));
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES ('document_centre', ?, 'json', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
      [JSON.stringify({ reminderDays: days }), req.session.admin.id]
    );
    await adminLog(req.session.admin, 'document_settings', 'system_setting', 'document_centre', String(days), req);
    flash(req, `Expiry reminders now show documents expiring within ${days} days.`);
    res.redirect('/admin/document-centre');
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.VAULT = VAULT;
module.exports.vaultPath = vaultPath;
