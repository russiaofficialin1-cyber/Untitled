'use strict';
/** Abuse controls: login, OTP and enquiry rate limits must trigger HTTP 429. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test('login limiter blocks the 11th attempt within 15 minutes', async () => {
  const c = h.newClient();
  let last = null;
  for (let i = 0; i < 11; i++) {
    last = await c.post('/admin/login', { form: { email: h.TEST_ADMIN.email, password: `nope-${i}` }, json: true });
  }
  assert.equal(last.status, 429, `11th attempt must be rate limited (got ${last.status})`);
  assert.match(last.body.error, /too many login attempts/i);
});

test('OTP limiter blocks the 6th verification request within an hour', async () => {
  const c = h.newClient();
  let last = null;
  for (let i = 0; i < 6; i++) {
    last = await c.post('/register', {
      form: { email: `qa-rate-${h.UNIQUE}-${i}@example.com`, password: 'Qa-Passw0rd-2026', full_name: 'QA Rate Tester', phone: '9800000004' },
      json: true,
    });
  }
  assert.equal(last.status, 429, `6th OTP request must be limited (got ${last.status})`);
  assert.match(last.body.error, /verification codes/i);
});

test('enquiry limiter blocks the 21st submission within 15 minutes', async () => {
  const c = h.newClient();
  let last = null;
  for (let i = 0; i < 21; i++) {
    last = await c.post('/enquiry', {
      body: {
        type: 'general',
        subject: `QA flood ${i} ${h.UNIQUE}`,
        message: 'Automated rate-limit probe message.',
        contact_name: 'QA Rate Bot',
        contact_email: `qa-flood-${h.UNIQUE}@example.com`,
      },
      json: true,
    });
  }
  assert.equal(last.status, 429, `21st enquiry must be limited (got ${last.status})`);
  assert.match(last.body.error, /too many submissions/i);
});
