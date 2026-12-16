'use strict';
/** Minimal structured logger. Writes JSON lines to logs/app.log and stdout. */
const fs = require('fs');
const path = require('path');
const config = require('./config');

const LOG_DIR = path.join(config.root, 'logs');
let stream = null;
function getStream() {
  if (stream) return stream;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    stream = fs.createWriteStream(path.join(LOG_DIR, 'app.log'), { flags: 'a' });
  } catch (_) {
    stream = { write: () => {} };
  }
  return stream;
}

const SENSITIVE = /(password|secret|token|otp|authorization|cookie|api[_-]?key)/i;

/** Recursively redact sensitive keys before logging. */
function sanitize(value, depth = 0) {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE.test(k) ? '[redacted]' : sanitize(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string' && value.length > 2000) return value.slice(0, 2000) + '…';
  return value;
}

function write(level, msg, meta) {
  const line = JSON.stringify({
    t: new Date().toISOString(),
    level,
    msg,
    ...(meta ? sanitize(meta) : {}),
  });
  getStream().write(line + '\n');
  if (!config.isProd || level === 'error') console.log(line);
}

module.exports = {
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
  sanitize,
};
