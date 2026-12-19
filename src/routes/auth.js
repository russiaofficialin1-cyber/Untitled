'use strict';
/**
 * Authentication routes: customer registration (email OTP), login/logout,
 * forgot/reset password, and admin login with optional TOTP two-factor.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const config = require('../config');
const emailLib = require('../lib/email');
const cryptoLib = require('../lib/crypto');
const { validate, str, email: vEmail, ValidationError } = require('../middleware/validate');
const { otpLimiter, loginLimiter, adminLoginLimiter } = require('../middleware/security');
const { audit, adminLog } = require('../lib/utils');
const geo = require('../lib/geo');
const { safeLocalPath } = require('../lib/returnTo');
const { generateUniqueUid, isValidUsername, isUsernameAvailable } = require('../lib/uid');
const logger = require('../logger');

const router = express.Router();

function clientIp(req) { return req.ip || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || null; }

/* ----------------------------- Customer pages ----------------------------- */

function rememberReturn(req, value) {
  const next = safeLocalPath(value);
  if (next) req.session.returnTo = next;
  return next || safeLocalPath(req.session.returnTo);
}

function registrationView(req, res, extra) {
  const locals = res.locals || {};
  const formBody = locals.formBody || req.session.formBody || null;
  const formErrors = locals.formErrors || req.session.formErrors || null;
  const countries = geo.countries;
  const callingCodeList = require('../lib/countries');
  const dialByCode = new Map(callingCodeList.map((c) => [c.code, c.dial]));
  let phoneCallingCode = null;
  try { phoneCallingCode = require('libphonenumber-js').getCountryCallingCode; } catch (_) { phoneCallingCode = null; }
  // Every country in the Country dropdown has a matching entry in the calling
  // code dropdown (same ISO code), so selecting either one can update the
  // other and the two never disagree.
  const callingCodes = countries.map((c) => {
    let dial = dialByCode.get(c.code);
    if (!dial && phoneCallingCode) {
      try { dial = '+' + phoneCallingCode(c.code); } catch (_) { dial = ''; }
    }
    return dial ? { code: c.code, name: c.name, dial } : null;
  }).filter(Boolean);
  const selectedCountry = geo.countryByName(formBody && formBody.country)
    || geo.countryByCode(formBody && formBody.country_iso)
    || geo.countryByCode('IN');
  const dialForCountry = callingCodes.find((c) => c.code === selectedCountry.code);
  const selectedDial = dialForCountry ? dialForCountry.dial : '+91';
  const states = geo.statesForCountryCode(selectedCountry.code);
  const selectedState = formBody && formBody.state ? String(formBody.state) : '';
  const next = safeLocalPath(req.session.returnTo);
  res.render('site/register', {
    title: 'Create Account',
    countries,
    callingCodes,
    selectedCountry,
    selectedDial,
    states,
    selectedState,
    postal: geo.postalRule(selectedCountry.code),
    next,
    formBody,
    formErrors,
    ...extra,
  });
}

router.get('/login', (req, res) => {
  const next = rememberReturn(req, req.query.next);
  if (req.session.userId) return res.redirect(next || '/dashboard');
  res.render('site/login', { title: 'Login', next, authRequired: !!(next || req.query.protected === '1') });
});

router.get('/register', (req, res) => {
  const next = rememberReturn(req, req.query.next);
  if (req.session.userId) return res.redirect(next || '/dashboard');
  registrationView(req, res, { authRequired: !!(next || req.query.protected === '1') });
});

router.get('/verify-email', (req, res) => {
  const email = String(req.query.email || '').toLowerCase();
  // Test mode only (no SMTP provider configured): the code is shown on screen
  // so the registration flow can be completed without a live mail provider.
  const testCode = req.session.testOtp && req.session.testOtp.email === email
    ? req.session.testOtp.code
    : null;
  delete req.session.testOtp;
  res.render('site/verify-email', { title: 'Verify Email', email, testCode });
});

router.get('/forgot-password', (req, res) => {
  res.render('site/forgot-password', { title: 'Forgot Password' });
});

router.get('/reset-password', async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return res.render('site/message', { title: 'Invalid link', message: 'This password reset link is invalid.' });
  const tokenHash = require('crypto').createHash('sha256').update(token).digest('hex');
  const row = await db.one('SELECT id FROM password_resets WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()', [tokenHash]);
  if (!row) return res.render('site/message', { title: 'Link expired', message: 'This password reset link has expired. Please request a new one.' });
  res.render('site/reset-password', { title: 'Reset Password', token });
});

/* ----------------------------- Customer actions ----------------------------- */

async function issueOtp(email, purpose, userId) {
  const code = cryptoLib.randomOtp();
  const hash = await bcrypt.hash(code, 8);
  await db.query(
    `INSERT INTO email_otps (email, user_id, purpose, code_hash, expires_at)
     VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))`,
    [email, userId || null, purpose, hash]
  );
  const url = purpose === 'registration'
    ? `${config.app.url}/verify-email?email=${encodeURIComponent(email)}`
    : `${config.app.url}/forgot-password`;
  const mail = await emailLib.sendMail({
    to: email,
    ...emailLib.brandLayout(
      purpose === 'registration' ? 'Verify your email' : 'Password reset code',
      purpose === 'registration'
        ? `Your KRYOFALCON verification code is <strong>${code}</strong>. It expires in 10 minutes. If you did not register, ignore this email.`
        : `Your password reset code is <strong>${code}</strong>. It expires in 10 minutes. If you did not request this, ignore this email.`,
      purpose === 'registration' ? 'Verify email' : null,
      purpose === 'registration' ? url : null
    ),
  });
  // `simulated` is true when no SMTP provider is configured. Only then may the
  // route expose the code on the verification page, clearly marked as a test.
  return { code, simulated: !!(mail && mail.simulated) };
}

router.post('/register', otpLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      email: vEmail,
      password: (v) => {
        const s = String(v || '');
        if (s.length < 8) return { error: 'minimum 8 characters' };
        if (s.length > 72) return { error: 'maximum 72 characters' };
        if (!/[a-zA-Z]/.test(s) || !/[0-9]/.test(s)) return { error: 'must contain letters and numbers' };
        return { value: s };
      },
      confirm_password: (v) => ({ value: String(v || '') }),
      // Legacy API compatibility: older clients may post full_name directly.
      // The registration page now posts first_name + last_name and the server
      // builds and stores full_name from them.
      full_name: (v) => str(v, { max: 160 }),
      first_name: (v) => str(v, { max: 80 }),
      last_name: (v) => str(v, { max: 80 }),
      phone: (v) => str(v, { max: 30 }),
      phone_country_code: (v) => {
        const s = String(v || '+91').trim();
        if (!/^\+\d{1,4}$/.test(s)) return { error: 'valid country calling code' };
        return { value: s };
      },
      account_type: (v) => ({ value: v === 'business' ? 'business' : 'personal' }),
      company_name: (v) => str(v, { max: 190 }),
      category: (v) => str(v, { max: 80 }),
      username: (v) => str(v, { max: 30 }),
      address_line1: (v) => str(v, { max: 255 }),
      address_line2: (v) => str(v, { max: 255 }),
      city: (v) => str(v, { max: 120 }),
      state: (v) => str(v, { max: 120 }),
      country: (v) => str(v, { max: 120 }),
      country_iso: (v) => str(v, { max: 2 }),
      pincode: (v) => str(v, { max: 20 }),
    });

    if ((data.first_name && !data.last_name) || (!data.first_name && data.last_name)) {
      throw new ValidationError({ [data.first_name ? 'last_name' : 'first_name']: 'enter both first and last name' });
    }
    const fullName = ([data.first_name, data.last_name].filter(Boolean).join(' ') || data.full_name || '').trim();
    if (!fullName) {
      throw new ValidationError({ first_name: 'enter your first and last name' });
    }
    const next = safeLocalPath(req.body.next);
    if (next) req.session.returnTo = next;
    if (data.confirm_password && data.confirm_password !== data.password) {
      throw new ValidationError({ confirm_password: 'passwords do not match' });
    }

    // Country, state and postal code validation. Unknown or missing country is
    // preserved for legacy clients; when supplied it must match the dataset.
    // Phone validation against the selected country's numbering plan.
    let phoneCountryIso = 'IN';
    if (data.phone_country_code) {
      const dial = data.phone_country_code;
      const match = require('../lib/countries').find((c) => c.dial === dial);
      if (match) phoneCountryIso = match.code;
    }
    if (data.country_iso) phoneCountryIso = data.country_iso.toUpperCase();
    else if (data.country) {
      const c = geo.countryByName(data.country);
      if (c) phoneCountryIso = c.code;
    }
    if (data.phone) {
      const phoneCheck = require('../lib/phone').validatePhone(data.phone, phoneCountryIso);
      if (!phoneCheck.value) throw new ValidationError({ phone: phoneCheck.error });
      data.phone = phoneCheck.value; // E.164
    }

    let country = null;
    if (data.country || data.country_iso) {
      country = geo.countryByName(data.country) || geo.countryByCode(data.country_iso);
      if (!country) throw new ValidationError({ country: 'select a valid country from the list' });
    }
    let state = data.state || null;
    let postalCode = data.pincode || null;
    if (country) {
      const countryStates = geo.statesForCountryCode(country.code);
      if (state && countryStates.length) {
        const canonical = geo.canonicalState(country.code, state);
        if (!canonical) {
          throw new ValidationError({ state: `select a valid state or province for ${country.name}` });
        }
        state = canonical;
      }
      if (postalCode) {
        const check = geo.validatePostalCode(country.code, postalCode);
        if (!check.ok) throw new ValidationError({ pincode: check.message });
        postalCode = check.value;
      }
    }
    const postedAccountType = req.body.account_type === 'business' || req.body.account_type === 'personal'
      ? req.body.account_type : null;
    const companyName = postedAccountType === 'personal' ? null : (data.company_name || null);

    let username = null;
    if (data.username) {
      const candidate = data.username.toLowerCase();
      if (!isValidUsername(candidate)) {
        throw new ValidationError({ username: '3–30 letters, numbers, dot, dash or underscore; start and end with a letter or number' });
      }
      if (!(await isUsernameAvailable(candidate))) {
        throw new ValidationError({ username: 'that username is already taken' });
      }
      username = candidate;
    }

    const existing = await db.one('SELECT id, status FROM users WHERE email = ? AND deleted_at IS NULL', [data.email]);
    if (existing) {
      if (existing.status === 'pending') {
        const otp = await issueOtp(data.email, 'registration', existing.id);
        if (otp.simulated) req.session.testOtp = { email: data.email, code: otp.code };
        req.session.notice = { type: 'info', text: 'An account with that email is awaiting verification — we sent a new code.' };
        return res.redirect(`/verify-email?email=${encodeURIComponent(data.email)}`);
      }
      throw new ValidationError({ email: 'an account with this email already exists — please sign in' });
    }

    const hash = await bcrypt.hash(data.password, 12);
    const uid = await generateUniqueUid();
    const [result] = await db.query(
      'INSERT INTO users (email, uid, username, password_hash, status) VALUES (?, ?, ?, ?, ?)',
      [data.email, uid, username, hash, 'pending']
    );
    const userId = result.insertId;
    await db.query(
      `INSERT INTO user_profiles
        (user_id, full_name, first_name, last_name, phone, country_code, company_name, category_id,
         address_line1, address_line2, city, state, country, pincode)
       VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT id FROM customer_categories WHERE slug = ? LIMIT 1), ?, ?, ?, ?, ?, ?)`,
      [userId, fullName, data.first_name || null, data.last_name || null, data.phone || null,
        data.phone_country_code || '+91', companyName, data.category || null,
        data.address_line1 || null, data.address_line2 || null, data.city || null,
        state, country ? country.name : (data.country || null), postalCode]
    );
    if (data.address_line1 && data.city) {
      await db.query(
        `INSERT INTO user_addresses (user_id, label, contact_name, phone, address_line1, address_line2, city, state, country, pincode, is_default)
         VALUES (?, 'Home', ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [userId, fullName, data.phone || null, data.address_line1, data.address_line2 || null,
          data.city, state || '', country ? country.name : (data.country || null), postalCode || '']
      );
    }
    const otp = await issueOtp(data.email, 'registration', userId);
    if (otp.simulated) req.session.testOtp = { email: data.email, code: otp.code };
    await audit({ actorType: 'customer', actorId: userId, actorEmail: data.email, action: 'register', summary: 'Customer registered (pending verification)', ip: clientIp(req) });
    req.session.notice = { type: 'success', text: 'Almost there — enter the verification code we emailed you.' };
    res.redirect(`/verify-email?email=${encodeURIComponent(data.email)}`);
  } catch (err) { next(err); }
});

router.post('/verify-email', otpLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').toLowerCase();
    const code = String(req.body.code || '').trim();
    if (!/^\d{6}$/.test(code)) throw new ValidationError({ code: 'enter the 6-digit code' });

    const otp = await db.one(
      `SELECT * FROM email_otps WHERE email = ? AND purpose = 'registration' AND consumed_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [email]
    );
    if (!otp) throw new ValidationError({ code: 'no pending code — request a new one' });
    const expiresAt = otp.expires_at instanceof Date
      ? otp.expires_at
      : new Date(String(otp.expires_at).replace(' ', 'T') + 'Z');
    if (expiresAt < new Date()) {
      throw new ValidationError({ code: 'this code has expired — request a new one' });
    }
    if (otp.attempts >= 5) throw new ValidationError({ code: 'too many attempts — request a new code' });

    const ok = await bcrypt.compare(code, otp.code_hash);
    if (!ok) {
      await db.query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?', [otp.id]);
      throw new ValidationError({ code: 'incorrect code' });
    }

    await db.query('UPDATE email_otps SET consumed_at = UTC_TIMESTAMP() WHERE id = ?', [otp.id]);
    await db.query("UPDATE users SET status = 'active', email_verified_at = UTC_TIMESTAMP() WHERE email = ?", [email]);
    delete req.session.testOtp;
    const user = await db.one('SELECT id, email FROM users WHERE email = ?', [email]);
    const returnTo = safeLocalPath(req.body.next) || safeLocalPath(req.session.returnTo);

    await new Promise((resolve) => req.session.regenerate(() => resolve()));
    req.session.userId = user.id;
    req.session.user = { id: user.id, email: user.email };
    await audit({ actorType: 'customer', actorId: user.id, actorEmail: email, action: 'email_verified', ip: clientIp(req) });
    req.session.notice = { type: 'success', text: 'Email verified — welcome to KRYOFALCON.' };
    res.redirect(safeLocalPath(returnTo) || '/dashboard');
  } catch (err) {
    // PRG: any validation problem (wrong code, expired, too many attempts) sends
    // the visitor back to the form with a flash message instead of a dead-end page.
    if (err && err.name === 'ValidationError') {
      const text = Object.values(err.fields || {})[0] || 'Verification failed — please try again.';
      req.session.notice = { type: 'error', text };
      return res.redirect(`/verify-email?email=${encodeURIComponent(req.body.email || '')}`);
    }
    next(err);
  }
});

router.post('/resend-otp', otpLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').toLowerCase();
    const user = await db.one('SELECT id, status FROM users WHERE email = ? AND deleted_at IS NULL', [email]);
    if (!user) throw new ValidationError({ email: 'no account with this email' });
    if (user.status === 'active') return res.redirect('/login');
    const otp = await issueOtp(email, 'registration', user.id);
    if (otp.simulated) req.session.testOtp = { email, code: otp.code };
    req.session.notice = { type: 'info', text: 'A new verification code has been emailed.' };
    res.redirect(`/verify-email?email=${encodeURIComponent(email)}`);
  } catch (err) { next(err); }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, { email: vEmail, password: (v) => ({ value: String(v || '') }) });
    const user = await db.one('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [data.email]);
    const ok = user && await bcrypt.compare(data.password, user.password_hash);

    if (!ok || !user) {
      if (user) {
        await db.query('UPDATE users SET failed_logins = failed_logins + 1 WHERE id = ?', [user.id]);
        if (user.failed_logins + 1 >= 10) await db.query("UPDATE users SET status = 'blocked' WHERE id = ?", [user.id]);
      }
      await audit({ actorType: 'system', action: 'login_failed', actorEmail: data.email, ip: clientIp(req) });
      throw new ValidationError({ password: 'invalid email or password' });
    }
    if (user.status === 'pending') {
      req.session.notice = { type: 'info', text: 'Please verify your email first — we can resend the code.' };
      return res.redirect(`/verify-email?email=${encodeURIComponent(data.email)}`);
    }
    if (user.status === 'blocked') {
      throw new ValidationError({ password: 'this account has been locked after repeated failed attempts — contact support' });
    }

    // Capture the return path BEFORE regenerating the session — regenerate
    // replaces the session object, so reading returnTo afterwards lost it.
    const returnTo = safeLocalPath(req.body.next) || safeLocalPath(req.query.next) || safeLocalPath(req.session.returnTo);
    await new Promise((resolve) => req.session.regenerate(() => resolve()));
    req.session.userId = user.id;
    req.session.user = { id: user.id, email: user.email };
    await db.query('UPDATE users SET last_login_at = UTC_TIMESTAMP(), failed_logins = 0 WHERE id = ?', [user.id]);
    await audit({ actorType: 'customer', actorId: user.id, actorEmail: user.email, action: 'login', ip: clientIp(req) });
    res.redirect(safeLocalPath(returnTo) || '/dashboard');
  } catch (err) { next(err); }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('kfy_sid');
    res.redirect('/');
  });
});

router.post('/forgot-password', otpLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').toLowerCase();
    const user = await db.one('SELECT id FROM users WHERE email = ? AND deleted_at IS NULL', [email]);
    // Do not reveal whether the account exists.
    if (user) {
      const token = cryptoLib.randomToken(32);
      const tokenHash = require('crypto').createHash('sha256').update(token).digest('hex');
      await db.query(
        'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))',
        [user.id, tokenHash]
      );
      await emailLib.sendMail({
        to: email,
        ...emailLib.brandLayout(
          'Reset your password',
          `A password reset was requested for your KRYOFALCON account. Your reset code is <strong>${token}</strong> — or use the button below.`,
          'Reset password',
          `${config.app.url}/reset-password?token=${token}`
        ),
      });
    }
    req.session.notice = { type: 'info', text: 'If an account exists for that email, a reset link has been sent.' };
    res.redirect('/login');
  } catch (err) { next(err); }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const token = String(req.body.token || '');
    const password = String(req.body.password || '');
    if (!/^[a-f0-9]{64}$/.test(token)) throw new ValidationError({ token: 'invalid link' });
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      throw new ValidationError({ password: 'minimum 8 characters with letters and numbers' });
    }
    const tokenHash = require('crypto').createHash('sha256').update(token).digest('hex');
    const row = await db.one(
      'SELECT id, user_id FROM password_resets WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()',
      [tokenHash]
    );
    if (!row) throw new ValidationError({ token: 'this link has expired — request a new one' });
    const hash = await bcrypt.hash(password, 12);
    await db.query('UPDATE users SET password_hash = ?, failed_logins = 0 WHERE id = ?', [hash, row.user_id]);
    await db.query('UPDATE password_resets SET consumed_at = UTC_TIMESTAMP() WHERE id = ?', [row.id]);
    await audit({ actorType: 'customer', actorId: row.user_id, action: 'password_reset', ip: clientIp(req) });
    req.session.notice = { type: 'success', text: 'Password updated — you can sign in now.' };
    res.redirect('/login');
  } catch (err) { next(err); }
});

/* ------------------------------ Admin auth ------------------------------ */

router.get('/admin/login', (req, res) => {
  if (req.session.admin) return res.redirect('/admin');
  res.render('admin/login', { title: 'Admin Sign In', twofa: false, email: '' });
});

router.post('/admin/login', adminLoginLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, { email: vEmail, password: (v) => ({ value: String(v || '') }) });
    const admin = await db.one('SELECT * FROM admins WHERE email = ? AND deleted_at IS NULL', [data.email]);
    const ok = admin && await bcrypt.compare(data.password, admin.password_hash);

    if (!ok || !admin || admin.status !== 'active') {
      if (admin && admin.status === 'active') await db.query('UPDATE admins SET failed_logins = failed_logins + 1 WHERE id = ?', [admin.id]);
      await audit({ actorType: 'system', action: 'admin_login_failed', actorEmail: data.email, ip: clientIp(req) });
      throw new ValidationError({ password: 'invalid credentials' });
    }
    if (admin.totp_enabled && admin.totp_secret) {
      // Step 1: credentials OK — require TOTP code.
      await new Promise((resolve) => req.session.regenerate(() => resolve()));
      req.session.pendingAdmin = { id: admin.id, at: Date.now() };
      return res.render('admin/login', { title: 'Two-Factor Verification', twofa: true, email: data.email });
    }
    await new Promise((resolve) => req.session.regenerate(() => resolve()));
    const role = await db.one(
      `SELECT r.id, r.slug, r.name FROM admin_role_assignments a JOIN roles r ON r.id = a.role_id WHERE a.admin_id = ? LIMIT 1`,
      [admin.id]
    );
    req.session.admin = { id: admin.id, email: admin.email, name: admin.full_name, roleId: role ? role.id : null, roleSlug: role ? role.slug : 'none', roleName: role ? role.name : 'No role' };
    await db.query('UPDATE admins SET last_login_at = UTC_TIMESTAMP(), last_login_ip = ?, failed_logins = 0 WHERE id = ?', [clientIp(req), admin.id]);
    await adminLog(req.session.admin, 'admin_login', 'session', admin.id, 'Admin signed in', req);
    res.redirect('/admin');
  } catch (err) { next(err); }
});

router.post('/admin/2fa', adminLoginLimiter, async (req, res, next) => {
  try {
    const pending = req.session.pendingAdmin;
    if (!pending || Date.now() - pending.at > 5 * 60 * 1000) {
      delete req.session.pendingAdmin;
      return res.redirect('/admin/login');
    }
    const admin = await db.one('SELECT * FROM admins WHERE id = ?', [pending.id]);
    const code = String(req.body.code || '').trim();
    if (!admin || !cryptoLib.verifyTotp(admin.totp_secret, code)) {
      throw new ValidationError({ code: 'invalid code — try again' });
    }
    delete req.session.pendingAdmin;
    const role = await db.one(
      `SELECT r.id, r.slug, r.name FROM admin_role_assignments a JOIN roles r ON r.id = a.role_id WHERE a.admin_id = ? LIMIT 1`,
      [admin.id]
    );
    req.session.admin = { id: admin.id, email: admin.email, name: admin.full_name, roleId: role ? role.id : null, roleSlug: role ? role.slug : 'none', roleName: role ? role.name : 'No role' };
    await adminLog(req.session.admin, 'admin_login_2fa', 'session', admin.id, 'Admin signed in with 2FA', req);
    res.redirect('/admin');
  } catch (err) { next(err); }
});

router.post('/admin/logout', (req, res) => {
  const admin = req.session.admin;
  req.session.destroy(() => {
    res.clearCookie('kfy_sid');
    if (admin) adminLog(admin, 'admin_logout', 'session', admin.id, 'Admin signed out', null);
    res.redirect('/admin/login');
  });
});

module.exports = router;
