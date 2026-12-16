'use strict';
/**
 * Safe local return paths for login / registration. Only same-site absolute
 * paths are accepted; full URLs, protocol-relative URLs and control characters
 * are rejected to prevent open redirects.
 */
function safeLocalPath(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v || v.length > 2000) return null;
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(v)) return null;
  return v;
}

function refererPath(req) {
  const ref = req.get && req.get('referer');
  if (!ref) return null;
  try {
    const url = new URL(ref);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return safeLocalPath(url.pathname + url.search);
  } catch (_) {
    return null;
  }
}

function authLinks(next) {
  const safe = safeLocalPath(next) || '/dashboard';
  const q = `?next=${encodeURIComponent(safe)}`;
  return { next: safe, loginUrl: `/login${q}`, registerUrl: `/register${q}` };
}

module.exports = { safeLocalPath, refererPath, authLinks };
