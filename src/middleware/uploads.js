'use strict';
/**
 * Secure file upload handling.
 *  - Magic-byte sniffing: the declared Content-Type is IGNORED; the real
 *    file signature must match an allowed type (PNG/JPEG/GIF/WEBP/PDF).
 *  - Randomised storage names in uploads/YYYY/MM/ (no user-controlled paths).
 *  - Size limits from config. SVG uploads are refused (stored-XSS vector).
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const db = require('../db');
const logger = require('../logger');

const UPLOAD_ROOT = path.join(config.root, config.upload.dir);

const SIGNATURES = [
  { mime: 'image/png', ext: '.png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', ext: '.jpg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/gif', ext: '.gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'application/pdf', ext: '.pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
];

function sniff(buffer) {
  if (!buffer || buffer.length < 4) return null;
  for (const sig of SIGNATURES) {
    if (sig.bytes.every((b, i) => buffer[i] === b)) return sig;
  }
  // WEBP: RIFF....WEBP
  if (buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp', bytes: [] };
  }
  // MP4 / WebM: allowed only where a route explicitly asks for video.
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    return { mime: 'video/mp4', ext: '.mp4', bytes: [] };
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { mime: 'video/webm', ext: '.webm', bytes: [] };
  }
  return null;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const sub = new Date().toISOString().slice(0, 7); // YYYY-MM
    const dir = path.join(UPLOAD_ROOT, sub);
    try {
      ensureDir(dir);
      cb(null, dir);
    } catch (err) {
      cb(err);
    }
  },
  filename(req, file, cb) {
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(file.originalname).toLowerCase().slice(0, 8) || ''}`);
  },
});

function fileFilter(req, file, cb) {
  // Reject obvious attacks early; the real check happens on the buffer in the
  // verifyUpload middleware below (magic bytes over the first chunk).
  if (/\.svg$/i.test(file.originalname) || file.mimetype === 'image/svg+xml') {
    return cb(new Error('SVG files are not allowed for security reasons.'));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: config.upload.maxBytes, files: 1, fields: 40 },
});

/**
 * After multer has buffered the head of the file, verify the actual signature
 * and that the saved file is a regular file of an allowed type. Rejects and
 * deletes anything else.
 */
function verifyUpload({ allowed = ['image'], requireRecord = true, purpose = 'general' } = {}) {
  return async (req, res, next) => {
    if (!req.file) return next();
    try {
      const full = req.file.path;
      const fd = fs.openSync(full, 'r');
      const head = Buffer.alloc(16);
      fs.readSync(fd, head, 0, 16, 0);
      fs.closeSync(fd);
      const sig = sniff(head);
      const okMime = sig && (
        (allowed.includes('image') && sig.mime.startsWith('image/')) ||
        (allowed.includes('document') && sig.mime === 'application/pdf') ||
        (allowed.includes('video') && sig.mime.startsWith('video/'))
      );
      if (!okMime) {
        fs.unlinkSync(full);
        return res.status(422).json({ ok: false, error: 'File type not allowed. Upload PNG, JPEG, WEBP, GIF or PDF only.' });
      }
      if (sig.ext !== path.extname(full).toLowerCase() && !(sig.mime === 'image/jpeg' && path.extname(full).toLowerCase() === '.jpg')) {
        // normalise extension to the true type
        const corrected = full.slice(0, full.length - path.extname(full).length) + sig.ext;
        fs.renameSync(full, corrected);
        req.file.path = corrected;
        req.file.filename = path.basename(corrected);
      }
      req.file.detectedMime = sig.mime;

      if (requireRecord) {
        const rel = path.relative(config.root, req.file.path).split(path.sep).join('/');
        const checksum = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
        const ownerType = req.session && req.session.admin ? 'admin' : (req.session && req.session.userId ? 'customer' : 'guest');
        const ownerId = req.session && req.session.admin ? req.session.admin.id : (req.session && req.session.userId) || null;
        const [result] = await db.query(
          `INSERT INTO uploaded_files (owner_type, owner_id, purpose, original_name, file_path, mime_type, size_bytes, checksum)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [ownerType, ownerId, purpose, String(req.file.originalname).slice(0, 255), rel, sig.mime, req.file.size, checksum]
        );
        req.file.recordId = result.insertId;
        req.file.relPath = rel;
      }
      next();
    } catch (err) {
      logger.error('upload_verify_failed', { err: err.message });
      try { if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ }
      res.status(500).json({ ok: false, error: 'File processing failed.' });
    }
  };
}

module.exports = { upload, verifyUpload, sniff, UPLOAD_ROOT };
