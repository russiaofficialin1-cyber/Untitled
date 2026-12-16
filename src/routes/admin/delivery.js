'use strict';
/** Admin delivery management: zones, cities, PIN codes, rates, shipments. */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, decimal: vDec, bool: vBool, pincode: vPin } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');
const deliveryLib = require('../../lib/delivery');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

router.get('/', requirePermission('delivery.view'), async (req, res, next) => {
  try {
    const [zones, cities, rates, stats] = await Promise.all([
      db.all('SELECT * FROM delivery_zones ORDER BY sort_order'),
      db.all('SELECT c.*, z.name AS zone_name, (SELECT COUNT(*) FROM delivery_pincodes p WHERE p.city_id = c.id) AS pin_count FROM delivery_cities c LEFT JOIN delivery_zones z ON z.id = c.zone_id ORDER BY c.name'),
      db.all('SELECT r.*, z.name AS zone_name FROM delivery_rates r JOIN delivery_zones z ON z.id = r.zone_id ORDER BY z.sort_order, r.transport_type'),
      db.one('SELECT (SELECT COUNT(*) FROM delivery_pincodes) AS pins, (SELECT COUNT(*) FROM shipments) AS shipments, (SELECT COUNT(*) FROM shipments WHERE status = "dispatch_ready") AS pending_dispatch'),
    ]);
    let testResult = null;
    if (req.query.test_pin) {
      testResult = await deliveryLib.calculate({ pincode: req.query.test_pin, cartons: Number(req.query.test_cartons || 1), transportType: req.query.test_transport || 'standard', urgent: req.query.test_urgent === '1' });
    }
    const [disputes] = [await db.all('SELECT * FROM shipments ORDER BY id DESC LIMIT 20')];
    res.render('admin/delivery', { title: 'Delivery & Dispatch', zones, cities, rates, shipments: disputes, stats, testResult, query: req.query });
  } catch (err) { next(err); }
});

/* ------------------------------ Zones ------------------------------ */

router.post('/zones/save', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120, required: true }),
      slug: (v) => str(v, { max: 140, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: (v) => str(v, { max: 400 }),
      distance_min_km: vDec({ fallback: 0, dp: 1 }),
      distance_max_km: vDec({ fallback: 0, dp: 1 }),
      sort_order: vInt({ fallback: 0 }),
      is_active: vBool,
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE delivery_zones SET name=?, slug=?, description=?, distance_min_km=?, distance_max_km=?, sort_order=?, is_active=? WHERE id=?',
        [data.name, data.slug, data.description, data.distance_min_km, data.distance_max_km, data.sort_order, data.is_active.value ? 1 : 0, id]);
    } else {
      await db.query('INSERT INTO delivery_zones (name, slug, description, distance_min_km, distance_max_km, sort_order, is_active) VALUES (?,?,?,?,?,?,?)',
        [data.name, data.slug, data.description, data.distance_min_km, data.distance_max_km, data.sort_order, data.is_active.value ? 1 : 0]);
    }
    await adminLog(req.session.admin, 'delivery_zone_save', 'delivery_zone', id, data.name, req);
    flash(req, 'Zone saved.');
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

router.post('/zones/:id/delete', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    await db.query('UPDATE delivery_cities SET zone_id = NULL WHERE zone_id = ?', [req.params.id]);
    await db.query('DELETE FROM delivery_zones WHERE id = ?', [req.params.id]);
    await adminLog(req.session.admin, 'delivery_zone_delete', 'delivery_zone', req.params.id, null, req);
    flash(req, 'Zone deleted. Its cities are now unassigned.', 'info');
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

/* ------------------------------ Cities & PINs ------------------------------ */

router.post('/cities/save', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120, required: true }),
      slug: (v) => str(v, { max: 140, required: true }).value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      state: (v) => str(v, { max: 120, fallback: 'Uttar Pradesh' }),
      zone_id: vInt({ fallback: null }),
      is_remote: vBool,
      is_active: vBool,
    });
    const id = req.body.id ? parseInt(req.body.id, 10) : null;
    if (id) {
      await db.query('UPDATE delivery_cities SET name=?, slug=?, state=?, zone_id=?, is_remote=?, is_active=? WHERE id=?',
        [data.name, data.slug, data.state, data.zone_id, data.is_remote.value ? 1 : 0, data.is_active.value ? 1 : 0, id]);
    } else {
      await db.query('INSERT INTO delivery_cities (name, slug, state, zone_id, is_remote, is_active) VALUES (?,?,?,?,?,?)',
        [data.name, data.slug, data.state, data.zone_id, data.is_remote.value ? 1 : 0, data.is_active.value ? 1 : 0]);
    }
    flash(req, 'City saved.');
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

router.post('/cities/:id/pins', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    const pins = String(req.body.pincodes || '').split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^\d{6}$/.test(s));
    let added = 0;
    for (const pin of pins) {
      const [r] = await db.query('INSERT IGNORE INTO delivery_pincodes (city_id, pincode, is_active) VALUES (?, ?, 1)', [req.params.id, pin]);
      added += r.affectedRows;
    }
    flash(req, `${added} PIN code(s) added.`);
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

router.post('/pincodes/:id/delete', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM delivery_pincodes WHERE id = ?', [req.params.id]);
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

/* ------------------------------ Rates ------------------------------ */

router.post('/rates/save', requirePermission('delivery.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      zone_id: vInt({ required: true, min: 1 }),
      transport_type: oneOfSafe(req.body.transport_type),
      base_charge: vDec({ fallback: 0 }),
      per_carton_charge: vDec({ fallback: 0 }),
      per_kg_charge: vDec({ fallback: 0, dp: 3 }),
      free_cartons_from: vInt({ fallback: null, min: 1 }),
      min_charge: vDec({ fallback: 0 }),
      remote_surcharge: vDec({ fallback: 0 }),
      urgent_surcharge_pct: vDec({ fallback: 0 }),
      loading_unloading_per_carton: vDec({ fallback: 0 }),
      eta_days_min: vInt({ fallback: 1, min: 0 }),
      eta_days_max: vInt({ fallback: 3, min: 0 }),
      is_active: vBool,
    });
    await db.query(
      `INSERT INTO delivery_rates (zone_id, transport_type, base_charge, per_carton_charge, per_kg_charge, free_cartons_from,
         min_charge, remote_surcharge, urgent_surcharge_pct, loading_unloading_per_carton, eta_days_min, eta_days_max, is_active)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE base_charge=VALUES(base_charge), per_carton_charge=VALUES(per_carton_charge),
         per_kg_charge=VALUES(per_kg_charge), free_cartons_from=VALUES(free_cartons_from), min_charge=VALUES(min_charge),
         remote_surcharge=VALUES(remote_surcharge), urgent_surcharge_pct=VALUES(urgent_surcharge_pct),
         loading_unloading_per_carton=VALUES(loading_unloading_per_carton), eta_days_min=VALUES(eta_days_min),
         eta_days_max=VALUES(eta_days_max), is_active=VALUES(is_active)`,
      [data.zone_id, data.transport_type, data.base_charge, data.per_carton_charge, data.per_kg_charge, data.free_cartons_from,
        data.min_charge, data.remote_surcharge, data.urgent_surcharge_pct, data.loading_unloading_per_carton,
        data.eta_days_min, data.eta_days_max, data.is_active.value ? 1 : 0]
    );
    await adminLog(req.session.admin, 'delivery_rate_save', 'delivery_rate', data.zone_id, data.transport_type, req);
    flash(req, 'Rate saved — the calculator now uses it immediately.');
    res.redirect('/admin/delivery');
  } catch (err) { next(err); }
});

function oneOfSafe(v) {
  const allowed = ['standard', 'dedicated', 'premium'];
  return { value: allowed.includes(v) ? v : 'standard' };
}

/* ------------------------------ Shipments ------------------------------ */

router.post('/shipments', requirePermission('orders.edit'), async (req, res, next) => {
  try {
    const orderId = parseInt(req.body.orderId, 10);
    const order = await db.one('SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL', [orderId]);
    if (!order) return res.status(404).json({ ok: false, error: 'Order not found.' });
    if (!['packaging', 'dispatch_ready'].includes(order.status)) {
      return res.status(409).json({ ok: false, error: 'Shipments can be created once an order reaches packaging/dispatch ready.' });
    }
    const seq = (await db.one('SELECT COUNT(*) AS c FROM shipments')).c + 1;
    const shipmentNo = `KFY-SHP-${new Date().getUTCFullYear()}-${String(seq).padStart(5, '0')}`;
    const [r] = await db.query(
      `INSERT INTO shipments (shipment_number, order_id, transport_type, vehicle_no, driver_name, driver_phone, courier_name, tracking_ref, total_cartons, total_weight_kg, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dispatch_ready')`,
      [shipmentNo, orderId, String(req.body.transportType || 'standard').slice(0, 30), String(req.body.vehicleNo || '').slice(0, 40) || null,
        String(req.body.driverName || '').slice(0, 120) || null, String(req.body.driverPhone || '').slice(0, 25) || null,
        String(req.body.courierName || '').slice(0, 120) || null, String(req.body.trackingRef || '').slice(0, 120) || null,
        parseInt(req.body.cartons, 10) || 0, Number(req.body.weightKg) || null, String(req.body.notes || '').slice(0, 500) || null]
    );
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
    for (const it of items) {
      await db.query('INSERT INTO shipment_items (shipment_id, order_item_id, description, cartons, units) VALUES (?, ?, ?, ?, ?)',
        [r.insertId, it.id, it.description, Math.ceil(it.quantity / 24), it.quantity]);
    }
    await db.query('INSERT INTO delivery_status_history (shipment_id, to_status, note) VALUES (?, "dispatch_ready", "Shipment created")', [r.insertId]);
    await adminLog(req.session.admin, 'shipment_create', 'shipment', r.insertId, shipmentNo, req);
    flash(req, `Shipment ${shipmentNo} created.`);
    res.redirect(`/admin/orders/${orderId}`);
  } catch (err) { next(err); }
});

router.post('/shipments/:id/status', requirePermission('orders.edit'), async (req, res, next) => {
  try {
    const allowed = ['dispatch_ready', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'returned'];
    const to = allowed.includes(req.body.status) ? req.body.status : null;
    if (!to) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    const s = await db.one('SELECT * FROM shipments WHERE id = ?', [req.params.id]);
    await db.query('UPDATE shipments SET status = ?, dispatched_at = IF(? = "dispatched", UTC_TIMESTAMP(), dispatched_at), delivered_at = IF(? = "delivered", UTC_TIMESTAMP(), delivered_at) WHERE id = ?',
      [to, to, to, s.id]);
    await db.query('INSERT INTO delivery_status_history (shipment_id, from_status, to_status, note) VALUES (?, ?, ?, ?)',
      [s.id, s.status, to, String(req.body.note || '').slice(0, 400) || null]);
    if (to === 'delivered') {
      await db.query("UPDATE orders SET status = 'delivered', delivered_at = UTC_TIMESTAMP() WHERE id = ? AND status = 'dispatched'", [s.order_id]);
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, "dispatched", "delivered", "Shipment delivered", "admin", ?)',
        [s.order_id, req.session.admin.id]);
    }
    await adminLog(req.session.admin, 'shipment_status', 'shipment', s.id, `${s.status} → ${to}`, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
