'use strict';
/**
 * Country, state/province and postal-code rules.
 *
 * Country and state data comes from the maintained `country-state-city`
 * package (ISO country codes and first-level administrative divisions).
 * City is always entered by the customer. Postal code rules are country
 * specific; India's 6-digit rule is never applied to another country.
 */
const { Country, State } = require('country-state-city');

const countries = Country.getAllCountries()
  .map((c) => ({ code: String(c.isoCode || '').toUpperCase(), name: String(c.name || '').trim() }))
  .filter((c) => c.code && c.name)
  .sort((a, b) => a.name.localeCompare(b.name));

const byCode = new Map(countries.map((c) => [c.code, c]));
const byName = new Map(countries.map((c) => [c.name.toLowerCase(), c]));

function countryByCode(code) {
  return byCode.get(String(code || '').trim().toUpperCase()) || null;
}

function countryByName(name) {
  return byName.get(String(name || '').trim().toLowerCase()) || null;
}

function statesForCountryCode(code) {
  const country = countryByCode(code);
  if (!country) return [];
  const seen = new Set();
  return State.getStatesOfCountry(country.code)
    .map((s) => String(s.name || '').trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
}

function canonicalState(countryCode, value) {
  const wanted = String(value || '').trim().toLowerCase();
  if (!wanted) return '';
  const match = statesForCountryCode(countryCode).find((s) => s.toLowerCase() === wanted);
  return match || null;
}

// Common country-specific postal code rules. The default accepts the general
// alphanumeric postal formats used by countries without a fixed pattern here.
const POSTAL_RULES = {
  IN: { label: 'PIN Code', pattern: '[1-9][0-9]{5}', maxLength: 6, inputMode: 'numeric', example: '202001', message: 'Enter a valid 6-digit Indian PIN Code.' },
  US: { label: 'Postal Code', pattern: '[0-9]{5}(-[0-9]{4})?', maxLength: 10, inputMode: 'numeric', example: '10001', message: 'Enter a valid US ZIP code.' },
  CA: { label: 'Postal Code', pattern: '[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9]', maxLength: 7, inputMode: 'text', example: 'K1A 0B1', message: 'Enter a valid Canadian postal code.' },
  GB: { label: 'Postal Code', pattern: '[A-Za-z]{1,2}[0-9][A-Za-z0-9]? ?[0-9][A-Za-z]{2}', maxLength: 8, inputMode: 'text', example: 'SW1A 1AA', message: 'Enter a valid UK postcode.' },
  AU: { label: 'Postal Code', pattern: '[0-9]{4}', maxLength: 4, inputMode: 'numeric', example: '2000', message: 'Enter a valid 4-digit Australian postcode.' },
  NZ: { label: 'Postal Code', pattern: '[0-9]{4}', maxLength: 4, inputMode: 'numeric', example: '6011', message: 'Enter a valid 4-digit New Zealand postcode.' },
  DE: { label: 'Postal Code', pattern: '[0-9]{5}', maxLength: 5, inputMode: 'numeric', example: '10115', message: 'Enter a valid 5-digit German postal code.' },
  FR: { label: 'Postal Code', pattern: '[0-9]{5}', maxLength: 5, inputMode: 'numeric', example: '75001', message: 'Enter a valid 5-digit French postal code.' },
  IT: { label: 'Postal Code', pattern: '[0-9]{5}', maxLength: 5, inputMode: 'numeric', example: '00100', message: 'Enter a valid 5-digit Italian postal code.' },
  ES: { label: 'Postal Code', pattern: '[0-9]{5}', maxLength: 5, inputMode: 'numeric', example: '28001', message: 'Enter a valid 5-digit Spanish postal code.' },
  JP: { label: 'Postal Code', pattern: '[0-9]{3}-?[0-9]{4}', maxLength: 8, inputMode: 'numeric', example: '100-0001', message: 'Enter a valid Japanese postal code.' },
  BR: { label: 'Postal Code', pattern: '[0-9]{5}-?[0-9]{3}', maxLength: 9, inputMode: 'numeric', example: '01000-000', message: 'Enter a valid Brazilian CEP.' },
  NL: { label: 'Postal Code', pattern: '[0-9]{4} ?[A-Za-z]{2}', maxLength: 7, inputMode: 'text', example: '1012 JS', message: 'Enter a valid Dutch postal code.' },
  SG: { label: 'Postal Code', pattern: '[0-9]{6}', maxLength: 6, inputMode: 'numeric', example: '018989', message: 'Enter a valid 6-digit Singapore postal code.' },
  AE: { label: 'Postal Code', pattern: '[A-Za-z0-9 -]{0,12}', maxLength: 12, inputMode: 'text', example: 'P.O. Box 12345', message: 'Enter a valid postal code or P.O. Box.' },
};

function postalRule(countryCode) {
  const code = String(countryCode || '').trim().toUpperCase();
  if (POSTAL_RULES[code]) return { ...POSTAL_RULES[code], countryCode: code };
  return {
    label: 'Postal Code',
    pattern: '[A-Za-z0-9][A-Za-z0-9 -]{1,11}',
    maxLength: 12,
    inputMode: 'text',
    example: '',
    message: 'Enter a valid postal code for the selected country.',
    countryCode: code,
  };
}

function validatePostalCode(countryCode, value) {
  const raw = String(value || '').trim();
  if (!raw) return { ok: true, value: '' };
  const rule = postalRule(countryCode);
  let re;
  try { re = new RegExp(`^(?:${rule.pattern})$`); } catch (_) { re = /^.{1,20}$/; }
  if (!re.test(raw)) return { ok: false, message: rule.message };
  return { ok: true, value: raw };
}

module.exports = {
  countries,
  countryByCode,
  countryByName,
  statesForCountryCode,
  canonicalState,
  postalRule,
  validatePostalCode,
};
