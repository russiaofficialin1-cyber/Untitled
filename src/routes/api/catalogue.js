'use strict';
/** Internal REST API: catalogue, cart, favourites, coupons, delivery. */
const express = require('express');
const db = require('../../db');
const pricing = require('../../lib/pricing');
const deliveryLib = require('../../lib/delivery');
const { requireCustomer } = require('../../middleware/auth');
const { validate, str, int: vInt, oneOf, sanitizeText } = require('../../middleware/validate');
const { nextNumber, audit } = require('../../lib/utils');
const emailLib = require('../../lib/email');
const config = require('../../config');

const router = express.Router();

function displayPrice(product) {
  if (product.price_status !== 'published' || product.selling_price == null) {
    return { state: 'on_request', label: 'Price on request', value: null };
  }
  return { state: 'published', label: null, value: Number(product.selling_price) };
}

/* ------------------------------ Products ------------------------------ */

router.get('/products', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const where = ['p.deleted_at IS NULL', 'p.is_available = 1'];
    const params = [];
    if (req.query.category) { where.push('c.slug = ?'); params.push(String(req.query.category)); }
    if (req.query.kind) { where.push('p.product_kind = ?'); params.push(String(req.query.kind)); }
    if (req.query.q) { where.push('(p.name LIKE ? OR p.short_desc LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM products p LEFT JOIN product_categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`, params)).c;
    const rows = await db.all(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug, bs.name AS size_name, bs.badge_text,
              (SELECT file_path FROM product_media pm WHERE pm.product_id = p.id AND pm.media_type='image' ORDER BY pm.is_primary DESC, pm.sort_order LIMIT 1) AS primary_image
       FROM products p LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
       WHERE ${where.join(' AND ')} ORDER BY p.is_featured DESC, p.sort_order, p.id LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.json({
      ok: true,
      items: rows.map((p) => ({ ...p, price: displayPrice(p), specifications: p.specifications ? (typeof p.specifications === 'string' ? JSON.parse(p.specifications) : p.specifications) : null })),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) { next(err); }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const p = await db.one(
      `SELECT p.*, c.name AS category_name, bs.name AS size_name, bs.badge_text, bs.label_width_mm, bs.label_height_mm
       FROM products p LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
       WHERE p.slug = ? AND p.deleted_at IS NULL`,
      [req.params.slug]
    );
    if (!p) return res.status(404).json({ ok: false, error: 'Product not found.' });
    const [media, slabs] = await Promise.all([
      db.all('SELECT * FROM product_media WHERE product_id = ? ORDER BY is_primary DESC, sort_order', [p.id]),
      db.all('SELECT * FROM quantity_slabs WHERE product_id = ? ORDER BY min_qty', [p.id]),
    ]);
    const preview = pricing.resolveUnitPrice(p, p.moq_units || 1, slabs);
    res.json({ ok: true, product: { ...p, price: displayPrice(p), slabs, media, moqPricePreview: preview } });
  } catch (err) { next(err); }
});

/* ------------------------------ Cart ------------------------------ */

async function getOrCreateCart(userId) {
  let cart = await db.one('SELECT * FROM carts WHERE user_id = ?', [userId]);
  if (!cart) {
    const [r] = await db.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
    cart = { id: r.insertId, user_id: userId, coupon_id: null };
  }
  return cart;
}

router.get('/cart', requireCustomer, async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req.session.userId);
    const priced = await pricing.priceCart(cart.id, {});
    res.json({ ok: true, cartId: cart.id, ...priced });
  } catch (err) { next(err); }
});

router.post('/cart/items', requireCustomer, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      productId: vInt({ required: true, min: 1 }),
      qty: vInt({ required: true, min: 1, max: 1000000 }),
      labelType: oneOf(['plain', 'custom_label'], { fallback: 'plain' }),
      designId: vInt({ fallback: null }),
      bottleSizeId: vInt({ fallback: null }),
      notes: (v) => str(v, { max: 400 }),
    });
    const product = await db.one('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL AND is_available = 1', [data.productId]);
    if (!product) return res.status(404).json({ ok: false, error: 'Product not available.' });
    if (product.product_kind === 'bottle_design' && !product.allow_direct_purchase) {
      return res.status(422).json({ ok: false, error: 'This is a bottle design reference. Choose a filled product or request a custom quotation.' });
    }
    if (product.moq_units && data.qty < product.moq_units && product.allow_direct_purchase) {
      return res.status(422).json({ ok: false, error: `Minimum order quantity is ${product.moq_units} bottles.` });
    }
    if (data.designId) {
      const design = await db.one('SELECT id, user_id FROM custom_designs WHERE id = ? AND deleted_at IS NULL', [data.designId]);
      if (!design || design.user_id !== req.session.userId) return res.status(403).json({ ok: false, error: 'Design not found.' });
    }
    const cart = await getOrCreateCart(req.session.userId);
    const [r] = await db.query(
      'INSERT INTO cart_items (cart_id, product_id, bottle_size_id, design_id, qty, label_type, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [cart.id, data.productId, data.bottleSizeId || product.bottle_size_id, data.designId || null, data.qty, data.labelType, data.notes || null]
    );
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'cart_add', entity: 'product', entityId: data.productId, ip: req.ip });
    const priced = await pricing.priceCart(cart.id, {});
    res.json({ ok: true, itemId: r.insertId, ...priced });
  } catch (err) { next(err); }
});

router.put('/cart/items/:id', requireCustomer, async (req, res, next) => {
  try {
    const qty = parseInt(req.body.qty, 10);
    if (!Number.isInteger(qty) || qty < 1) return res.status(422).json({ ok: false, error: 'Quantity must be at least 1.' });
    const cart = await getOrCreateCart(req.session.userId);
    const [r] = await db.query('UPDATE cart_items SET qty = ? WHERE id = ? AND cart_id = ?', [qty, req.params.id, cart.id]);
    if (!r.affectedRows) return res.status(404).json({ ok: false, error: 'Cart item not found.' });
    const priced = await pricing.priceCart(cart.id, {});
    res.json({ ok: true, ...priced });
  } catch (err) { next(err); }
});

router.delete('/cart/items/:id', requireCustomer, async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req.session.userId);
    await db.query('DELETE FROM cart_items WHERE id = ? AND cart_id = ?', [req.params.id, cart.id]);
    const priced = await pricing.priceCart(cart.id, {});
    res.json({ ok: true, ...priced });
  } catch (err) { next(err); }
});

router.post('/cart/coupon', requireCustomer, async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    const coupon = await db.one('SELECT * FROM coupons WHERE code = ?', [code]);
    const cart = await getOrCreateCart(req.session.userId);
    const subtotal = (await pricing.priceCart(cart.id, {})).subtotal;
    if (!coupon) return res.status(422).json({ ok: false, error: 'Invalid coupon code.' });
    const disc = pricing.couponDiscount(coupon, subtotal);
    if (disc <= 0 && subtotal > 0) return res.status(422).json({ ok: false, error: 'This coupon is not applicable to your current order.' });
    await db.query('UPDATE carts SET coupon_id = ? WHERE id = ?', [coupon.id, cart.id]);
    const priced = await pricing.priceCart(cart.id, {});
    res.json({ ok: true, ...priced });
  } catch (err) { next(err); }
});

router.delete('/cart/coupon', requireCustomer, async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req.session.userId);
    await db.query('UPDATE carts SET coupon_id = NULL WHERE id = ?', [cart.id]);
    res.json({ ok: true, ...(await pricing.priceCart(cart.id, {})) });
  } catch (err) { next(err); }
});

/** Cart converts to a bulk quotation request (no gateway at launch). */
router.post('/cart/quote', requireCustomer, async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req.session.userId);
    const priced = await pricing.priceCart(cart.id, {});
    if (!priced.lines.length) return res.status(422).json({ ok: false, error: 'Your cart is empty.' });
    const deliveryInput = validate(req.body, {
      pincode: require('../../middleware/validate').pincode,
      transportType: (v) => ({ value: ['standard', 'dedicated'].includes(v) ? v : 'standard' }),
      urgent: (v) => ({ value: v === true || v === 'true' || v === '1' }),
      message: (v) => str(sanitizeText(v), { max: 2000 }),
    });
    let deliveryEstimate = null;
    if (deliveryInput.pincode) deliveryEstimate = await deliveryLib.calculate({ pincode: deliveryInput.pincode, cartons: priced.lines.reduce((s, l) => s + (l.cartons || 0), 0), transportType: deliveryInput.transportType, urgent: deliveryInput.urgent });

    const summary = priced.lines.map((l) => `${l.name}${l.sizeName ? ' ' + l.sizeName : ''} × ${l.qty} (${l.labelType})`).join('\n');
    const [result] = await db.query(
      `INSERT INTO enquiries (user_id, type, subject, message, contact_name, contact_email, pincode, quantity_hint, source)
       VALUES (?, 'bulk', ?, ?, (SELECT full_name FROM user_profiles WHERE user_id = ? LIMIT 1), ?, ?, ?, 'cart')`,
      [req.session.userId, 'Cart quotation request', `${summary}\n\nDelivery PIN: ${deliveryInput.pincode || 'to be confirmed'}\n${deliveryInput.message || ''}`,
        req.session.userId, req.session.user.email, deliveryInput.pincode || null,
        priced.lines.reduce((s, l) => s + l.qty, 0) + ' bottles']
    );
    const ref = await nextNumber('enquiries', 'id', 'KFY-ENQ');
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'cart_quote_request', entity: 'enquiry', entityId: result.insertId, ip: req.ip });
    res.json({ ok: true, reference: ref, message: 'Your quotation request has been sent — our team will reply with a written quotation.', delivery: deliveryEstimate });
  } catch (err) { next(err); }
});

/* ------------------------------ Favourites ------------------------------ */

router.get('/favourites', requireCustomer, async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT p.id, p.name, p.slug, p.price_status, p.selling_price FROM favourites f
       JOIN products p ON p.id = f.product_id WHERE f.user_id = ? AND p.deleted_at IS NULL`,
      [req.session.userId]
    );
    res.json({ ok: true, items: rows.map((p) => ({ ...p, price: displayPrice(p) })) });
  } catch (err) { next(err); }
});

router.post('/favourites/:productId', requireCustomer, async (req, res, next) => {
  try {
    await db.query('INSERT IGNORE INTO favourites (user_id, product_id) VALUES (?, ?)', [req.session.userId, req.params.productId]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/favourites/:productId', requireCustomer, async (req, res, next) => {
  try {
    await db.query('DELETE FROM favourites WHERE user_id = ? AND product_id = ?', [req.session.userId, req.params.productId]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------ Delivery ------------------------------ */

router.post('/delivery/estimate', async (req, res, next) => {
  try {
    const result = await deliveryLib.calculate({
      pincode: req.body.pincode,
      cartons: Number(req.body.cartons || 0),
      weightKg: Number(req.body.weightKg || 0),
      transportType: req.body.transportType,
      urgent: req.body.urgent === true || req.body.urgent === 'true',
      loadingUnloading: req.body.loadingUnloading === true || req.body.loadingUnloading === 'true',
    });
    res.json(result);
  } catch (err) { next(err); }
});

module.exports = router;
