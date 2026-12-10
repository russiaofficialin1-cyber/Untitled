'use strict';
/**
 * Admin → Company & Label.
 *
 * One verified company profile feeds every printed label: the KRYOFALCON
 * identity, the official contact line and the legal declarations. Nothing is
 * hardcoded in the Studio and nothing is invented here — empty fields stay
 * empty and the label save is blocked until the required ones are filled.
 *
 * Every save writes a revision to company_profile_history, and each saved
 * label records the revision it used.
 */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { adminLog } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

const FIELDS = {
  legalName: 190,
  brandName: 120,
  presentedBy: 120,
  website: 190,
  email: 190,
  phone: 30,
  address: 400,
  manufacturerName: 190,
  manufacturerAddress: 400,
  packerName: 190,
  packerAddress: 400,
  marketerName: 190,
  fssaiLicence: 60,
  bisLicence: 60,
  netQuantityNote: 120,
  labelFooterNote: 300,
};

const SENSITIVE = ['website', 'email', 'phone', 'fssaiLicence', 'bisLicence', 'manufacturerName', 'packerName', 'marketerName'];

async function readProfile() {
  const [profileRow, brandRow] = await Promise.all([
    db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'company_profile'"),
    db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_brand'"),
  ]);
  let profile = {};
  let brand = {};
  if (profileRow && profileRow.setting_value) { try { profile = JSON.parse(profileRow.setting_value); } catch (_) { profile = {}; } }
  if (brandRow && brandRow.setting_value) { try { brand = JSON.parse(brandRow.setting_value); } catch (_) { brand = {}; } }
  return {
    legalName: profile.legalName || '',
    brandName: profile.brandName || brand.name || 'KRYOFALCON',
    presentedBy: profile.presentedBy || 'Presented by KRYOFALCON',
    website: profile.website || brand.website || '',
    email: profile.email || brand.supportEmail || '',
    phone: profile.phone || '',
    address: profile.address || '',
    manufacturerName: profile.manufacturerName || '',
    manufacturerAddress: profile.manufacturerAddress || '',
    packerName: profile.packerName || '',
    packerAddress: profile.packerAddress || '',
    marketerName: profile.marketerName || '',
    fssaiLicence: profile.fssaiLicence || '',
    bisLicence: profile.bisLicence || '',
    netQuantityNote: profile.netQuantityNote || '',
    labelFooterNote: profile.labelFooterNote || '',
  };
}

router.get('/', requirePermission('settings.view'), async (req, res, next) => {
  try {
    const [profile, history] = await Promise.all([
      readProfile(),
      db.all('SELECT h.id, h.action, h.created_at, a.full_name AS admin_name FROM company_profile_history h LEFT JOIN admins a ON a.id = h.actor_id ORDER BY h.id DESC LIMIT 15'),
    ]);
    const warnings = [];
    if (!profile.phone) warnings.push('Official contact number is empty — labels cannot be printed until it is added.');
    if (!profile.email) warnings.push('Official e-mail address is empty.');
    if (!profile.website) warnings.push('Official website is empty.');
    if (!profile.legalName && !profile.manufacturerName) warnings.push('No legal entity or manufacturer is recorded. Enter only what is true for the actual business arrangement.');
    res.render('admin/company-profile', { title: 'Company & Label', profile, history, warnings });
  } catch (err) { next(err); }
});

router.post('/', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const current = await readProfile();
    const next = {};
    for (const [key, max] of Object.entries(FIELDS)) {
      next[key] = String(req.body[key] || '').trim().slice(0, max);
    }
    if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.email)) {
      flash(req, 'The official e-mail address is not valid.', 'error');
      return res.redirect('/admin/company-profile');
    }
    if (next.website && !/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(next.website)) {
      flash(req, 'The official website is not a valid address.', 'error');
      return res.redirect('/admin/company-profile');
    }
    if (next.fssaiLicence && !/^\d{14}$/.test(next.fssaiLicence)) {
      flash(req, 'An FSSAI licence number has 14 digits. Clear the field if you do not have the verified number yet.', 'error');
      return res.redirect('/admin/company-profile');
    }

    const changed = SENSITIVE.filter((k) => String(current[k] || '') !== String(next[k] || ''));
    if (changed.length && req.body.confirm !== 'on') {
      flash(req, `You changed ${changed.join(', ')}. Tick “I have verified these details” before saving label-critical information.`, 'error');
      return res.redirect('/admin/company-profile');
    }

    const [r] = await db.query(
      'INSERT INTO company_profile_history (profile_json, action, actor_id) VALUES (?, ?, ?)',
      [JSON.stringify(next), changed.length ? 'verified' : 'save', req.session.admin.id]
    );
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES ('company_profile', ?, 'json', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
      [JSON.stringify(next), req.session.admin.id]
    );
    await adminLog(req.session.admin, 'company_profile_update', 'system_setting', 'company_profile',
      changed.length ? `verified: ${changed.join(', ')}` : 'saved', req);
    flash(req, changed.length
      ? `Company profile saved and verified as revision ${r.insertId}. Future labels will use these details.`
      : `Company profile saved as revision ${r.insertId}.`);
    res.redirect('/admin/company-profile');
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.readProfile = readProfile;
