'use strict';
/** Admin Panel: sign-in, all module pages, guards, and RBAC permission enforcement. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

const ADMIN_PAGES = [
  '/admin', '/admin/products', '/admin/products/new', '/admin/bottle-sizes', '/admin/variants',
  '/admin/coupons', '/admin/pricing', '/admin/templates', '/admin/templates/new', '/admin/designs',
  '/admin/enquiries', '/admin/quotations', '/admin/quotations/new', '/admin/orders', '/admin/payments',
  '/admin/delivery', '/admin/production', '/admin/inventory', '/admin/quality', '/admin/customers',
  '/admin/crm', '/admin/dealers', '/admin/cms', '/admin/cms-menus', '/admin/media',
  '/admin/cms-content', '/admin/compliance', '/admin/users', '/admin/settings', '/admin/logs',
  '/admin/backups', '/admin/health',
];

test('anonymous access is guarded (redirect for HTML, 401 for API clients)', async () => {
  const c = h.newClient();
  const page = await c.get('/admin');
  assert.equal(page.status, 302);
  assert.equal(h.locationOf(page), '/admin/login');
  const api = await c.get('/admin/settings', { json: true });
  assert.equal(api.status, 401);
  const login = await c.get('/admin/login');
  assert.equal(login.status, 200);
});

test('admin login rejects bad credentials', async () => {
  const c = h.newClient();
  const res = await c.post('/admin/login', { form: { email: h.TEST_ADMIN.email, password: 'not-the-password' }, json: true });
  assert.equal(res.status, 422);
  const api = await c.get('/admin', { json: true });
  assert.equal(api.status, 401, 'no session after failed login');
});

test('admin login succeeds and all 32 module pages render', async () => {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302);
  assert.equal(h.locationOf(login), '/admin');

  const failures = [];
  for (const p of ADMIN_PAGES) {
    const res = await c.get(p);
    if (res.status !== 200) failures.push(`${p} → ${res.status}`);
  }
  assert.deepEqual(failures, [], `admin pages failing:\n${failures.join('\n')}`);

  const dash = await c.get('/admin');
  assert.match(dash.text, /Dashboard/i);
});

test('RBAC: a limited support_agent role cannot reach privileged modules', async () => {
  const c = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(c)), '/admin');

  // Super admin can open settings and create users.
  assert.equal((await c.get('/admin/settings')).status, 200);
  assert.equal((await c.get('/admin/users')).status, 200);

  // Create a limited admin (support_agent: no settings/users/products permissions).
  const limitedEmail = `qa-rbac-${h.UNIQUE}@example.com`;
  const save = await c.post('/admin/users/save', {
    form: { email: limitedEmail, full_name: 'QA Limited Agent', role_id: '5', password: 'Qa-Limited-Passw0rd-2026', status: 'active' },
  });
  assert.equal(save.status, 302);
  const created = await db.one('SELECT id FROM admins WHERE email = ?', [limitedEmail]);
  assert.ok(created, 'limited admin created');
  const assigned = await db.one(
    'SELECT r.slug FROM admin_role_assignments ara JOIN roles r ON r.id = ara.role_id WHERE ara.admin_id = ?',
    [created.id]
  );
  assert.equal(assigned.slug, 'support_agent');

  // Sign in as the limited admin in a fresh session.
  const l = h.newClient();
  const lres = await l.post('/admin/login', { form: { email: limitedEmail, password: 'Qa-Limited-Passw0rd-2026' } });
  assert.equal(lres.status, 302);
  assert.equal(h.locationOf(lres), '/admin');

  assert.equal((await l.get('/admin')).status, 200, 'dashboard allowed (dashboard.view)');
  assert.equal((await l.get('/admin/orders')).status, 200, 'orders allowed (orders.view)');
  assert.equal((await l.get('/admin/enquiries')).status, 200, 'enquiries allowed (enquiries.view)');

  assert.equal((await l.get('/admin/settings')).status, 403, 'settings denied');
  assert.equal((await l.get('/admin/users')).status, 403, 'users denied');
  assert.equal((await l.get('/admin/pricing')).status, 403, 'pricing denied (no products.view)');
  const post = await l.post('/admin/settings/site_brand', { form: { name: 'KRYOFALCON' }, json: true });
  assert.equal(post.status, 403, 'privileged write denied');
  const api = await l.get('/admin/users', { json: true });
  assert.equal(api.status, 403, 'JSON clients get 403 too');

  // Self-service guard: even a super admin cannot suspend their own account.
  const me = await db.one('SELECT id FROM admins WHERE email = ?', [h.TEST_ADMIN.email]);
  const self = await c.post(`/admin/users/${me.id}/status`, { form: { status: 'suspended' }, json: true });
  assert.equal(self.status, 409, 'cannot suspend own account');
});

test('admin logout destroys the session', async () => {
  const c = h.newClient();
  await h.adminLogin(c);
  const out = await c.post('/admin/logout', {});
  assert.equal(out.status, 302);
  assert.equal(h.locationOf(out), '/admin/login');
  const after = await c.get('/admin');
  assert.equal(after.status, 302);
});
