'use strict';
/** Customer authentication: registration, Email OTP, login/logout, password reset. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const db = h.db;

const EMAIL = `qa-auth-${h.UNIQUE}@example.com`;
const PASSWORD = 'Qa-Passw0rd-2026';

test('register → OTP → verify → active account with live session', async () => {
  const c = h.newClient();
  const reg = await c.post('/register', {
    form: { email: EMAIL, password: PASSWORD, full_name: 'QA Auth Tester', phone: '9800000001', company_name: 'QA Co', category: '' },
  });
  assert.equal(reg.status, 302);
  assert.match(h.locationOf(reg), /^\/verify-email/);

  const user = await db.one('SELECT id, status FROM users WHERE email = ?', [EMAIL]);
  assert.equal(user.status, 'pending');

  // Wrong code is rejected and does not activate the account.
  const real = await h.latestOtp(EMAIL);
  assert.ok(real && /^\d{6}$/.test(real), 'OTP code delivered to email_logs');
  const wrong = String((parseInt(real, 10) + 1) % 1000000).padStart(6, '0');
  const bad = await c.post('/verify-email', { form: { email: EMAIL, code: wrong } });
  assert.equal(bad.status, 302);
  assert.match(h.locationOf(bad), /^\/verify-email/);
  let row = await db.one('SELECT status FROM users WHERE email = ?', [EMAIL]);
  assert.equal(row.status, 'pending', 'wrong OTP must not activate');

  // Correct code activates and signs the customer in.
  const ok = await c.post('/verify-email', { form: { email: EMAIL, code: real } });
  assert.equal(ok.status, 302);
  assert.equal(h.locationOf(ok), '/dashboard');
  row = await db.one('SELECT status, email_verified_at FROM users WHERE email = ?', [EMAIL]);
  assert.equal(row.status, 'active');
  assert.ok(row.email_verified_at);

  const dash = await c.get('/dashboard');
  assert.equal(dash.status, 200, 'verified session reaches the dashboard');
  assert.match(dash.text, /QA Auth Tester|Dashboard|Logout|Sign out/i);
});

test('wrong password is rejected and no session is created', async () => {
  const c = h.newClient();
  const res = await c.post('/login', { form: { email: EMAIL, password: 'WrongPassw0rd' }, json: true });
  assert.equal(res.status, 422);
  assert.ok(res.body.fields && res.body.fields.password, 'password error returned');
  const dash = await c.get('/dashboard');
  assert.equal(dash.status, 302);
  assert.equal(h.locationOf(dash), '/login');
});

test('login → dashboard → logout → login again', async () => {
  const c = h.newClient();
  const bad = await c.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(bad.status, 302);
  assert.equal(h.locationOf(bad), '/dashboard');
  const dash = await c.get('/dashboard');
  assert.equal(dash.status, 200);

  const out = await c.post('/logout', {});
  assert.equal(out.status, 302);
  assert.equal(h.locationOf(out), '/');
  const after = await c.get('/dashboard');
  assert.equal(after.status, 302, 'session destroyed after logout');

  const back = await c.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(back.status, 302);
  assert.equal(h.locationOf(back), '/dashboard');
});

test('password reset: emailed token changes the password and old one stops working', async () => {
  const c = h.newClient();
  const forgot = await c.post('/forgot-password', { form: { email: EMAIL } });
  assert.equal(forgot.status, 302);
  assert.equal(h.locationOf(forgot), '/login');

  const token = await h.latestResetToken(EMAIL);
  assert.ok(token && token.length === 64, '64-hex reset token delivered by email');

  const page = await c.get(`/reset-password?token=${token}`);
  assert.equal(page.status, 200);

  const NEW = 'New-Qa-Passw0rd-2027';
  const reset = await c.post('/reset-password', { form: { token, password: NEW } });
  assert.equal(reset.status, 302);
  assert.equal(h.locationOf(reset), '/login');

  const consumed = await db.one('SELECT COUNT(*) AS c FROM password_resets WHERE token_hash = SHA2(?, 256) AND consumed_at IS NOT NULL', [token]);
  assert.equal(consumed.c, 1, 'reset token single-use');

  const oldTry = await c.post('/login', { form: { email: EMAIL, password: PASSWORD }, json: true });
  assert.equal(oldTry.status, 422, 'old password no longer works');
  const newTry = await c.post('/login', { form: { email: EMAIL, password: NEW } });
  assert.equal(newTry.status, 302);
  assert.equal(h.locationOf(newTry), '/dashboard');
});

test('duplicate registration of an existing email is rejected', async () => {
  const c = h.newClient();
  const res = await c.post('/register', {
    form: { email: EMAIL, password: PASSWORD, full_name: 'QA Auth Tester', phone: '9800000001' },
    json: true,
  });
  assert.equal(res.status, 422);
  assert.ok(res.body.fields && res.body.fields.email);
});
