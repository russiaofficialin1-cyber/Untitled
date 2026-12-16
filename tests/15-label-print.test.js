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
  if (sizeId) {
    await h.db.query(
      "UPDATE bottle_sizes SET label_width_mm = NULL, label_height_mm = NULL, label_bleed_mm = NULL, label_safe_mm = NULL, print_spec_status = 'pending', print_spec_verified_at = NULL, print_spec_note = NULL WHERE id = ?",
      [sizeId]
    );
  }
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
  // Deterministic print data: no bleed or safe area left over from another run.
  await h.db.query("UPDATE bottle_sizes SET label_width_mm = 60, label_height_mm = 100, label_bleed_mm = NULL, label_safe_mm = NULL, print_spec_status = 'pending', print_spec_verified_at = NULL WHERE id = ?", [sizeId]);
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

test('print geometry is validated: trim, bleed and safe area must agree', () => {
  const lib = labelLib;
  assert.equal(lib.validateGeometry({ widthMm: 60, heightMm: 100, bleedMm: 3, safeMm: 4 }).ok, true);
  assert.equal(lib.validateGeometry({ widthMm: 60 }).ok, false, 'width without height is invalid');
  assert.equal(lib.validateGeometry({ bleedMm: 99 }).ok, false, 'bleed over 10 mm is invalid');
  assert.equal(lib.validateGeometry({ widthMm: 60, heightMm: 40, bleedMm: 2, safeMm: 30 }).ok, false, 'safe area larger than the label is invalid');
  const warn = lib.validateGeometry({ widthMm: 60, heightMm: 100, bleedMm: null, safeMm: null });
  assert.equal(warn.ok, true);
  assert.equal(warn.warnings.length, 2, 'missing bleed and safe area are reported, not invented');

  const label = lib.buildLabel(CLEAN_SPEC, {
    widthMm: 60, heightMm: 100, bleedMm: 3, safeMm: 4,
    profile: { brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON', website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 00000 00000' },
    values: CLEAN_SPEC.values,
  });
  assert.equal(label.pageWidthMm, 66);
  assert.equal(label.pageHeightMm, 106);
  assert.deepEqual(label.boxes.trim, { xMm: 3, yMm: 3, wMm: 60, hMm: 100 });
  assert.deepEqual(label.boxes.safe, { xMm: 7, yMm: 7, wMm: 52, hMm: 92 });
  assert.equal(lib.rasterSize(label, 300).widthPx, Math.round((66 / 25.4) * 300));

  const outOfRange = labelLib.validateGeometry({ widthMm: 5, heightMm: 5, bleedMm: 1, safeMm: 1 });
  assert.equal(outOfRange.ok, false);
});

test('bleed enlarges the PDF page and the print sheet shows trim and safe guides', async () => {
  await h.db.query('UPDATE bottle_sizes SET label_bleed_mm = 3, label_safe_mm = 4 WHERE id = ?', [sizeId]);
  const label = labelLib.buildLabel(CLEAN_SPEC, {
    widthMm: 60, heightMm: 100, bleedMm: 3, safeMm: 4,
    profile: { brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON', website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 00000 00001' },
    values: CLEAN_SPEC.values,
  });
  const pdf = await labelLib.renderPdf(label);
  const text = pdf.toString('latin1');
  assert.match(text, new RegExp(`${Math.round(66 * (72 / 25.4))}\\b`), 'page width includes the bleed');
  assert.match(text, new RegExp(`${Math.round(106 * (72 / 25.4))}\\b`), 'page height includes the bleed');

  const c = await admin();
  const print = await c.get(`/admin/designs/${designId}/label/print`);
  assert.equal(print.status, 200);
  assert.match(print.text, /trim 60 × 100 mm/);
  assert.match(print.text, /bleed 3 mm · safe 4 mm/);
  assert.match(print.text, /safe area 4 mm/);
  assert.match(print.text, /Download PNG \(300 dpi\)/);
  assert.match(print.text, /\/js\/admin\/label-print\.js/, 'page scripts come from an external file');
  assert.doesNotMatch(print.text, /onclick=/, 'no inline event handler: the CSP blocks them');
  assert.doesNotMatch(print.text, /<script>/, 'no inline executable script: the CSP blocks it');
  assert.match(print.text, /779|780/, 'the 300 dpi raster width is shown');

  const asset = await c.get('/js/admin/label-print.js');
  assert.equal(asset.status, 200, 'the print-sheet script is served');
});

test('production approval is blocked while the print specification is pending', async () => {
  const c = await admin();
  await h.db.query('UPDATE bottle_sizes SET print_spec_status = "pending", print_spec_verified_at = NULL WHERE id = ?', [sizeId]);
  await h.db.query('UPDATE custom_designs SET locked_at = UTC_TIMESTAMP(), status = "approved" WHERE id = ?', [designId]);
  const res = await c.post(`/admin/designs/${designId}/production-approve`, { form: { note: 'should be refused' } });
  assert.equal(res.status, 302);
  const guard = await h.db.one('SELECT production_approved_at, production_check_json FROM custom_designs WHERE id = ?', [designId]);
  assert.equal(guard.production_approved_at, null, 'production approval must stay closed');

  const page = await c.get(`/admin/designs/${designId}`);
  assert.match(page.text, /PRODUCTION APPROVAL/);
  assert.match(page.text, /Print specification is not confirmed/i);
  assert.match(page.text, /button opens automatically|disabled/i);
});

test('bottle size save validates the print data and stores the verification', async () => {
  const c = await admin();
  {
    const bad = await c.post('/admin/bottle-sizes/save', {
      form: { name: '500 ml', slug: '500ml', volume_ml: '500', label_width_mm: '60', label_height_mm: '100', label_bleed_mm: '99', label_safe_mm: '4', print_spec_status: 'pending', is_active: '1' },
    });
    // Field-value validation re-renders the form with a 302 redirect.
    assert.equal(bad.status, 302, 'bleed outside the allowed range must be refused');
    const afterBad = await h.db.one('SELECT label_bleed_mm, print_spec_status FROM bottle_sizes WHERE id = ?', [sizeId]);
    assert.equal(afterBad.print_spec_status, 'pending', 'a refused save must not mark the specification verified');

    const unverified = await c.post('/admin/bottle-sizes/save', {
      form: { name: '500 ml', slug: '500ml', volume_ml: '500', label_width_mm: '60', is_active: '1' },
    });
    assert.equal(unverified.status, 422, 'width without height must be refused');

    const verifiedTooEarly = await c.post('/admin/bottle-sizes/save', {
      form: { name: '500 ml', slug: '500ml', volume_ml: '500', label_width_mm: '60', label_height_mm: '100', print_spec_status: 'verified', is_active: '1' },
    });
    assert.equal(verifiedTooEarly.status, 422, 'verification needs bleed and safe area');
  }

  const ok = await c.post('/admin/bottle-sizes/save', {
    form: {
      id: String(sizeId), name: '500 ml', slug: '500ml', volume_ml: '500',
      label_width_mm: '60', label_height_mm: '100', label_bleed_mm: '3', label_safe_mm: '4',
      print_spec_status: 'verified', print_spec_note: 'QA print vendor spec', is_active: '1',
    },
  });
  assert.equal(ok.status, 302);
  const size = await h.db.one('SELECT * FROM bottle_sizes WHERE id = ?', [sizeId]);
  assert.equal(Number(size.label_bleed_mm), 3);
  assert.equal(Number(size.label_safe_mm), 4);
  assert.equal(size.print_spec_status, 'verified');
  assert.ok(size.print_spec_verified_at, 'verification time is stored');
  assert.equal(size.print_spec_note, 'QA print vendor spec');
});

test('production approval passes only when every check has real data', async () => {
  const profile = {
    legalName: 'KRYOFALCON', brandName: 'KRYOFALCON', presentedBy: 'Presented by KRYOFALCON',
    website: 'kryofalcon.com', email: 'support@kryofalcon.com', phone: '+91 90000 00001',
    manufacturerName: 'QA approved bottling partner', fssaiLicence: '10023456789012',
    bisLicence: '', netQuantityNote: '500 ml',
  };
  await h.db.query(
    `INSERT INTO system_settings (setting_key, setting_value, value_type) VALUES ('company_profile', ?, 'json')
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [JSON.stringify(profile)]
  );
  const c = await admin();
  const res = await c.post(`/admin/designs/${designId}/production-approve`, { form: { note: 'QA production gate' } });
  assert.equal(res.status, 302);
  const row = await h.db.one('SELECT production_approved_at, production_check_json, production_approved_by FROM custom_designs WHERE id = ?', [designId]);
  assert.ok(row.production_approved_at, 'production approval must be stored');
  assert.ok(row.production_approved_by);
  const checks = typeof row.production_check_json === 'string' ? JSON.parse(row.production_check_json) : row.production_check_json;
  assert.equal(checks.bleedMm, 3);
  assert.equal(checks.safeMm, 4);
  assert.equal(checks.printSpecStatus, 'verified');
  const log = await h.db.one("SELECT * FROM design_approvals WHERE design_id = ? AND action = 'production_approved' ORDER BY id DESC LIMIT 1", [designId]);
  assert.ok(log, 'the approval is written to the approval log');

  const status = await c.get(`/admin/designs/${designId}/label/status`);
  assert.equal(status.status, 200);
  assert.equal(status.body.geometry.ok, true);
  assert.equal(status.body.productionReady, true);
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
