'use strict';
/**
 * Admin → Films. The two advertisement videos and any future film are rows in
 * site_videos, so placement, order, poster and visibility are editable without
 * a code change. The intro film is NOT managed here — it lives in Settings →
 * Brand and is never touched by these routes.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { upload, sniff } = require('../../middleware/uploads');
const { validate, str, oneOf } = require('../../middleware/validate');
const { adminLog } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

const SECTIONS = ['brand_showcase', 'hotel_hospitality', 'general'];

/** Save an uploaded video/poster and return its public path (or null). */
function receiveFiles(req, res) {
  return new Promise((resolve, reject) => {
    upload.fields([{ name: 'video', maxCount: 1 }, { name: 'poster', maxCount: 1 }])(req, res, async (err) => {
      if (err) return reject(err);
      const out = { video: null, poster: null, error: null };
      for (const field of ['video', 'poster']) {
        const file = req.files && req.files[field] && req.files[field][0];
        if (!file) continue;
        const head = Buffer.alloc(16);
        const fd = fs.openSync(file.path, 'r');
        fs.readSync(fd, head, 0, 16, 0);
        fs.closeSync(fd);
        const sig = sniff(head);
        const wanted = field === 'video' ? 'video/' : 'image/';
        if (!sig || !sig.mime.startsWith(wanted)) {
          try { fs.unlinkSync(file.path); } catch (_) { /* ignore */ }
          out.error = field === 'video'
            ? 'That file is not a valid MP4 or WebM video.'
            : 'The poster must be a PNG, JPEG, WEBP or GIF image.';
          return resolve(out);
        }
        out[field] = '/' + path.relative(config.root, file.path).split(path.sep).join('/');
      }
      resolve(out);
    });
  });
}

router.get('/', requirePermission('media.view'), async (req, res, next) => {
  try {
    const videos = await db.all('SELECT * FROM site_videos ORDER BY section_key, sort_order, id');
    const editId = parseInt(req.query.edit, 10);
    const editing = editId ? videos.find((v) => v.id === editId) || null : null;
    res.render('admin/videos', { title: 'Films', videos, editing, sections: SECTIONS, query: req.query });
  } catch (err) { next(err); }
});

router.post('/save', requirePermission(['media.create', 'media.edit']), async (req, res, next) => {
  try {
    const files = await receiveFiles(req, res);
    if (files.error) {
      flash(req, files.error, 'error');
      return res.redirect('/admin/videos');
    }
    const data = validate(req.body, {
      title: (v) => str(v, { max: 160, required: true }),
      subtitle: (v) => str(v, { max: 400 }),
      caption: (v) => str(v, { max: 400 }),
      section_key: oneOf(SECTIONS, { fallback: 'general' }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const existing = id ? await db.one('SELECT * FROM site_videos WHERE id = ?', [id]) : null;
    if (id && !existing) return res.status(404).json({ ok: false, error: 'Video not found.' });

    const filePath = files.video || String(req.body.file_path || '').trim() || (existing && existing.file_path) || '';
    if (!filePath.startsWith('/')) {
      flash(req, 'A video file is required. Upload an MP4/WebM or give a path that starts with "/".', 'error');
      return res.redirect('/admin/videos');
    }
    // Never store a path that does not resolve to a real file on disk.
    if (!fs.existsSync(path.join(config.root, filePath.replace(/^\/+/, '')))) {
      flash(req, `The video path "${filePath}" does not exist in the project.`, 'error');
      return res.redirect('/admin/videos');
    }
    const posterPath = files.poster || String(req.body.poster_path || '').trim() || (existing && existing.poster_path) || null;
    const sortOrder = Number.parseInt(req.body.sort_order, 10);
    const row = {
      title: data.title,
      subtitle: data.subtitle || null,
      section_key: data.section_key,
      file_path: filePath,
      poster_path: posterPath,
      caption: data.caption || null,
      sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
      is_active: req.body.is_active === 'on' || req.body.is_active === '1' ? 1 : 0,
      autoplay: req.body.autoplay === 'on' || req.body.autoplay === '1' ? 1 : 0,
      loop_video: req.body.loop_video === 'on' || req.body.loop_video === '1' ? 1 : 0,
      muted: req.body.muted === 'on' || req.body.muted === '1' ? 1 : 0,
    };
    if (id) {
      await db.query(
        `UPDATE site_videos SET title=?, subtitle=?, section_key=?, file_path=?, poster_path=?, caption=?,
                sort_order=?, is_active=?, autoplay=?, loop_video=?, muted=? WHERE id=?`,
        [row.title, row.subtitle, row.section_key, row.file_path, row.poster_path, row.caption,
          row.sort_order, row.is_active, row.autoplay, row.loop_video, row.muted, id]
      );
      await adminLog(req.session.admin, 'site_video_update', 'site_video', id, row.title, req);
      flash(req, 'Film updated.');
    } else {
      const [result] = await db.query(
        `INSERT INTO site_videos (title, subtitle, section_key, file_path, poster_path, caption, sort_order, is_active, autoplay, loop_video, muted)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [row.title, row.subtitle, row.section_key, row.file_path, row.poster_path, row.caption, row.sort_order, row.is_active, row.autoplay, row.loop_video, row.muted]
      );
      await adminLog(req.session.admin, 'site_video_create', 'site_video', result.insertId, row.title, req);
      flash(req, 'Film added.');
    }
    res.redirect('/admin/videos');
  } catch (err) { next(err); }
});

router.post('/:id/toggle', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const v = await db.one('SELECT title, is_active FROM site_videos WHERE id = ?', [req.params.id]);
    if (!v) return res.status(404).json({ ok: false, error: 'Video not found.' });
    await db.query('UPDATE site_videos SET is_active = ? WHERE id = ?', [v.is_active ? 0 : 1, req.params.id]);
    await adminLog(req.session.admin, 'site_video_toggle', 'site_video', req.params.id, v.is_active ? 'hidden' : 'visible', req);
    if (req.xhr || req.get('accept') === 'application/json') return res.json({ ok: true, isActive: !v.is_active });
    flash(req, v.is_active ? 'Film hidden from the website.' : 'Film is now visible on the website.');
    res.redirect('/admin/videos');
  } catch (err) { next(err); }
});

router.post('/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    const v = await db.one('SELECT title, is_active FROM site_videos WHERE id = ?', [req.params.id]);
    if (!v) return res.status(404).json({ ok: false, error: 'Video not found.' });
    // A film that is still live on the website blocks deletion: hide it first so
    // no section is left pointing at a removed record.
    if (v.is_active) {
      flash(req, 'Hide this film before you delete it, so the website is never left with a broken section.', 'error');
      return res.redirect('/admin/videos');
    }
    await db.query('DELETE FROM site_videos WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'site_video_delete', 'site_video', req.params.id, v.title, req);
    flash(req, 'Film record deleted. The video file was kept on disk.');
    res.redirect('/admin/videos');
  } catch (err) { next(err); }
});

module.exports = router;
