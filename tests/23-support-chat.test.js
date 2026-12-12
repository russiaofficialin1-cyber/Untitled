'use strict';
/**
 * Website-only support chat: guest ticket, messages, admin inbox, admin reply,
 * customer sees the reply, status changes and support phone settings.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test('every public page carries the floating support button', async () => {
  const c = h.newClient();
  for (const path of ['/', '/products', '/contact', '/faq', '/studio']) {
    const res = await c.get(path);
    assert.equal(res.status, 200, path);
    assert.match(res.text, /id="kfy-support"/, `${path} must show the support button`);
    assert.match(res.text, /\/js\/support-chat\.js/);
  }
});

test('public support settings never invent a phone number', async () => {
  const c = h.newClient();
  const res = await c.get('/api/support/settings', { json: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.settings.phone, null, 'no phone is shown until the owner enables a real one');
});

test('a guest must give a contact and then receives a ticket', async () => {
  const c = h.newClient();
  const bad = await c.post('/api/support/start', { json: true, body: { message: 'Do you deliver to Aligarh?' } });
  assert.equal(bad.status, 422);

  const res = await c.post('/api/support/start', {
    json: true,
    body: { message: 'Do you deliver to Aligarh?', name: 'Guest QA', email: `guest${h.UNIQUE}@example.com` },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.match(res.body.ticket, /^KFY-SUP-\d{4}-\d{5}$/);

  const row = await h.db.one('SELECT * FROM support_conversations WHERE id = ?', [res.body.id]);
  assert.equal(row.guest_email, `guest${h.UNIQUE}@example.com`);
  assert.equal(row.status, 'open');

  const thread = await c.get(`/api/support/${res.body.id}`, { json: true });
  assert.equal(thread.status, 200);
  assert.equal(thread.body.messages.length, 1);
  assert.equal(thread.body.messages[0].from, 'you');
});

test('another visitor cannot open the guest conversation', async () => {
  const owner = h.newClient();
  const created = await owner.post('/api/support/start', {
    json: true,
    body: { message: 'Private question about cartons', email: `owner${h.UNIQUE}@example.com` },
  });
  const stranger = h.newClient();
  const res = await stranger.get(`/api/support/${created.body.id}`, { json: true });
  assert.equal(res.status, 404);
});

test('admin sees the message, replies, and the customer sees the reply', async () => {
  const customer = h.newClient();
  const created = await customer.post('/api/support/start', {
    json: true,
    body: { message: 'Please share the 1 litre carton quantity.', email: `chat${h.UNIQUE}@example.com` },
  });
  const id = created.body.id;

  const admin = h.newClient();
  await h.adminLogin(admin);
  const inbox = await admin.get(`/admin/support?id=${id}`);
  assert.equal(inbox.status, 200);
  assert.match(inbox.text, /Please share the 1 litre carton quantity/);
  assert.match(inbox.text, /Support Inbox/);

  const reply = await admin.post(`/admin/support/${id}/reply`, { form: { message: 'The 1 litre carton holds 12 bottles.' } });
  assert.equal(reply.status, 302);

  const thread = await customer.get(`/api/support/${id}`, { json: true });
  assert.equal(thread.status, 200);
  const bodies = thread.body.messages.map((m) => m.body);
  assert.ok(bodies.includes('The 1 litre carton holds 12 bottles.'));
  assert.ok(thread.body.messages.some((m) => m.from === 'support'));

  const closed = await admin.post(`/admin/support/${id}/status`, { form: { status: 'resolved' } });
  assert.equal(closed.status, 302);
  const after = await h.db.one('SELECT status FROM support_conversations WHERE id = ?', [id]);
  assert.equal(after.status, 'resolved');

  const denied = await customer.post(`/api/support/${id}/messages`, { json: true, body: { message: 'One more question' } });
  assert.equal(denied.status, 409, 'a resolved conversation cannot receive new messages');
});

test('admin can publish a real support phone and the widget receives it', async () => {
  const admin = h.newClient();
  await h.adminLogin(admin);
  const save = await admin.post('/admin/support/settings', {
    form: { display_name: 'KRYOFALCON Care', country_code: '+91', phone: '9999999999', hours: 'Mon–Sat 10:00–19:00', welcome_text: 'How can we help?', phone_enabled: 'on' },
  });
  assert.equal(save.status, 302);
  const pub = await h.newClient().get('/api/support/settings', { json: true });
  assert.equal(pub.body.settings.phone, '+91 9999999999');
  assert.equal(pub.body.settings.name, 'KRYOFALCON Care');
  assert.equal(pub.body.settings.phoneLink, '+919999999999');

  // Leave the setting off again so this test does not invent a production number.
  await admin.post('/admin/support/settings', {
    form: { display_name: 'KRYOFALCON Support', country_code: '+91', phone: '', hours: '', welcome_text: 'Ask us about bottle sizes, custom labels, cartons and delivery.' },
  });
});
