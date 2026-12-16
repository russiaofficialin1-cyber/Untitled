'use strict';
/**
 * International phone-number validation using libphonenumber-js.
 *
 * Validates a national number against the selected country's numbering plan.
 * Returns an E.164 string on success, or { error } on failure.
 */
const { parsePhoneNumberFromString } = require('libphonenumber-js');

function validatePhone(nationalNumber, countryCode, { required = false } = {}) {
  const raw = (nationalNumber == null ? '' : String(nationalNumber)).trim();
  const code = String(countryCode || '').trim().toUpperCase();
  if (!raw) return required ? { error: 'required' } : { value: null };
  if (!code) return { error: 'select a country' };
  let parsed;
  try {
    parsed = parsePhoneNumberFromString(raw, code);
  } catch (_) {
    parsed = null;
  }
  if (!parsed || !parsed.isValid()) {
    return { error: 'valid phone number for the selected country' };
  }
  return { value: parsed.number }; // E.164
}

function callingCode(countryCode) {
  const c = String(countryCode || '').trim().toUpperCase();
  // libphonenumber metadata not needed; use the countries list dial codes
  return null;
}

module.exports = { validatePhone };
