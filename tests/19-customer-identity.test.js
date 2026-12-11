'use strict';
/** Customer identity: permanent UID, username, profile photo, registration fields, admin user search. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

const EMAIL = `qa-identity-${h.UNIQUE}@example.com`;
const PASSWORD = 'Qa-Identity-2026';

test('registration captures names, calling code, address and a permanent UID', async () => {
  const c = h.newClient();
  const res = await c.post('/register', {
    form: {
      first_name: 'Asha',
      last_name: 'Verma',
      email: EMAIL,
      password: PASSWORD,
      confirm_password: PASSWORD,
      phone_country_code: '+91',
      phone: '9812345670',
      username: `asha_${h.UNIQUE}`.slice(0, 30).toLowerCase(),
      address_line1: '12 Gold Lane',
      address_line2: 'Suite 4',
      city: 'Noida',
      state: 'Uttar Pradesh',
      country: 'India',
      pincode: '201301',
    },
  });
  assert.equal(res.status, 302);
  assert.match(h.locationOf(res), /^\/verify-email/);

  const user = await db.one('SELECT id, uid, username, status FROM users WHERE email = ?', [EMAIL]);
  assert.ok(user, 'user row created');
  assert.match(user.uid, /^U\d{5}M$/, 'UID format is U + five digits + M');
  assert.equal(user.status, 'pending');
  assert.ok(user.username, 'username stored');

  const profile = await db.one('SELECT * FROM user_profiles WHERE user_id = ?', [user.id]);
  assert.equal(profile.full_name, 'Asha Verma');
  assert.equal(profile.first_name, 'Asha');
  assert.equal(profile.country_code, '+91');
  assert.equal(profile.city, 'Noida');
  assert.equal(profile.pincode, '201301');

  const address = await db.one('SELECT * FROM user_addresses WHERE user_id = ?', [user.id]);
  assert.ok(address, 'default address saved');
  assert.equal(address.address_line1, '12 Gold Lane');
  assert.equal(address.is_default, 1);
});

test('UIDs are unique and never repeat the same value', async () => {
  const rows = await db.all('SELECT uid FROM users WHERE uid IS NOT NULL');
  const seen = new Set();
  for (const r of rows) {
    assert.match(r.uid, /^U\d{5}M$/);
    assert.ok(!seen.has(r.uid), `duplicate UID ${r.uid}`);
    seen.add(r.uid);
  }
  assert.ok(seen.size >= 2);
});

test('duplicate username and mismatched password are rejected', async () => {
  const c = h.newClient();
  const exists = await db.one('SELECT username FROM users WHERE email = ?', [EMAIL]);
  const mismatch = await c.post('/register', {
    form: { email: `qa-mismatch-${h.UNIQUE}@example.com`, password: PASSWORD, confirm_password: 'Different-2026', full_name: 'Mismatch User' },
    json: true,
  });
  assert.equal(mismatch.status, 422);
  assert.ok(mismatch.body.fields.confirm_password);

  const duplicate = await c.post('/register', {
    form: {
      email: `qa-dup-${h.UNIQUE}@example.com`, password: PASSWORD, confirm_password: PASSWORD,
      full_name: 'Duplicate Name', username: exists.username,
    },
    json: true,
  });
  assert.equal(duplicate.status, 422);
  assert.ok(duplicate.body.fields.username);
});

test('verified customer can check username availability, edit profile and upload a photo', async () => {
  const c = h.newClient();
  const code = await h.latestOtp(EMAIL);
  assert.ok(code, 'OTP present in email log');
  const verify = await c.post('/verify-email', { form: { email: EMAIL, code } });
  assert.equal(verify.status, 302);
  assert.equal(h.locationOf(verify), '/dashboard');

  const me = await c.get('/api/account/me');
  assert.equal(me.status, 200);
  assert.match(me.body.user.uid, /^U\d{5}M$/);

  const available = await c.get(`/api/account/username-available?u=new_${h.UNIQUE}`);
  assert.equal(available.status, 200);
  assert.equal(available.body.available, true);

  const taken = await c.get(`/api/account/username-available?u=${me.body.user.username}`);
  assert.equal(taken.body.available, true, 'own username is available to keep');

  const updated = await c.request('PUT', '/api/account/me', {
    body: {
      full_name: 'Asha V Verma',
      first_name: 'Asha',
      last_name: 'Verma',
      username: `asha2_${h.UNIQUE}`.slice(0, 30).toLowerCase(),
      phone: '9812345671',
      country_code: '+91',
      city: 'Greater Noida',
      state: 'Uttar Pradesh',
      country: 'India',
      pincode: '201310',
      address_line1: '12 Gold Lane',
    },
    json: true,
  });
  assert.equal(updated.status, 200);
  const after = await db.one('SELECT u.username, p.full_name, p.city FROM users u JOIN user_profiles p ON p.user_id = u.id WHERE u.email = ?', [EMAIL]);
  assert.match(after.username, /^asha2_/);
  assert.equal(after.full_name, 'Asha V Verma');
  assert.equal(after.city, 'Greater Noida');

  const upload = await c.request('POST', '/api/account/me/avatar', {
    fields: {},
    attach: [{ field: 'avatar', data: h.PNG_1x1, filename: 'avatar.png' }],
  });
  assert.equal(upload.status, 200);
  assert.match(upload.body.path, /^uploads\//);
  const withPhoto = await c.get('/api/account/me');
  assert.equal(withPhoto.body.profile.avatar_path, upload.body.path);

  const dashboard = await c.get('/dashboard');
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.text, /data-copy/, 'UID copy control rendered');
  assert.match(dashboard.text, new RegExp(me.body.user.uid));

  const removed = await c.request('DELETE', '/api/account/me/avatar', { json: true });
  assert.equal(removed.status, 200);
  const noPhoto = await db.one('SELECT avatar_path FROM user_profiles p JOIN users u ON u.id = p.user_id WHERE u.email = ?', [EMAIL]);
  assert.equal(noPhoto.avatar_path, null);
});

test('admin can find a customer by UID and export the directory', async () => {
  const admin = h.newClient();
  const login = await h.adminLogin(admin);
  assert.equal(login.status, 302);

  const user = await db.one('SELECT id, uid FROM users WHERE email = ?', [EMAIL]);
  const list = await admin.get(`/admin/customers?q=${encodeURIComponent(user.uid)}`);
  assert.equal(list.status, 200);
  assert.match(list.text, new RegExp(user.uid));

  const detail = await admin.get(`/admin/customers/${user.id}`);
  assert.equal(detail.status, 200);
  assert.match(detail.text, new RegExp(user.uid));
  assert.match(detail.text, /Asha V Verma/);

  const csv = await admin.get('/admin/customers/export.csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, new RegExp(user.uid));
});
