'use strict';
/**
 * Admin click-through smoke audit: every sidebar destination renders for a
 * signed-in admin (no 500, no missing route), and a settings save persists.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const PAGES = [
  '/admin', '/admin/designs', '/admin/products', '/admin/pricing',
  '/admin/enquiries', '/admin/quotations', '/admin/quotations/new',
  '/admin/orders', '/admin/payments', '/admin/delivery', '/admin/production',
  '/admin/inventory', '/admin/quality', '/admin/customers', '/admin/crm',
  '/admin/dealers', '/admin/cms', '/admin/knowledge', '/admin/cms-content',
  '/admin/cms-menus', '/admin/media', '/admin/image-library', '/admin/carousel',
  '/admin/videos', '/admin/theme', '/admin/document-centre', '/admin/compliance',
  '/admin/templates', '/admin/users', '/admin/company-profile', '/admin/settings',
  '/admin/logs', '/admin/backups', '/admin/support', '/admin/bottle-sizes',
  '/admin/variants', '/admin/coupons', '/admin/health',
];

test('every admin sidebar page renders for an authorised admin', async () => {
  const c = h.newClient();
  const login = await h.adminLogin(c);
  assert.equal(login.status, 302);
  const broken = [];
  for (const path of PAGES) {
    const res = await c.get(path);
    if (res.status !== 200) broken.push(`${path} → ${res.status}`);
    else if (/Internal Server Error|Cannot read propert|ReferenceError/.test(res.text)) broken.push(`${path} → error text`);
  }
  assert.deepEqual(broken, [], `broken admin pages:\n${broken.join('\n')}`);
});

test('support settings save persists after a reload', async () => {
  const c = h.newClient();
  await h.adminLogin(c);
  const save = await c.post('/admin/support/settings', {
    form: { display_name: 'KRYOFALCON Support', country_code: '+91', phone: '', hours: 'Mon–Sat', welcome_text: 'Ask us about bottles, labels and delivery.' },
  });
  assert.equal(save.status, 302);
  const page = await c.get('/admin/support');
  assert.match(page.text, /Mon–Sat/);
  assert.match(page.text, /Ask us about bottles, labels and delivery\./);
});

test('an anonymous visitor never reaches an admin page', async () => {
  const c = h.newClient();
  for (const path of ['/admin', '/admin/customers', '/admin/support', '/admin/quotations']) {
    const res = await c.get(path);
    assert.equal(res.status, 302, path);
    assert.match(res.headers.location, /\/admin\/login/);
  }
});
