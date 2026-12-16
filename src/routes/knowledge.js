'use strict';
/**
 * Public Drinking Water Knowledge Centre.
 *
 * Educational articles live in `knowledge_articles` and are fully editable in
 * Admin → Knowledge Centre. Nothing here is hardcoded copy: the index, the
 * article page and the category filter all read from the database, so
 * unpublishing an article removes it from the site immediately.
 */
const express = require('express');
const db = require('../db');

const router = express.Router();

/** Only published articles that have reached their publish time are visible. */
const VISIBLE = `status = 'published' AND deleted_at IS NULL
  AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP())`;

router.get('/knowledge', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const catSlug = typeof req.query.category === 'string' ? req.query.category.slice(0, 140) : '';
    const where = [VISIBLE];
    const params = [];
    if (q) {
      where.push('(a.title LIKE ? OR a.summary LIKE ? OR a.body LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    let activeCategory = null;
    if (catSlug) {
      activeCategory = await db.one('SELECT * FROM knowledge_categories WHERE slug = ? AND is_active = 1', [catSlug]);
      if (activeCategory) { where.push('a.category_id = ?'); params.push(activeCategory.id); }
    }
    const [articles, categories] = await Promise.all([
      db.all(
        `SELECT a.id, a.slug, a.title, a.summary, a.hero_image, a.author_name, a.read_minutes, a.updated_at,
                c.name AS category_name, c.slug AS category_slug
           FROM knowledge_articles a
           LEFT JOIN knowledge_categories c ON c.id = a.category_id
          WHERE ${where.join(' AND ')}
          ORDER BY a.sort_order, a.id DESC`,
        params
      ),
      db.all(
        `SELECT c.id, c.name, c.slug, c.description,
                (SELECT COUNT(*) FROM knowledge_articles a WHERE a.category_id = c.id AND ${VISIBLE.replace(/a\./g, '')}) AS article_count
           FROM knowledge_categories c
          WHERE c.is_active = 1
          ORDER BY c.sort_order`
      ),
    ]);
    res.render('site/knowledge', {
      title: q ? `Knowledge Centre — search “${q}”` : 'Drinking Water Knowledge Centre',
      articles, categories, activeCategory, query: q,
      meta: {
        description: 'Practical, original guides on packaged drinking water: label rules, treatment stages, water quality reports, safe storage, recycling and buying in volume.',
      },
    });
  } catch (err) { next(err); }
});

router.get('/knowledge/:slug', async (req, res, next) => {
  try {
    const article = await db.one(
      `SELECT a.*, c.name AS category_name, c.slug AS category_slug, c.description AS category_description
         FROM knowledge_articles a
         LEFT JOIN knowledge_categories c ON c.id = a.category_id
        WHERE a.slug = ? AND ${VISIBLE}`,
      [req.params.slug]
    );
    if (!article) return next();
    await db.query('UPDATE knowledge_articles SET view_count = view_count + 1 WHERE id = ?', [article.id]);
    const [related, prev, nextRow] = await Promise.all([
      db.all(
        `SELECT slug, title, summary, read_minutes FROM knowledge_articles
          WHERE ${VISIBLE} AND id != ? AND (category_id = ? OR ? IS NULL)
          ORDER BY sort_order LIMIT 3`,
        [article.id, article.category_id, article.category_id]
      ),
      db.one(`SELECT slug, title FROM knowledge_articles WHERE ${VISIBLE} AND sort_order < ? ORDER BY sort_order DESC LIMIT 1`, [article.sort_order]),
      db.one(`SELECT slug, title FROM knowledge_articles WHERE ${VISIBLE} AND sort_order > ? ORDER BY sort_order ASC LIMIT 1`, [article.sort_order]),
    ]);
    res.render('site/knowledge-article', {
      title: article.meta_title || article.title,
      article, related, prev, next: nextRow,
      meta: { description: article.meta_description || article.summary, ogImage: article.hero_image },
    });
  } catch (err) { next(err); }
});

module.exports = router;
