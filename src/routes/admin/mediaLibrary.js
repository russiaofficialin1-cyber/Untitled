'use strict';
/**
 * Centralized Image Library.
 * Every admin-uploaded image is stored in uploaded_files with a category,
 * title, description, alt text, visibility and order. Deletion is blocked
 * while an active website section still references the file.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { upload, verifyUpload } = require('../../middleware/uploads');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const { findUsage, replaceReferences } = require('../../lib/mediaUsage');

const router = express.Router();
const CATEGORIES = [
  'brand-logos', 'bottle-images', 'bottle-labels', 'studio-templates', 'product-images',
  'website-banners', 'hotel-images', 'restaurant-images', 'wedding-images',
  'school-college-images', 'corporate-images', 'founder-images', 'carousel-images', 'other',
];

function flash(req, text, type = 'success') { req.session.notice = { type, text }; }
function clean(v, max = 190) { return String(v == null ? '' : v).trim().slice(0, max) || null; }

async function loadLibrary(req) {
  const { page, limit } = pagination(req, { defaultLimit: 24 });
  const where = ["purpose = 'library'", 'deleted_at IS NULL'];
  const params = [];
  if (req.query.q) {
    where.push('(original_name LIKE ? OR title LIKE ? OR description LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }
  if (req.query.category && CATEGORIES.includes(req.query.category)) {
    where.push('category = ?');
    params.push(req.query.category);
  }
  const total = (await db.one(`SELECT COUNT(*) AS c FROM uploaded_files WHERE ${where.join(' AND ')}`, params)).c;
  const items = await db.all(
    `SELECT * FROM uploaded_files WHERE ${where.join(' AND ')} ORDER BY sort_order, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );
  for (const item of items) item.usage = await findUsage(item.file_path);
  return { items, meta: pageMeta(total, { page, limit }) };
}

router.get('/', requirePermission('media.view'), async (req, res, next) => {
  try {
    const { items, meta } = await loadLibrary(req);
    res.render('admin/image-library', {
      title: 'Image Library', items, meta, categories: CATEGORIES, query: req.query,
    });
  } catch (err) { next(err); }
});

router.post('/upload', requirePermission(['media.create', 'media.edit']), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) { flash(req, err.message, 'error'); return res.redirect('/admin/image-library'); }
    try {
      await verifyUpload({ allowed: ['image'], purpose: 'library' })(req, res, async (e) => {
        if (e) { flash(req, e.message || 'Upload failed.', 'error'); return res.redirect('/admin/image-library'); }
        if (!req.file) { flash(req, 'Choose an image file first.', 'error'); return res.redirect('/admin/image-library'); }
        const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'other';
        await db.query(
          `UPDATE uploaded_files SET title = ?, description = ?, alt_text = ?, category = ?, is_active = ?, sort_order = ? WHERE id = ?`,
          [clean(req.body.title) || clean(req.file.originalname), clean(req.body.description, 500), clean(req.body.alt_text),
            category, req.body.is_active === '0' ? 0 : 1, Number(req.body.sort_order) || 0, req.file.recordId]
        );
        await adminLog(req.session.admin, 'image_upload', 'uploaded_file', req.file.recordId, req.file.relPath, req);
        flash(req, 'Image uploaded to the library.');
        res.redirect('/admin/image-library');
      });
    } catch (e) { next(e); }
  });
});

router.post('/:id/update', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const item = await db.one("SELECT * FROM uploaded_files WHERE id = ? AND purpose = 'library' AND deleted_at IS NULL", [req.params.id]);
    if (!item) { flash(req, 'Image not found.', 'error'); return res.redirect('/admin/image-library'); }
    const category = CATEGORIES.includes(req.body.category) ? req.body.category : item.category;
    await db.query(
      `UPDATE uploaded_files SET title = ?, description = ?, alt_text = ?, category = ?, is_active = ?, sort_order = ? WHERE id = ?`,
      [clean(req.body.title) || item.title, clean(req.body.description, 500), clean(req.body.alt_text),
        category, req.body.is_active === '0' ? 0 : 1, Number(req.body.sort_order) || 0, item.id]
    );
    await adminLog(req.session.admin, 'image_update', 'uploaded_file', item.id, item.file_path, req);
    flash(req, 'Image details saved.');
    res.redirect('/admin/image-library');
  } catch (err) { next(err); }
});

router.post('/:id/replace', requirePermission('media.edit'), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) { flash(req, err.message, 'error'); return res.redirect('/admin/image-library'); }
    try {
      await verifyUpload({ allowed: ['image'], purpose: 'library' })(req, res, async (e) => {
        if (e) { flash(req, e.message || 'Upload failed.', 'error'); return res.redirect('/admin/image-library'); }
        if (!req.file) { flash(req, 'Choose the replacement image first.', 'error'); return res.redirect('/admin/image-library'); }
        const old = await db.one("SELECT * FROM uploaded_files WHERE id = ? AND purpose = 'library' AND deleted_at IS NULL", [req.params.id]);
        if (!old) { flash(req, 'Image not found.', 'error'); return res.redirect('/admin/image-library'); }
        const moved = await replaceReferences(old.file_path, req.file.relPath);
        await db.query(
          `UPDATE uploaded_files SET title = ?, description = ?, alt_text = ?, category = ?, is_active = ?, sort_order = ?, deleted_at = UTC_TIMESTAMP() WHERE id = ?`,
          [old.title, old.description, old.alt_text, old.category, old.is_active, old.sort_order, old.id]
        );
        await db.query(
          `UPDATE uploaded_files SET title = ?, description = ?, alt_text = ?, category = ?, is_active = ?, sort_order = ? WHERE id = ?`,
          [old.title || clean(req.file.originalname), old.description, old.alt_text, old.category, old.is_active, old.sort_order, req.file.recordId]
        );
        await adminLog(req.session.admin, 'image_replace', 'uploaded_file', old.id, `${old.file_path} → ${req.file.relPath} (${moved} references)`, req);
        flash(req, `Image replaced${moved ? ` and ${moved} website reference(s) updated` : ''}.`);
        res.redirect('/admin/image-library');
      });
    } catch (e) { next(e); }
  });
});

router.post('/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    const item = await db.one("SELECT * FROM uploaded_files WHERE id = ? AND purpose = 'library' AND deleted_at IS NULL", [req.params.id]);
    if (!item) { flash(req, 'Image not found.', 'error'); return res.redirect('/admin/image-library'); }
    const usage = await findUsage(item.file_path);
    if (usage.length) {
      flash(req, `Cannot delete: this image is still used by ${usage.map((u) => u.label).join(', ')}. Replace it first.`, 'error');
      return res.redirect('/admin/image-library');
    }
    await db.query('UPDATE uploaded_files SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [item.id]);
    // Remove the file only when it is inside the uploads directory.
    const full = path.resolve(config.root, item.file_path);
    const root = path.resolve(config.root, config.upload.dir) + path.sep;
    if (full.startsWith(root) && fs.existsSync(full)) {
      try { fs.unlinkSync(full); } catch (_) { /* keep row deleted even if unlink fails */ }
    }
    await adminLog(req.session.admin, 'image_delete', 'uploaded_file', item.id, item.file_path, req);
    flash(req, 'Unused image deleted.');
    res.redirect('/admin/image-library');
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
