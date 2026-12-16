'use strict';
/**
 * Shared bootstrap for the KRYOFALCON automated test suite.
 *
 * IMPORTANT: every test file must require this module FIRST.
 * It sets DB_NAME to kryofalcon_test_db BEFORE src/config loads .env,
 * so no test process can ever touch the development database.
 * (dotenv does not overwrite variables that are already set.)
 */
require('dotenv').config();
process.env.DB_NAME = process.env.TEST_DB_NAME || 'kryofalcon_test_db';

const { after } = require('node:test');
const supertest = require('supertest');
const { createApp } = require('../src/app');
const db = require('../src/db');

// The MySQL pool holds open sockets that would otherwise keep the test
// process alive forever after the last assertion.
after(async () => {
  try { await db.getPool().end(); } catch (_) { /* already closed */ }
});

const app = createApp();

/** Test-DB admin credentials (scripts/set-admin-password.js). */
const TEST_ADMIN = { email: 'admin@kryofalcon.com', password: 'Kfy-Test-Admin-2026' };

/** Unique suffix so test data created across runs never collides. */
const UNIQUE = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

/** Minimal cookie jar (Set-Cookie absorption + Cookie request header). */
function newClient() {
  const jar = new Map();

  function absorb(res) {
    const setCookies = res.headers['set-cookie'] || [];
    for (const c of Array.isArray(setCookies) ? setCookies : [setCookies]) {
      const [pair] = String(c).split(';');
      const i = pair.indexOf('=');
      if (i < 0) continue;
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1);
      if (!value) jar.delete(name); // expired / cleared cookie
      else jar.set(name, value);
    }
  }

  function cookieHeader() {
    return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async function request(method, path, opts = {}) {
    // Any request will do to obtain the double-submit CSRF cookie.
    if (method !== 'GET' && !jar.get('kfy_csrf')) {
      const warm = await supertest(app).get('/login');
      absorb(warm);
    }
    let req = supertest(app)[method.toLowerCase()](path);
    const cookies = cookieHeader();
    if (cookies) req = req.set('Cookie', cookies);
    if (opts.json) req = req.set('Accept', 'application/json');
    const token = jar.get('kfy_csrf');
    if (token && method !== 'GET' && !opts.noCsrf) req = req.set('x-csrf-token', token);

    if (opts.attach || opts.fields) {
      for (const [k, v] of Object.entries(opts.fields || {})) req = req.field(k, v);
      for (const a of opts.attach || []) req = req.attach(a.field, a.data, a.filename);
    } else if (opts.form) {
      req = req.type('form').send(opts.form);
    } else if (opts.body !== undefined) {
      req = req.send(opts.body);
    }

    const res = await req;
    absorb(res);
    return res;
  }

  return {
    jar,
    get: (p, opts) => request('GET', p, opts),
    post: (p, opts) => request('POST', p, opts || {}),
    request,
    absorb,
  };
}

/** Admin sign-in (HTML flow: success redirects to /admin). */
async function adminLogin(client, creds = TEST_ADMIN) {
  const res = await client.post('/admin/login', { form: { email: creds.email, password: creds.password } });
  return res;
}

/** Register a fresh customer and return { email, password } (pending verification). */
async function registerCustomer(client, email, password = 'Qa-Passw0rd-2026') {
  const res = await client.post('/register', {
    form: {
      email,
      password,
      full_name: 'QA Automation Tester',
      phone: '9800000000',
      company_name: 'QA Test Labs',
      category: '',
    },
  });
  return { email, password, res };
}

/** Read the newest OTP code emailed to an address (EMAIL_PROVIDER=log stores the body). */
async function latestOtp(email) {
  const rows = await db.all(
    'SELECT subject, body_preview FROM email_logs WHERE recipient = ? ORDER BY id DESC LIMIT 5',
    [email]
  );
  for (const r of rows) {
    const m = String(r.body_preview || '').match(/\b(\d{6})\b/);
    if (m) return m[1];
  }
  return null;
}

/** Read the newest password-reset token emailed to an address. */
async function latestResetToken(email) {
  const rows = await db.all(
    'SELECT subject, body_preview FROM email_logs WHERE recipient = ? ORDER BY id DESC LIMIT 5',
    [email]
  );
  for (const r of rows) {
    const m = String(r.body_preview || '').match(/token=([a-f0-9]{64})/);
    if (m) return m[1];
  }
  return null;
}

/** Register → OTP → verify → active customer session. Returns { email, password }. */
async function verifiedCustomer(client, email) {
  const { password } = await registerCustomer(client, email);
  const code = await latestOtp(email);
  if (!code) throw new Error(`No OTP email found for ${email}`);
  await client.post('/verify-email', { form: { email, code } });
  return { email, password };
}

/** 302 Location header → pathname. */
function locationOf(res) {
  const loc = res.headers.location || '';
  try { return new URL(loc, 'http://localhost').pathname + (new URL(loc, 'http://localhost').search); }
  catch (_) { return loc; }
}

/** Extract the first integer capture from a Location header. */
function idFromLocation(res, re) {
  const m = (res.headers.location || '').match(re);
  return m ? parseInt(m[1], 10) : null;
}

module.exports = {
  app,
  db,
  TEST_ADMIN,
  UNIQUE,
  PNG_1x1,
  newClient,
  adminLogin,
  registerCustomer,
  verifiedCustomer,
  latestOtp,
  latestResetToken,
  locationOf,
  idFromLocation,
};
