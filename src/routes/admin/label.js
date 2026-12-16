'use strict';
/**
 * Admin label workflow: save a real print-ready label, then print it.
 *
 * Save Label writes a versioned PDF to storage/labels/<design>/, records the
 * version in design_versions and writes an approval-log entry. The artwork is
 * produced by src/lib/label.js from the design spec plus the admin company
 * profile — never from a screenshot, and never with customer contact details.
 *
 * Print Label opens a clean print sheet at the exact label size and offers the
 * same artwork as a PDF download. "Record printing" is a separate, explicit
 * admin confirmation.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { adminLog } = require('../../lib/utils');
const labelLib = require('../../lib/label');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

const LABEL_ROOT = path.join(config.root, 'storage', 'labels');
fs.mkdirSync(LABEL_ROOT, { recursive: true });

async function readProfile() {
  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'company_profile'");
  let parsed = {};
  if (row && row.setting_value) { try { parsed = JSON.parse(row.setting_value); } catch (_) { parsed = {}; } }
  const brandRow = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_brand'");
  let brand = {};
  if (brandRow && brandRow.setting_value) { try { brand = JSON.parse(brandRow.setting_value); } catch (_) { brand = {}; } }
  return {
    brandName: parsed.brandName || brand.name || 'KRYOFALCON',
    presentedBy: parsed.presentedBy || 'Presented by KRYOFALCON',
    website: parsed.website || brand.website || '',
    email: parsed.email || brand.supportEmail || '',
    phone: parsed.phone || '',
    legalName: parsed.legalName || '',
    manufacturerName: parsed.manufacturerName || '',
    manufacturerAddress: parsed.manufacturerAddress || '',
    packerName: parsed.packerName || '',
    marketerName: parsed.marketerName || '',
    fssaiLicence: parsed.fssaiLicence || '',
    bisLicence: parsed.bisLicence || '',
    netQuantityNote: parsed.netQuantityNote || '',
    labelFooterNote: parsed.labelFooterNote || '',
  };
}

async function labelDimensions(design) {
  if (design.label_width_mm && design.label_height_mm) {
    return {
      widthMm: Number(design.label_width_mm),
      heightMm: Number(design.label_height_mm),
      bleedMm: design.label_bleed_mm == null ? null : Number(design.label_bleed_mm),
      safeMm: design.label_safe_mm == null ? null : Number(design.label_safe_mm),
    };
  }
  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'design_config'");
  let cfg = {};
  if (row && row.setting_value) { try { cfg = JSON.parse(row.setting_value); } catch (_) { cfg = {}; } }
  const slug = String(design.size_slug || '').toLowerCase();
  const map = { '250ml': ['labelWidth250', 'labelHeight250'], '500ml': ['labelWidth500', 'labelHeight500'], '1litre': ['labelWidth1000', 'labelHeight1000'] };
  const keys = map[slug];
  if (keys && cfg[keys[0]] && cfg[keys[1]]) {
    return {
      widthMm: Number(cfg[keys[0]]), heightMm: Number(cfg[keys[1]]),
      bleedMm: cfg[`labelBleed${slug}`] == null ? null : Number(cfg[`labelBleed${slug}`]),
      safeMm: cfg[`labelSafe${slug}`] == null ? null : Number(cfg[`labelSafe${slug}`]),
    };
  }
  return null;
}

async function loadDesign(id) {
  return db.one(
    `SELECT d.*, u.email AS customer_email, bs.name AS size_name, bs.slug AS size_slug,
            bs.label_width_mm, bs.label_height_mm, bs.label_bleed_mm, bs.label_safe_mm,
            bs.print_spec_status, bs.print_spec_note
     FROM custom_designs d JOIN users u ON u.id = d.user_id
     LEFT JOIN bottle_sizes bs ON bs.id = d.bottle_size_id
     WHERE d.id = ? AND d.deleted_at IS NULL`,
    [id]
  );
}

function parseSpec(design) {
  try { return typeof design.design_spec === 'string' ? JSON.parse(design.design_spec) : design.design_spec; }
  catch (_) { return {}; }
}

function placeholderValues(spec, design) {
  const v = (spec && spec.values) || {};
  return {
    business_name: v.business_name || v.company_name || v.business || '',
    name: v.name || '',
    event_details: v.event_details || v.event || '',
    event_date: v.event_date || '',
    // Customer contact details are never printed. The token is intentionally
    // resolved to KRYOFALCON's official contact line only.
    contact_details: '',
    tagline: v.tagline || '',
    ...v,
    title: design.title,
  };
}

/** Build the label for a design, or return the reason it cannot be built. */
async function prepare(design) {
  const spec = parseSpec(design);
  const profile = await readProfile();
  const dims = await labelDimensions(design);
  const contacts = labelLib.findCustomerContact(spec);
  const missing = labelLib.profileIssues(profile);
  const geometry = labelLib.validateGeometry({
    widthMm: dims && dims.widthMm,
    heightMm: dims && dims.heightMm,
    bleedMm: dims && dims.bleedMm,
    safeMm: dims && dims.safeMm,
  });
  const production = labelLib.productionIssues(profile, {
    label_width_mm: dims && dims.widthMm,
    label_height_mm: dims && dims.heightMm,
    label_bleed_mm: dims && dims.bleedMm,
    label_safe_mm: dims && dims.safeMm,
    print_spec_status: design.print_spec_status,
  }, geometry);
  const values = placeholderValues(spec, design);
  let label = null;
  if (dims) {
    try { label = labelLib.buildLabel(spec, { ...dims, profile, values }); } catch (_) { label = null; }
  }
  return { spec, profile, dims, contacts, missing, geometry, production, label, values };
}

/* --------------------------------- Save ---------------------------------- */

router.post('/designs/:id/label/save', requirePermission('designs.edit'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) {
      flash(req, 'Design not found.', 'error');
      return res.redirect('/admin/designs');
    }
    const state = await prepare(design);
    if (!state.dims) {
      flash(req, 'Label size is not configured for this bottle. Set the print width and height in Settings → Design & labels first. Nothing was saved.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    if (state.missing.length) {
      flash(req, `Company profile is incomplete: ${state.missing.join(', ')}. Fill in Settings → Company & label before saving a print-ready label.`, 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    if (!state.geometry.ok) {
      flash(req, `Label print size is invalid: ${state.geometry.errors.join(' ')} Correct it in Admin → Bottle Sizes. Nothing was saved.`, 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    if (state.contacts.length) {
      const list = state.contacts.map((c) => `${c.label} “${c.value}” in field ${c.field}`).join('; ');
      flash(req, `Customer contact details must not appear on a bottle label: ${list}. Ask the customer to remove them, then save again.`, 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }

    const pdf = await labelLib.renderPdf(state.label);
    const latest = await db.one('SELECT MAX(version_no) AS v FROM design_versions WHERE design_id = ?', [design.id]);
    const versionNo = (latest.v || 0) + 1;
    const dir = path.join(LABEL_ROOT, String(design.id));
    fs.mkdirSync(dir, { recursive: true });
    const abs = path.join(dir, `label-v${versionNo}.pdf`);
    fs.writeFileSync(abs, pdf);
    const rel = path.relative(config.root, abs).split(path.sep).join('/');

    // Record which company-information revision this artwork used.
    const profileRevision = await db.one('SELECT id FROM company_profile_history ORDER BY id DESC LIMIT 1');
    await db.query(
      'INSERT INTO design_versions (design_id, version_no, design_spec, artwork_file, profile_version_id, note, created_by) VALUES (?, ?, ?, ?, ?, ?, "admin")',
      [design.id, versionNo, JSON.stringify(state.spec), rel, profileRevision ? profileRevision.id : null,
        (req.body.note || '').slice(0, 400) || 'Print-ready label saved by admin']
    );
    const version = await db.one('SELECT id FROM design_versions WHERE design_id = ? AND version_no = ?', [design.id, versionNo]);
    await db.query(
      'INSERT INTO design_approvals (design_id, version_id, action, actor_type, actor_id, comments) VALUES (?, ?, "artwork_saved", "admin", ?, ?)',
      [design.id, version ? version.id : null, req.session.admin.id, `Label v${versionNo} · ${state.dims.widthMm} × ${state.dims.heightMm} mm`]
    );
    await adminLog(req.session.admin, 'label_save', 'custom_design', design.id, `v${versionNo}`, req);
    flash(req, `Label v${versionNo} saved as a print-ready PDF (${state.dims.widthMm} × ${state.dims.heightMm} mm, ${state.label.bleedMm} mm bleed, ${state.label.safeMm} mm safe area).`);
    res.redirect(`/admin/designs/${design.id}`);
  } catch (err) { next(err); }
});

/* -------------------------------- Print ---------------------------------- */

router.get('/designs/:id/label/print', requirePermission('designs.view'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) return next();
    const state = await prepare(design);
    if (!state.dims || !state.label) {
      flash(req, 'Label size is not configured, so there is nothing to print yet.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    const versions = await db.all(
      'SELECT id, version_no, artwork_file, created_at FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL ORDER BY version_no DESC',
      [design.id]
    );
    if (!versions.length) {
      flash(req, 'Save the label before printing. No print-ready artwork exists yet.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    // The print sheet must never include customer contact information.
    if (state.contacts.length) {
      flash(req, 'This design still contains customer contact details and cannot be printed. Correct the text first.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    res.render('admin/label-print', {
      title: `Print label — design #${design.id}`,
      design, label: state.label, dims: state.dims, version: versions[0], versions,
      sheet: { widthMm: state.label.pageWidthMm, heightMm: state.label.pageHeightMm },
      raster: labelLib.rasterSize(state.label, 300),
    });
  } catch (err) { next(err); }
});

router.get('/designs/:id/label.pdf', requirePermission('designs.view'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) return next();
    const wanted = req.query.version ? parseInt(req.query.version, 10) : null;
    const version = wanted
      ? await db.one('SELECT * FROM design_versions WHERE design_id = ? AND version_no = ? AND artwork_file IS NOT NULL', [design.id, wanted])
      : await db.one('SELECT * FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL ORDER BY version_no DESC LIMIT 1', [design.id]);
    if (!version) {
      flash(req, 'No saved print-ready file for this design yet.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    const abs = path.resolve(config.root, version.artwork_file);
    if (!abs.startsWith(path.resolve(LABEL_ROOT)) || !fs.existsSync(abs)) {
      flash(req, 'The stored label file could not be found. Save the label again.', 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    await adminLog(req.session.admin, 'label_download', 'custom_design', design.id, `v${version.version_no}`, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="kryofalcon-label-${design.id}-v${version.version_no}.pdf"`);
    fs.createReadStream(abs).pipe(res);
  } catch (err) { next(err); }
});

router.post('/designs/:id/label/printed', requirePermission('designs.edit'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) {
      flash(req, 'Design not found.', 'error');
      return res.redirect('/admin/designs');
    }
    const versionNo = parseInt(req.body.version, 10) || null;
    const version = versionNo
      ? await db.one('SELECT * FROM design_versions WHERE design_id = ? AND version_no = ?', [design.id, versionNo])
      : await db.one('SELECT * FROM design_versions WHERE design_id = ? ORDER BY version_no DESC LIMIT 1', [design.id]);
    await db.query(
      'INSERT INTO design_approvals (design_id, version_id, action, actor_type, actor_id, comments) VALUES (?, ?, "printed", "admin", ?, ?)',
      [design.id, version ? version.id : null, req.session.admin.id, (req.body.note || '').slice(0, 400) || 'Printing recorded by admin']
    );
    await adminLog(req.session.admin, 'label_print', 'custom_design', design.id, version ? `v${version.version_no}` : null, req);
    flash(req, 'Printing recorded. The label version and time are stored in the approval log.');
    res.redirect(`/admin/designs/${design.id}`);
  } catch (err) { next(err); }
});

/* -------------------------- Production approval -------------------------- */

/**
 * Every check that must pass before the label may go to production.
 * Technical checks are fixable in the Admin Panel. Owner checks need real
 * business or print information and are never guessed.
 */
async function productionChecks(design, state) {
  const technical = [...state.geometry.errors];
  const owner = [...state.production.owner];
  const blockers = [];

  const artwork = await db.one(
    'SELECT id, version_no FROM design_versions WHERE design_id = ? AND artwork_file IS NOT NULL ORDER BY version_no DESC LIMIT 1',
    [design.id]
  );
  if (!state.dims) technical.push('Label print size is not configured.');
  if (!artwork) technical.push('No print-ready PDF has been saved for this design.');
  if (state.missing.length) technical.push(`Company profile incomplete: ${state.missing.join(', ')}.`);
  if (state.contacts.length) {
    technical.push(`Customer contact details in the label text: ${state.contacts.map((c) => `${c.label} “${c.value}”`).join('; ')}.`);
  }
  if (!design.locked_at) {
    blockers.push('The customer has not yet approved and locked the final artwork.');
  }

  const unique = (list) => [...new Set(list)];
  const technicalFinal = unique(technical);
  const ownerFinal = unique([...owner, ...blockers]);
  return {
    ok: technicalFinal.length === 0 && ownerFinal.length === 0,
    technical: technicalFinal,
    owner: ownerFinal,
    artwork,
  };
}

router.post('/designs/:id/production-approve', requirePermission('designs.edit'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) {
      flash(req, 'Design not found.', 'error');
      return res.redirect('/admin/designs');
    }
    const state = await prepare(design);
    const checks = await productionChecks(design, state);
    if (!checks.ok) {
      const list = [...checks.technical, ...checks.owner].join(' ');
      flash(req, `Production approval is blocked: ${list}`, 'error');
      return res.redirect(`/admin/designs/${design.id}`);
    }
    await db.query(
      'UPDATE custom_designs SET production_approved_at = UTC_TIMESTAMP(), production_approved_by = ?, production_check_json = ? WHERE id = ?',
      [req.session.admin.id, JSON.stringify({
        label: `${state.dims.widthMm} × ${state.dims.heightMm} mm`,
        bleedMm: state.label.bleedMm, safeMm: state.label.safeMm,
        printSpecStatus: design.print_spec_status,
        artworkVersion: checks.artwork.version_no,
        checkedAt: new Date().toISOString(),
      }), design.id]
    );
    await db.query(
      'INSERT INTO design_approvals (design_id, version_id, action, actor_type, actor_id, comments) VALUES (?, ?, "production_approved", "admin", ?, ?)',
      [design.id, checks.artwork.id, req.session.admin.id, (req.body.note || '').slice(0, 400) || 'All print and legal checks passed']
    );
    await adminLog(req.session.admin, 'production_approved', 'custom_design', design.id, `v${checks.artwork.version_no}`, req);
    flash(req, `Production approved for label v${checks.artwork.version_no} (${state.dims.widthMm} × ${state.dims.heightMm} mm + ${state.label.bleedMm} mm bleed).`);
    res.redirect(`/admin/designs/${design.id}`);
  } catch (err) { next(err); }
});

/** Sanity check used by the design view: what would block a save right now. */
router.get('/designs/:id/label/status', requirePermission('designs.view'), async (req, res, next) => {
  try {
    const design = await loadDesign(req.params.id);
    if (!design) return res.status(404).json({ ok: false, error: 'Not found.' });
    const state = await prepare(design);
    const checks = await productionChecks(design, state);
    res.json({
      ok: !state.missing.length && !state.contacts.length && !!state.dims && state.geometry.ok,
      dimensions: state.dims,
      geometry: state.geometry,
      missingProfileFields: state.missing,
      customerContactHits: state.contacts,
      productionReady: checks.ok,
      productionBlockers: { technical: checks.technical, owner: checks.owner },
    });
  } catch (err) { next(err); }
});

module.exports = router;
module.exports.LABEL_ROOT = LABEL_ROOT;
module.exports.productionChecks = productionChecks;
