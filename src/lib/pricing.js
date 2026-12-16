'use strict';
/**
 * Pricing engine — every price is admin-controlled.
 * price_status !== 'published'  =>  price is "on request" (never ₹0 shown).
 */
const db = require('../db');

function money(v) { return v == null ? null : Number(Number(v).toFixed(2)); }

/** Resolve the effective unit price for a product at a given quantity. */
function resolveUnitPrice(product, qty = 1, slabs = []) {
  if (!product || product.price_status !== 'published') return null;
  let base = null;
  const slab = slabs
    .filter((s) => qty >= s.min_qty && (s.max_qty == null || qty <= s.max_qty))
    .sort((a, b) => b.min_qty - a.min_qty)[0];
  if (slab && slab.unit_price != null) base = Number(slab.unit_price);
  else if (product.selling_price != null) base = Number(product.selling_price);
  else if (product.indicative_price != null) base = Number(product.indicative_price);
  if (base == null) return null;

  if (product.discount_type === 'percent' && product.discount_value) {
    base = base * (1 - Number(product.discount_value) / 100);
  } else if (product.discount_type === 'flat' && product.discount_value) {
    base = Math.max(0, base - Number(product.discount_value));
  }
  return money(base);
}

/** Price breakdown for a cart/quote line. */
function lineTotal({ unitPrice, qty, customisationPrice = 0 }) {
  if (unitPrice == null) return null;
  return money((unitPrice + Number(customisationPrice || 0)) * qty);
}

function couponDiscount(coupon, subtotal) {
  if (!coupon) return 0;
  const now = new Date();
  if (!coupon.is_active) return 0;
  if (coupon.valid_from && new Date(coupon.valid_from) > now) return 0;
  if (coupon.valid_until && new Date(coupon.valid_until) < now) return 0;
  if (coupon.max_uses && coupon.used_count >= coupon.max_uses) return 0;
  if (subtotal < Number(coupon.min_order_amount || 0)) return 0;
  let disc = coupon.discount_type === 'percent'
    ? subtotal * (Number(coupon.discount_value) / 100)
    : Number(coupon.discount_value);
  return money(Math.min(disc, subtotal));
}

/** Build a full cart quote: lines, subtotal, discount, delivery (estimate), tax, total. */
async function priceCart(cartId, { deliveryCharge = 0, taxRate = 0 } = {}) {
  const rows = await db.all(
    `SELECT ci.*, p.name, p.price_status, p.selling_price, p.indicative_price, p.discount_type, p.discount_value,
            p.customisation_price, p.carton_qty, bs.name AS size_name
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     LEFT JOIN bottle_sizes bs ON bs.id = ci.bottle_size_id
     WHERE ci.cart_id = ?`,
    [cartId]
  );
  const lines = [];
  let subtotal = 0;
  let anyOnRequest = false;
  for (const r of rows) {
    const slabs = await db.all('SELECT * FROM quantity_slabs WHERE product_id = ? ORDER BY min_qty', [r.product_id]);
    const unit = resolveUnitPrice(r, r.qty, slabs);
    const custom = r.label_type === 'custom_label' && r.unit_price_snapshot == null ? 0 : 0;
    if (unit == null) { anyOnRequest = true; }
    const amount = unit == null ? null : (unit + custom) * r.qty;
    if (amount != null) subtotal += amount;
    lines.push({
      id: r.id, productId: r.product_id, name: r.name, sizeName: r.size_name,
      qty: r.qty, labelType: r.label_type, unitPrice: unit, amount, designId: r.design_id,
      priceOnRequest: unit == null,
      cartons: r.carton_qty ? Math.ceil(r.qty / r.carton_qty) : null,
    });
  }
  const cart = await db.one('SELECT coupon_id FROM carts WHERE id = ?', [cartId]);
  let coupon = null;
  if (cart && cart.coupon_id) coupon = await db.one('SELECT * FROM coupons WHERE id = ?', [cart.coupon_id]);
  const discount = couponDiscount(coupon, subtotal);
  const afterDiscount = subtotal - discount;
  const tax = money(afterDiscount * (Number(taxRate) / 100));
  const total = money(afterDiscount + Number(deliveryCharge || 0) + tax);
  return {
    lines, subtotal: money(subtotal), anyOnRequest,
    coupon: coupon ? { code: coupon.code, discount } : null,
    discount, deliveryCharge: Number(deliveryCharge || 0), taxRate: Number(taxRate), tax,
    total: anyOnRequest ? null : total,
    note: anyOnRequest ? 'Some items are price-on-request — the final total appears on your written quotation.' : 'Estimate only — final prices are confirmed on your quotation.',
  };
}

module.exports = { resolveUnitPrice, lineTotal, couponDiscount, priceCart, money };
