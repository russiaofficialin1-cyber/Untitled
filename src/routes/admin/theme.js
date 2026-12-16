'use strict';
/**
 * Admin Theme Studio.
 * Colours, typography, radius and shadow live in system_settings and are
 * applied as CSS custom properties. Draft → preview → publish, with history
 * and a one-click restore to the approved brand defaults.
 */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { adminLog } = require('../../lib/utils');
const themeLib = require('../../lib/theme');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

async function readTheme(key) {
  const row = await db.one('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key]);
  if (!row || !row.setting_value) return null;
  try { return JSON.parse(row.setting_value); } catch (_) { return null; }
}

async function writeTheme(key, value, adminId) {
  await db.query(
    `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES (?, ?, 'json', ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
    [key, JSON.stringify(value), adminId]
  );
}

async function record(action, value, adminId, presetLabel) {
  await db.query(
    'INSERT INTO theme_history (theme_key, action, label, theme_json, actor_id) VALUES (?, ?, ?, ?, ?)',
    [action === 'save_draft' ? 'draft' : 'published', action, presetLabel || null, JSON.stringify(value), adminId]
  );
}

router.get('/', requirePermission('settings.view'), async (req, res, next) => {
  try {
    const [publishedRaw, draftRaw, history] = await Promise.all([
      readTheme('site_theme'),
      readTheme('site_theme_draft'),
      db.all('SELECT id, theme_key, action, label, actor_id, created_at FROM theme_history ORDER BY id DESC LIMIT 12'),
    ]);
    const published = themeLib.normalize(publishedRaw || {});
    const draft = themeLib.normalize(draftRaw || published);
    res.render('admin/theme', {
      title: 'Theme Studio',
      published,
      draft,
      presets: themeLib.PRESETS,
      fonts: themeLib.FONTS,
      colorKeys: themeLib.COLOR_KEYS,
      history,
      warnings: themeLib.contrastFailures(draft),
      publishedWarnings: themeLib.contrastFailures(published),
      hasDraft: !!draftRaw,
    });
  } catch (err) { next(err); }
});

/** Apply a preset to the draft (nothing is published until Publish is used). */
router.post('/preset', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const preset = themeLib.PRESETS[req.body.preset];
    if (!preset) {
      flash(req, 'Unknown theme preset.', 'error');
      return res.redirect('/admin/theme');
    }
    const value = themeLib.normalize({ ...preset.tokens, preset: req.body.preset });
    await writeTheme('site_theme_draft', value, req.session.admin.id);
    await record('save_draft', value, req.session.admin.id, preset.label);
    await adminLog(req.session.admin, 'theme_preset', 'system_setting', 'site_theme_draft', preset.label, req);
    flash(req, `"${preset.label}" loaded into the draft. Check the preview, then publish.`);
    res.redirect('/admin/theme');
  } catch (err) { next(err); }
});

router.post('/draft', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const value = themeLib.normalize(req.body);
    await writeTheme('site_theme_draft', value, req.session.admin.id);
    await record('save_draft', value, req.session.admin.id, value.preset);
    await adminLog(req.session.admin, 'theme_draft', 'system_setting', 'site_theme_draft', value.preset, req);
    flash(req, 'Theme draft saved. The live website is unchanged until you publish.');
    res.redirect('/admin/theme');
  } catch (err) { next(err); }
});

router.post('/publish', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const value = themeLib.normalize(req.body);
    const failures = themeLib.contrastFailures(value);
    if (failures.length) {
      await writeTheme('site_theme_draft', value, req.session.admin.id);
      flash(req, `Theme not published — contrast is too low. ${failures.join('; ')}. Adjust the colours and publish again.`, 'error');
      return res.redirect('/admin/theme');
    }
    await writeTheme('site_theme', value, req.session.admin.id);
    await writeTheme('site_theme_draft', value, req.session.admin.id);
    await record('publish', value, req.session.admin.id, value.preset);
    await adminLog(req.session.admin, 'theme_publish', 'system_setting', 'site_theme', value.preset, req);
    flash(req, 'Theme published. The public website is now using it.');
    res.redirect('/admin/theme');
  } catch (err) { next(err); }
});

/** Restore the theme that was live before the current one. */
router.post('/restore', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const previous = await db.one(
      "SELECT theme_json, label FROM theme_history WHERE action = 'publish' ORDER BY id DESC LIMIT 1 OFFSET 1"
    );
    if (!previous) {
      flash(req, 'There is no earlier published theme to restore.', 'error');
      return res.redirect('/admin/theme');
    }
    let parsed = {};
    try { parsed = typeof previous.theme_json === 'string' ? JSON.parse(previous.theme_json) : previous.theme_json; } catch (_) { parsed = {}; }
    const value = themeLib.normalize(parsed);
    await writeTheme('site_theme', value, req.session.admin.id);
    await writeTheme('site_theme_draft', value, req.session.admin.id);
    await record('restore', value, req.session.admin.id, previous.label);
    await adminLog(req.session.admin, 'theme_restore', 'system_setting', 'site_theme', previous.label, req);
    flash(req, 'Previous published theme restored.');
    res.redirect('/admin/theme');
  } catch (err) { next(err); }
});

/** Reset both draft and live theme to the approved brand identity. */
router.post('/reset', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const value = themeLib.normalize({ ...themeLib.DEFAULTS });
    await writeTheme('site_theme', value, req.session.admin.id);
    await writeTheme('site_theme_draft', value, req.session.admin.id);
    await record('reset', value, req.session.admin.id, 'Premium Classic');
    await adminLog(req.session.admin, 'theme_reset', 'system_setting', 'site_theme', 'brand defaults', req);
    flash(req, 'Theme reset to the approved KRYOFALCON brand defaults.');
    res.redirect('/admin/theme');
  } catch (err) { next(err); }
});

module.exports = router;
