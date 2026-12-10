'use strict';
/**
 * Drinking Water Knowledge Centre.
 *
 * Article text is content, so these tests do not check wording. They check the
 * behaviour the owner depends on: draft/published visibility, view counting,
 * admin create/edit/publish/unpublish/archive, topic management, sitemap
 * inclusion and admin-only access.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const UNIQUE = h.UNIQUE;
let articleId = null;
let categoryId = null;
const slug = `qa-knowledge-${UNIQUE}`;
const catSlug = `qa-topic-${UNIQUE}`;

async function admin() {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302);
  return c;
}

async function cleanup() {
  if (articleId) await h.db.query('DELETE FROM knowledge_articles WHERE id = ?', [articleId]);
  if (categoryId) {
    await h.db.query('UPDATE knowledge_articles SET category_id = NULL WHERE category_id = ?', [categoryId]);
    await h.db.query('DELETE FROM knowledge_categories WHERE id = ?', [categoryId]);
  }
}

test('the seeded knowledge centre is public and lists published articles', async () => {
  const anon = h.newClient();
  const index = await anon.get('/knowledge');
  assert.equal(index.status, 200);
  assert.match(index.text, /Knowledge Centre/);
  // Seeded educational content, not an empty shell.
  assert.match(index.text, /How to read a packaged drinking water label/);
  assert.match(index.text, /Storage &amp; Handling|Storage & Handling/);

  const article = await anon.get('/knowledge/how-to-read-a-packaged-water-label');
  assert.equal(article.status, 200);
  assert.match(article.text, /net quantity/i);

  const unknown = await anon.get('/knowledge/this-article-does-not-exist');
  assert.equal(unknown.status, 404, 'an unknown slug must not render an empty article');
});

test('viewing an article increments its counter', async () => {
  const before = await h.db.one("SELECT view_count FROM knowledge_articles WHERE slug = 'how-to-read-a-packaged-water-label'");
  const anon = h.newClient();
  await anon.get('/knowledge/how-to-read-a-packaged-water-label');
  const after = await h.db.one("SELECT view_count FROM knowledge_articles WHERE slug = 'how-to-read-a-packaged-water-label'");
  assert.equal(after.view_count, before.view_count + 1);
});

test('admin can create an article as a draft, and it stays hidden', async () => {
  const c = await admin();
  const res = await c.post('/admin/knowledge/save', {
    form: {
      title: 'QA draft article', slug, summary: 'Draft summary for tests.',
      body: '<h2>Test</h2><p>Draft body.</p>', status: 'draft', sort_order: '999',
    },
  });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT * FROM knowledge_articles WHERE slug = ?', [slug]);
  assert.ok(row, 'the article must be stored');
  articleId = row.id;
  assert.equal(row.status, 'draft');

  const anon = h.newClient();
  const index = await anon.get('/knowledge');
  assert.doesNotMatch(index.text, /QA draft article/, 'a draft must not appear on the public index');
  const direct = await anon.get(`/knowledge/${slug}`);
  assert.equal(direct.status, 404, 'a draft must not be readable by URL');
});

test('publishing the article makes it public and the sitemap includes it', async () => {
  const c = await admin();
  const res = await c.post(`/admin/knowledge/${articleId}/status`, { form: { status: 'published' } });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT status FROM knowledge_articles WHERE id = ?', [articleId]);
  assert.equal(row.status, 'published');

  const anon = h.newClient();
  const index = await anon.get('/knowledge');
  assert.match(index.text, /QA draft article/);
  const direct = await anon.get(`/knowledge/${slug}`);
  assert.equal(direct.status, 200);
  assert.match(direct.text, /Draft body\./);

  const sitemap = await anon.get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.text, new RegExp(`/knowledge/${slug}`));
  assert.match(sitemap.text, /\/knowledge<\/loc>/);
});

test('editing an article updates the live page', async () => {
  const c = await admin();
  const res = await c.post('/admin/knowledge/save', {
    form: {
      id: String(articleId), title: 'QA article v2', slug, summary: 'Edited summary.',
      body: '<p>Edited body text.</p>', status: 'published', sort_order: '999',
    },
  });
  assert.equal(res.status, 302);
  const anon = h.newClient();
  const page = await anon.get(`/knowledge/${slug}`);
  assert.equal(page.status, 200);
  assert.match(page.text, /Edited body text\./);
  assert.match(page.text, /QA article v2/);
});

test('a topic can be created and used to filter articles', async () => {
  const c = await admin();
  const res = await c.post('/admin/knowledge/categories/save', {
    form: { name: `QA Topic ${UNIQUE}`, slug: catSlug, description: 'Test topic', sort_order: '900', is_active: '1' },
  });
  assert.equal(res.status, 302);
  const cat = await h.db.one('SELECT * FROM knowledge_categories WHERE slug = ?', [catSlug]);
  assert.ok(cat);
  categoryId = cat.id;

  await c.post('/admin/knowledge/save', {
    form: {
      id: String(articleId), title: 'QA article v2', slug, summary: 'Edited summary.',
      body: '<p>Edited body text.</p>', status: 'published', category_id: String(cat.id), sort_order: '999',
    },
  });
  const linked = await h.db.one('SELECT category_id FROM knowledge_articles WHERE id = ?', [articleId]);
  assert.equal(linked.category_id, cat.id);

  const anon = h.newClient();
  const filtered = await anon.get(`/knowledge?category=${catSlug}`);
  assert.equal(filtered.status, 200);
  assert.match(filtered.text, /QA article v2/);
});

test('search finds an article by its body text', async () => {
  const anon = h.newClient();
  const res = await anon.get('/knowledge?q=Edited%20body');
  assert.equal(res.status, 200);
  assert.match(res.text, /QA article v2/);
  const empty = await anon.get('/knowledge?q=zzzz-no-such-word-zzzz');
  assert.equal(empty.status, 200);
  assert.match(empty.text, /No articles match this search/);
});

test('archiving an article removes it from the website', async () => {
  const c = await admin();
  const res = await c.post(`/admin/knowledge/${articleId}/delete`, { form: {} });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT deleted_at, status FROM knowledge_articles WHERE id = ?', [articleId]);
  assert.ok(row.deleted_at, 'archiving is a soft delete');
  assert.equal(row.status, 'draft');

  const anon = h.newClient();
  const direct = await anon.get(`/knowledge/${slug}`);
  assert.equal(direct.status, 404);
  const index = await anon.get('/knowledge');
  assert.doesNotMatch(index.text, /QA article v2/);
});

test('the knowledge centre is admin-only', async () => {
  const anon = h.newClient();
  for (const p of ['/admin/knowledge', '/admin/knowledge/new', `/admin/knowledge/${articleId}/edit`]) {
    const res = await anon.get(p);
    assert.ok([302, 401, 403].includes(res.status), `${p} must not be public`);
  }
  const save = await anon.post('/admin/knowledge/save', { form: { title: 'x', slug: 'x', status: 'published' } });
  assert.ok([302, 401, 403].includes(save.status));

  await cleanup();
});
