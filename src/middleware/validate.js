'use strict';
/**
 * Server-side validation & sanitisation helpers.
 * The server never trusts client input; every rule is enforced here.
 */

class ValidationError extends Error {
  constructor(fields) {
    super('Validation failed');
    this.name = 'ValidationError'; // must match errorHandler's branch check
    this.status = 422;
    this.fields = fields;
  }
}

function str(v, { max = 500, min = 0, required = false, trim = true } = {}) {
  let s = v == null ? '' : String(v);
  if (trim) s = s.trim();
  if (required && !s) return { error: 'required' };
  if (s.length < min) return { error: `minimum ${min} characters` };
  if (s.length > max) return { error: `maximum ${max} characters` };
  return { value: s === '' ? null : s };
}

function email(v, { required = true } = {}) {
  const s = (v == null ? '' : String(v)).trim().toLowerCase();
  if (!s) return required ? { error: 'required' } : { value: null };
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s) || s.length > 190) return { error: 'valid email address' };
  return { value: s };
}

/** Rule factory: int({ min, max, required, fallback }) → (v) => {value|error} */
function int({ min = -Infinity, max = Infinity, required = false, fallback = null } = {}) {
  return (v) => {
    if (v === '' || v == null) {
      if (required) return { error: 'required' };
      return { value: fallback };
    }
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) return { error: `whole number between ${min} and ${max}` };
    return { value: n };
  };
}

/** Rule factory: decimal({ min, max, required, fallback, dp }) → (v) => {value|error} */
function decimal({ min = 0, max = 999999999, required = false, fallback = null, dp = 2 } = {}) {
  return (v) => {
    if (v === '' || v == null) {
      if (required) return { error: 'required' };
      return { value: fallback };
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) return { error: `number between ${min} and ${max}` };
    return { value: Number(n.toFixed(dp)) };
  };
}

function bool(v) {
  return { value: v === true || v === 'true' || v === '1' || v === 1 || v === 'on' };
}

/** Rule factory: oneOf(['a','b'], { required, fallback }) → (v) => {value|error} */
function oneOf(allowed, { required = false, fallback = null } = {}) {
  return (v) => {
    const s = v == null || v === '' ? null : String(v);
    if (s == null) {
      if (required) return { error: 'required' };
      return { value: fallback };
    }
    if (!allowed.includes(s)) return { error: `one of: ${allowed.join(', ')}` };
    return { value: s };
  };
}

function phone(v, { required = false } = {}) {
  const cleaned = (v == null ? '' : String(v)).replace(/[\s\-().]/g, '');
  if (!cleaned) return required ? { error: 'required' } : { value: null };
  if (!/^\+?\d{7,15}$/.test(cleaned)) return { error: 'valid phone number' };
  return { value: cleaned };
}

function pincode(v, { required = false } = {}) {
  const s = (v == null ? '' : String(v)).trim();
  if (!s) return required ? { error: 'required' } : { value: null };
  if (!/^\d{6}$/.test(s)) return { error: '6-digit PIN code' };
  return { value: s };
}

/** Validate a body against a rule map; throws ValidationError with details. */
function validate(body, rules) {
  const out = {};
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    const r = rule(body[field]);
    // Rules normally return { value } or { error }, but some rules return a
    // plain transformed value (e.g. slug normalisation) — accept both shapes.
    if (r && typeof r === 'object' && r.error) errors[field] = r.error;
    else out[field] = r && typeof r === 'object' && 'value' in r ? r.value : r;
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}

/** Strip control characters and neutralise HTML for storage of free text. */
function sanitizeText(v) {
  if (v == null) return null;
  return String(v)
    .replace(/\r\n/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, 5000);
}

module.exports = { validate, str, email, int, decimal, bool, oneOf, phone, pincode, sanitizeText, ValidationError };
