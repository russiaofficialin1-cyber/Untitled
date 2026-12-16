'use strict';
/**
 * Authentication & authorisation guards.
 */
const db = require('../db');
const { safeLocalPath, refererPath, authLinks } = require('../lib/returnTo');

/* --------------------------- Customer guards --------------------------- */

function requireCustomer(req, res, next) {
  if (req.session && req.session.userId) return next();
  const isApi = req.originalUrl.startsWith('/api/');
  const wantsJson = isApi || req.xhr || (req.accepts('json') && !req.accepts('html'));
  // An API endpoint is not a page the browser can return to after login.
  // For API calls, use the page that sent the request (Referer); otherwise
  // keep the requested page URL.
  const nextPath = isApi
    ? (refererPath(req) || '/dashboard')
    : (safeLocalPath(req.originalUrl) || refererPath(req) || '/');
  if (req.session) req.session.returnTo = nextPath;
  if (wantsJson) {
    const links = authLinks(nextPath);
    return res.status(401).json({
      ok: false,
      requiresAuth: true,
      error: 'Please login or register to continue.',
      loginUrl: links.loginUrl,
      registerUrl: links.registerUrl,
      next: links.next,
    });
  }
  return res.redirect('/login');
}

/** Customer must have a verified (OTP confirmed) active account. */
function requireVerifiedCustomer(req, res, next) {
  requireCustomer(req, res, async () => {
    const u = await db.one('SELECT status FROM users WHERE id = ?', [req.session.userId]);
    if (!u || u.status !== 'active') {
      return res.status(403).render('site/message', {
        title: 'Account not verified',
        message: 'Please verify your email address with the OTP we sent you before continuing.',
      });
    }
    next();
  });
}

/* ----------------------------- Admin guards ----------------------------- */

/** Permission keys are "<resource>.<action>", e.g. "orders.edit". */
function permissionCache() {
  let cache = null;
  let at = 0;
  return async function getPerms(adminId, roleId) {
    if (cache && Date.now() - at < 15000 && cache.adminId === adminId) return cache.set;
    const rows = await db.all(
      `SELECT p.permission_key FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [roleId]
    );
    const set = new Set(rows.map((r) => r.permission_key));
    // NOTE: the super admin role is seeded with the literal '*' permission row.
    // Do NOT add '*' here for every role — that would silently bypass RBAC.
    cache = { adminId, set };
    at = Date.now();
    return set;
  };
}
const getPerms = permissionCache();
function invalidatePermCache() { /* cache expires in 15s */ }

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  if (req.accepts('json') && !req.accepts('html')) {
    return res.status(401).json({ ok: false, error: 'Admin sign-in required.' });
  }
  return res.redirect('/admin/login');
}

/** requirePermission('orders.edit') or requirePermission(['orders.edit','orders.view']) */
function requirePermission(action) {
  const actions = Array.isArray(action) ? action : [action];
  return async (req, res, next) => {
    if (!req.session || !req.session.admin) return requireAdmin(req, res, next);
    const admin = req.session.admin;
    const perms = await getPerms(admin.id, admin.roleId);
    if (perms.has('*') || actions.some((a) => perms.has(a))) return next();
    if (req.accepts('json') && !req.accepts('html')) {
      return res.status(403).json({ ok: false, error: 'You do not have permission for this action.' });
    }
    return res.status(403).render('admin/error', {
      title: 'Access denied',
      message: `Your role does not include the "${actions.join(' or ')}" permission.`,
      admin: req.session.admin,
    });
  };
}

module.exports = { requireCustomer, requireVerifiedCustomer, requireAdmin, requirePermission, invalidatePermCache };
