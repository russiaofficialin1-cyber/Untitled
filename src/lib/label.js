'use strict';
/**
 * KRYOFALCON label artwork.
 *
 * One layout is computed here and used by both outputs, so the PDF and the
 * print sheet cannot drift apart:
 *   - renderPdf(label)  → print-ready PDF at the exact label size in mm
 *   - the admin print view positions the same tokens with CSS in mm
 *
 * Rules enforced here (server side, not in the browser):
 *   - the KRYOFALCON identity block is drawn by this module, never taken from
 *     the customer's design, so a customer cannot remove it;
 *   - customer phone numbers, e-mail addresses, websites and social handles are
 *     detected in label text and reported, so they are stopped before printing;
 *   - only values from the admin company profile are used for contact and
 *     legal lines. Nothing is invented or defaulted to a fake number.
 */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const config = require('../config');

const MM2PT = 72 / 25.4;
const REF_W = 600;

/* --------------------------------- helpers -------------------------------- */

const HEX = /^#[0-9a-f]{6}$/i;
function safeColour(v, fallback) { return typeof v === 'string' && HEX.test(v) ? v : fallback; }

function esc(v) { return String(v == null ? '' : v); }

/** Replace {{placeholders}} the same way the browser engine does. */
function substitute(text, values) {
  if (!text) return '';
  return String(text).replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, key) => {
    const v = values && values[key];
    return v == null || v === '' ? '' : String(v);
  });
}

const CONTACT_PATTERNS = [
  { label: 'e-mail address', re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { label: 'website', re: /\b(?:https?:\/\/|www\.)[^\s]+/i },
  { label: 'phone number', re: /(?:\+?\d[\d\s().-]{7,}\d)/ },
  { label: 'WhatsApp link', re: /\bwa\.me\/\d+/i },
  { label: 'social handle', re: /(?:^|\s)@[A-Z0-9._]{3,}\b/i },
];

/**
 * Find customer contact information inside the label text.
 * Returns [{ field, value, label }] — empty when the design is clean.
 */
function findCustomerContact(spec) {
  const hits = [];
  const texts = Array.isArray(spec && spec.texts) ? spec.texts : [];
  for (const t of texts) {
    const raw = String(t.text || '');
    if (!raw.trim()) continue;
    for (const p of CONTACT_PATTERNS) {
      const m = raw.match(p.re);
      if (m) hits.push({ field: t.id || t.role || 'text', value: m[0].slice(0, 80), label: p.label });
    }
  }
  return hits;
}

/* ------------------------------- geometry -------------------------------- */

const GEOMETRY_LIMITS = {
  minSideMm: 10,
  maxSideMm: 1000,
  maxBleedMm: 10,
  maxSafeMm: 50,
};

/**
 * Validate the physical print data for one label.
 * Returns { ok, errors, warnings }. Errors block printing; warnings are facts
 * that must be supplied by the owner before a production run.
 */
function validateGeometry({ widthMm, heightMm, bleedMm, safeMm } = {}) {
  const errors = [];
  const warnings = [];
  const w = Number(widthMm);
  const h = Number(heightMm);
  const hasW = Number.isFinite(w) && w > 0;
  const hasH = Number.isFinite(h) && h > 0;

  if (!hasW && !hasH) errors.push('Label width and height in mm are missing.');
  else if (!hasW || !hasH) errors.push('Label width and height must be set together.');
  else {
    if (w < GEOMETRY_LIMITS.minSideMm || w > GEOMETRY_LIMITS.maxSideMm) errors.push(`Label width must be between ${GEOMETRY_LIMITS.minSideMm} and ${GEOMETRY_LIMITS.maxSideMm} mm.`);
    if (h < GEOMETRY_LIMITS.minSideMm || h > GEOMETRY_LIMITS.maxSideMm) errors.push(`Label height must be between ${GEOMETRY_LIMITS.minSideMm} and ${GEOMETRY_LIMITS.maxSideMm} mm.`);
  }

  const hasBleed = bleedMm !== null && bleedMm !== undefined && bleedMm !== '';
  const b = Number(bleedMm);
  if (hasBleed) {
    if (!Number.isFinite(b) || b < 0 || b > GEOMETRY_LIMITS.maxBleedMm) errors.push(`Bleed must be between 0 and ${GEOMETRY_LIMITS.maxBleedMm} mm.`);
    else if (b === 0) warnings.push('No bleed is configured for this label.');
  } else warnings.push('Bleed is not configured for this label.');

  const hasSafe = safeMm !== null && safeMm !== undefined && safeMm !== '';
  const s = Number(safeMm);
  if (hasSafe) {
    if (!Number.isFinite(s) || s < 0 || s > GEOMETRY_LIMITS.maxSafeMm) errors.push(`Safe area must be between 0 and ${GEOMETRY_LIMITS.maxSafeMm} mm.`);
    else if (s === 0) warnings.push('No safe area is configured for this label.');
    else if (hasW && hasH && s * 2 >= Math.min(w, h)) errors.push('The safe area is too large for this label size.');
  } else warnings.push('Safe area is not configured for this label.');

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Facts that must be confirmed by the owner or the print vendor before a real
 * production run. Empty owner facts are reported, never filled with guesses.
 */
function productionIssues(profile, size, geometry) {
  const owner = [];
  const technical = [];
  const geo = geometry || {};
  const dims = validateGeometry({
    widthMm: size && size.label_width_mm,
    heightMm: size && size.label_height_mm,
    bleedMm: size && size.label_bleed_mm,
    safeMm: size && size.label_safe_mm,
  });
  dims.errors.forEach((e) => technical.push(e));
  dims.warnings.forEach((w) => owner.push(w));

  if (!size || size.print_spec_status !== 'verified') {
    owner.push('Print specification is not confirmed by the owner or the print vendor (Admin → Bottle Sizes).');
  }

  if (!profile || !String(profile.manufacturerName || '').trim()) {
    owner.push('Manufacturer / bottler name for the label is not recorded.');
  }
  if (!profile || !String(profile.fssaiLicence || '').trim()) {
    owner.push('FSSAI licence number for the label is not recorded.');
  }
  if (!profile || !String(profile.netQuantityNote || '').trim()) {
    owner.push('Net quantity wording for the label is not recorded.');
  }
  return { owner, technical, ok: owner.length === 0 && technical.length === 0 };
}

/** Only these company-profile values are ever printed as contact details. */
function profileIssues(profile) {
  const missing = [];
  if (!profile || !String(profile.website || '').trim()) missing.push('official website');
  if (!profile || !String(profile.email || '').trim()) missing.push('official e-mail address');
  if (!profile || !String(profile.phone || '').trim()) missing.push('official contact number');
  if (!profile || !String(profile.presentedBy || '').trim() && !String(profile.brandName || '').trim()) {
    missing.push('brand name / “Presented by” wording');
  }
  return missing;
}

/* ---------------------------------- layout -------------------------------- */

/**
 * Convert a design spec into millimetre positions plus the protected brand band.
 * values: placeholder values already resolved by the caller.
 */
function buildLabel(spec, { widthMm, heightMm, bleedMm, safeMm, profile, values } = {}) {
  const w = Number(widthMm);
  const h = Number(heightMm);
  if (!(w > 0) || !(h > 0)) throw new Error('Label width and height in mm are required.');
  const bleed = Math.max(0, Math.min(GEOMETRY_LIMITS.maxBleedMm, Number(bleedMm) || 0));
  const safe = Math.max(0, Math.min(GEOMETRY_LIMITS.maxSafeMm, Number(safeMm) || 0));
  if (safe * 2 >= Math.min(w, h)) throw new Error('The safe area is too large for this label size.');

  const canvasW = (spec && spec.canvas && Number(spec.canvas.width)) || REF_W;
  const canvasH = (spec && spec.canvas && Number(spec.canvas.height)) || Math.round(REF_W * (h / w));
  const kx = w / canvasW;
  const ky = h / canvasH;

  const bg = (spec && spec.background) || {};
  const background = {
    type: bg.type || (bg.colors && bg.colors.length > 1 ? 'gradient' : 'solid'),
    colors: Array.isArray(bg.colors) && bg.colors.length ? bg.colors.map((c) => safeColour(c, '#0a1b33')) : ['#0a1b33'],
    direction: ['vertical', 'horizontal', 'diagonal'].includes(bg.direction) ? bg.direction : 'vertical',
  };

  const border = (spec && spec.border) || {};
  const inset = (Number(border.inset) || 18) * kx;
  const bw = (Number(border.width) || 4) * kx;

  // Keep the bottom band free for the protected identity. The customer's own
  // elements are scaled into the remaining area instead of being covered.
  const brandBandMm = Math.min(Math.max(h * 0.2, 12), h * 0.3);
  const contentH = h - brandBandMm;
  const yScale = contentH / h;

  const texts = [];
  for (const t of (spec && spec.texts) || []) {
    const text = substitute(t.text, values);
    if (!String(text).trim()) continue;
    const family = /georgia|palatino|times|serif|garamond/i.test(t.font || '') ? 'times' : 'helvetica';
    texts.push({
      id: t.id || t.role || 'text',
      text,
      xMm: (Number(t.x) || 0.5) * w,
      yMm: (Number(t.y) || 0.5) * contentH,
      sizePt: Math.max(4, (Number(t.size) || 24) * kx * MM2PT),
      colour: safeColour(t.color, '#f6f1e3'),
      align: ['left', 'center', 'right'].includes(t.align) ? t.align : 'center',
      bold: /bold|600|700|800|900/.test(String(t.weight || '')),
      italic: !!t.italic,
      family,
      maxWidthMm: (Number(t.maxWidth) || 0.85) * w,
      letterSpacing: Number(t.letterSpacing) || 0,
      lineHeight: Number(t.lineHeight) || 1.2,
      yScale,
    });
  }

  const motifs = ((spec && spec.motifs) || []).map((m) => ({
    type: m.type || 'diamond',
    xMm: (Number(m.x) || 0.5) * w,
    yMm: (Number(m.y) || 0.5) * contentH,
    sizeMm: (Number(m.size) || 0.42) * w,
    colour: safeColour(m.color, '#c9a227'),
    opacity: m.opacity == null ? 0.9 : Number(m.opacity),
  }));

  const images = ((spec && spec.images) || []).filter((im) => im && im.src).map((im) => ({
    src: String(im.src),
    xMm: (Number(im.x) || 0.5) * w,
    yMm: (Number(im.y) || 0.5) * contentH,
    wMm: (Number(im.w) || 0.3) * w,
    hMm: (Number(im.h) || 0.16) * contentH,
    fit: im.fit === 'contain' ? 'contain' : 'cover',
  }));

  const brand = {
    heightMm: brandBandMm,
    topMm: contentH,
    brandName: String((profile && profile.brandName) || 'KRYOFALCON'),
    presentedBy: String((profile && profile.presentedBy) || 'Presented by KRYOFALCON'),
    website: String((profile && profile.website) || ''),
    email: String((profile && profile.email) || ''),
    phone: String((profile && profile.phone) || ''),
    legalLine: [
      profile && profile.manufacturerName ? `Mfd. by ${profile.manufacturerName}` : '',
      profile && profile.packerName ? `Pkd. by ${profile.packerName}` : '',
      profile && profile.marketerName ? `Mktd. by ${profile.marketerName}` : '',
    ].filter(Boolean).join(' · '),
    licenceLine: [
      profile && profile.fssaiLicence ? `FSSAI Lic. No. ${profile.fssaiLicence}` : '',
      profile && profile.bisLicence ? `BIS Lic. No. ${profile.bisLicence}` : '',
    ].filter(Boolean).join(' · '),
    netQuantity: String((profile && profile.netQuantityNote) || ''),
  };

  const pageW = w + bleed * 2;
  const pageH = h + bleed * 2;
  return {
    widthMm: w, heightMm: h,
    bleedMm: bleed, safeMm: safe,
    pageWidthMm: pageW, pageHeightMm: pageH,
    boxes: {
      trim: { xMm: bleed, yMm: bleed, wMm: w, hMm: h },
      safe: { xMm: bleed + safe, yMm: bleed + safe, wMm: w - safe * 2, hMm: h - safe * 2 },
    },
    background,
    border: { inset, width: bw, colour: safeColour(border.color, '#c9a227'), style: border.style || 'single' },
    texts, motifs, images, brand,
  };
}

/* ----------------------------------- PDF ---------------------------------- */

function falconPath(doc, cx, cy, size, colour) {
  const s = size / 100;
  doc.save().translate(cx - 50 * s, cy - 50 * s).scale(s);
  doc.fillColor(colour).strokeColor(colour).lineWidth(1.2);
  doc.path('M 50 30 L 58 40 L 74 26 L 66 44 L 86 40 L 68 52 L 84 62 L 62 58 L 58 74 L 50 62 L 42 74 L 38 58 L 16 62 L 32 52 L 14 40 L 34 44 L 26 26 L 42 40 Z').fill();
  doc.circle(50, 24, 5).fill();
  doc.path('M 54 22 L 60 24 L 54 27 Z').fill();
  doc.restore();
}

function wrapLines(doc, text, maxWidth) {
  const out = [];
  for (const paragraph of String(text).split(/\n+/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const test = `${line} ${words[i]}`;
      if (doc.widthOfString(test) <= maxWidth) line = test;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

function imageSource(src) {
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(src)) {
    return Buffer.from(src.split(',')[1], 'base64');
  }
  if (src.startsWith('http')) return null; // never fetch remote images while printing
  const abs = path.resolve(config.root, src.replace(/^\/+/, ''));
  if (!abs.startsWith(path.resolve(config.root))) return null;
  return fs.existsSync(abs) ? abs : null;
}

/**
 * Print-ready PDF: exact page size, vector text, no browser chrome.
 * Returns a Buffer.
 */
function renderPdf(label) {
  return new Promise((resolve, reject) => {
    try {
      const widthMm = label.pageWidthMm || label.widthMm;
      const heightMm = label.pageHeightMm || label.heightMm;
      const bleed = Number(label.bleedMm) || 0;
      const pageW = widthMm * MM2PT;
      const pageH = heightMm * MM2PT;
      const off = bleed * MM2PT;
      const doc = new PDFDocument({ size: [pageW, pageH], margin: 0, bufferPages: false, info: {
        Title: `${label.brand.brandName} bottle label`,
        Author: label.brand.brandName,
        Subject: `Label ${label.widthMm} x ${label.heightMm} mm trim, ${bleed} mm bleed, ${Number(label.safeMm) || 0} mm safe area`,
      } });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // background
      const bg = label.background;
      if (bg.colors.length > 1) {
        let x2 = 0; let y2 = pageH;
        if (bg.direction === 'horizontal') { x2 = pageW; y2 = 0; }
        else if (bg.direction === 'diagonal') { x2 = pageW; y2 = pageH; }
        const g = doc.linearGradient(0, 0, x2, y2);
        g.stop(0, bg.colors[0]).stop(1, bg.colors[bg.colors.length - 1]);
        doc.rect(0, 0, pageW, pageH).fill(g);
      } else {
        doc.rect(0, 0, pageW, pageH).fill(bg.colors[0] || '#0a1b33');
      }

      // border (inside the trim edge)
      const b = label.border;
      if (b.style && b.style !== 'none') {
        doc.lineWidth(b.width * MM2PT).strokeColor(b.colour);
        const inset = b.inset * MM2PT;
        doc.rect(off + inset, off + inset, label.widthMm * MM2PT - inset * 2, label.heightMm * MM2PT - inset * 2).stroke();
      }

      // motifs
      for (const m of label.motifs) {
        if (m.type === 'falcon') falconPath(doc, off + m.xMm * MM2PT, off + m.yMm * MM2PT, m.sizeMm * MM2PT, m.colour);
        else if (m.type === 'diamond') {
          const r = (m.sizeMm * MM2PT) / 2;
          const cx = off + m.xMm * MM2PT; const cy = off + m.yMm * MM2PT;
          doc.moveTo(cx, cy - r).lineTo(cx + r * 0.7, cy).lineTo(cx, cy + r).lineTo(cx - r * 0.7, cy).closePath().fill(m.colour);
        }
      }

      // texts (customer content, inside the content area)
      for (const t of label.texts) {
        const fontName = `${t.family === 'times' ? 'Times' : 'Helvetica'}${t.bold ? '-Bold' : t.italic ? '-Italic' : ''}`;
        doc.font(fontName).fontSize(t.sizePt).fillColor(t.colour);
        const maxW = t.maxWidthMm * MM2PT;
        const lines = wrapLines(doc, t.text, maxW);
        const lineH = t.sizePt * t.lineHeight;
        const blockH = lines.length * lineH;
        let y = off + t.yMm * MM2PT - blockH / 2;
        const centreX = off + t.xMm * MM2PT;
        for (const line of lines) {
          doc.text(line, centreX - maxW / 2, y, { width: maxW, align: t.align, characterSpacing: t.letterSpacing * 0.4 });
          y += lineH;
        }
      }

      // images
      for (const im of label.images) {
        const src = imageSource(im.src);
        if (!src) continue;
        const x = off + im.xMm * MM2PT - (im.wMm * MM2PT) / 2;
        const y = off + im.yMm * MM2PT - (im.hMm * MM2PT) / 2;
        try { doc.image(src, x, y, { fit: [im.wMm * MM2PT, im.hMm * MM2PT], align: 'center', valign: 'center' }); }
        catch (_) { /* unsupported image: skip, never break the print */ }
      }

      // protected KRYOFALCON identity band
      const brand = label.brand;
      const bandTop = off + brand.topMm * MM2PT;
      const trimW = label.widthMm * MM2PT;
      const bandH = brand.heightMm * MM2PT;
      doc.save();
      doc.rect(off, bandTop, trimW, bandH).fill('#08172b');
      doc.strokeColor('#d6ad55').lineWidth(0.6).moveTo(off + trimW * 0.06, bandTop + 1.2).lineTo(off + trimW * 0.94, bandTop + 1.2).stroke();
      const iconSize = Math.min(brand.heightMm * 0.34, label.widthMm * 0.08) * MM2PT;
      falconPath(doc, off + trimW * 0.12, bandTop + bandH * 0.3, iconSize, '#d6ad55');
      doc.fillColor('#f2dca0').font('Helvetica-Bold').fontSize(Math.max(5.5, bandH * 0.12))
        .text(brand.presentedBy, off + trimW * 0.18, bandTop + bandH * 0.2, { width: trimW * 0.76, align: 'left' });
      const small = Math.max(4.2, bandH * 0.075);
      doc.fillColor('#cfdae6').font('Helvetica').fontSize(small);
      const contactLine = [brand.website, brand.email, brand.phone].filter(Boolean).join('  ·  ');
      if (contactLine) doc.text(contactLine, off + trimW * 0.18, bandTop + bandH * 0.44, { width: trimW * 0.78, align: 'left' });
      const legal = [brand.legalLine, brand.licenceLine, brand.netQuantity].filter(Boolean).join('  ·  ');
      if (legal) doc.fillColor('#aab8c8').text(legal, off + trimW * 0.06, bandTop + bandH * 0.66, { width: trimW * 0.88, align: 'left' });
      doc.restore();

      // Crop marks live in the bleed area only, never on the trim artwork.
      if (bleed > 0) {
        const markLen = Math.min(bleed * 0.6, 4) * MM2PT;
        const gap = 0.6;
        doc.save().strokeColor('#000000').lineWidth(0.25);
        const xs = [off, off + trimW];
        const ys = [off, off + label.heightMm * MM2PT];
        for (const x of xs) {
          for (const y of ys) {
            const dx = x <= off + 0.01 ? -1 : 1;
            const dy = y <= off + 0.01 ? -1 : 1;
            doc.moveTo(x + dx * gap, y).lineTo(x + dx * (gap + markLen), y).stroke();
            doc.moveTo(x, y + dy * gap).lineTo(x, y + dy * (gap + markLen)).stroke();
          }
        }
        doc.restore();
      }

      doc.end();
    } catch (err) { reject(err); }
  });
}

/** Pixel size of a raster proof at a given resolution (used by the PNG export). */
function rasterSize(label, dpi = 300) {
  const d = Number(dpi) > 0 ? Number(dpi) : 300;
  return {
    dpi: d,
    widthPx: Math.round(((label.pageWidthMm || label.widthMm) / 25.4) * d),
    heightPx: Math.round(((label.pageHeightMm || label.heightMm) / 25.4) * d),
  };
}

module.exports = {
  MM2PT, REF_W, GEOMETRY_LIMITS, findCustomerContact, profileIssues, productionIssues,
  validateGeometry, buildLabel, renderPdf, rasterSize, substitute, safeColour,
};
