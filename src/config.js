'use strict';
/**
 * KRYOFALCON central configuration.
 * Reads .env (never committed) and exposes a frozen, typed config object.
 */
require('dotenv').config();
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function int(name, fallback) {
  const v = parseInt(process.env[name], 10);
  return Number.isFinite(v) ? v : fallback;
}

const config = {
  root: ROOT,
  env: process.env.NODE_ENV || 'development',
  isProd: (process.env.NODE_ENV || 'development') === 'production',
  app: {
    name: process.env.APP_NAME || 'KRYOFALCON',
    url: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
    port: int('PORT', 3000),
    supportEmail: process.env.SUPPORT_EMAIL || 'support@kryofalcon.com',
  },
  session: {
    secret: process.env.SESSION_SECRET || 'kryofalcon-dev-secret-change-me',
    maxAgeMs: 1000 * 60 * 60 * 24 * 7, // 7 days
  },
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int('DB_PORT', 3306),
    name: process.env.DB_NAME || 'kryofalcon_db',
    user: process.env.DB_USER || 'kryofalcon_user',
    password: process.env.DB_PASSWORD || '',
    testName: process.env.TEST_DB_NAME || 'kryofalcon_test_db',
    connectionLimit: int('DB_POOL', 10),
  },
  upload: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxBytes: int('MAX_UPLOAD_MB', 5) * 1024 * 1024,
    allowedImageTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    allowedDocTypes: ['application/pdf'],
  },
  email: {
    provider: process.env.EMAIL_PROVIDER || 'smtp',
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: int('SMTP_PORT', 587),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
    from: process.env.EMAIL_FROM || 'KRYOFALCON <support@kryofalcon.com>',
  },
  backup: {
    dir: process.env.BACKUP_DIR || 'backups',
    retentionDays: int('BACKUP_RETENTION_DAYS', 30),
  },
  limits: {
    otpPerHour: int('OTP_MAX_PER_HOUR', 5),
    loginPer15Min: int('LOGIN_MAX_PER_15MIN', 10),
  },
};

if (config.isProd && config.session.secret === 'kryofalcon-dev-secret-change-me') {
  throw new Error('SESSION_SECRET must be set to a strong random value in production.');
}

module.exports = Object.freeze(config);
