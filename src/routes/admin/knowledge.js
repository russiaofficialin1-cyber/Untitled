'use strict';
/**
 * Admin — Drinking Water Knowledge Centre.
 *
 * The owner writes, previews, publishes, unpublishes, reorders and deletes
 * educational articles and their categories here. No source code change is
 * needed for ordinary content work. Article bodies accept admin-authored HTML,
 * which is the same trust level as the existing website page editor.
 */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, oneOf } = require('../../middleware/validate');
const { adminLog } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* --------------------------------- List --------------------------------- */

router.get('/', requirePermission('knowledge.view'), async (req, res, next) => {
  try {
    const where = ['a.deleted_at IS NULL'];
    const params = [];
    if (req.query.q) { where.push('(a.title LIKE ? OR a.slug LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    if (['published', 'draft', 'scheduled'].includes(req.query.status)) { where.push('a.status = ?'); params.push(req.query.status); }
    if (req.query.category) { where.push('c.slug = ?'); params.push(req.query.category); }

    const [articles, categories, stats] = await Promise.all([
      db.all(
        `SELECT a.*, c.name AS category_name FROM knowledge_articles a
           LEFT JOIN knowledge_categories c ON c.id = a.category_id
          WHERE ${where.join(' AND ')}
          ORDER BY a.sort_order, a.id DESC`,
        params
      ),
      db.all('SELECT * FROM knowledge_categories ORDER BY sort_order, id'),
      db.one(`SELECT
                COUNT(*) AS total,
                SUM(status = 'published' AND deleted_at IS NULL) AS published,
                SUM(status = 'draft' AND deleted_at IS NULL) AS drafts,
                SUM(view_count) AS views
              FROM knowledge_articles`),
    ]);
    res.render('admin/knowledge', { title: 'Knowledge Centre', articles, categories, stats, query: req.query });
  } catch (err) { next(err); }
});

/* ------------------------------ Create / edit ------------------------------ */

router.get('/new', requirePermission('knowledge.create'), async (req, res, next) => {
  try {
    const categories = await db.all('SELECT * FROM knowledge_categories ORDER BY sort_order, id');
    res.render('admin/knowledge-form', { title: 'New article', article: null, categories });
  } catch (err) { next(err); }
});

router.get('/:id/edit', requirePermission('knowledge.edit'), async (req, res, next) => {
  try {
    const article = await db.one('SELECT * FROM knowledge_articles WHERE id = ?', [req.params.id]);
    if (!article) return res.status(404).render('admin/error', { title: 'Not found', message: 'Article not found.' });
    const categories = await db.all('SELECT * FROM knowledge_categories ORDER BY sort_order, id');
    res.render('admin/knowledge-form', { title: `Edit — ${article.title}`, article, categories });
  } catch (err) { next(err); }
});

router.post('/save', requirePermission(['knowledge.create', 'knowledge.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      title: (v) => str(v, { max: 190, required: true }),
      slug: (v) => str(v, { max: 190, required: true }),
      category_id: (v) => ({ value: v ? parseInt(v, 10) || null : null }),
      summary: (v) => str(v, { max: 400 }),
      body: (v) => ({ value: v ? String(v).slice(0, 120000) : null }),
      hero_image: (v) => str(v, { max: 255 }),
      author_name: (v) => str(v, { max: 120 }),
      read_minutes: (v) => ({ value: v ? Math.min(120, Math.max(1, parseInt(v, 10) || 0)) : null }),
      meta_title: (v) => str(v, { max: 190 }),
      meta_description: (v) => str(v, { max: 300 }),
      status: oneOf(['published', 'draft', 'scheduled'], { fallback: 'draft' }),
      publish_at: (v) => ({ value: v ? v.replace('T', ' ').slice(0, 19) : null }),
      sort_order: vInt({ fallback: 0 }),
    });
    // Normalise the slug rather than trusting the form: it becomes a public URL.
    data.slug = data.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 190);
    if (!data.slug) data.slug = `article-${Date.now()}`;
    data.hero_image = data.hero_image ? data.hero_image.replace(/^\/+/, '') : null;

    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const fields = Object.keys(data);
    if (id) {
      await db.query(`UPDATE knowledge_articles SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...fields.map((f) => data[f]), id]);
      await adminLog(req.session.admin, 'knowledge_update', 'knowledge_article', id, data.title, req);
      flash(req, data.status === 'published' ? 'Article saved and published.' : 'Article saved as draft.');
      return res.redirect(`/admin/knowledge/${id}/edit`);
    }
    const [r] = await db.query(
      `INSERT INTO knowledge_articles (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
      fields.map((f) => data[f])
    );
    await adminLog(req.session.admin, 'knowledge_create', 'knowledge_article', r.insertId, data.title, req);
    flash(req, 'Article created.');
    res.redirect(`/admin/knowledge/${r.insertId}/edit`);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      flash(req, 'That slug is already used by another article. Choose a different one.', 'error');
      return res.redirect(req.get('referer') || '/admin/knowledge');
    }
    next(err);
  }
});

router.post('/:id/status', requirePermission('knowledge.edit'), async (req, res, next) => {
  try {
    const status = ['published', 'draft'].includes(req.body.status) ? req.body.status : 'draft';
    await db.query('UPDATE knowledge_articles SET status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'knowledge_status', 'knowledge_article', req.params.id, status, req);
    flash(req, status === 'published' ? 'Article published.' : 'Article unpublished.');
    res.redirect('/admin/knowledge');
  } catch (err) { next(err); }
});

router.post('/:id/delete', requirePermission('knowledge.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE knowledge_articles SET deleted_at = UTC_TIMESTAMP(), status = "draft" WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'knowledge_delete', 'knowledge_article', req.params.id, null, req);
    flash(req, 'Article archived. It no longer appears on the website.');
    res.redirect('/admin/knowledge');
  } catch (err) { next(err); }
});

/* ------------------------------- Categories ------------------------------- */

router.post('/categories/save', requirePermission(['knowledge.create', 'knowledge.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120, required: true }),
      slug: (v) => str(v, { max: 140 }),
      description: (v) => str(v, { max: 400 }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const slug = (data.slug || data.name).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE knowledge_categories SET name = ?, slug = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?',
        [data.name, slug, data.description, data.sort_order, data.is_active ? 1 : 0, id]);
      flash(req, 'Category updated.');
    } else {
      await db.query('INSERT INTO knowledge_categories (name, slug, description, sort_order, is_active) VALUES (?,?,?,?,?)',
        [data.name, slug, data.description, data.sort_order, data.is_active ? 1 : 0]);
      flash(req, 'Category added.');
    }
    res.redirect('/admin/knowledge#categories');
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      flash(req, 'That category address is already used.', 'error');
      return res.redirect('/admin/knowledge#categories');
    }
    next(err);
  }
});

router.post('/categories/:id/delete', requirePermission('knowledge.delete'), async (req, res, next) => {
  try {
    // Articles keep their content; the category link is cleared, never cascaded.
    await db.query('UPDATE knowledge_articles SET category_id = NULL WHERE category_id = ?', [req.params.id]);
    await db.query('DELETE FROM knowledge_categories WHERE id = ?', [req.params.id]);
    flash(req, 'Category removed. Its articles moved to “uncategorised”.');
    res.redirect('/admin/knowledge#categories');
  } catch (err) { next(err); }
});

module.exports = router;
