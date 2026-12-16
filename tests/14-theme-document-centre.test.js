'use strict';
/**
 * Theme Studio and the private Document Centre.
 *
 * These tests check behaviour, not just markup: a theme must change the CSS that
 * anonymous visitors receive, a low-contrast palette must be refused, a document
 * file must never be reachable by URL, and a fake PDF must be rejected.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');

const themeLib = require('../src/lib/theme');

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const FAKE_PDF = Buffer.from('this is not a pdf at all, just text pretending to be one');

async function admin() {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302, 'admin login must succeed');
  return c;
}

/* --------------------------------- Theme --------------------------------- */

test('theme engine rejects unsafe values and keeps brand defaults', () => {
  const bad = themeLib.normalize({ accent: 'red; } body { display:none', radius: 999, shadow: -4, headingFont: 'Comic Sans' });
  assert.equal(bad.accent, themeLib.DEFAULTS.accent);
  assert.equal(bad.radius, 24);
  assert.equal(bad.shadow, 0);
  assert.equal(bad.headingFont, themeLib.DEFAULTS.headingFont);

  const css = themeLib.toCss(themeLib.DEFAULTS);
  assert.match(css, /^:root\{/);
  assert.match(css, /--gold:#D6AD55/);
  assert.doesNotMatch(css, /display:none/);
});

test('a low-contrast palette cannot be published', async () => {
  const c = await admin();
  const res = await c.post('/admin/theme/publish', {
    form: { ...themeLib.DEFAULTS, text: '#F7FBFF', background: '#FFFFFF', preset: 'custom' },
  });
  assert.equal(res.status, 302);
  const page = await c.get('/admin/theme');
  assert.match(page.text, /Theme not published/);
  assert.match(page.text, /contrast is too low/i);
});

test('theme preset saved as draft does not reach anonymous visitors', async () => {
  const c = await admin();
  const preset = await c.post('/admin/theme/preset', { form: { preset: 'modern-aqua' } });
  assert.equal(preset.status, 302);

  const anon = h.newClient();
  const preview = await anon.get('/?theme_preview=1');
  assert.doesNotMatch(preview.text, /--gold:#1D9BC4/, 'anonymous requests must ignore the draft');

  const adminPreview = await c.get('/?theme_preview=1');
  assert.equal(adminPreview.status, 200);
  assert.match(adminPreview.text, /--gold:#1D9BC4/, 'the admin preview must use the saved draft');
});

test('publishing a theme changes the CSS served to every visitor, and reset restores brand defaults', async () => {
  const c = await admin();
  const aqua = themeLib.PRESETS['modern-aqua'].tokens;
  const publish = await c.post('/admin/theme/publish', { form: { ...aqua, preset: 'modern-aqua' } });
  assert.equal(publish.status, 302);

  const anon = h.newClient();
  const home = await anon.get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /id="kfy-theme-tokens"/);
  assert.match(home.text, /--gold:#1D9BC4/);
  assert.match(home.text, /--kfy-theme-btn-bg:#1D9BC4/);

  const reset = await c.post('/admin/theme/reset', { form: {} });
  assert.equal(reset.status, 302);
  const after = await anon.get('/');
  assert.match(after.text, /--gold:#D6AD55/, 'reset must return the approved brand accent');
});

test('theme studio page exposes presets, colour pickers and history', async () => {
  const c = await admin();
  const res = await c.get('/admin/theme');
  assert.equal(res.status, 200);
  assert.match(res.text, /Premium Classic/);
  assert.match(res.text, /Contemporary Dark/);
  assert.match(res.text, /name="buttonBg"/);
  assert.match(res.text, /data-colour-for="accent"/);
  assert.match(res.text, /\/admin\/theme\/publish/);
  assert.match(res.text, /\/admin\/theme\/restore/);
  assert.match(res.text, /theme-studio\.js/);
});

/* ----------------------------- Document Centre ----------------------------- */

test('document types are seeded with explanations and applicability', async () => {
  const rows = await h.db.all('SELECT COUNT(*) AS c FROM document_slots');
  assert.ok(rows[0].c >= 40, `expected the full document catalogue, found ${rows[0].c}`);
  const fssai = await h.db.one("SELECT * FROM document_slots WHERE slug = 'fssai-licence'");
  assert.ok(fssai && fssai.what_it_is && fssai.why_required && fssai.issued_by);
  assert.equal(fssai.applicability, 'conditional');
});

test('legal entities can be created and stay separate', async () => {
  const c = await admin();
  const name = `QA Entity ${h.UNIQUE}`;
  const res = await c.post('/admin/document-centre/entities/save', {
    form: { name, entity_type: 'proprietorship', registration_status: 'not_registered' },
  });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT * FROM legal_entities WHERE name = ?', [name]);
  assert.ok(row, 'entity must be stored');
  assert.equal(row.registration_status, 'not_registered');
  assert.equal(row.cin, null, 'no CIN is invented for a proprietorship');

  const page = await c.get('/admin/document-centre/entities');
  assert.match(page.text, new RegExp(name));
  await h.db.query('UPDATE legal_entities SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [row.id]);
});

test('a real PDF is stored privately, served only through an authorised download', async () => {
  const c = await admin();
  const title = `QA Certificate ${h.UNIQUE}`;
  const res = await c.post('/admin/document-centre/upload', {
    fields: { title, reference_number: 'QA-REF-1', issuing_authority: 'QA Authority' },
    attach: [{ field: 'file', data: PDF, filename: 'qa-certificate.pdf' }],
  });
  assert.equal(res.status, 302);
  assert.match(String(res.headers.location), /^\/admin\/document-centre\/\d+$/);

  const doc = await h.db.one('SELECT * FROM compliance_documents WHERE title = ?', [title]);
  assert.ok(doc, 'document row must exist');
  assert.ok(doc.file_path && doc.file_path.startsWith('storage/documents/'), 'file must live in the private vault');
  assert.equal(doc.mime_type, 'application/pdf');
  assert.equal(Number(doc.is_public), 0, 'vault documents are private by default');

  // The vault is outside the public web root: no static URL may serve it.
  const anon = h.newClient();
  const direct = await anon.get('/' + doc.file_path.split(path.sep).join('/'));
  assert.equal(direct.status, 404, 'a vault file must not be reachable by path');
  const uploadsGuess = await anon.get('/uploads/' + doc.file_path.split('storage/documents/')[1]);
  assert.equal(uploadsGuess.status, 404);

  // Anonymous download is refused (redirect to the admin login).
  const anonDownload = await anon.get(`/admin/document-centre/${doc.id}/download`);
  assert.ok([302, 401, 403].includes(anonDownload.status), `anonymous download must not succeed (${anonDownload.status})`);

  // Authenticated download streams the stored bytes and is logged.
  const download = await c.get(`/admin/document-centre/${doc.id}/download`);
  assert.equal(download.status, 200);
  assert.match(String(download.headers['content-type']), /application\/pdf/);
  const log = await h.db.one(
    "SELECT * FROM document_access_logs WHERE document_id = ? AND action = 'download' ORDER BY id DESC LIMIT 1", [doc.id]
  );
  assert.ok(log, 'every download must be recorded');

  await h.db.query('UPDATE compliance_documents SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [doc.id]);
  try { fs.unlinkSync(path.join(__dirname, '..', doc.file_path)); } catch (_) { /* ignore */ }
});

test('a file that only pretends to be a PDF is rejected', async () => {
  const c = await admin();
  const title = `QA Fake ${h.UNIQUE}`;
  const res = await c.post('/admin/document-centre/upload', {
    fields: { title },
    attach: [{ field: 'file', data: FAKE_PDF, filename: 'fake.pdf' }],
  });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT * FROM compliance_documents WHERE title = ?', [title]);
  assert.ok(!row, 'the fake document must not be recorded');
  const page = await c.get('/admin/document-centre');
  assert.match(page.text, /not a real PDF/i);
});

test('a document without a file cannot be marked verified', async () => {
  const c = await admin();
  const title = `QA Empty ${h.UNIQUE}`;
  await c.post('/admin/document-centre/upload', { fields: { title } });
  const doc = await h.db.one('SELECT * FROM compliance_documents WHERE title = ?', [title]);
  assert.ok(doc);
  const res = await c.post(`/admin/document-centre/${doc.id}/verify`, { form: { verified: '1' } });
  assert.equal(res.status, 302);
  const after = await h.db.one('SELECT is_verified FROM compliance_documents WHERE id = ?', [doc.id]);
  assert.equal(Number(after.is_verified), 0, 'verification needs a real file');
  await h.db.query('UPDATE compliance_documents SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [doc.id]);
});

test('the Document Centre is admin-only and absent from public navigation', async () => {
  const anon = h.newClient();
  const res = await anon.get('/admin/document-centre');
  assert.ok([302, 401, 403].includes(res.status));
  const home = await anon.get('/');
  assert.doesNotMatch(home.text, /Document Centre/);
  assert.doesNotMatch(home.text, /document-centre/);
});
