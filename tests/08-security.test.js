'use strict';
/** Security: CSRF, SQL injection, XSS output escaping, cookie flags, API guards. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

test('CSRF: state-changing API calls without the double-submit token are rejected', async () => {
  const c = h.newClient();
  const noToken = await c.post('/api/delivery/estimate', {
    body: { pincode: '202001', cartons: 3 },
    json: true,
    noCsrf: true,
  });
  assert.equal(noToken.status, 403);
  assert.match(noToken.body.error, /CSRF/i);

  const withToken = await c.post('/api/delivery/estimate', {
    body: { pincode: '202001', cartons: 3 },
    json: true,
  });
  assert.equal(withToken.status, 200, 'valid token accepted');

  // Admin writes are protected too.
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');
  const adminNoToken = await admin.post('/admin/bottle-sizes/save', {
    form: { name: 'Nope', slug: 'nope', volume_ml: '100' },
    json: true,
    noCsrf: true,
  });
  assert.equal(adminNoToken.status, 403);
});

test('session cookie is HttpOnly; CSRF cookie is readable by design (double-submit)', async () => {
  const c = h.newClient();
  // /dashboard touches the session (returnTo), so express-session saves kfy_sid.
  const res = await c.get('/dashboard');
  const cookies = res.headers['set-cookie'] || [];
  const sid = cookies.find((x) => x.startsWith('kfy_sid='));
  assert.ok(sid, 'session cookie set');
  assert.match(sid, /HttpOnly/i, 'session cookie is HttpOnly');
  const csrf = cookies.find((x) => x.startsWith('kfy_csrf='));
  assert.ok(csrf, 'csrf cookie set');
  assert.doesNotMatch(csrf, /HttpOnly/i, 'csrf cookie must be readable by JS for double-submit');
  assert.match(csrf, /SameSite=Strict/i, 'csrf cookie is SameSite=Strict');
});

test('SQL injection attempts are handled by parameterised queries', async () => {
  const c = h.newClient();

  // Login bypass attempt must fail closed.
  const login = await c.post('/login', {
    form: { email: "' OR '1'='1' --", password: "' OR '1'='1'" },
    json: true,
  });
  assert.equal(login.status, 422, 'injected login rejected');
  const dash = await c.get('/dashboard', { json: true });
  assert.equal(dash.status, 401, 'no session created');

  // Injected search term must not break the products endpoint or return everything unexpectedly.
  const products = await c.get("/api/products?q=%27%20OR%201%3D1%20--%20", { json: true });
  assert.equal(products.status, 200);
  assert.ok(products.body.ok);
  assert.ok(Array.isArray(products.body.items));

  // Injected admin login attempt.
  const admin = await c.post('/admin/login', { form: { email: "admin'--", password: 'x' }, json: true });
  assert.equal(admin.status, 422);
});

test('stored enquiry XSS is neutralised in the admin view', async () => {
  const XSS = '<script>window.__kfy_xss=1</script>';
  const c = h.newClient();
  const res = await c.post('/enquiry', {
    body: {
      type: 'general',
      subject: `QA XSS Probe ${h.UNIQUE}`,
      message: `QA probe message ${XSS} end.`,
      contact_name: 'QA XSS Tester',
      contact_email: `qa-xss-${h.UNIQUE}@example.com`,
      contact_phone: '9800000003',
    },
    json: true,
  });
  assert.equal(res.status, 200);

  const row = await db.one('SELECT id, subject, message FROM enquiries WHERE subject = ?', [`QA XSS Probe ${h.UNIQUE}`]);
  assert.ok(row, 'enquiry stored');

  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');
  const page = await admin.get(`/admin/enquiries/${row.id}`);
  assert.equal(page.status, 200);
  assert.ok(!page.text.includes('<script>window.__kfy_xss=1</script>'), 'raw script tag must not survive into HTML');
  assert.ok(page.text.includes('QA XSS Probe'), 'content still visible (escaped)');
});

test('JSON API guards return proper status codes', async () => {
  const c = h.newClient();
  const adminPage = await c.get('/admin/orders', { json: true });
  assert.equal(adminPage.status, 401, 'admin API without session → 401');
  const customerApi = await c.get('/api/account/me', { json: true });
  assert.equal(customerApi.status, 401, 'account API without session → 401');
  const missing = await c.get('/api/studio/templates/999999999', { json: true });
  assert.equal(missing.status, 404, 'missing template → 404 JSON');
});

test('uploads directory listing and dotfiles are not exposed', async () => {
  const c = h.newClient();
  const root = await c.get('/uploads/');
  assert.ok([403, 404].includes(root.status), `uploads listing blocked (got ${root.status})`);
  const dot = await c.get('/uploads/.env');
  assert.ok([403, 404].includes(dot.status), 'dotfiles denied');
  const env = await c.get('/.env');
  assert.ok([403, 404].includes(env.status), '.env not served from public');
});
