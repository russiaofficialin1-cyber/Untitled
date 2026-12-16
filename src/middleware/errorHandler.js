'use strict';
/** Centralised error handling for KRYOFALCON. */
const db = require('../db');
const logger = require('../logger');

function wantsJson(req) {
  return (req.xhr || (req.accepts('json') && !req.accepts('html')));
}

function notFound(req, res, next) { // eslint-disable-line no-unused-vars
  if (wantsJson(req)) {
    return res.status(404).json({ ok: false, error: 'Not found.' });
  }
  return res.status(404).render('site/message', {
    title: 'Page not found',
    message: 'The page you are looking for does not exist or has been moved.',
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;

  if (err.name === 'ValidationError' || err.type === 'validation') {
    if (wantsJson(req)) {
      return res.status(422).json({ ok: false, error: 'Please correct the highlighted fields.', fields: err.fields || {} });
    }
    req.session.formErrors = err.fields || {};
    req.session.formBody = req.body || {};
    return res.redirect(req.originalUrl);
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, error: 'Request payload is too large.' });
  }

  if (err.message && /File type not allowed|SVG files/i.test(err.message)) {
    return res.status(422).json({ ok: false, error: err.message });
  }

  if (status >= 500) {
    logger.error('unhandled_error', {
      message: err.message,
      stack: (err.stack || '').split('\n').slice(0, 4).join(' | '),
      url: req.originalUrl,
      method: req.method,
    });
    db.query(
      `INSERT INTO error_logs (level, message, stack, url, method, ip_address, user_ref)
       VALUES ('error', ?, ?, ?, ?, ?, ?)`,
      [
        String(err.message).slice(0, 500),
        String(err.stack || '').slice(0, 4000),
        req.originalUrl.slice(0, 255),
        req.method,
        req.ip || null,
        req.session && req.session.userId ? `U${req.session.userId}` : (req.session && req.session.admin ? `A${req.session.admin.id}` : null),
      ]
    ).catch(() => {});
  }

  if (wantsJson(req)) {
    return res.status(status).json({ ok: false, error: status >= 500 ? 'Something went wrong. The team has been notified.' : err.message });
  }
  if (status === 403) {
    return res.status(403).render('site/message', { title: 'Access denied', message: err.message || 'You do not have permission for this action.' });
  }
  return res.status(status).render('site/message', {
    title: status >= 500 ? 'Something went wrong' : 'Request failed',
    message: status >= 500 ? 'We could not complete that request. Please try again shortly.' : (err.message || 'Request failed.'),
  });
}

module.exports = { notFound, errorHandler };
