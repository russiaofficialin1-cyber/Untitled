'use strict';
/** Admin: homepage photo carousel — upload, replace, order, visibility, rotation settings. */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { upload, verifyUpload } = require('../../middleware/uploads');
const { adminLog } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }
function clean(v, max = 190) { return String(v == null ? '' : v).trim().slice(0, max) || null; }

async function getConfig() {
  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'carousel_config'");
  let cfg = {};
  try { cfg = row && row.setting_value ? JSON.parse(row.setting_value) : {}; } catch (_) { cfg = {}; }
  return {
    autoplay: cfg.autoplay !== false,
    interval: Math.min(60000, Math.max(2000, Number(cfg.interval) || 2000)),
    visible_desktop: Math.min(6, Math.max(1, Number(cfg.visible_desktop) || 5)),
    visible_tablet: Math.min(6, Math.max(1, Number(cfg.visible_tablet) || 3)),
    visible_mobile: 1,
  };
}

async function loadItems() {
  return db.all('SELECT * FROM carousel_items WHERE deleted_at IS NULL ORDER BY sort_order, id');
}

router.get('/', requirePermission('media.view'), async (req, res, next) => {
  try {
    res.render('admin/carousel', { title: 'Homepage Carousel', items: await loadItems(), config: await getConfig() });
  } catch (err) { next(err); }
});

router.post('/config', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const cfg = {
      autoplay: req.body.autoplay === '1',
      interval: Math.min(60000, Math.max(2000, Number(req.body.interval) || 2000)),
      visible_desktop: Math.min(6, Math.max(1, Number(req.body.visible_desktop) || 5)),
      visible_tablet: Math.min(6, Math.max(1, Number(req.body.visible_tablet) || 3)),
      visible_mobile: 1,
    };
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, description)
       VALUES ('carousel_config', ?, 'json', 'website', 'Photo carousel settings')
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [JSON.stringify(cfg)]
    );
    await adminLog(req.session.admin, 'carousel_config', 'setting', null, JSON.stringify(cfg), req);
    flash(req, 'Carousel settings saved.');
    res.redirect('/admin/carousel');
  } catch (err) { next(err); }
});

router.post('/upload', requirePermission(['media.create', 'media.edit']), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) { flash(req, err.message, 'error'); return res.redirect('/admin/carousel'); }
    try {
      await verifyUpload({ allowed: ['image'], purpose: 'carousel' })(req, res, async (e) => {
        if (e) { flash(req, e.message || 'Upload failed.', 'error'); return res.redirect('/admin/carousel'); }
        if (!req.file) { flash(req, 'Choose an image first.', 'error'); return res.redirect('/admin/carousel'); }
        const publicPath = '/uploads/' + req.file.relPath.replace(/^uploads\//, '');
        await db.query(
          `INSERT INTO carousel_items (title, alt_text, file_path, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`,
          [clean(req.body.title) || clean(req.file.originalname), clean(req.body.alt_text), publicPath, Number(req.body.sort_order) || 0]
        );
        await adminLog(req.session.admin, 'carousel_upload', 'carousel_item', null, publicPath, req);
        flash(req, 'Carousel image added.');
        res.redirect('/admin/carousel');
      });
    } catch (e) { next(e); }
  });
});

router.post('/:id/update', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const item = await db.one('SELECT * FROM carousel_items WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!item) { flash(req, 'Carousel image not found.', 'error'); return res.redirect('/admin/carousel'); }
    await db.query(
      `UPDATE carousel_items SET title = ?, alt_text = ?, link_url = ?, sort_order = ?, is_active = ? WHERE id = ?`,
      [clean(req.body.title) || item.title, clean(req.body.alt_text), clean(req.body.link_url),
        Number(req.body.sort_order) || 0, req.body.is_active === '0' ? 0 : 1, item.id]
    );
    await adminLog(req.session.admin, 'carousel_update', 'carousel_item', item.id, item.file_path, req);
    flash(req, 'Carousel image saved.');
    res.redirect('/admin/carousel');
  } catch (err) { next(err); }
});

router.post('/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    const item = await db.one('SELECT * FROM carousel_items WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!item) { flash(req, 'Carousel image not found.', 'error'); return res.redirect('/admin/carousel'); }
    await db.query('UPDATE carousel_items SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [item.id]);
    await adminLog(req.session.admin, 'carousel_delete', 'carousel_item', item.id, item.file_path, req);
    flash(req, 'Carousel image removed from the website.');
    res.redirect('/admin/carousel');
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.getConfig = getConfig;
