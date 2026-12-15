'use strict';
/** Admin catalogue: product categories, bottle sizes, products, media, slabs, variants, coupons. */
const express = require('express');
const path = require('path');
const db = require('../../db');
const config = require('../../config');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, decimal: vDec, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const { upload, verifyUpload } = require('../../middleware/uploads');

const router = express.Router();

function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* --------------------------- Product categories --------------------------- */

router.get('/products', requirePermission('products.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const total = (await db.one('SELECT COUNT(*) AS c FROM products WHERE deleted_at IS NULL')).c;
    const products = await db.all(
      `SELECT p.*, c.name AS category_name, bs.name AS size_name,
              (SELECT file_path FROM product_media pm WHERE pm.product_id = p.id ORDER BY pm.is_primary DESC, pm.sort_order LIMIT 1) AS primary_image
       FROM products p LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
       WHERE p.deleted_at IS NULL ORDER BY p.sort_order, p.id LIMIT ? OFFSET ?`,
      [limit, (page - 1) * limit]
    );
    const categories = await db.all('SELECT * FROM product_categories WHERE deleted_at IS NULL ORDER BY sort_order');
    res.render('admin/products', { title: 'Catalogue', products, categories, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.get('/products/new', requirePermission('products.create'), async (req, res, next) => {
  try {
    const [categories, sizes] = await Promise.all([
      db.all('SELECT id, name FROM product_categories WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
    ]);
    res.render('admin/product-form', { title: 'Add Product', product: null, categories, sizes, media: [], slabs: [] });
  } catch (err) { next(err); }
});

async function saveProduct(req, res) {
  const data = validate(req.body, {
    name: (v) => str(v, { max: 190, required: true }),
    slug: (v) => str(v, { max: 220, required: true }).value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/(^-|-$)/g, ''),
    category_id: vInt({ fallback: null }),
    bottle_size_id: vInt({ fallback: null }),
    product_kind: oneOf(['filled', 'bottle_design'], { fallback: 'filled' }),
    short_desc: (v) => str(v, { max: 400 }),
    description: (v) => ({ value: v ? String(v).slice(0, 60000) : null }),
    material: (v) => str(v, { max: 80 }),
    dimensions: (v) => str(v, { max: 120 }),
    sku: (v) => str(v, { max: 80 }),
    moq_units: vInt({ fallback: 1, min: 0 }),
    carton_qty: vInt({ fallback: 1, min: 0 }),
    weight_kg_per_carton: vDec({ fallback: null, dp: 2 }),
    mrp: vDec({ fallback: null }),
    selling_price: vDec({ fallback: null }),
    customisation_price: vDec({ fallback: null }),
    carton_price: vDec({ fallback: null }),
    discount_type: (v) => ({ value: ['percent', 'flat'].includes(v) ? v : null }),
    discount_value: vDec({ fallback: null }),
    price_status: oneOf(['draft', 'published'], { fallback: 'draft' }),
    price_note: (v) => str(v, { max: 120 }),
    offer_label: (v) => str(v, { max: 120 }),
    offer_valid_until: (v) => ({ value: v || null }),
    stock_qty: vInt({ fallback: null, min: 0 }),
    in_stock: (v) => ({ value: v === 'on' || v === 'true' || v === '1' ? 1 : 0 }),
    allow_direct_purchase: (v) => ({ value: v === 'on' || v === 'true' || v === '1' ? 1 : 0 }),
    is_available: (v) => ({ value: v === 'on' || v === 'true' || v === '1' ? 1 : 0 }),
    is_featured: (v) => ({ value: v === 'on' || v === 'true' || v === '1' ? 1 : 0 }),
    sort_order: vInt({ fallback: 0 }),
    meta_title: (v) => str(v, { max: 190 }),
    meta_description: (v) => str(v, { max: 300 }),
    specifications: (v) => {
      if (!v) return { value: null };
      try {
        const arr = JSON.parse(v);
        return { value: JSON.stringify(arr.slice(0, 30)) };
      } catch (_) { return { error: 'must be JSON array of {label,value}' }; }
    },
  });
  // price_status published requires at least one real price
  if (data.price_status === 'published' && data.selling_price == null && data.indicative_price == null) {
    throw Object.assign(new Error('Enter a selling price before publishing prices, or keep price status as draft.'), { status: 422, fields: { selling_price: 'required to publish' } });
  }
  return data;
}

router.post('/products/save', requirePermission(['products.create', 'products.edit']), async (req, res, next) => {
  try {
    const data = await saveProduct(req, res);
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const fields = ['name', 'slug', 'category_id', 'bottle_size_id', 'product_kind', 'short_desc', 'description',
      'material', 'dimensions', 'sku', 'moq_units', 'carton_qty', 'weight_kg_per_carton', 'mrp', 'selling_price',
      'customisation_price', 'carton_price', 'discount_type', 'discount_value', 'price_status', 'price_note',
      'offer_label', 'offer_valid_until', 'stock_qty', 'in_stock', 'allow_direct_purchase', 'is_available',
      'is_featured', 'sort_order', 'meta_title', 'meta_description', 'specifications'];
    if (id) {
      await db.query(`UPDATE products SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...fields.map((f) => (data[f] !== undefined ? data[f] : null)), id]);
      await adminLog(req.session.admin, 'product_update', 'product', id, data.name, req);
      flash(req, 'Product updated.');
    } else {
      const [r] = await db.query(`INSERT INTO products (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => (data[f] !== undefined ? data[f] : null)));
      await adminLog(req.session.admin, 'product_create', 'product', r.insertId, data.name, req);
      flash(req, 'Product created.');
      return res.redirect(`/admin/products/${r.insertId}/edit`);
    }
    res.redirect(`/admin/products/${id}/edit`);
  } catch (err) { next(err); }
});

router.get('/products/:id/edit', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const product = await db.one('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!product) return res.status(404).render('admin/error', { title: 'Not found', message: 'Product not found.', admin: req.session.admin });
    product.specifications = product.specifications
      ? JSON.stringify(typeof product.specifications === 'string' ? JSON.parse(product.specifications) : product.specifications, null, 1)
      : '';
    const [categories, sizes, media, slabs] = await Promise.all([
      db.all('SELECT id, name FROM product_categories WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
      db.all('SELECT * FROM product_media WHERE product_id = ? ORDER BY is_primary DESC, sort_order', [product.id]),
      db.all('SELECT * FROM quantity_slabs WHERE product_id = ? ORDER BY min_qty', [product.id]),
    ]);
    res.render('admin/product-form', { title: `Edit — ${product.name}`, product, categories, sizes, media, slabs });
  } catch (err) { next(err); }
});

router.post('/products/:id/delete', requirePermission('products.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE products SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'product_delete', 'product', req.params.id, null, req);
    flash(req, 'Product archived (soft delete).');
    res.redirect('/admin/products');
  } catch (err) { next(err); }
});

router.post('/products/:id/toggle', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const p = await db.one('SELECT is_available FROM products WHERE id = ?', [req.params.id]);
    await db.query('UPDATE products SET is_available = ? WHERE id = ?', [p.is_available ? 0 : 1, req.params.id]);
    await adminLog(req.session.admin, 'product_toggle_availability', 'product', req.params.id, p.is_available ? 'hidden' : 'shown', req);
    res.json({ ok: true, isAvailable: !p.is_available });
  } catch (err) { next(err); }
});

/* ------------------------------ Media ------------------------------ */

router.post('/products/:id/media', requirePermission(['products.create', 'products.edit']), (req, res, next) => {
  upload.array('files', 6)(req, res, async (err) => {
    if (err) return res.status(422).json({ ok: false, error: err.message });
    try {
      const productId = req.params.id;
      let count = 0;
      for (const file of req.files || []) {
        const fs = require('fs');
        const head = Buffer.alloc(4);
        const fd = fs.openSync(file.path, 'r');
        fs.readSync(fd, head, 0, 4, 0);
        fs.closeSync(fd);
        const okPng = head[0] === 0x89 && head[1] === 0x50;
        const okJpg = head[0] === 0xff && head[1] === 0xd8;
        const okGif = head.toString('ascii', 0, 3) === 'GIF';
        const okWebp = head.toString('ascii', 0, 4) === 'RIFF';
        if (!(okPng || okJpg || okGif || okWebp)) {
          fs.unlinkSync(file.path);
          continue;
        }
        const rel = path.relative(config.root, file.path).split(path.sep).join('/');
        const isPrimary = !count ? 1 : 0;
        await db.query('INSERT INTO product_media (product_id, media_type, file_path, alt_text, is_primary, sort_order) VALUES (?, "image", ?, ?, ?, ?)',
          [productId, rel, String(file.originalname).replace(/\.[^.]+$/, '').slice(0, 190), isPrimary, count]);
        count++;
      }
      await adminLog(req.session.admin, 'product_media_upload', 'product', productId, `${count} image(s)`, req);
      res.json({ ok: true, count });
    } catch (e) { next(e); }
  });
});

router.post('/media/:id/delete', requirePermission('products.edit'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM product_media WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/media/:id/primary', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const m = await db.one('SELECT product_id FROM product_media WHERE id = ?', [req.params.id]);
    if (m) {
      await db.query('UPDATE product_media SET is_primary = 0 WHERE product_id = ?', [m.product_id]);
      await db.query('UPDATE product_media SET is_primary = 1 WHERE id = ?', [req.params.id]);
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Quantity slabs ------------------------------ */

router.post('/products/:id/slabs', requirePermission(['products.create', 'products.edit']), async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body.slabs) ? req.body.slabs : [];
    await db.query('DELETE FROM quantity_slabs WHERE product_id = ?', [req.params.id]);
    let order = 0;
    for (const s of rows) {
      const min = parseInt(s.min_qty, 10);
      if (!Number.isFinite(min)) continue;
      await db.query('INSERT INTO quantity_slabs (product_id, min_qty, max_qty, unit_price, carton_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [req.params.id, min, s.max_qty ? parseInt(s.max_qty, 10) : null,
          s.unit_price !== '' ? Number(s.unit_price) : null, s.carton_price !== '' ? Number(s.carton_price) : null, order++]);
    }
    await adminLog(req.session.admin, 'slabs_update', 'product', req.params.id, `${order} slab(s)`, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* --------------------------- Bottle sizes & variants --------------------------- */

router.get('/bottle-sizes', requirePermission('products.view'), async (req, res, next) => {
  try {
    const sizes = await db.all('SELECT * FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order');
    res.render('admin/bottle-sizes', { title: 'Bottle Sizes & Variants', sizes, query: req.query });
  } catch (err) { next(err); }
});

router.post('/bottle-sizes/save', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 60, required: true }),
      slug: (v) => str(v, { max: 80, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, ''),
      volume_ml: vInt({ required: true, min: 1, max: 20000 }),
      badge_text: (v) => str(v, { max: 20 }),
      label_width_mm: vDec({ fallback: null, dp: 2, min: 0 }),
      label_height_mm: vDec({ fallback: null, dp: 2, min: 0 }),
      label_bleed_mm: vDec({ fallback: null, dp: 2, min: 0, max: 10 }),
      label_safe_mm: vDec({ fallback: null, dp: 2, min: 0, max: 50 }),
      print_spec_status: oneOf(['pending', 'verified'], { fallback: 'pending' }),
      print_spec_note: (v) => str(v, { max: 255 }),
      bottles_per_carton: vInt({ fallback: null, min: 1, max: 10000 }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    // Physical print data is checked as a set: a size by itself is not enough.
    const geometry = require('../../lib/label').validateGeometry({
      widthMm: data.label_width_mm, heightMm: data.label_height_mm,
      bleedMm: data.label_bleed_mm, safeMm: data.label_safe_mm,
    });
    const hasAnyPrintData = data.label_width_mm != null || data.label_height_mm != null
      || data.label_bleed_mm != null || data.label_safe_mm != null;
    if (hasAnyPrintData && !geometry.ok) {
      const err = new Error(geometry.errors.join(' '));
      err.status = 422;
      throw err;
    }
    if (data.print_spec_status === 'verified' && (!data.label_width_mm || !data.label_height_mm
      || data.label_bleed_mm == null || data.label_safe_mm == null)) {
      const err = new Error('Enter the label width, height, bleed and safe area before marking the print specification verified.');
      err.status = 422;
      throw err;
    }
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    const verifyStamp = data.print_spec_status === 'verified';
    if (id) {
      await db.query(
        `UPDATE bottle_sizes SET name=?, slug=?, volume_ml=?, badge_text=?, label_width_mm=?, label_height_mm=?,
                label_bleed_mm=?, label_safe_mm=?, print_spec_status=?, print_spec_note=?,
                print_spec_verified_at = IF(?, UTC_TIMESTAMP(), NULL),
                bottles_per_carton=?, sort_order=?, is_active=? WHERE id=?`,
        [data.name, data.slug, data.volume_ml, data.badge_text, data.label_width_mm, data.label_height_mm,
          data.label_bleed_mm, data.label_safe_mm, data.print_spec_status, data.print_spec_note,
          verifyStamp, data.bottles_per_carton, data.sort_order, data.is_active, id]);
    } else {
      await db.query(
        `INSERT INTO bottle_sizes (name, slug, volume_ml, badge_text, label_width_mm, label_height_mm,
                label_bleed_mm, label_safe_mm, print_spec_status, print_spec_note, print_spec_verified_at,
                bottles_per_carton, sort_order, is_active)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [data.name, data.slug, data.volume_ml, data.badge_text, data.label_width_mm, data.label_height_mm,
          data.label_bleed_mm, data.label_safe_mm, data.print_spec_status, data.print_spec_note,
          null, data.bottles_per_carton, data.sort_order, data.is_active]);
    }
    await adminLog(req.session.admin, 'bottle_size_save', 'bottle_size', id, data.name, req);
    flash(req, 'Bottle size saved — it is immediately available in the Studio (no code changes needed).');
    res.redirect('/admin/bottle-sizes');
  } catch (err) { next(err); }
});

/* Real bottle photograph + production-ready status for one size. */
router.post('/bottle-sizes/:id/image', requirePermission('products.edit'), (req, res, next) => {
  upload.single('image')(req, res, async (err) => {
    if (err) { flash(req, err.message, 'error'); return res.redirect('/admin/bottle-sizes'); }
    try {
      const status = ['awaiting_image', 'uploaded', 'verified', 'disabled'].includes(req.body.image_status)
        ? req.body.image_status : 'uploaded';
      if (!req.file && !req.body.remove_image) {
        const [r] = await db.query(
          `UPDATE bottle_sizes SET image_status = ?, image_verified_at = IF(? = 'verified', UTC_TIMESTAMP(), NULL) WHERE id = ? AND deleted_at IS NULL`,
          [status, status, req.params.id]
        );
        if (!r.affectedRows) { flash(req, 'Bottle size not found.', 'error'); return res.redirect('/admin/bottle-sizes'); }
        await adminLog(req.session.admin, 'bottle_image_status', 'bottle_size', req.params.id, status, req);
        flash(req, 'Bottle image status saved.');
        return res.redirect('/admin/bottle-sizes');
      }
      if (req.body.remove_image) {
        await db.query("UPDATE bottle_sizes SET image_path = NULL, image_status = 'awaiting_image', image_verified_at = NULL WHERE id = ?", [req.params.id]);
        await adminLog(req.session.admin, 'bottle_image_remove', 'bottle_size', req.params.id, 'removed', req);
        flash(req, 'Bottle image removed — the size now shows an image-pending message.');
        return res.redirect('/admin/bottle-sizes');
      }
      await verifyUpload({ allowed: ['image'], purpose: 'bottle-image' })(req, res, async (e) => {
        if (e) { flash(req, e.message || 'Upload failed.', 'error'); return res.redirect('/admin/bottle-sizes'); }
        const publicPath = '/uploads/' + req.file.relPath.replace(/^uploads\//, '');
        await db.query(
          `UPDATE bottle_sizes SET image_path = ?, image_status = ?, image_verified_at = IF(? = 'verified', UTC_TIMESTAMP(), NULL) WHERE id = ?`,
          [publicPath, status, status, req.params.id]
        );
        await adminLog(req.session.admin, 'bottle_image_upload', 'bottle_size', req.params.id, publicPath, req);
        flash(req, 'Bottle photograph saved for this size.');
        res.redirect('/admin/bottle-sizes');
      });
    } catch (e) { next(e); }
  });
});

router.post('/bottle-sizes/:id/delete', requirePermission('products.delete'), async (req, res, next) => {
  try {
    await db.query('UPDATE bottle_sizes SET deleted_at = UTC_TIMESTAMP(), is_active = 0 WHERE id = ?', [req.params.id]);
    flash(req, 'Bottle size archived.');
    res.redirect('/admin/bottle-sizes');
  } catch (err) { next(err); }
});

router.get('/variants', requirePermission('products.view'), async (req, res, next) => {
  try {
    const [shapes, caps, formats] = await Promise.all([
      db.all("SELECT * FROM bottle_variants WHERE variant_kind = 'shape' ORDER BY sort_order"),
      db.all("SELECT * FROM bottle_variants WHERE variant_kind = 'cap_color' ORDER BY sort_order"),
      db.all("SELECT * FROM bottle_variants WHERE variant_kind = 'label_format' ORDER BY sort_order"),
    ]);
    res.render('admin/variants', { title: 'Bottle Shapes, Caps & Label Formats', shapes, caps, formats, query: req.query });
  } catch (err) { next(err); }
});

router.post('/variants/save', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      variant_kind: oneOf(['shape', 'cap_color', 'label_format'], { required: true }),
      name: (v) => str(v, { max: 80, required: true }),
      value: (v) => str(v, { max: 80, required: true }),
      sort_order: vInt({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    await db.query('INSERT INTO bottle_variants (variant_kind, name, value, sort_order, is_active) VALUES (?,?,?,?,?)',
      [data.variant_kind, data.name, data.value, data.sort_order, data.is_active]);
    await adminLog(req.session.admin, 'variant_create', 'bottle_variant', null, data.name, req);
    res.redirect('/admin/variants');
  } catch (err) { next(err); }
});

router.post('/variants/:id/toggle', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const v = await db.one('SELECT is_active FROM bottle_variants WHERE id = ?', [req.params.id]);
    await db.query('UPDATE bottle_variants SET is_active = ? WHERE id = ?', [v.is_active ? 0 : 1, req.params.id]);
    res.redirect('/admin/variants');
  } catch (err) { next(err); }
});

router.post('/variants/:id/delete', requirePermission('products.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM bottle_variants WHERE id = ?', [req.params.id]);
    res.redirect('/admin/variants');
  } catch (err) { next(err); }
});

/* ------------------------------ Coupons ------------------------------ */

router.get('/coupons', requirePermission('products.view'), async (req, res, next) => {
  try {
    const coupons = await db.all('SELECT * FROM coupons ORDER BY id DESC');
    res.render('admin/coupons', { title: 'Coupons & Offers', coupons, query: req.query });
  } catch (err) { next(err); }
});

router.post('/coupons/save', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      code: (v) => str(v, { max: 40, required: true }).value.toUpperCase(),
      description: (v) => str(v, { max: 255 }),
      discount_type: oneOf(['percent', 'flat'], { fallback: 'percent' }),
      discount_value: vDec({ required: true, min: 0 }),
      min_order_amount: vDec({ fallback: 0 }),
      max_uses: vInt({ fallback: null, min: 1 }),
      valid_from: (v) => ({ value: v || null }),
      valid_until: (v) => ({ value: v || null }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE coupons SET code=?, description=?, discount_type=?, discount_value=?, min_order_amount=?, max_uses=?, valid_from=?, valid_until=?, is_active=? WHERE id=?',
        [data.code, data.description, data.discount_type, data.discount_value, data.min_order_amount, data.max_uses, data.valid_from, data.valid_until, data.is_active, id]);
    } else {
      await db.query('INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_uses, valid_from, valid_until, is_active) VALUES (?,?,?,?,?,?,?,?,?)',
        [data.code, data.description, data.discount_type, data.discount_value, data.min_order_amount, data.max_uses, data.valid_from, data.valid_until, data.is_active]);
    }
    await adminLog(req.session.admin, 'coupon_save', 'coupon', id, data.code, req);
    flash(req, 'Coupon saved.');
    res.redirect('/admin/coupons');
  } catch (err) { next(err); }
});

router.post('/coupons/:id/delete', requirePermission('products.delete'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM coupons WHERE id = ?', [req.params.id]);
    res.redirect('/admin/coupons');
  } catch (err) { next(err); }
});

/* --------------------------- Pricing dashboard --------------------------- */

router.get('/pricing', requirePermission('products.view'), async (req, res, next) => {
  try {
    const [products, coupons, sizes, quoteCfg, deliveryCfgRow, pinCount, rateCount] = await Promise.all([
      db.all(
        `SELECT id, name, slug, bottle_size_id, product_kind, price_status, mrp, selling_price,
                customisation_price, carton_price, discount_type, discount_value, offer_label,
                offer_valid_until, indicative_price, price_note
         FROM products WHERE deleted_at IS NULL ORDER BY price_status, name`
      ),
      db.all('SELECT * FROM coupons ORDER BY id DESC LIMIT 10'),
      db.all('SELECT id, name, volume_ml, bottles_per_carton FROM bottle_sizes WHERE is_active = 1 AND deleted_at IS NULL ORDER BY sort_order, id'),
      require('../../lib/quotation').getConfig(),
      db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'delivery_config'"),
      db.one('SELECT COUNT(*) AS c FROM delivery_pincodes WHERE is_active = 1'),
      db.one('SELECT COUNT(*) AS c FROM delivery_rates WHERE is_active = 1'),
    ]);
    const draftCount = products.filter((p) => p.price_status !== 'published').length;
    const deliveryCfg = deliveryCfgRow && deliveryCfgRow.setting_value
      ? (() => { try { return JSON.parse(deliveryCfgRow.setting_value); } catch (_) { return {}; } })()
      : {};

    // Honest readiness check for the instant quotation. It never fills gaps —
    // it only tells the Admin exactly which commercial value is still missing.
    const quoteIssues = [];
    if (quoteCfg.min_cartons == null) quoteIssues.push('Minimum order in cartons is not configured.');
    if (quoteCfg.tax_rate == null) quoteIssues.push('Tax rate is not configured (enter 0 if no tax applies).');
    if (quoteCfg.valid_days == null) quoteIssues.push('Quotation validity in days is not configured.');
    const readiness = sizes.map((s) => {
      const filled = products.filter((p) => p.bottle_size_id === s.id && p.product_kind === 'filled');
      const published = filled.filter((p) => p.price_status === 'published');
      const product = published.find((p) => p.selling_price != null || p.carton_price != null) || published[0] || null;
      const gaps = [];
      if (!s.bottles_per_carton) gaps.push('Bottles per carton');
      if (!product) gaps.push('Published filled product');
      else {
        if (product.selling_price == null && product.carton_price == null) gaps.push('Selling or carton price');
        if (product.customisation_price == null) gaps.push('Custom label cost per bottle');
      }
      return { id: s.id, name: s.name, cartons: s.bottles_per_carton, product, gaps };
    });
    const deliveryFlags = {
      ratesArePlaceholder: deliveryCfg.ratesArePlaceholder !== false,
      pinCount: pinCount.c,
      rateCount: rateCount.c,
    };
    if (!deliveryFlags.pinCount) quoteIssues.push('No delivery PIN codes are covered yet (Admin → Delivery).');
    if (!deliveryFlags.rateCount) quoteIssues.push('No active freight rates are configured (Admin → Delivery).');

    res.render('admin/pricing', { title: 'Pricing & Offers', products, coupons, draftCount, quoteCfg, readiness, deliveryFlags, quoteIssues, query: req.query });
  } catch (err) { next(err); }
});

router.post('/pricing/quotation-settings', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      min_cartons: vInt({ required: true, min: 1, max: 100000 }),
      tax_rate: vDec({ required: true, min: 0, max: 100 }),
      valid_days: vInt({ required: true, min: 1, max: 365 }),
      tax_note: (v) => str(v, { max: 190 }),
    });
    const value = JSON.stringify({
      min_cartons: data.min_cartons, tax_rate: data.tax_rate, valid_days: data.valid_days,
      tax_note: data.tax_note || 'Tax applies only when the Admin sets a rate.',
    });
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, group_name, description) VALUES ('quotation_config', ?, 'settings', 'Automatic quotation settings')
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [value]
    );
    await adminLog(req.session.admin, 'quotation_settings', 'settings', null, `min ${data.min_cartons} cartons, tax ${data.tax_rate}%`, req);
    flash(req, 'Quotation settings saved. New quotes use them immediately.');
    res.redirect('/admin/pricing');
  } catch (err) { next(err); }
});

router.post('/pricing/:id/publish', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const p = await db.one('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ ok: false, error: 'Not found.' });
    if (p.selling_price == null && p.indicative_price == null) {
      return res.status(422).json({ ok: false, error: 'Set a real selling price first — a draft price can never publish as ₹0.' });
    }
    await db.query("UPDATE products SET price_status = 'published' WHERE id = ?", [req.params.id]);
    await adminLog(req.session.admin, 'price_publish', 'product', req.params.id, p.name, req);
    res.json({ ok: true, priceStatus: 'published' });
  } catch (err) { next(err); }
});

router.post('/pricing/:id/unpublish', requirePermission('products.edit'), async (req, res, next) => {
  try {
    await db.query("UPDATE products SET price_status = 'draft' WHERE id = ?", [req.params.id]);
    await adminLog(req.session.admin, 'price_unpublish', 'product', req.params.id, null, req);
    res.json({ ok: true, priceStatus: 'draft' });
  } catch (err) { next(err); }
});

module.exports = router;
