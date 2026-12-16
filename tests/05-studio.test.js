'use strict';
/** Design Studio: templates, QR, design lifecycle, review, approval, locking. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

const EMAIL = `qa-studio-${h.UNIQUE}@example.com`;
const PASSWORD = 'Qa-Passw0rd-2026';
let designId = null;

test('template library: 150+ editable templates across 24 categories', async () => {
  const c = h.newClient();
  const res = await c.get('/api/studio/templates?limit=60', { json: true });
  assert.equal(res.status, 200);
  assert.ok(res.body.meta.total >= 150, `expected >=150 templates, got ${res.body.meta.total}`);
  assert.ok(res.body.items.length >= 24, 'page of templates returned');
  const t = res.body.items[0];
  assert.ok(t.thumbnail_svg, 'each template has an inline thumbnail');
  assert.ok(t.category_slug, 'templates are categorised');

  const detail = await c.get(`/api/studio/templates/${t.id}`, { json: true });
  assert.equal(detail.status, 200);
  const spec = detail.body.template.design_spec;
  assert.ok(spec && spec.canvas && Array.isArray(spec.texts), 'design_spec is editable JSON');

  const filtered = await c.get('/api/studio/templates?category=wedding', { json: true });
  assert.equal(filtered.status, 200);
  assert.ok(filtered.body.meta.total >= 1, 'category filter works');
});

test('QR endpoint returns a PNG data URL; missing text is a 422', async () => {
  const c = h.newClient();
  const ok = await c.get('/api/studio/qr?text=https%3A%2F%2Fkryofalcon.com', { json: true });
  assert.equal(ok.status, 200);
  assert.match(ok.body.dataUrl, /^data:image\/png;base64,/);
  const bad = await c.get('/api/studio/qr', { json: true });
  assert.equal(bad.status, 422);
});

test('design APIs require a signed-in customer', async () => {
  const c = h.newClient();
  const res = await c.post('/api/studio/designs', { body: { title: 'x', bottleSizeId: 1 }, json: true });
  assert.equal(res.status, 401);
});

test('customer creates a design from a template and saves versions', async () => {
  const c = h.newClient();
  await h.verifiedCustomer(c, EMAIL);

  const tpl = await c.get('/api/studio/templates?limit=1', { json: true });
  const templateId = tpl.body.items[0].id;

  const create = await c.post('/api/studio/designs', {
    body: { title: `QA Design ${h.UNIQUE}`, bottleSizeId: 1, templateId },
    json: true,
  });
  assert.equal(create.status, 200);
  assert.ok(create.body.ok && create.body.id);
  designId = create.body.id;

  const list = await c.get('/api/studio/designs', { json: true });
  assert.equal(list.status, 200);
  assert.ok(list.body.items.some((d) => d.id === designId));

  const detail = await c.get(`/api/studio/designs/${designId}`, { json: true });
  assert.equal(detail.status, 200);
  assert.ok(detail.body.design.design_spec);

  // Save a second version with an edited text layer.
  const spec = JSON.parse(JSON.stringify(detail.body.design.design_spec));
  spec.texts[0].text = 'QA EDITED BUSINESS NAME';
  const v2 = await c.post(`/api/studio/designs/${designId}/versions`, {
    body: { spec, note: 'QA edit' },
    json: true,
  });
  assert.equal(v2.status, 200);
  assert.equal(v2.body.versionNo, 2);

  const versions = await c.get(`/api/studio/designs/${designId}/versions`, { json: true });
  assert.equal(versions.status, 200);
  assert.equal(versions.body.versions.length, 2);
});

test('review → ready → customer approval locks the artwork', async () => {
  const customer = h.newClient();
  const login = await customer.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(login.status, 302, 'existing customer signs back in');

  // Customer submits for review.
  const submit = await customer.post(`/api/studio/designs/${designId}/submit`, { body: {}, json: true });
  assert.equal(submit.status, 200);
  assert.equal(submit.body.status, 'submitted');

  // Admin review panel sees it and walks the review flow.
  const admin = h.newClient();
  assert.equal(h.locationOf(await h.adminLogin(admin)), '/admin');
  const list = await admin.get('/admin/designs');
  assert.equal(list.status, 200);
  const page = await admin.get(`/admin/designs/${designId}`);
  assert.equal(page.status, 200);

  const start = await admin.post(`/admin/designs/${designId}/review`, { body: { action: 'start' }, json: true });
  assert.equal(start.status, 200);
  assert.equal(start.body.status, 'in_review');

  // Customer must NOT be able to approve before the team marks it ready.
  const early = await customer.post(`/api/studio/designs/${designId}/approve`, { body: {}, json: true });
  assert.equal(early.status, 409, 'approval blocked until artwork is ready');

  const ready = await admin.post(`/admin/designs/${designId}/review`, { body: { action: 'ready', comments: 'QA: corrections complete' }, json: true });
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, 'ready_for_approval');

  const approve = await customer.post(`/api/studio/designs/${designId}/approve`, { body: {}, json: true });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.status, 'approved');
  assert.ok(approve.body.lockedAt);

  const design = await db.one('SELECT status, locked_at FROM custom_designs WHERE id = ?', [designId]);
  assert.equal(design.status, 'approved');
  assert.ok(design.locked_at, 'approved artwork is locked');

  // Locked designs reject further edits and re-approval.
  const edit = await customer.post(`/api/studio/designs/${designId}/versions`, {
    body: { spec: { canvas: { width: 10, height: 10 } } },
    json: true,
  });
  assert.equal(edit.status, 409, 'locked artwork cannot be edited');

  const approvals = await db.all('SELECT action, actor_type FROM design_approvals WHERE design_id = ?', [designId]);
  const actions = approvals.map((a) => a.action);
  assert.ok(actions.includes('submitted'));
  assert.ok(actions.includes('approved'));
  assert.ok(approvals.some((a) => a.actor_type === 'admin'), 'admin review recorded');
});
