'use strict';
/**
 * Small crypto helpers for KRYOFALCON:
 *  - AES-256-GCM encryption for sensitive values stored in the database
 *    (e.g. future payment-gateway credentials), keyed by SESSION_SECRET.
 *  - RFC 6238 TOTP for optional admin two-factor authentication.
 *  - Constant-time comparison and random token helpers.
 */
const crypto = require('crypto');
const config = require('../config');

const ENC_VERSION = 'v1';

function key() {
  return crypto.createHash('sha256').update(String(config.session.secret)).digest();
}

/** Encrypt a string -> "v1:<iv_b64>:<tag_b64>:<cipher_b64>" */
function encryptText(plain) {
  if (plain == null || plain === '') return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [ENC_VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

/** Decrypt a value produced by encryptText. Returns null on failure. */
function decryptText(stored) {
  if (!stored || typeof stored !== 'string') return stored;
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== ENC_VERSION) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(parts[1], 'base64'));
    decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]).toString('utf8');
  } catch (_) {
    return null;
  }
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/** 6-digit numeric OTP. */
function randomOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function timingSafeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/* ------------------------- TOTP (RFC 6238) ------------------------- */

function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(input).toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) return null;
    value = (value << 5) + idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function base32Encode(buf) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of buf) {
    value = (value << 8) + b;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function totpCode(secret, timeStep = 30, digits = 6, counter = Math.floor(Date.now() / 1000 / timeStep)) {
  const keyBuf = base32Decode(secret);
  if (!keyBuf) return null;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', keyBuf).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

/** Verify a TOTP code allowing ±1 time-step drift. */
function verifyTotp(secret, code) {
  if (!code) return false;
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (let c = counter - 1; c <= counter + 1; c++) {
    if (timingSafeEqual(totpCode(secret, 30, 6, c), String(code).trim())) return true;
  }
  return false;
}

module.exports = {
  encryptText, decryptText, randomToken, randomOtp, timingSafeEqual,
  generateTotpSecret, totpCode, verifyTotp,
};
