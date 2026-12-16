'use strict';
/**
 * Security middleware for KRYOFALCON:
 *  - CSRF double-submit cookie protection for all session-authenticated writes.
 *  - Focused rate limiters for OTP, login and enquiry endpoints.
 *  - Strict referrer/policy headers are handled by helmet in app.js.
 */
const rateLimit = require('express-rate-limit');
const { randomToken, timingSafeEqual } = require('../lib/crypto');
const config = require('../config');

const CSRF_COOKIE = 'kfy_csrf';
const CSRF_HEADER = 'x-csrf-token';

/** Issue an unreadable-to-server-only CSRF cookie and expose a render helper. */
function csrfIssue(req, res, next) {
  let token = req.cookies && req.cookies[CSRF_COOKIE];
  if (!token || token.length < 20) {
    token = randomToken(24);
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: false, // must be readable by the frontend to echo into headers
      sameSite: 'strict',
      secure: config.isProd,
      maxAge: 1000 * 60 * 60 * 8,
      path: '/',
    });
  }
  res.locals.csrfToken = token;
  req.csrfToken = token;
  next();
}

/** Reject state-changing requests without a valid CSRF token. */
function csrfProtect(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // API endpoints send the header; classic HTML form posts carry a hidden _csrf field.
  // Multipart forms cannot be parsed before this check, so they carry the token as a query param.
  const cookieToken = req.cookies && req.cookies[CSRF_COOKIE];
  const presented = req.get(CSRF_HEADER) || (req.body && req.body._csrf) || (req.query && req.query._csrf);
  if (!cookieToken || !presented || !timingSafeEqual(cookieToken, presented)) {
    if (req.accepts('json') && !req.accepts('html')) {
      return res.status(403).json({ ok: false, error: 'Invalid or missing CSRF token. Reload the page and try again.' });
    }
    return res.status(403).render('site/message', { title: 'Session expired', message: 'Your session security token expired — please reload the page and try again.' });
  }
  return next();
}

const otpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.limits.otpPerHour,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many verification codes requested. Please try again later.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.limits.loginPer15Min,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

// Separate counter for admin sign-in: admin attempts must not consume the
// customer login budget (and vice versa) — brute force on one surface should
// never lock out the other.
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.limits.loginPer15Min,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many submissions. Please try again later.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Rate limit exceeded.' },
});

module.exports = { csrfIssue, csrfProtect, otpLimiter, loginLimiter, adminLoginLimiter, enquiryLimiter, apiLimiter, CSRF_COOKIE };
