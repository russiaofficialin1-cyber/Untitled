'use strict';
/** Admin content controls: founders, contacts, CMS pages, posters, compliance documents. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const db = h.db;
const config = require('../src/config');

const SLUG = `qa-test-page-${h.UNIQUE}`;

async function loginAdmin() {
  const c = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(c)), '/admin');
  return c;
}

test('founder management: create, toggle visibility, archive', async () => {
  const admin = await loginAdmin();

  const save = await admin.post('/admin/cms/founders', {
    form: { name: `QA Founder ${h.UNIQUE}`, designation: 'Head of QA', description: 'Placeholder founder added by the automated test suite.', sort_order: '9', status: 'published' },
  });
  assert.equal(save.status, 302);
  const f = await db.one('SELECT * FROM founders WHERE name = ?', [`QA Founder ${h.UNIQUE}`]);
  assert.ok(f, 'founder created');
  assert.equal(f.status, 'published');

  const toggle = await admin.post(`/admin/cms/founders/${f.id}/toggle`, { body: {}, json: true });
  assert.equal(toggle.status, 200);
  assert.equal(toggle.body.status, 'draft', 'visibility toggled off');
  const hidden = await db.one('SELECT status FROM founders WHERE id = ?', [f.id]);
  assert.equal(hidden.status, 'draft');

  const edit = await admin.post('/admin/cms/founders', {
    form: { id: String(f.id), name: `QA Founder ${h.UNIQUE}`, designation: 'Edited Designation', description: 'Edited.', sort_order: '9', status: 'published' },
  });
  assert.equal(edit.status, 302);
  const updated = await db.one('SELECT designation, status FROM founders WHERE id = ?', [f.id]);
  assert.equal(updated.designation, 'Edited Designation');
  assert.equal(updated.status, 'published');

  const archive = await admin.post(`/admin/cms/founders/${f.id}/delete`, {});
  assert.equal(archive.status, 302);
  const gone = await db.one('SELECT deleted_at FROM founders WHERE id = ?', [f.id]);
  assert.ok(gone.deleted_at, 'founder soft-deleted (archived)');

  const page = await admin.get('/admin/cms-content');
  assert.equal(page.status, 200);
});

test('contact numbers: at least 5 entries are always kept', async () => {
  const admin = await loginAdmin();
  // Normalise: remove contact rows left by earlier runs of this suite (our own test data only).
  await db.query("DELETE FROM contact_numbers WHERE label LIKE 'QA Sales %'");
  const before = await db.one('SELECT COUNT(*) AS c FROM contact_numbers');
  assert.ok(before.c >= 5, `seed must start with >=5 contacts (got ${before.c})`);

  const save = await admin.post('/admin/cms/contacts', {
    form: { label: `QA Sales ${h.UNIQUE}`, number: '9800000005', sort_order: '99', is_active: 'on' },
  });
  assert.equal(save.status, 302);
  const created = await db.one('SELECT * FROM contact_numbers WHERE label = ?', [`QA Sales ${h.UNIQUE}`]);
  assert.ok(created, 'contact added');

  const del = await admin.post(`/admin/cms/contacts/${created.id}/delete`, {});
  assert.equal(del.status, 302);

  // With the minimum on disk, deleting must be refused.
  const count = await db.one('SELECT COUNT(*) AS c FROM contact_numbers');
  assert.ok(count.c >= 5);
  if (count.c === 5) {
    const victim = await db.one('SELECT id FROM contact_numbers ORDER BY id LIMIT 1');
    const blocked = await admin.post(`/admin/cms/contacts/${victim.id}/delete`, { json: true });
    assert.equal(blocked.status, 409, 'cannot drop below 5 contact entries');
    assert.match(blocked.body.error, /at least 5/i);
    const after = await db.one('SELECT COUNT(*) AS c FROM contact_numbers');
    assert.equal(after.c, 5, 'still exactly 5 entries');
  }
});

test('CMS page: draft is private, publish makes it public, unpublish hides it', async () => {
  const admin = await loginAdmin();

  const create = await admin.post('/admin/cms/save', {
    form: { title: `QA Test Page ${h.UNIQUE}`, slug: SLUG, template: 'cms', content: '<p>QA page content for automated publishing test.</p>', status: 'draft' },
  });
  assert.equal(create.status, 302);
  const pageId = h.idFromLocation(create, /\/admin\/cms\/(\d+)\/edit/);
  assert.ok(pageId, 'redirected to page editor');

  const anon = h.newClient();
  assert.equal((await anon.get(`/${SLUG}`)).status, 404, 'draft pages are not public');

  const publish = await admin.post(`/admin/cms/${pageId}/status`, { body: { status: 'published' }, json: true });
  assert.equal(publish.status, 200);
  const live = await anon.get(`/${SLUG}`);
  assert.equal(live.status, 200, 'published page is public');
  assert.match(live.text, /QA page content/);

  const hide = await admin.post(`/admin/cms/${pageId}/status`, { body: { status: 'draft' }, json: true });
  assert.equal(hide.status, 200);
  assert.equal((await anon.get(`/${SLUG}`)).status, 404, 'unpublished page disappears');

  const archive = await admin.post(`/admin/cms/${pageId}/delete`, {});
  assert.equal(archive.status, 302);
});

test('poster upload with a real image, then toggle and delete', async () => {
  const admin = await loginAdmin();

  const save = await admin.post('/admin/media/posters', {
    fields: { title: `QA Poster ${h.UNIQUE}`, description: 'Automated QA poster', placement: 'gallery', sort_order: '5', status: 'published' },
    attach: [{ field: 'image', data: h.PNG_1x1, filename: 'qa-poster.png' }],
  });
  assert.equal(save.status, 302);
  const poster = await db.one('SELECT * FROM posters WHERE title = ?', [`QA Poster ${h.UNIQUE}`]);
  assert.ok(poster, 'poster row created');
  assert.ok(poster.image_path, 'image path recorded');
  assert.ok(fs.existsSync(path.join(config.root, poster.image_path)), 'image file exists on disk');

  const toggle = await admin.post(`/admin/media/posters/${poster.id}/toggle`, { body: {}, json: true });
  assert.equal(toggle.status, 200);

  const del = await admin.post(`/admin/media/posters/${poster.id}/delete`, {});
  assert.ok([200, 302].includes(del.status), 'poster deleted');
  const gone = await db.one('SELECT COUNT(*) AS c FROM posters WHERE id = ?', [poster.id]);
  assert.equal(gone.c, 0, 'poster removed from the table');

  assert.equal((await admin.get('/admin/media')).status, 200);
});

test('compliance documents: unverified docs can never go public; uploads validated by magic bytes', async () => {
  const admin = await loginAdmin();

  // 1. Draft document without a file cannot be published.
  const create = await admin.post('/admin/compliance/save', {
    fields: { title: `QA Compliance Doc ${h.UNIQUE}`, status: 'draft', notes: 'Automated test document — no licence claimed.' },
  });
  assert.equal(create.status, 302);
  const doc = await db.one('SELECT * FROM compliance_documents WHERE title = ?', [`QA Compliance Doc ${h.UNIQUE}`]);
  assert.ok(doc, 'document record created (pending upload placeholder)');

  const early = await admin.post(`/admin/compliance/${doc.id}/status`, { body: { status: 'published' }, json: true });
  assert.equal(early.status, 422, 'publishing without file/licence is blocked');
  assert.match(early.body.error, /Nothing unverified goes public/i);

  // 2. Attach a real image file, then publish and display publicly.
  const replace = await admin.post('/admin/compliance/save', {
    fields: { id: String(doc.id), title: `QA Compliance Doc ${h.UNIQUE}`, status: 'draft', notes: 'File attached by QA.' },
    attach: [{ field: 'file', data: h.PNG_1x1, filename: 'qa-doc.png' }],
  });
  assert.equal(replace.status, 302);
  const withFile = await db.one('SELECT file_path, mime_type FROM compliance_documents WHERE id = ?', [doc.id]);
  assert.ok(withFile.file_path, 'file stored');
  assert.equal(withFile.mime_type, 'image/png');

  const publish = await admin.post(`/admin/compliance/${doc.id}/status`, { body: { status: 'published' }, json: true });
  assert.equal(publish.status, 200);
  assert.equal(publish.body.status, 'published');

  const show = await admin.post(`/admin/compliance/${doc.id}/public`, { body: {}, json: true });
  assert.equal(show.status, 200);
  assert.equal(show.body.isPublic, true, 'admin explicitly published for website display');
  const publicDoc = await db.one('SELECT status, is_public FROM compliance_documents WHERE id = ?', [doc.id]);
  assert.equal(publicDoc.status, 'published');
  assert.equal(publicDoc.is_public, 1);

  const history = await db.all('SELECT action FROM compliance_document_history WHERE document_id = ?', [doc.id]);
  const actions = history.map((x) => x.action);
  assert.ok(actions.includes('uploaded'));
  assert.ok(actions.includes('published'));

  // 3. Executable uploads are rejected by magic-byte validation.
  const evil = await admin.post('/admin/compliance/save', {
    fields: { title: `QA Evil Upload ${h.UNIQUE}`, status: 'draft' },
    attach: [{ field: 'file', data: Buffer.from('MZ this is definitely not a document'), filename: 'evil.exe' }],
    json: true,
  });
  assert.equal(evil.status, 422, 'non document/image MIME rejected');
  const evilRow = await db.one('SELECT COUNT(*) AS c FROM compliance_documents WHERE title = ?', [`QA Evil Upload ${h.UNIQUE}`]);
  assert.equal(evilRow.c, 0, 'rejected upload leaves no document record');

  // Tidy up: archive the QA document again so no test doc stays public.
  const hide = await admin.post(`/admin/compliance/${doc.id}/public`, { body: {}, json: true });
  assert.equal(hide.body.isPublic, false);
  const archive = await admin.post(`/admin/compliance/${doc.id}/status`, { body: { status: 'archived' }, json: true });
  assert.equal(archive.body.status, 'archived');

  assert.equal((await admin.get('/admin/compliance')).status, 200);
});
