'use strict';
/**
 * Print-ready label workflow.
 *
 * Checks that Save Label produces a real PDF at the configured size, that the
 * KRYOFALCON identity band is present, that customer contact details are
 * refused, that printing is recorded only by an explicit admin action, and
 * that none of it is reachable without an admin session.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');
const labelLib = require('../src/lib/label');

const ROOT = path.join(__dirname, '..');
const UNIQUE = h.UNIQUE;
let designId = null;
let userId = null;
let sizeId = null;
const savedFiles = [];

/** Clean up inside the last test: helpers.js closes the pool in its own after(). */
async function cleanup() {
  if (designId) {
    await h.db.query('DELETE FROM design_versions WHERE design_id = ?', [designId]);
    await h.db.query('DELETE FROM design_approvals WHERE design_id = ?', [designId]);
    await h.db.query('DELETE FROM custom_designs WHERE id = ?', [designId]);
  }
  if (userId) await h.db.query('DELETE FROM users WHERE id = ?', [userId]);
  if (sizeId) await h.db.query('UPDATE bottle_sizes SET label_width_mm = NULL, label_height_mm = NULL WHERE id = ?', [sizeId]);
  for (const f of savedFiles) { try { fs.unlinkSync(f); } catch (_) { /* ignore */ } }
}

async function admin() {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302);
  return c;
}

const CLEAN_SPEC = {
  canvas: { width: 600, height: 860 },
  background: { type: 'solid', colors: ['#0a1b33'] },
  border: { color: '#d4af37', inset: 18, style: 'single', width: 4 },
  texts: [
    { id: 'brand', role: 'brand', text: '{{business_name}}', x: 0.5, y: 0.35, size: 54, font: 'Georgia', weight: 'bold', color: '#d4af37', align: 'center', maxWidth: 0.86 },
    { id: 'name', role: 'name', text: '{{name}}', x: 0.5, y: 0.52, size: 30, font: 'Arial', color: '#f6f1e3', align: 'center', maxWidth: 0.8 },
    { id: 'date', role: 'date', text: '{{event_date}}', x: 0.5, y: 0.62, size: 20, font: 'Arial', color: '#f6f1e3', align: 'center', maxWidth: 0.7 },
  ],
  values: { business_name: 'Mehta Weddings', name: 'Aarav & Diya', event_date: '14 February 2027' },
};

test('label layout keeps the brand band and reports customer contact details', () => {
  const profile = {
    brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON',
    website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '', manufacturerName: '',
  };
  const label = labelLib.buildLabel(CLEAN_SPEC, { widthMm: 60, heightMm: 100, profile, values: CLEAN_SPEC.values });
  assert.equal(label.widthMm, 60);
  assert.ok(label.brand.heightMm > 10, 'a protected band must be reserved');
  assert.equal(label.brand.presentedBy, 'Presented by KRYOFALCON');
  assert.ok(label.texts.some((t) => t.text === 'Mehta Weddings'));

  assert.deepEqual(labelLib.findCustomerContact(CLEAN_SPEC), []);
  const dirty = { texts: [{ id: 'x', text: 'Call +91 98765 43210 or mail us at hello@example.com' }] };
  const hits = labelLib.findCustomerContact(dirty);
  assert.ok(hits.some((x) => x.label === 'phone number'));
  assert.ok(hits.some((x) => x.label === 'e-mail address'));

  assert.ok(labelLib.profileIssues(profile).includes('official contact number'));
});

test('the PDF is a real vector document at the configured label size', async () => {
  const label = labelLib.buildLabel(CLEAN_SPEC, {
    widthMm: 60, heightMm: 100,
    profile: { brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON', website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 00000 00000' },
    values: CLEAN_SPEC.values,
  });
  const pdf = await labelLib.renderPdf(label);
  assert.ok(pdf.length > 800, 'pdf must contain real content');
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  const approxWidth = 60 * (72 / 25.4);
  const text = pdf.toString('latin1');
  assert.match(text, /\/MediaBox/);
  assert.match(text, new RegExp(`${Math.round(approxWidth)}\\b`), 'page width should match 60 mm');
  assert.ok(text.includes('KRYOFALCON'), 'the brand text is embedded');
});

test('a test customer design and a configured label size exist for the workflow', async () => {
  const size = await h.db.one("SELECT id FROM bottle_sizes WHERE slug = '500ml'");
  sizeId = size.id;
  await h.db.query('UPDATE bottle_sizes SET label_width_mm = 60, label_height_mm = 100 WHERE id = ?', [sizeId]);
  const [u] = await h.db.query(
    "INSERT INTO users (email, password_hash, status) VALUES (?, 'x', 'active')",
    [`label-${UNIQUE}@example.test`]
  );
  userId = u.insertId;
  const [d] = await h.db.query(
    'INSERT INTO custom_designs (user_id, bottle_size_id, title, design_spec, status) VALUES (?, ?, ?, ?, "submitted")',
    [userId, sizeId, `QA Label ${UNIQUE}`, JSON.stringify(CLEAN_SPEC)]
  );
  designId = d.insertId;
  assert.ok(designId);
});

test('Save Label is blocked until the company profile has official contact details', async () => {
  const c = await admin();
  await h.db.query("DELETE FROM system_settings WHERE setting_key = 'company_profile'");
  const res = await c.post(`/admin/designs/${designId}/label/save`, { form: { note: 'first try' } });
  assert.equal(res.status, 302);
  const versions = await h.db.one('SELECT COUNT(*) AS c FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL', [designId]);
  assert.equal(versions.c, 0, 'no artwork may be saved without verified company details');
  const page = await c.get(`/admin/designs/${designId}`);
  assert.match(page.text, /Company profile is incomplete/i);
});

test('Save Label writes a versioned PDF with the identity band, and Print serves it', async () => {
  const profile = {
    legalName: 'KRYOFALCON', brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON',
    website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 90000 00001',
    manufacturerName: 'Approved bottling partner', fssaiLicence: '', bisLicence: '', netQuantityNote: '500 ml',
  };
  await h.db.query(
    `INSERT INTO system_settings (setting_key, setting_value, value_type) VALUES ('company_profile', ?, 'json')
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [JSON.stringify(profile)]
  );
  await h.db.query('INSERT INTO company_profile_history (profile_json, action) VALUES (?, "verified")', [JSON.stringify(profile)]);

  const c = await admin();
  const res = await c.post(`/admin/designs/${designId}/label/save`, { form: { note: 'QA print version' } });
  assert.equal(res.status, 302);

  const version = await h.db.one('SELECT * FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL ORDER BY version_no DESC LIMIT 1', [designId]);
  assert.ok(version, 'a version must be saved');
  assert.ok(version.artwork_file.startsWith('storage/labels/'), 'artwork lives in private storage');
  assert.ok(version.profile_version_id, 'the company profile revision is recorded');
  const abs = path.join(ROOT, version.artwork_file);
  savedFiles.push(abs);
  assert.ok(fs.existsSync(abs));

  const pdf = await c.get(`/admin/designs/${designId}/label.pdf?version=${version.version_no}`);
  assert.equal(pdf.status, 200);
  assert.match(String(pdf.headers['content-type']), /application\/pdf/);

  const print = await c.get(`/admin/designs/${designId}/label/print`);
  assert.equal(print.status, 200);
  assert.match(print.text, /Presented by KRYOFALCON/);
  assert.match(print.text, /support@kryofalcon\.com/);
  assert.match(print.text, /60mm 100mm/, 'print sheet uses the exact label size');
  assert.doesNotMatch(print.text, /\+91 98765/, 'customer contact must never reach the print sheet');

  const page = await c.get(`/admin/designs/${designId}`);
  assert.match(page.text, /FINAL BOTTLE LABEL/);
});

test('a label containing customer contact details cannot be saved or printed', async () => {
  const dirty = JSON.parse(JSON.stringify(CLEAN_SPEC));
  dirty.texts.push({ id: 'contact', text: 'WhatsApp +91 98765 43210', x: 0.5, y: 0.7, size: 18, color: '#ffffff' });
  await h.db.query('UPDATE custom_designs SET design_spec = ? WHERE id = ?', [JSON.stringify(dirty), designId]);

  const c = await admin();
  const before = await h.db.one('SELECT COUNT(*) AS c FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL', [designId]);
  const res = await c.post(`/admin/designs/${designId}/label/save`, { form: {} });
  assert.equal(res.status, 302);
  const afterSave = await h.db.one('SELECT COUNT(*) AS c FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL', [designId]);
  assert.equal(afterSave.c, before.c, 'nothing may be saved while contact details are present');

  const page = await c.get(`/admin/designs/${designId}`);
  assert.match(page.text, /must not appear on a bottle label/i);

  const print = await c.get(`/admin/designs/${designId}/label/print`);
  assert.equal(print.status, 302, 'print must be refused too');

  await h.db.query('UPDATE custom_designs SET design_spec = ? WHERE id = ?', [JSON.stringify(CLEAN_SPEC), designId]);
});

test('printing is recorded only when the admin confirms it', async () => {
  const c = await admin();
  const res = await c.post(`/admin/designs/${designId}/label/printed`, { form: { note: 'QA press run' } });
  assert.equal(res.status, 302);
  const row = await h.db.one("SELECT * FROM design_approvals WHERE design_id = ? AND action = 'printed' ORDER BY id DESC LIMIT 1", [designId]);
  assert.ok(row, 'print confirmation must be stored');
  assert.match(String(row.comments), /QA press run/);
});

test('label files, print sheet and company profile are admin-only', async () => {
  const anon = h.newClient();
  const pdf = await anon.get(`/admin/designs/${designId}/label.pdf`);
  assert.ok([302, 401, 403].includes(pdf.status));
  const print = await anon.get(`/admin/designs/${designId}/label/print`);
  assert.ok([302, 401, 403].includes(print.status));
  const profile = await anon.get('/admin/company-profile');
  assert.ok([302, 401, 403].includes(profile.status));
});

test('company profile changes need explicit verification and are versioned', async () => {
  const c = await admin();
  const page = await c.get('/admin/company-profile');
  assert.equal(page.status, 200);
  assert.match(page.text, /Company &amp; Label/);

  const withoutConfirm = await c.post('/admin/company-profile', {
    form: { brandName: 'KRYOFALCON', website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 90000 00002', presentedBy: 'Presented by KRYOFALCON' },
  });
  assert.equal(withoutConfirm.status, 302);
  const unchanged = await h.db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'company_profile'");
  assert.doesNotMatch(String(unchanged.setting_value), /90000 00002/, 'a sensitive change without confirmation must not save');

  const withConfirm = await c.post('/admin/company-profile', {
    form: { brandName: 'KRYOFALCON', website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 90000 00002', presentedBy: 'Presented by KRYOFALCON', confirm: 'on' },
  });
  assert.equal(withConfirm.status, 302);
  const saved = await h.db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'company_profile'");
  assert.match(String(saved.setting_value), /90000 00002/);
  const rev = await h.db.one("SELECT COUNT(*) AS c FROM company_profile_history");
  assert.ok(rev.c >= 2);

  await cleanup();
});
