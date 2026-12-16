'use strict';
/** Admin website CMS — every public section has an admin control here. */
const express = require('express');
const path = require('path');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const { upload, verifyUpload } = require('../../middleware/uploads');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ================================ PAGES ================================ */

router.get('/cms', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 25 });
    const where = ['deleted_at IS NULL'];
    const params = [];
    if (req.query.q) { where.push('(title LIKE ? OR slug LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    if (req.query.status) { where.push('status = ?'); params.push(req.query.status); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM website_pages WHERE ${where.join(' AND ')}`, params)).c;
    const pages = await db.all(`SELECT * FROM website_pages WHERE ${where.join(' AND ')} ORDER BY sort_order, id LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]);
    res.render('admin/pages', { title: 'Website Pages & SEO', pages, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/cms/:id/edit', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const page = await db.one('SELECT * FROM website_pages WHERE id = ?', [req.params.id]);
    if (!page) return res.status(404).render('admin/error', { title: 'Not found', message: 'Page not found.', admin: req.session.admin });
    const sections = await db.all('SELECT * FROM website_sections WHERE page_id = ? ORDER BY sort_order', [page.id]);
    res.render('admin/page-form', { title: `Edit — ${page.title}`, page, sections });
  } catch (err) { next(err); }
});

router.post('/cms/save', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      slug: (v) => str(v, { max: 220, required: true }).value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
      template: (v) => str(v, { max: 60, fallback: 'cms' }),
      summary: (v) => str(v, { max: 400 }),
      content: (v) => ({ value: v ? String(v).slice(0, 200000) : null }),
      hero_title: (v) => str(v, { max: 190 }),
      hero_subtitle: (v) => str(v, { max: 400 }),
      meta_title: (v) => str(v, { max: 190 }),
      meta_description: (v) => str(v, { max: 300 }),
      meta_keywords: (v) => str(v, { max: 300 }),
      status: oneOf(['published', 'draft', 'scheduled'], { fallback: 'draft' }),
      publish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      unpublish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      sort_order: vInt({ fallback: 0 }),
      show_in_footer: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
      show_in_sitemap: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const fields = Object.keys(data);
    if (id) {
      await db.query(`UPDATE website_pages SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...fields.map((f) => data[f]), id]);
      await adminLog(req.session.admin, 'page_update', 'website_page', id, data.title, req);
      flash(req, 'Page updated.');
    } else {
      const [r] = await db.query(`INSERT INTO website_pages (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => data[f]));
      await adminLog(req.session.admin, 'page_create', 'website_page', r.insertId, data.title, req);
      flash(req, 'Page created.');
      return res.redirect(`/admin/cms/${r.insertId}/edit`);
    }
    res.redirect(`/admin/cms/${id}/edit`);
  } catch (err) { next(err); }
});

router.post('/cms/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE website_pages SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'page_delete', 'website_page', req.params.id, null, req);
    flash(req, 'Page archived.');
    res.redirect('/admin/cms');
  } catch (err) { next(err); }
});

router.post('/cms/:id/status', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const status = ['published', 'draft'].includes(req.body.status) ? req.body.status : 'draft';
    await db.query('UPDATE website_pages SET status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'page_status', 'website_page', req.params.id, status, req);
    res.json({ ok: true, status });
  } catch (err) { next(err); }
});

router.post('/cms/:id/sections', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      key_name: (v) => str(v, { max: 80, required: true }),
      title: (v) => str(v, { max: 190 }),
      subtitle: (v) => str(v, { max: 400 }),
      body: (v) => ({ value: v ? String(v).slice(0, 100000) : null }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    await db.query('INSERT INTO website_sections (page_id, key_name, title, subtitle, body, sort_order, is_active) VALUES (?,?,?,?,?,?,?)',
      [req.params.id, data.key_name, data.title || null, data.subtitle || null, data.body, data.sort_order, data.is_active.value ? 1 : 0]);
    flash(req, 'Section added.');
    res.redirect(`/admin/cms/${req.params.id}/edit`);
  } catch (err) { next(err); }
});

router.post('/cms/sections/:id/delete', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const s = await db.one('SELECT page_id FROM website_sections WHERE id = ?', [req.params.id]);
    await db.query('DELETE FROM website_sections WHERE id = ?', [req.params.id]);
    res.redirect(`/admin/cms/${s.page_id}/edit`);
  } catch (err) { next(err); }
});

/* ================================ MENUS ================================ */

router.get('/cms-menus', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const menus = await db.all('SELECT * FROM navigation_menus ORDER BY location, sort_order');
    res.render('admin/menus', { title: 'Navigation Menus', menus, query: req.query });
  } catch (err) { next(err); }
});

router.post('/cms-menus/save', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      location: oneOf(['header', 'footer'], { fallback: 'header' }),
      label: (v) => str(v, { max: 80, required: true }),
      url: (v) => str(v, { max: 255, required: true }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE navigation_menus SET location=?, label=?, url=?, sort_order=?, is_active=? WHERE id=?',
        [data.location, data.label, data.url, data.sort_order, data.is_active.value ? 1 : 0, id]);
    } else {
      await db.query('INSERT INTO navigation_menus (location, label, url, sort_order, is_active) VALUES (?,?,?,?,?)',
        [data.location, data.label, data.url, data.sort_order, data.is_active.value ? 1 : 0]);
    }
    flash(req, 'Menu item saved.');
    res.redirect('/admin/cms-menus');
  } catch (err) { next(err); }
});

router.post('/cms-menus/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM navigation_menus WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-menus');
  } catch (err) { next(err); }
});

router.post('/cms-menus/:id/toggle', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const m = await db.one('SELECT is_active FROM navigation_menus WHERE id = ?', [req.params.id]);
    await db.query('UPDATE navigation_menus SET is_active = ? WHERE id = ?', [m.is_active ? 0 : 1, req.params.id]);
    res.json({ ok: true, isActive: !m.is_active });
  } catch (err) { next(err); }
});

/* ======================= BANNERS & POSTERS (media) ======================= */

router.get('/media', requirePermission('media.view'), async (req, res, next) => {
  try {
    const [banners, posters, galleries] = await Promise.all([
      db.all('SELECT * FROM banners ORDER BY location, sort_order'),
      db.all('SELECT * FROM posters ORDER BY placement, sort_order'),
      db.all('SELECT g.*, (SELECT COUNT(*) FROM gallery_images gi WHERE gi.gallery_id = g.id) AS image_count FROM galleries g ORDER BY g.sort_order'),
    ]);
    res.render('admin/media', { title: 'Banners, Posters & Galleries', banners, posters, galleries, query: req.query });
  } catch (err) { next(err); }
});

async function saveImageUpload(req, res) {
  return new Promise((resolve, reject) => {
    upload.fields([{ name: 'image', maxCount: 1 }, { name: 'image_desktop', maxCount: 1 }, { name: 'image_mobile', maxCount: 1 }])(req, res, async (err) => {
      if (err) return reject(err);
      const out = {};
      for (const key of Object.keys(req.files || {})) {
        const file = req.files[key][0];
        const fs = require('fs');
        const head = Buffer.alloc(4);
        const fd = fs.openSync(file.path, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
        const okSig = (head[0] === 0x89 && head[1] === 0x50) || (head[0] === 0xff && head[1] === 0xd8) || head.toString('ascii', 0, 3) === 'GIF' || head.toString('ascii', 0, 4) === 'RIFF';
        if (!okSig) { fs.unlinkSync(file.path); continue; }
        out[key] = path.relative(config.root, file.path).split(path.sep).join('/');
      }
      resolve(out);
    });
  });
}

router.post('/media/banners', requirePermission(['media.create', 'media.edit']), async (req, res, next) => {
  try {
    const images = await saveImageUpload(req, res);
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      subtitle: (v) => str(v, { max: 400 }),
      link_url: (v) => str(v, { max: 255 }),
      cta_label: (v) => str(v, { max: 80 }),
      location: oneOf(['home_hero', 'inner_hero', 'strip'], { fallback: 'home_hero' }),
      sort_order: vInt({ fallback: 0 }),
      status: oneOf(['published', 'draft'], { fallback: 'draft' }),
      publish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      expire_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const imgCols = images.image_desktop ? { image_desktop: images.image_desktop } : images.image ? { image_desktop: images.image } : {};
    const mobCol = images.image_mobile ? { image_mobile: images.image_mobile } : {};
    const merged = { ...data, ...imgCols, ...mobCol };
    const fields = Object.keys(merged);
    if (id) {
      await db.query(`UPDATE banners SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...fields.map((f) => merged[f]), id]);
    } else {
      await db.query(`INSERT INTO banners (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => merged[f]));
    }
    await adminLog(req.session.admin, id ? 'banner_update' : 'banner_create', 'banner', id, data.title, req);
    flash(req, 'Banner saved.');
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

router.post('/media/banners/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM banners WHERE id = ?', [req.params.id]);
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

router.post('/media/banners/:id/toggle', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const b = await db.one('SELECT status FROM banners WHERE id = ?', [req.params.id]);
    await db.query('UPDATE banners SET status = ? WHERE id = ?', [b.status === 'published' ? 'draft' : 'published', req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/media/posters', requirePermission(['media.create', 'media.edit']), async (req, res, next) => {
  try {
    const images = await saveImageUpload(req, res);
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      description: (v) => str(v, { max: 500 }),
      link_url: (v) => str(v, { max: 255 }),
      placement: oneOf(['gallery', 'popup', 'offers', 'home'], { fallback: 'gallery' }),
      sort_order: vInt({ fallback: 0 }),
      status: oneOf(['published', 'draft'], { fallback: 'draft' }),
      publish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      expire_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
    });
    const image = images.image || images.image_desktop;
    if (!image && !req.body.id) return res.status(422).json({ ok: false, error: 'Poster image is required.' });
    const fields = Object.keys({ ...data, ...(image ? { image_path: image } : {}) });
    const merged = { ...data, ...(image ? { image_path: image } : {}) };
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query(`UPDATE posters SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...fields.map((f) => merged[f]), id]);
    } else {
      await db.query(`INSERT INTO posters (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => merged[f]));
    }
    await adminLog(req.session.admin, id ? 'poster_update' : 'poster_create', 'poster', id, data.title, req);
    flash(req, 'Poster saved.');
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

router.post('/media/posters/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM posters WHERE id = ?', [req.params.id]);
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

router.post('/media/posters/:id/toggle', requirePermission('media.edit'), async (req, res, next) => {
  try {
    const p = await db.one('SELECT status FROM posters WHERE id = ?', [req.params.id]);
    await db.query('UPDATE posters SET status = ? WHERE id = ?', [p.status === 'published' ? 'draft' : 'published', req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/media/galleries', requirePermission(['media.create', 'media.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      slug: (v) => str(v, { max: 220, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: (v) => str(v, { max: 500 }),
    });
    await db.query('INSERT INTO galleries (title, slug, description) VALUES (?,?,?)', [data.title, data.slug, data.description || null]);
    flash(req, 'Gallery created.');
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

router.post('/media/galleries/:id/images', requirePermission('media.edit'), (req, res, next) => {
  upload.array('files', 10)(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      const fs = require('fs');
      let count = 0;
      const existing = await db.one('SELECT COUNT(*) AS c FROM gallery_images WHERE gallery_id = ?', [req.params.id]);
      for (const file of req.files || []) {
        const head = Buffer.alloc(4);
        const fd = fs.openSync(file.path, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
        const okSig = (head[0] === 0x89 && head[1] === 0x50) || (head[0] === 0xff && head[1] === 0xd8) || head.toString('ascii', 0, 3) === 'GIF' || head.toString('ascii', 0, 4) === 'RIFF';
        if (!okSig) { fs.unlinkSync(file.path); continue; }
        const rel = path.relative(config.root, file.path).split(path.sep).join('/');
        await db.query('INSERT INTO gallery_images (gallery_id, image_path, caption, sort_order) VALUES (?,?,?,?)',
          [req.params.id, rel, String(file.originalname).replace(/\.[^.]+$/, '').slice(0, 255), existing.c + count]);
        count++;
      }
      res.json({ ok: true, count });
    } catch (e) { next(e); }
  });
});

router.post('/media/galleries/:id/delete', requirePermission('media.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM galleries WHERE id = ?', [req.params.id]);
    res.redirect('/admin/media');
  } catch (err) { next(err); }
});

/* ============ TESTIMONIALS / FAQ / FOUNDERS / OFFERS / ANNOUNCEMENTS ============ */

router.get('/cms-content', requirePermission('cms.view'), async (req, res, next) => {
  try {
    const [testimonials, faqs, founders, offers, announcements, socials, contacts] = await Promise.all([
      db.all('SELECT * FROM testimonials ORDER BY sort_order, id DESC'),
      db.all('SELECT * FROM faqs ORDER BY category, sort_order'),
      db.all('SELECT * FROM founders WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all('SELECT * FROM offers ORDER BY id DESC'),
      db.all('SELECT * FROM announcements ORDER BY id DESC'),
      db.all('SELECT * FROM social_links ORDER BY sort_order'),
      db.all('SELECT * FROM contact_numbers ORDER BY sort_order'),
    ]);
    res.render('admin/cms-content', { title: 'Testimonials, FAQ, Founders & Contact', testimonials, faqs, founders, offers, announcements, socials, contacts, query: req.query });
  } catch (err) { next(err); }
});

router.post('/cms/founders', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 160, required: true }),
      designation: (v) => str(v, { max: 160 }),
      description: (v) => str(sanitizeText(v), { max: 4000 }),
      sort_order: vInt({ fallback: 0 }),
      status: oneOf(['published', 'draft'], { fallback: 'published' }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE founders SET name=?, designation=?, description=?, sort_order=?, status=? WHERE id=?',
        [data.name, data.designation || null, data.description || null, data.sort_order, data.status, id]);
    } else {
      await db.query('INSERT INTO founders (name, designation, description, sort_order, status) VALUES (?,?,?,?,?)',
        [data.name, data.designation || null, data.description || null, data.sort_order, data.status]);
    }
    await adminLog(req.session.admin, id ? 'founder_update' : 'founder_create', 'founder', id, data.name, req);
    flash(req, 'Founder saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/founders/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE founders SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [req.params.id]);
    flash(req, 'Founder archived.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/founders/:id/toggle', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const f = await db.one('SELECT status FROM founders WHERE id = ?', [req.params.id]);
    await db.query('UPDATE founders SET status = ? WHERE id = ?', [f.status === 'published' ? 'draft' : 'published', req.params.id]);
    res.json({ ok: true, status: f.status === 'published' ? 'draft' : 'published' });
  } catch (err) { next(err); }
});

router.post('/cms/founders/reorder', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const order = Array.isArray(req.body.order) ? req.body.order : [];
    order.forEach(async (id, i) => { await db.query('UPDATE founders SET sort_order = ? WHERE id = ?', [i, parseInt(id, 10)]); });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/cms/faqs', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      category: (v) => str(v, { max: 120, fallback: 'General' }),
      question: (v) => str(v, { max: 300, required: true }),
      answer: (v) => str(sanitizeText(v), { max: 6000, required: true }),
      sort_order: vInt({ fallback: 0 }),
      status: oneOf(['published', 'draft'], { fallback: 'published' }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE faqs SET category=?, question=?, answer=?, sort_order=?, status=? WHERE id=?',
        [data.category, data.question, data.answer, data.sort_order, data.status, id]);
    } else {
      await db.query('INSERT INTO faqs (category, question, answer, sort_order, status) VALUES (?,?,?,?,?)',
        [data.category, data.question, data.answer, data.sort_order, data.status]);
    }
    flash(req, 'FAQ saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/faqs/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM faqs WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/testimonials', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      author_name: (v) => str(v, { max: 160, required: true }),
      author_role: (v) => str(v, { max: 160 }),
      company: (v) => str(v, { max: 190 }),
      content: (v) => str(sanitizeText(v), { max: 3000, required: true }),
      rating: vInt({ fallback: 5, min: 1, max: 5 }),
      status: oneOf(['published', 'draft'], { fallback: 'draft' }),
      sort_order: vInt({ fallback: 0 }),
    });
    await db.query('INSERT INTO testimonials (author_name, author_role, company, content, rating, status, sort_order) VALUES (?,?,?,?,?,?,?)',
      [data.author_name, data.author_role || null, data.company || null, data.content, data.rating, data.status, data.sort_order]);
    flash(req, 'Testimonial saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/testimonials/:id/toggle', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const t = await db.one('SELECT status FROM testimonials WHERE id = ?', [req.params.id]);
    await db.query('UPDATE testimonials SET status = ? WHERE id = ?', [t.status === 'published' ? 'draft' : 'published', req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/cms/testimonials/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM testimonials WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/offers', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      code: (v) => str(v, { max: 60 }),
      description: (v) => str(v, { max: 500 }),
      discount_note: (v) => str(v, { max: 120 }),
      terms: (v) => str(v, { max: 500 }),
      valid_from: (v) => ({ value: v || null }),
      valid_until: (v) => ({ value: v || null }),
      status: oneOf(['published', 'draft'], { fallback: 'draft' }),
      sort_order: vInt({ fallback: 0 }),
    });
    await db.query('INSERT INTO offers (title, code, description, discount_note, terms, valid_from, valid_until, status, sort_order) VALUES (?,?,?,?,?,?,?,?,?)',
      [data.title, data.code || null, data.description || null, data.discount_note || null, data.terms || null,
        data.valid_from, data.valid_until, data.status, data.sort_order]);
    flash(req, 'Offer saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/offers/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM offers WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/announcements', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      message: (v) => str(sanitizeText(v), { max: 500, required: true }),
      style: oneOf(['info', 'warning', 'success'], { fallback: 'info' }),
      link_url: (v) => str(v, { max: 255 }),
      status: oneOf(['published', 'draft'], { fallback: 'published' }),
      publish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      expire_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
    });
    await db.query('INSERT INTO announcements (title, message, style, link_url, status, publish_at, expire_at) VALUES (?,?,?,?,?,?,?)',
      [data.title, data.message, data.style, data.link_url || null, data.status, data.publish_at, data.expire_at]);
    flash(req, 'Announcement saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/announcements/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/socials', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      platform: (v) => str(v, { max: 60, required: true }),
      url: (v) => str(v, { max: 255, required: true }),
      icon: (v) => str(v, { max: 60 }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE social_links SET platform=?, url=?, icon=?, sort_order=?, is_active=? WHERE id=?',
        [data.platform, data.url, data.icon || null, data.sort_order, data.is_active.value ? 1 : 0, id]);
    } else {
      await db.query('INSERT INTO social_links (platform, url, icon, sort_order, is_active) VALUES (?,?,?,?,?)',
        [data.platform, data.url, data.icon || null, data.sort_order, data.is_active.value ? 1 : 0]);
    }
    flash(req, 'Social link saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/socials/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM social_links WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

/* --------------------------- Contact numbers --------------------------- */
// Never hardcoded on the site — at least 5 admin-managed entries.

router.post('/cms/contacts', requirePermission(['cms.create', 'cms.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      label: (v) => str(v, { max: 80, required: true }),
      number: (v) => str(v, { max: 30 }),
      whatsapp: (v) => str(v, { max: 30 }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE contact_numbers SET label=?, number=?, whatsapp=?, sort_order=?, is_active=? WHERE id=?',
        [data.label, data.number || null, data.whatsapp || null, data.sort_order, data.is_active.value ? 1 : 0, id]);
    } else {
      await db.query('INSERT INTO contact_numbers (label, number, whatsapp, sort_order, is_active) VALUES (?,?,?,?,?)',
        [data.label, data.number || null, data.whatsapp || null, data.sort_order, data.is_active.value ? 1 : 0]);
    }
    await adminLog(req.session.admin, id ? 'contact_update' : 'contact_create', 'contact_number', id, data.label, req);
    flash(req, 'Contact number saved.');
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/contacts/:id/delete', requirePermission('cms.delete'), async (req, res, next) => {
  try {
    const count = await db.one('SELECT COUNT(*) AS c FROM contact_numbers');
    if (count.c <= 5) return res.status(409).json({ ok: false, error: 'Keep at least 5 contact number entries.' });
    await db.query('DELETE FROM contact_numbers WHERE id = ?', [req.params.id]);
    res.redirect('/admin/cms-content');
  } catch (err) { next(err); }
});

router.post('/cms/contacts/:id/toggle', requirePermission('cms.edit'), async (req, res, next) => {
  try {
    const c = await db.one('SELECT is_active FROM contact_numbers WHERE id = ?', [req.params.id]);
    await db.query('UPDATE contact_numbers SET is_active = ? WHERE id = ?', [c.is_active ? 0 : 1, req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
