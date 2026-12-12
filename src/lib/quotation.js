'use strict';
/**
 * Automatic quotation engine.
 * Uses only Admin-configured data: published product price, bottles per carton,
 * discount, tax, customisation cost, minimum cartons and delivery rates.
 * If a required value is missing the result says what the Admin must configure;
 * it never returns an invented price.
 */
const db = require('../db');
const delivery = require('./delivery');
const pricing = require('./pricing');

const DEFAULTS = { min_cartons: 20, tax_rate: 0, valid_days: 7 };

async function getConfig() {
  const row = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'quotation_config'");
  let cfg = {};
  if (row && row.setting_value) {
    try { cfg = JSON.parse(row.setting_value); } catch (_) { cfg = {}; }
  }
  return {
    min_cartons: Number.isFinite(Number(cfg.min_cartons)) && Number(cfg.min_cartons) > 0 ? Number(cfg.min_cartons) : DEFAULTS.min_cartons,
    tax_rate: Number.isFinite(Number(cfg.tax_rate)) ? Number(cfg.tax_rate) : DEFAULTS.tax_rate,
    valid_days: Number.isFinite(Number(cfg.valid_days)) && Number(cfg.valid_days) > 0 ? Number(cfg.valid_days) : DEFAULTS.valid_days,
    tax_note: cfg.tax_note || null,
  };
}

function money(v) { return v == null ? null : Number(Number(v).toFixed(2)); }

async function findProduct(sizeId) {
  return db.one(
    `SELECT * FROM products
     WHERE bottle_size_id = ? AND product_kind = 'filled' AND deleted_at IS NULL AND is_available = 1
       AND price_status = 'published'
     ORDER BY (selling_price IS NULL AND carton_price IS NULL) ASC, sort_order, id LIMIT 1`,
    [sizeId]
  );
}

/**
 * Build a quote. Returns { ready, missing, belowMinimum, ... }.
 * `pincode` is optional for an estimate but required for a saved request.
 */
async function build(input) {
  const cfg = await getConfig();
  const cartons = Number(input.cartons);
  const sizeId = Number(input.sizeId);
  const missing = [];

  if (!Number.isInteger(cartons) || cartons < 1) {
    return { ok: false, ready: false, error: 'Enter a whole number of cartons (at least 1).' };
  }
  const size = await db.one('SELECT * FROM bottle_sizes WHERE id = ? AND is_active = 1 AND deleted_at IS NULL', [sizeId]);
  if (!size) return { ok: false, ready: false, error: 'Choose an active bottle size.' };

  const perCarton = Number(size.bottles_per_carton);
  if (!Number.isFinite(perCarton) || perCarton < 1) {
    missing.push(`Bottles per carton for ${size.name} (Admin → Bottle Sizes)`);
  }

  const product = await findProduct(size.id);
  if (!product) missing.push(`A published filled product and price for ${size.name} (Admin → Catalogue / Pricing)`);

  let unitPrice = null;
  if (product) {
    const bottles = perCarton > 0 ? cartons * perCarton : 0;
    const slabs = await db.all('SELECT * FROM quantity_slabs WHERE product_id = ? ORDER BY min_qty', [product.id]);
    unitPrice = pricing.resolveUnitPrice(product, bottles || 1, slabs);
    if (unitPrice == null && product.carton_price != null && perCarton > 0) {
      unitPrice = money(Number(product.carton_price) / perCarton);
    }
    if (unitPrice == null) missing.push(`A real selling price for ${size.name} (Admin → Pricing)`);
  }

  let customCost = 0;
  if (input.customLabel) {
    if (product && product.customisation_price != null) customCost = Number(product.customisation_price);
    else missing.push(`Custom label cost for ${size.name} (Admin → Catalogue)`);
  }

  const minCartons = cfg.min_cartons;
  const belowMinimum = cartons < minCartons;
  const bottles = perCarton > 0 ? cartons * perCarton : null;

  let goods = null;
  let discount = 0;
  if (unitPrice != null && bottles != null) {
    goods = money((unitPrice + customCost) * bottles);
    discount = product.discount_type === 'percent' && product.discount_value
      ? money(goods * (Number(product.discount_value) / 100))
      : 0;
  }
  const afterDiscount = goods == null ? null : money(goods - discount);

  let freight = null;
  let freightInfo = null;
  let pincodeMessage = null;
  if (input.pincode) {
    freightInfo = await delivery.calculate({
      pincode: input.pincode,
      cartons,
      transportType: input.transportType || 'standard',
      urgent: !!input.urgent,
    });
    if (freightInfo.available) freight = Number(freightInfo.estimatedCharge);
    else pincodeMessage = freightInfo.message || 'Please contact us to confirm delivery availability and charges.';
  } else {
    pincodeMessage = 'Enter a PIN code to include freight.';
  }

  const taxable = afterDiscount == null ? null : afterDiscount + Number(freight || 0);
  const tax = taxable == null ? null : money(taxable * (cfg.tax_rate / 100));
  const total = taxable == null || freight == null ? null : money(taxable + tax);

  const ready = missing.length === 0 && !belowMinimum && total != null;
  return {
    ok: true,
    ready,
    missing,
    belowMinimum,
    minCartons,
    taxRate: cfg.tax_rate,
    taxNote: cfg.tax_note,
    size: { id: size.id, name: size.name, volume_ml: size.volume_ml },
    cartons,
    bottlesPerCarton: perCarton > 0 ? perCarton : null,
    bottles,
    product: product ? { id: product.id, name: product.name, sku: product.sku } : null,
    customLabel: !!input.customLabel,
    customCost: customCost || 0,
    unitPrice,
    goods,
    discount,
    afterDiscount,
    freight,
    freightInfo,
    pincode: input.pincode || null,
    pincodeMessage,
    tax,
    total,
    message: missing.length
      ? 'This quote cannot be calculated until the Admin configures the missing values.'
      : belowMinimum
        ? `Minimum order is ${minCartons} cartons.`
        : total == null
          ? (pincodeMessage || 'Freight is not configured for this PIN code. Please contact us to confirm delivery availability and charges.')
          : 'Automatic estimate from Admin-configured prices. Final confirmation follows on the written quotation.',
  };
}

module.exports = { build, getConfig, DEFAULTS };
