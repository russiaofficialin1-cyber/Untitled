'use strict';
/** Admin system: accounts & roles, settings, logs, backups, database health. */
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { execFile } = require('child_process');
const path = require('path');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { upload, sniff: sniffUpload } = require('../../middleware/uploads');
const { validate, str, email: vEmail, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const cryptoLib = require('../../lib/crypto');
const emailLib = require('../../lib/email');
const QRCode = require('qrcode');
const logger = require('../../logger');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ============================ ADMIN ACCOUNTS ============================ */

router.get('/users', requirePermission('users.view'), async (req, res, next) => {
  try {
    const [admins, roles, perms] = await Promise.all([
      db.all(
        `SELECT a.id, a.email, a.full_name, a.status, a.totp_enabled, a.last_login_at, a.must_change_password,
                MAX(r.name) AS role_name, MAX(r.slug) AS role_slug
         FROM admins a
         LEFT JOIN admin_role_assignments ara ON ara.admin_id = a.id
         LEFT JOIN roles r ON r.id = ara.role_id
         WHERE a.deleted_at IS NULL GROUP BY a.id ORDER BY a.id`
      ),
      db.all('SELECT * FROM roles ORDER BY id'),
      db.all('SELECT * FROM permissions ORDER BY module, permission_key'),
    ]);
    const rolePerms = await db.all('SELECT role_id, permission_id FROM role_permissions');
    res.render('admin/users', { title: 'Admin & Roles', admins, roles, perms, rolePerms, selfId: req.session.admin.id, query: req.query });
  } catch (err) { next(err); }
});

router.post('/users/save', requirePermission('users.create'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      email: vEmail,
      full_name: (v) => str(v, { max: 160, required: true }),
      role_id: (v) => ({ value: parseInt(v, 10) || null }),
      password: (v) => {
        if (!v) return { value: null };
        if (String(v).length < 10 || !/[a-zA-Z]/.test(String(v)) || !/[0-9]/.test(String(v))) {
          return { error: 'minimum 10 characters with letters and numbers' };
        }
        return { value: String(v) };
      },
      status: oneOf(['active', 'suspended'], { fallback: 'active' }),
    });
    const hash = data.password ? await bcrypt.hash(data.password, 12) : null;
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE admins SET email=?, full_name=?, status=?, password_hash=COALESCE(?, password_hash) WHERE id=?',
        [data.email, data.full_name, data.status, hash, id]);
      if (data.role_id) {
        await db.query('DELETE FROM admin_role_assignments WHERE admin_id = ?', [id]);
        await db.query('INSERT INTO admin_role_assignments (admin_id, role_id) VALUES (?, ?)', [id, data.role_id]);
      }
      await adminLog(req.session.admin, 'admin_user_update', 'admin', id, data.email, req);
      flash(req, 'Admin account updated.');
    } else {
      if (!data.password) return res.status(422).json({ ok: false, error: 'Initial password is required for a new account.' });
      const [r] = await db.query('INSERT INTO admins (email, password_hash, full_name, status, must_change_password) VALUES (?,?,?,?,1)',
        [data.email, hash, data.full_name, data.status]);
      if (data.role_id) await db.query('INSERT INTO admin_role_assignments (admin_id, role_id) VALUES (?, ?)', [r.insertId, data.role_id]);
      await adminLog(req.session.admin, 'admin_user_create', 'admin', r.insertId, data.email, req);
      flash(req, 'Admin account created.');
    }
    res.redirect('/admin/users');
  } catch (err) { next(err); }
});

router.post('/users/:id/roles', requirePermission('users.edit'), async (req, res, next) => {
  try {
    const roleId = parseInt(req.body.role_id, 10);
    if (!roleId) return res.status(422).json({ ok: false, error: 'Role required.' });
    await db.query('DELETE FROM admin_role_assignments WHERE admin_id = ?', [req.params.id]);
    await db.query('INSERT INTO admin_role_assignments (admin_id, role_id) VALUES (?, ?)', [req.params.id, roleId]);
    await adminLog(req.session.admin, 'admin_role_assign', 'admin', req.params.id, `role ${roleId}`, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/users/:id/status', requirePermission('users.edit'), async (req, res, next) => {
  try {
    const status = ['active', 'suspended'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    if (parseInt(req.params.id, 10) === req.session.admin.id && status === 'suspended') {
      return res.status(409).json({ ok: false, error: 'You cannot suspend your own account.' });
    }
    await db.query('UPDATE admins SET status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'admin_user_status', 'admin', req.params.id, status, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ TOTP 2FA ------------------------------ */

router.post('/users/:id/2fa/setup', requirePermission('users.edit'), async (req, res, next) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (targetId !== req.session.admin.id) return res.status(403).json({ ok: false, error: 'You can only set up 2FA on your own account.' });
    const secret = cryptoLib.generateTotpSecret();
    await db.query('UPDATE admins SET totp_secret = ?, totp_enabled = 0 WHERE id = ?', [secret, targetId]);
    const otpauth = `otpauth://totp/KRYOFALCON:${req.session.admin.email}?secret=${secret}&issuer=KRYOFALCON`;
    const qr = await QRCode.toDataURL(otpauth, { width: 220 });
    res.json({ ok: true, secret, qr });
  } catch (err) { next(err); }
});

router.post('/users/:id/2fa/confirm', requirePermission('users.edit'), async (req, res, next) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (targetId !== req.session.admin.id) return res.status(403).json({ ok: false, error: 'Not allowed.' });
    const admin = await db.one('SELECT totp_secret FROM admins WHERE id = ?', [targetId]);
    if (!admin || !admin.totp_secret) return res.status(409).json({ ok: false, error: 'Start setup first.' });
    if (!cryptoLib.verifyTotp(admin.totp_secret, String(req.body.code || ''))) {
      return res.status(422).json({ ok: false, error: 'Invalid code — check your authenticator app.' });
    }
    await db.query('UPDATE admins SET totp_enabled = 1 WHERE id = ?', [targetId]);
    await adminLog(req.session.admin, 'admin_2fa_enable', 'admin', targetId, null, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/users/:id/2fa/disable', requirePermission('users.edit'), async (req, res, next) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (targetId !== req.session.admin.id) return res.status(403).json({ ok: false, error: 'Not allowed.' });
    await db.query('UPDATE admins SET totp_enabled = 0, totp_secret = NULL WHERE id = ?', [targetId]);
    await adminLog(req.session.admin, 'admin_2fa_disable', 'admin', targetId, null, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ============================== SETTINGS ============================== */

const SETTING_GROUPS = ['site_brand', 'email_config', 'payment_config', 'design_config', 'delivery_config', 'seo_defaults', 'support_config', 'order_policy', 'compliance_info', 'backup_config'];

async function getGroup(key) {
  const row = await db.one('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key]);
  if (!row || !row.setting_value) return {};
  try { return JSON.parse(row.setting_value); } catch (_) { return {}; }
}

router.get('/settings', requirePermission('settings.view'), async (req, res, next) => {
  try {
    const values = {};
    for (const key of SETTING_GROUPS) values[key] = await getGroup(key);
    res.render('admin/settings', { title: 'Settings', values, query: req.query });
  } catch (err) { next(err); }
});

router.post('/settings/intro-video', requirePermission('settings.edit'), (req, res, next) => {
  upload.single('video')(req, res, async (err) => {
    if (err) {
      flash(req, `Video upload failed: ${err.message}`, 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    if (!req.file) {
      flash(req, 'Choose an MP4 or WebM file first.', 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    // Declared MIME type is ignored: the real bytes must be an MP4 or WebM.
    const fs = require('fs');
    const head = Buffer.alloc(16);
    const fd = fs.openSync(req.file.path, 'r');
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const isMp4 = head.toString('ascii', 4, 8) === 'ftyp';
    const isWebm = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    if (!isMp4 && !isWebm) {
      try { fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ }
      flash(req, 'That file is not a valid MP4 or WebM video.', 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    const rel = path.relative(config.root, req.file.path).split(path.sep).join('/');
    const current = await getGroup('site_brand');
    current.introVideoPath = `/${rel}`;
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES ('site_brand', ?, 'json', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
      [JSON.stringify(current), req.session.admin.id]
    );
    await adminLog(req.session.admin, 'intro_video_upload', 'system_setting', 'site_brand', rel, req);
    flash(req, 'Intro video replaced. Open the homepage preview to check it.');
    res.redirect('/admin/settings?group=site_brand');
  });
});

router.post('/settings/intro-poster', requirePermission('settings.edit'), (req, res, next) => {
  upload.single('poster')(req, res, async (err) => {
    if (err) {
      flash(req, `Poster upload failed: ${err.message}`, 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    if (!req.file) {
      flash(req, 'Choose a poster image first.', 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    const fs = require('fs');
    const head = Buffer.alloc(16);
    const fd = fs.openSync(req.file.path, 'r');
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const sig = sniffUpload(head);
    if (!sig || !sig.mime.startsWith('image/')) {
      try { fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ }
      flash(req, 'Poster must be a PNG, JPEG, WEBP or GIF image.', 'error');
      return res.redirect('/admin/settings?group=site_brand');
    }
    const rel = path.relative(config.root, req.file.path).split(path.sep).join('/');
    const current = await getGroup('site_brand');
    current.introPosterPath = `/${rel}`;
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES ('site_brand', ?, 'json', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
      [JSON.stringify(current), req.session.admin.id]
    );
    await adminLog(req.session.admin, 'intro_poster_upload', 'system_setting', 'site_brand', rel, req);
    flash(req, 'Intro poster replaced.');
    res.redirect('/admin/settings?group=site_brand');
  });
});

router.post('/settings/:group', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const group = req.params.group;
    if (!SETTING_GROUPS.includes(group)) return res.status(404).json({ ok: false, error: 'Unknown settings group.' });
    const current = await getGroup(group);
    const b = req.body;

    let merged;
    if (group === 'email_config') {
      merged = {
        provider: ['smtp', 'log'].includes(b.provider) ? b.provider : 'log',
        host: String(b.host || '').slice(0, 190),
        port: parseInt(b.port, 10) || 587,
        secure: b.secure === 'on' || b.secure === 'true',
        user: String(b.user || '').slice(0, 190),
        from: String(b.from || '').slice(0, 190),
        // SMTP password is stored AES-encrypted; only set when provided.
        smtpPassEnc: b.smtpPass ? cryptoLib.encryptText(String(b.smtpPass)) : (current.smtpPassEnc || ''),
      };
      emailLib.invalidateCache();
    } else if (group === 'payment_config') {
      merged = {
        provider: 'manual',
        futureProvider: 'paypal',
        enabled: false, // activation requires explicit owner approval in a later step
        mode: ['sandbox', 'live'].includes(b.mode) ? b.mode : 'sandbox',
        clientId: String(b.clientId || '').slice(0, 255),
        webhookId: String(b.webhookId || '').slice(0, 255),
        clientSecretEnc: b.clientSecret ? cryptoLib.encryptText(String(b.clientSecret)) : (current.clientSecretEnc || ''),
        note: current.note || '',
      };
    } else if (group === 'order_policy') {
      merged = { ...current, advancePercent: 50, cancellationNote: String(b.cancellationNote || '').slice(0, 1000), manualPaymentVerification: true };
    } else if (group === 'design_config') {
      merged = {
        ...current,
        labelWidth250: b.labelWidth250 ? Number(b.labelWidth250) : null,
        labelHeight250: b.labelHeight250 ? Number(b.labelHeight250) : null,
        labelWidth500: b.labelWidth500 ? Number(b.labelWidth500) : null,
        labelHeight500: b.labelHeight500 ? Number(b.labelHeight500) : null,
        labelWidth1000: b.labelWidth1000 ? Number(b.labelWidth1000) : null,
        labelHeight1000: b.labelHeight1000 ? Number(b.labelHeight1000) : null,
        autoApprove: b.autoApprove === 'on',
        note: current.note,
      };
      // Mirror dimensions onto bottle_sizes so the Studio/print export uses them
      const map = [['250ml', merged.labelWidth250, merged.labelHeight250],
        ['500ml', merged.labelWidth500, merged.labelHeight500],
        ['1litre', merged.labelWidth1000, merged.labelHeight1000]];
      for (const [slug, w, h] of map) {
        await db.query('UPDATE bottle_sizes SET label_width_mm = ?, label_height_mm = ? WHERE slug = ?', [w, h, slug]);
      }
    } else {
      // Generic key/value text settings
      merged = {};
      for (const [k, v] of Object.entries(b)) {
        if (k === '_csrf') continue;
        merged[k] = Array.isArray(v) ? v : String(v).slice(0, 5000);
      }
    }
    // Checkboxes are only posted when ticked; store an explicit boolean so the
    // homepage can tell "turned off" apart from "never configured".
    if (group === 'site_brand') {
      merged.introEnabled = b.introEnabled === 'on';
      merged.introWater = b.introWater === 'on';
      merged.introVideoEnabled = b.introVideoEnabled === 'on';
      merged.introSkip = b.introSkip === 'on';
      merged.introPlayback = ['session', 'always', 'browser'].includes(b.introPlayback) ? b.introPlayback : 'session';
      // Uploaded paths arrive from the file upload routes; keep the stored one
      // when the text field is submitted empty.
      merged.introVideoPath = String(b.introVideoPath || current.introVideoPath || '').slice(0, 255);
      merged.introPosterPath = String(b.introPosterPath || current.introPosterPath || '').slice(0, 255);
      const introDuration = Number(b.introDuration);
      merged.introDuration = Number.isFinite(introDuration) && introDuration > 0
        ? Math.min(14, Math.max(4, introDuration)) : 6.6;
      const introSpeed = Number(b.introSpeed);
      merged.introSpeed = [0.75, 1, 1.25, 1.5].includes(introSpeed) ? introSpeed : 1;
      merged.introTheme = ['navy', 'ink', 'gold'].includes(b.introTheme) ? b.introTheme : 'navy';
    }

    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, value_type, updated_by) VALUES (?, ?, 'json', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = UTC_TIMESTAMP()`,
      [group, JSON.stringify(merged), req.session.admin.id]
    );
    await adminLog(req.session.admin, 'settings_update', 'system_setting', group, null, req);
    flash(req, 'Settings saved.');
    res.redirect('/admin/settings?group=' + group);
  } catch (err) { next(err); }
});

router.post('/settings/email/test', requirePermission('settings.edit'), async (req, res, next) => {
  try {
    const result = await emailLib.sendMail({
      to: String(req.body.to || req.session.admin.email),
      ...emailLib.brandLayout('KRYOFALCON email test', 'If you received this, the email provider configuration works. OTP, quotations and order updates will use the same channel.'),
    });
    res.json({ ok: result.delivered, simulated: result.simulated, error: result.error || null,
      message: result.simulated ? 'Provider is in log mode — the message is recorded in Logs > Email (not actually sent). Configure SMTP to send real email.' : 'Test email sent.' });
  } catch (err) { next(err); }
});

/* ================================ LOGS ================================ */

router.get('/logs', requirePermission('logs.view'), async (req, res, next) => {
  try {
    const tab = ['audit', 'activity', 'errors', 'email'].includes(req.query.tab) ? req.query.tab : 'audit';
    const { page, limit } = pagination(req, { defaultLimit: 50 });
    let rows = [];
    let total = 0;
    const tableMap = { audit: 'audit_logs', activity: 'admin_activity_logs', errors: 'error_logs', email: 'email_logs' };
    const table = tableMap[tab];
    total = (await db.one(`SELECT COUNT(*) AS c FROM ${table}`)).c;
    rows = await db.all(`SELECT * FROM ${table} ORDER BY id DESC LIMIT ? OFFSET ?`, [limit, (page - 1) * limit]);
    res.render('admin/logs', { title: 'Logs & Reports', tab, rows, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

/* ============================== BACKUPS ============================== */

router.get('/backups', requirePermission('backups.view'), async (req, res, next) => {
  try {
    const [logs, fs] = await Promise.all([
      db.all('SELECT * FROM backup_logs ORDER BY id DESC LIMIT 30'),
      (async () => {
        const fsp = require('fs').promises;
        try {
          const files = await fsp.readdir(path.join(config.root, config.backup.dir));
          const withStats = [];
          for (const f of files.filter((x) => x.endsWith('.sql.gz') || x.endsWith('.sql')).sort().reverse().slice(0, 30)) {
            const st = await fsp.stat(path.join(config.backup.dir, f));
            withStats.push({ name: f, size: st.size, mtime: st.mtime });
          }
          return withStats;
        } catch (_) { return []; }
      })(),
    ]);
    const backupCfg = await getGroup('backup_config');
    res.render('admin/backups', { title: 'Backups', logs, files: fs, backupCfg, query: req.query });
  } catch (err) { next(err); }
});

router.post('/backups/run', requirePermission('backups.run'), async (req, res, next) => {
  try {
    const script = path.join(config.root, 'scripts', 'backup.js');
    execFile(process.execPath, [script], { cwd: config.root, timeout: 120000 }, async (error, stdout, stderr) => {
      const output = `${stdout || ''}\n${stderr || ''}`;
      logger.info('admin_backup_run', { ok: !error, tail: output.slice(-400) });
      const ok = !error;
      try {
        await db.query('INSERT INTO backup_logs (kind, file_name, status, note, created_by) VALUES (?, ?, ?, ?, ?)',
          ['database', (output.match(/KFY[\w.-]+\.sql\.gz/) || ['manual-run'])[0], ok ? 'success' : 'failed',
            output.slice(-400), req.session.admin.id]);
        await adminLog(req.session.admin, 'backup_run', 'backup', null, ok ? 'success' : 'failed', req);
      } catch (_) { /* ignore */ }
      req.session.notice = ok
        ? { type: 'success', text: `Backup completed: ${(output.match(/[\w.-]+\.sql\.gz/) || ['file'])[0]}` }
        : { type: 'danger', text: `Backup failed: ${output.slice(-200)}` };
      res.redirect('/admin/backups');
    });
  } catch (err) { next(err); }
});

/* ============================ DB HEALTH ============================ */

router.get('/health', requirePermission('logs.view'), async (req, res, next) => {
  try {
    const [tables, migrations, counts, sizeRow, innodb] = await Promise.all([
      db.one('SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = ?', [process.env.DB_NAME || config.db.name]),
      db.all('SELECT name, applied_at FROM schema_migrations ORDER BY name'),
      db.all('SELECT table_name, table_rows FROM information_schema.tables WHERE table_schema = ?', [process.env.DB_NAME || config.db.name]),
      db.one('SELECT COALESCE(SUM(data_length + index_length), 0) AS size FROM information_schema.tables WHERE table_schema = ?', [process.env.DB_NAME || config.db.name]),
      db.one('SELECT @@innodb_buffer_pool_size AS bps, @@max_connections AS mc, @@version AS v, @@version_compile_os AS os'),
      db.query('SELECT 1 AS ok'),
    ]);
    const keyCounts = {};
    for (const t of ['users', 'custom_designs', 'design_templates', 'orders', 'quotations', 'payments', 'enquiries', 'compliance_documents', 'audit_logs', 'error_logs']) {
      keyCounts[t] = (await db.one(`SELECT COUNT(*) AS c FROM ${t}`)).c;
    }
    res.render('admin/health', {
      title: 'Database Health',
      tableCount: tables.c, migrations, counts, dbSize: Number(sizeRow.size), innodb, keyCounts, query: req.query,
    });
  } catch (err) { next(err); }
});

module.exports = router;
