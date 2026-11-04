'use strict';
/**
 * Email service for KRYOFALCON.
 * - Provider configurable via Admin Panel (system_settings) or environment.
 * - Development fallback: EMAIL_PROVIDER=log records the mail in email_logs
 *   (and logs/app.log) without sending, so the whole flow is testable offline.
 * - Email failure NEVER throws into the caller's transaction: send happens
 *   after commit and errors are swallowed + logged.
 */
const nodemailer = require('nodemailer');
const config = require('../config');
const db = require('../db');
const logger = require('../logger');
const { decryptText } = require('./crypto');

let cachedSettings = null;
let cachedAt = 0;

/** Merge environment defaults with Admin Panel email settings. */
async function getSettings() {
  const now = Date.now();
  if (cachedSettings && now - cachedAt < 30000) return cachedSettings;
  let row = null;
  try {
    row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'email_config'");
  } catch (_) { /* before migrations */ }
  let s = {};
  if (row && row.setting_value) {
    try { s = JSON.parse(row.setting_value); } catch (_) { s = {}; }
    if (s.smtpPassEnc) s.smtpPass = decryptText(s.smtpPassEnc) || s.smtpPass;
  }
  const merged = {
    provider: s.provider || config.email.provider,
    host: s.host || config.email.smtp.host,
    port: s.port || config.email.smtp.port,
    secure: s.secure != null ? !!s.secure : config.email.smtp.secure,
    user: s.user || config.email.smtp.user,
    pass: s.pass || config.email.smtp.pass,
    from: s.from || config.email.from,
  };
  cachedSettings = merged;
  cachedAt = now;
  return merged;
}

function invalidateCache() { cachedSettings = null; cachedAt = 0; }

function transporterFor(s) {
  if (s.provider === 'smtp' && s.host) {
    return nodemailer.createTransport({
      host: s.host,
      port: Number(s.port) || 587,
      secure: !!s.secure,
      auth: s.user ? { user: s.user, pass: s.pass } : undefined,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
    });
  }
  // Development / unconfigured: capture mail in memory.
  return nodemailer.createTransport({ jsonTransport: true });
}

async function logMail({ to, subject, body, status, provider, error }) {
  try {
    await db.query(
      `INSERT INTO email_logs (recipient, subject, body_preview, status, provider, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [to, String(subject).slice(0, 300), String(body || '').slice(0, 2000), status, provider, error ? String(error).slice(0, 500) : null]
    );
  } catch (err) {
    logger.error('email_log_failed', { err: err.message });
  }
}

/**
 * Send an email. Never throws.
 * @returns {{delivered:boolean, simulated:boolean, error?:string}}
 */
async function sendMail({ to, subject, text, html }) {
  const settings = await getSettings();
  const simulated = !(settings.provider === 'smtp' && settings.host);
  try {
    const info = await transporterFor(settings).sendMail({
      from: settings.from,
      to, subject, text, html,
    });
    const preview = simulated && info.message ? safeJsonParse(info.message) : null;
    await logMail({
      to, subject, body: text || html,
      status: simulated ? 'simulated' : 'sent',
      provider: simulated ? 'log' : 'smtp',
    });
    if (simulated && preview && preview.emailed) logger.info('email_simulated', { to, subject });
    return { delivered: true, simulated };
  } catch (err) {
    logger.error('email_failed', { to, subject, err: err.message });
    await logMail({ to, subject, body: text, status: 'failed', provider: settings.provider, error: err.message });
    return { delivered: false, simulated, error: err.message };
  }
}

function safeJsonParse(str) { try { return JSON.parse(str); } catch (_) { return null; } }

/* ---------------------------- Templates ---------------------------- */

function brandLayout(title, message, actionLabel, actionUrl, footerNote) {
  const gold = '#c9a227';
  const navy = '#0a1b33';
  return {
    subject: `${config.app.name} — ${title}`,
    text: `${message}\n\n${actionLabel ? actionLabel + ': ' + actionUrl + '\n\n' : ''}${config.app.name}\n${footerNote || 'Pure by Nature. Safe for You.'}`,
    html: `<!doctype html><html><body style="margin:0;background:#071426;font-family:Georgia,serif;">
      <div style="max-width:560px;margin:0 auto;background:#0a1b33;border:1px solid ${gold};">
        <div style="background:${navy};padding:22px 28px;border-bottom:2px solid ${gold};">
          <span style="font-size:22px;letter-spacing:3px;color:${gold};font-weight:bold;">${config.app.name}</span>
          <span style="display:block;color:#8fd3e8;font-size:11px;letter-spacing:2px;margin-top:4px;">PACKAGED DRINKING WATER</span>
        </div>
        <div style="padding:28px;color:#e8eef6;font-size:15px;line-height:1.6;">
          <h2 style="color:${gold};margin-top:0;font-weight:normal;">${title}</h2>
          <p>${message}</p>
          ${actionLabel && actionUrl ? `<p style="margin:26px 0;"><a href="${actionUrl}" style="background:${gold};color:${navy};padding:12px 24px;text-decoration:none;font-weight:bold;letter-spacing:1px;">${actionLabel}</a></p>` : ''}
        </div>
        <div style="padding:16px 28px;border-top:1px solid #1d3050;color:#93a7c4;font-size:12px;">
          ${config.app.name} • Pure by Nature. Safe for You.<br>${footerNote || ''}
        </div>
      </div></body></html>`,
  };
}

module.exports = { sendMail, brandLayout, getSettings, invalidateCache };
