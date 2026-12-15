'use strict';
/** Customer quotation API: instant estimate and saved quotation request. */
const express = require('express');
const db = require('../../db');
const quotation = require('../../lib/quotation');
const { requireCustomer } = require('../../middleware/auth');
const { validate, int: vInt, str, pincode: vPin } = require('../../middleware/validate');
const { nextNumber, audit } = require('../../lib/utils');

const router = express.Router();

function input(body) {
  return validate(body, {
    sizeId: vInt({ required: true, min: 1 }),
    cartons: vInt({ required: true, min: 1, max: 100000 }),
    pincode: vPin,
    transportType: (v) => ({ value: ['standard', 'dedicated', 'premium'].includes(v) ? v : 'standard' }),
    customLabel: (v) => ({ value: v === true || v === 'true' || v === '1' || v === 'on' }),
    notes: (v) => str(v, { max: 1000 }),
  });
}

router.get('/options', async (req, res, next) => {
  try {
    const [sizes, cfg] = await Promise.all([
      db.all(`SELECT id, name, volume_ml, bottles_per_carton, image_path, image_status
              FROM bottle_sizes WHERE is_active = 1 AND deleted_at IS NULL ORDER BY sort_order`),
      quotation.getConfig(),
    ]);
    res.json({ ok: true, sizes, config: cfg });
  } catch (err) { next(err); }
});

router.post('/estimate', async (req, res, next) => {
  try {
    const body = input(req.body);
    const result = await quotation.build({ ...body, urgent: false });
    res.status(result.ok ? 200 : 422).json(result);
  } catch (err) { next(err); }
});

router.post('/request', requireCustomer, async (req, res, next) => {
  try {
    const body = input(req.body);
    if (!body.pincode) return res.status(422).json({ ok: false, error: 'Enter your delivery PIN code so freight can be confirmed.' });
    const result = await quotation.build({ ...body, urgent: false });
    if (!result.ok) return res.status(422).json(result);
    if (!result.ready) return res.status(422).json({ ...result, error: result.message });

    const cfg = await quotation.getConfig();
    const quoteNumber = await nextNumber('quotations', 'quote_number', 'KFY-Q');
    const validUntil = new Date(Date.now() + cfg.valid_days * 86400000).toISOString().slice(0, 10);
    const notes = [
      `${result.cartons} cartons × ${result.bottlesPerCarton} bottles = ${result.bottles} bottles`,
      result.customLabel ? 'Custom label included' : 'Plain label',
      `Delivery PIN ${result.pincode}${result.freightInfo && result.freightInfo.etaDays ? ` · ETA ${result.freightInfo.etaDays} days` : ''}`,
      body.notes || '',
    ].filter(Boolean).join('\n');

    const [r] = await db.query(
      `INSERT INTO quotations (quote_number, user_id, status, valid_until, subtotal, discount_type, discount_value,
         discount_amount, freight, other_charges, other_charges_label, tax_rate, tax_amount, total, notes, created_by)
       VALUES (?, ?, 'requested', ?, ?, 'percent', 0, ?, ?, ?, NULL, ?, ?, ?, ?, NULL)`,
      // `goods` already includes the custom-label cost per bottle, so the
      // separate other-charges column must stay zero to avoid counting it twice.
      [quoteNumber, req.session.userId, validUntil, result.goods, result.discount, result.freight,
        0, result.taxRate, result.tax, result.total, notes]
    );
    await db.query(
      `INSERT INTO quotation_items (quotation_id, bottle_size_id, description, label_type, quantity, unit, unit_price, amount, sort_order)
       VALUES (?, ?, ?, ?, ?, 'carton', ?, ?, 0)`,
      [r.insertId, result.size.id, `${result.product.name} — ${result.size.name}`,
        result.customLabel ? 'custom_label' : 'plain', result.cartons, result.unitPrice, result.goods]
    );
    const snapshot = {
      quoteNumber, createdAt: new Date().toISOString(), config: cfg, estimate: result,
      product: result.product, size: result.size,
    };
    await db.query('INSERT INTO quotation_revisions (quotation_id, revision, snapshot, reason) VALUES (?, 1, ?, ?)',
      [r.insertId, JSON.stringify(snapshot), 'Automatic quotation request']);
    await audit({ actorType: 'customer', actorId: req.session.userId, action: 'quotation_request', entity: 'quotation', entityId: r.insertId, ip: req.ip });

    res.json({ ok: true, id: r.insertId, quoteNumber, total: result.total, message: 'Quotation request saved. You can see it in My Dashboard → Quotations.' });
  } catch (err) { next(err); }
});

module.exports = router;
