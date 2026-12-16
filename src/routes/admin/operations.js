'use strict';
/** Admin operations: production, inventory, batches, quality checks, complaints, recalls. */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, int: vInt, decimal: vDec, oneOf, sanitizeText } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

/* ============================== PRODUCTION ============================== */

router.get('/production', requirePermission('production.view'), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 20 });
    const total = (await db.one('SELECT COUNT(*) AS c FROM production_orders')).c;
    const [orders, stages, eligible] = await Promise.all([
      db.all(
        `SELECT po.*, o.order_number, o.status AS order_status, u.email AS customer_email
         FROM production_orders po JOIN orders o ON o.id = po.order_id JOIN users u ON u.id = o.user_id
         ORDER BY po.id DESC LIMIT ? OFFSET ?`,
        [limit, (page - 1) * limit]
      ),
      db.all('SELECT * FROM production_stages WHERE is_active = 1 ORDER BY sort_order'),
      db.all(`SELECT o.id, o.order_number, o.total, p.full_name FROM orders o
              JOIN users u ON u.id = o.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
              WHERE o.status IN ('advance_verified','production_pending') AND o.deleted_at IS NULL
              AND NOT EXISTS (SELECT 1 FROM production_orders po WHERE po.order_id = o.id) ORDER BY o.id DESC LIMIT 50`),
    ]);
    res.render('admin/production', { title: 'Production', orders, stages, eligible, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.post('/production', requirePermission('production.edit'), async (req, res, next) => {
  try {
    const orderId = parseInt(req.body.orderId, 10);
    const order = await db.one('SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL', [orderId]);
    if (!order) return res.status(404).json({ ok: false, error: 'Order not found.' });
    // HARD RULE: no production order before verified advance.
    if (!order.advance_verified_at) {
      return res.status(409).json({ ok: false, error: 'Blocked: the 50% advance has not been verified for this order.' });
    }
    const exists = await db.one('SELECT id FROM production_orders WHERE order_id = ?', [orderId]);
    if (exists) return res.status(409).json({ ok: false, error: 'A production order already exists for this order.' });
    const plannedQty = parseInt(req.body.plannedQty, 10);
    if (!Number.isFinite(plannedQty) || plannedQty < 1) return res.status(422).json({ ok: false, error: 'Planned quantity is required.' });
    const [r] = await db.query(
      `INSERT INTO production_orders (order_id, planned_qty, priority, planned_start, planned_end, notes, created_by, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'planned')`,
      [orderId, plannedQty, ['normal', 'high', 'urgent'].includes(req.body.priority) ? req.body.priority : 'normal',
        req.body.plannedStart || null, req.body.plannedEnd || null, sanitizeText(req.body.notes) || null, req.session.admin.id]
    );
    if (order.status === 'advance_verified') {
      await db.query("UPDATE orders SET status = 'production_pending' WHERE id = ?", [orderId]);
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, "advance_verified", "production_pending", "Production order created", "admin", ?)',
        [orderId, req.session.admin.id]);
    }
    await adminLog(req.session.admin, 'production_order_create', 'production_order', r.insertId, `Order ${order.order_number}`, req);
    flash(req, 'Production order created.');
    res.redirect('/admin/production');
  } catch (err) { next(err); }
});

router.get('/production/:id', requirePermission('production.view'), async (req, res, next) => {
  try {
    const po = await db.one(
      `SELECT po.*, o.order_number, o.status AS order_status FROM production_orders po
       JOIN orders o ON o.id = po.order_id WHERE po.id = ?`,
      [req.params.id]
    );
    if (!po) return res.status(404).render('admin/error', { title: 'Not found', message: 'Production order not found.', admin: req.session.admin });
    const [stages, history, batches, items] = await Promise.all([
      db.all('SELECT * FROM production_stages WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT h.*, s.name AS stage_name FROM production_stage_history h JOIN production_stages s ON s.id = h.stage_id WHERE h.production_order_id = ? ORDER BY h.id DESC', [po.id]),
      db.all('SELECT * FROM production_batches WHERE production_order_id = ? ORDER BY id DESC', [po.id]),
      db.all('SELECT * FROM order_items WHERE order_id = ?', [po.order_id]),
    ]);
    const stageState = {};
    for (const h of history) if (!stageState[h.stage_id] || h.id > stageState[h.stage_id].id) stageState[h.stage_id] = h;
    res.render('admin/production-detail', { title: `Production #${po.id}`, po, stages, stageState, history, batches, items });
  } catch (err) { next(err); }
});

router.post('/production/:id/stage', requirePermission('production.edit'), async (req, res, next) => {
  try {
    const stageId = parseInt(req.body.stageId, 10);
    const status = ['pending', 'in_progress', 'done', 'skipped'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid stage status.' });
    const po = await db.one('SELECT * FROM production_orders WHERE id = ?', [req.params.id]);
    const current = await db.one('SELECT * FROM production_stage_history WHERE production_order_id = ? AND stage_id = ? ORDER BY id DESC LIMIT 1', [po.id, stageId]);
    await db.query('INSERT INTO production_stage_history (production_order_id, stage_id, from_status, to_status, qty_affected, note, actor_id) VALUES (?,?,?,?,?,?,?)',
      [po.id, stageId, current ? current.to_status : null, status, req.body.qty ? parseInt(req.body.qty, 10) : null,
        sanitizeText(req.body.note) || null, req.session.admin.id]);

    const stage = await db.one('SELECT * FROM production_stages WHERE id = ?', [stageId]);
    if (status === 'in_progress' && po.status === 'planned') {
      await db.query("UPDATE production_orders SET status = 'in_progress', started_at = UTC_TIMESTAMP() WHERE id = ?", [po.id]);
      const order = await db.one('SELECT status FROM orders WHERE id = ?', [po.order_id]);
      if (order.status === 'production_pending') {
        await db.query("UPDATE orders SET status = 'production_started' WHERE id = ?", [po.order_id]);
        await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, "production_pending", "production_started", "Production started", "admin", ?)',
          [po.order_id, req.session.admin.id]);
      }
    }
    // Mirror key stages onto the order status for customer visibility
    const orderMirror = { filling: 'filling', capping: 'capping', 'quality-check': 'quality_check', packing: 'packaging' };
    if (status === 'in_progress' && stage && orderMirror[stage.slug]) {
      const to = orderMirror[stage.slug];
      const order = await db.one('SELECT status FROM orders WHERE id = ?', [po.order_id]);
      const chain = ['production_started', 'filling', 'capping', 'quality_check', 'packaging'];
      if (chain.indexOf(order.status) < chain.indexOf(to)) {
        await db.query('UPDATE orders SET status = ? WHERE id = ?', [to, po.order_id]);
        await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, ?, ?, ?, "admin", ?)',
          [po.order_id, order.status, to, `Stage: ${stage.name}`, req.session.admin.id]);
      }
    }
    if (status === 'done' && stage && stage.slug === 'packing') {
      await db.query("UPDATE production_orders SET status = 'completed', completed_at = UTC_TIMESTAMP(), produced_qty = planned_qty WHERE id = ?", [po.id]);
      const order = await db.one('SELECT status FROM orders WHERE id = ?', [po.order_id]);
      if (order.status !== 'packaging') {
        await db.query("UPDATE orders SET status = 'packaging' WHERE id = ?", [po.order_id]);
        await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) VALUES (?, ?, "packaging", "Packing complete", "admin", ?)',
          [po.order_id, order.status, req.session.admin.id]);
      }
    }
    await adminLog(req.session.admin, 'production_stage', 'production_order', po.id, `${stage ? stage.slug : stageId}: ${status}`, req);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/production/:id/wastage', requirePermission('production.edit'), async (req, res, next) => {
  try {
    const po = await db.one('SELECT * FROM production_orders WHERE id = ?', [req.params.id]);
    const qty = parseInt(req.body.qty, 10);
    const kind = ['wastage', 'rejection'].includes(req.body.kind) ? req.body.kind : 'wastage';
    if (!Number.isFinite(qty) || qty < 1) return res.status(422).json({ ok: false, error: 'Quantity required.' });
    if (kind === 'wastage') await db.query('UPDATE production_orders SET wastage_qty = wastage_qty + ? WHERE id = ?', [qty, po.id]);
    else await db.query('UPDATE production_orders SET rejected_qty = rejected_qty + ? WHERE id = ?', [qty, po.id]);
    await adminLog(req.session.admin, `production_${kind}`, 'production_order', po.id, `${qty} units`, req);
    flash(req, `${qty} units recorded as ${kind}.`);
    res.redirect(`/admin/production/${po.id}`);
  } catch (err) { next(err); }
});

/* ============================== INVENTORY ============================== */

router.get('/inventory', requirePermission('inventory.view'), async (req, res, next) => {
  try {
    const [items, categories, suppliers, movements, purchases, lowStock, sizes] = await Promise.all([
      db.all('SELECT i.*, c.name AS category_name, s.name AS supplier_name FROM inventory_items i LEFT JOIN inventory_categories c ON c.id = i.category_id LEFT JOIN suppliers s ON s.id = i.supplier_id WHERE i.deleted_at IS NULL ORDER BY c.name, i.name'),
      db.all('SELECT * FROM inventory_categories ORDER BY name'),
      db.all('SELECT * FROM suppliers WHERE deleted_at IS NULL ORDER BY name'),
      db.all('SELECT m.*, i.name AS item_name, i.unit FROM stock_movements m JOIN inventory_items i ON i.id = m.item_id ORDER BY m.id DESC LIMIT 40'),
      db.all('SELECT p.*, i.name AS item_name, s.name AS supplier_name FROM purchase_records p LEFT JOIN inventory_items i ON i.id = p.item_id LEFT JOIN suppliers s ON s.id = p.supplier_id ORDER BY p.id DESC LIMIT 20'),
      db.all('SELECT * FROM inventory_items WHERE is_active = 1 AND reorder_level > 0 AND current_stock <= reorder_level AND deleted_at IS NULL'),
      db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order'),
    ]);
    res.render('admin/inventory', { title: 'Inventory', items, categories, suppliers, movements, purchases, lowStock, sizes, query: req.query });
  } catch (err) { next(err); }
});

router.post('/inventory/items', requirePermission('inventory.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 190, required: true }),
      sku: (v) => str(v, { max: 80, required: true }),
      unit: (v) => str(v, { max: 30, fallback: 'pcs' }),
      category_id: vInt({ fallback: null }),
      supplier_id: vInt({ fallback: null }),
      bottle_size_id: vInt({ fallback: null }),
      opening_stock: vDec({ fallback: 0 }),
      reorder_level: vDec({ fallback: 0 }),
      is_active: (v) => ({ value: v === 'on' || v === '1' ? 1 : 0 }),
    });
    const existing = await db.one('SELECT id FROM inventory_items WHERE sku = ?', [data.sku]);
    if (existing) {
      await db.query('UPDATE inventory_items SET name=?, unit=?, category_id=?, supplier_id=?, bottle_size_id=?, reorder_level=?, is_active=? WHERE id=?',
        [data.name, data.unit, data.category_id, data.supplier_id, data.bottle_size_id, data.reorder_level, data.is_active.value ? 1 : 0, existing.id]);
    } else {
      await db.query('INSERT INTO inventory_items (name, sku, unit, category_id, supplier_id, bottle_size_id, opening_stock, current_stock, reorder_level, is_active) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [data.name, data.sku, data.unit, data.category_id, data.supplier_id, data.bottle_size_id, data.opening_stock, data.opening_stock, data.reorder_level, data.is_active.value ? 1 : 0]);
    }
    flash(req, 'Inventory item saved.');
    res.redirect('/admin/inventory');
  } catch (err) { next(err); }
});

router.post('/inventory/movements', requirePermission('inventory.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      item_id: vInt({ required: true, min: 1 }),
      direction: oneOf(['in', 'out'], { required: true }),
      qty: vDec({ required: true, min: 0.01 }),
      reason: oneOf(['purchase', 'production', 'wastage', 'rejection', 'adjustment', 'dispatch'], { required: true }),
      reference: (v) => str(v, { max: 120 }),
      note: (v) => str(v, { max: 400 }),
    });
    const item = await db.one('SELECT * FROM inventory_items WHERE id = ?', [data.item_id]);
    if (!item) return res.status(404).json({ ok: false, error: 'Item not found.' });
    const newStock = data.direction === 'in' ? Number(item.current_stock) + data.qty : Number(item.current_stock) - data.qty;
    if (newStock < 0) return res.status(409).json({ ok: false, error: `Insufficient stock (current: ${item.current_stock} ${item.unit}).` });
    await db.query('UPDATE inventory_items SET current_stock = ? WHERE id = ?', [newStock, item.id]);
    await db.query('INSERT INTO stock_movements (item_id, direction, qty, reason, reference, note, moved_by) VALUES (?,?,?,?,?,?,?)',
      [item.id, data.direction, data.qty, data.reason, data.reference || null, data.note || null, req.session.admin.id]);
    await adminLog(req.session.admin, 'stock_movement', 'inventory_item', item.id, `${data.direction} ${data.qty} (${data.reason})`, req);
    flash(req, 'Stock movement recorded.');
    res.redirect('/admin/inventory');
  } catch (err) { next(err); }
});

router.post('/inventory/suppliers', requirePermission('inventory.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 190, required: true }),
      contact_person: (v) => str(v, { max: 160 }),
      phone: (v) => str(v, { max: 25 }),
      email: (v) => str(v, { max: 190 }),
      address: (v) => str(v, { max: 400 }),
      gstin: (v) => str(v, { max: 20 }),
      supplies: (v) => str(v, { max: 255 }),
    });
    await db.query('INSERT INTO suppliers (name, contact_person, phone, email, address, gstin, supplies) VALUES (?,?,?,?,?,?,?)',
      [data.name, data.contact_person || null, data.phone || null, data.email || null, data.address || null, data.gstin || null, data.supplies || null]);
    flash(req, 'Supplier added.');
    res.redirect('/admin/inventory');
  } catch (err) { next(err); }
});

router.post('/inventory/purchases', requirePermission('inventory.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      supplier_id: vInt({ fallback: null }),
      item_id: vInt({ required: true, min: 1 }),
      po_number: (v) => str(v, { max: 60 }),
      qty: vDec({ required: true, min: 0.01 }),
      unit_price: vDec({ fallback: null }),
      invoice_no: (v) => str(v, { max: 80 }),
      notes: (v) => str(v, { max: 400 }),
    });
    const total = data.unit_price != null ? Number((data.qty * data.unit_price).toFixed(2)) : null;
    await db.query('INSERT INTO purchase_records (supplier_id, item_id, po_number, qty, unit_price, total_amount, received_at, invoice_no, notes) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(),?,?)',
      [data.supplier_id, data.item_id, data.po_number || null, data.qty, data.unit_price, total, data.invoice_no || null, data.notes || null]);
    const item = await db.one('SELECT current_stock FROM inventory_items WHERE id = ?', [data.item_id]);
    await db.query('UPDATE inventory_items SET current_stock = ? WHERE id = ?', [Number(item.current_stock) + data.qty, data.item_id]);
    await db.query('INSERT INTO stock_movements (item_id, direction, qty, reason, reference, moved_by) VALUES (?, "in", ?, "purchase", ?, ?)',
      [data.item_id, data.qty, data.po_number || data.invoice_no || null, req.session.admin.id]);
    flash(req, 'Purchase recorded and stock updated.');
    res.redirect('/admin/inventory');
  } catch (err) { next(err); }
});

/* ====================== BATCHES, QUALITY, COMPLAINTS ====================== */

router.get('/quality', requirePermission('quality.view'), async (req, res, next) => {
  try {
    const [batches, checks, labs, complaints, recalls, prodOrders] = await Promise.all([
      db.all('SELECT b.*, o.order_number FROM production_batches b LEFT JOIN production_orders po ON po.id = b.production_order_id LEFT JOIN orders o ON o.id = po.order_id ORDER BY b.id DESC LIMIT 50'),
      db.all('SELECT qc.*, b.batch_number, po.id AS po_id FROM quality_checks qc LEFT JOIN production_batches b ON b.id = qc.batch_id LEFT JOIN production_orders po ON po.id = qc.production_order_id ORDER BY qc.id DESC LIMIT 50'),
      db.all('SELECT lr.*, b.batch_number FROM laboratory_reports lr LEFT JOIN production_batches b ON b.id = lr.batch_id ORDER BY lr.id DESC LIMIT 30'),
      db.all('SELECT pc.*, b.batch_number, u.email AS customer_email FROM product_complaints pc LEFT JOIN production_batches b ON b.id = pc.batch_id LEFT JOIN users u ON u.id = pc.user_id ORDER BY pc.id DESC LIMIT 50'),
      db.all('SELECT rr.*, b.batch_number FROM recall_records rr LEFT JOIN production_batches b ON b.id = rr.batch_id ORDER BY rr.id DESC'),
      db.all('SELECT po.id, po.order_id, o.order_number FROM production_orders po JOIN orders o ON o.id = po.order_id ORDER BY po.id DESC LIMIT 50'),
    ]);
    const sizes = await db.all('SELECT id, name FROM bottle_sizes WHERE deleted_at IS NULL ORDER BY sort_order');
    res.render('admin/quality', { title: 'Quality, Batches & Complaints', batches, checks, labs, complaints, recalls, prodOrders, sizes, query: req.query });
  } catch (err) { next(err); }
});

router.post('/quality/batches', requirePermission('quality.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      production_order_id: vInt({ fallback: null }),
      bottle_size_id: vInt({ fallback: null }),
      quantity_produced: vInt({ required: true, min: 0 }),
      quantity_rejected: vInt({ fallback: 0, min: 0 }),
      manufactured_on: (v) => ({ value: v || null }),
      source_note: (v) => str(v, { max: 255 }),
      notes: (v) => str(sanitizeText(v), { max: 2000 }),
    });
    const seq = (await db.one('SELECT COUNT(*) AS c FROM production_batches')).c + 1;
    const batchNumber = `KFY-BATCH-${new Date().getUTCFullYear()}-${String(seq).padStart(4, '0')}`;
    const mfg = data.manufactured_on || new Date().toISOString().slice(0, 10);
    const bestBefore = new Date(new Date(mfg).getTime() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const [r] = await db.query(
      `INSERT INTO production_batches (batch_number, production_order_id, bottle_size_id, quantity_produced, quantity_rejected, manufactured_on, best_before, source_note, notes)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [batchNumber, data.production_order_id, data.bottle_size_id, data.quantity_produced, data.quantity_rejected, mfg, bestBefore, data.source_note || null, data.notes || null]
    );
    if (data.production_order_id) {
      const po = await db.one('SELECT order_id FROM production_orders WHERE id = ?', [data.production_order_id]);
      if (po) await db.query('INSERT IGNORE INTO batch_order_links (batch_id, order_id, qty) VALUES (?, ?, ?)', [r.insertId, po.order_id, data.quantity_produced]);
    }
    await adminLog(req.session.admin, 'batch_create', 'production_batch', r.insertId, batchNumber, req);
    flash(req, `Batch ${batchNumber} created.`);
    res.redirect('/admin/quality');
  } catch (err) { next(err); }
});

router.post('/quality/checks', requirePermission('quality.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      production_order_id: vInt({ fallback: null }),
      batch_id: vInt({ fallback: null }),
      check_type: oneOf(['raw_water', 'in_process', 'finished', 'periodic_micro'], { fallback: 'finished' }),
      result: oneOf(['pass', 'fail', 'conditional'], { fallback: 'pass' }),
      checked_by: (v) => str(v, { max: 160 }),
      lab_name: (v) => str(v, { max: 190 }),
      parameters: (v) => {
        if (!v) return { value: null };
        try { return { value: JSON.stringify(JSON.parse(v).slice(0, 50)) }; } catch (_) { return { error: 'must be JSON array of {parameter,result,unit,pass}' }; }
      },
      remarks: (v) => str(sanitizeText(v), { max: 2000 }),
    });
    await db.query(
      `INSERT INTO quality_checks (production_order_id, batch_id, check_type, parameters, result, checked_by, lab_name, remarks)
       VALUES (?,?,?,?,?,?,?,?)`,
      [data.production_order_id, data.batch_id, data.check_type, data.parameters, data.result, data.checked_by || null, data.lab_name || null, data.remarks || null]
    );
    if (data.result === 'fail' && data.batch_id) {
      await db.query("UPDATE production_batches SET status = 'quarantined' WHERE id = ?", [data.batch_id]);
    }
    await adminLog(req.session.admin, 'quality_check', 'quality_check', data.batch_id, data.result, req);
    flash(req, 'Quality check recorded.');
    res.redirect('/admin/quality');
  } catch (err) { next(err); }
});

router.post('/quality/complaints/:id', requirePermission('quality.edit'), async (req, res, next) => {
  try {
    const status = ['open', 'investigating', 'resolved', 'rejected'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    const c = await db.one('SELECT * FROM product_complaints WHERE id = ?', [req.params.id]);
    await db.query('UPDATE product_complaints SET status = ?, resolution = ?, decided_by = ?, resolved_at = IF(?, UTC_TIMESTAMP(), resolved_at) WHERE id = ?',
      [status, sanitizeText(req.body.resolution) || c.resolution, req.session.admin.id, status === 'resolved' || status === 'rejected', c.id]);
    await adminLog(req.session.admin, 'complaint_update', 'product_complaints', c.id, `${c.complaint_no}: ${status}`, req);
    flash(req, `Complaint ${c.complaint_no} marked ${status}.`);
    res.redirect('/admin/quality');
  } catch (err) { next(err); }
});

router.post('/quality/recalls', requirePermission('quality.edit'), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      batch_id: vInt({ required: true, min: 1 }),
      title: (v) => str(v, { max: 255, required: true }),
      reason: (v) => str(sanitizeText(v), { max: 4000, min: 5, required: true }),
      scope: (v) => str(v, { max: 400 }),
    });
    const [r] = await db.query('INSERT INTO recall_records (batch_id, title, reason, scope, initiated_by) VALUES (?,?,?,?,?)',
      [data.batch_id, data.title, data.reason, data.scope || null, req.session.admin.id]);
    await db.query("UPDATE production_batches SET status = 'recalled' WHERE id = ?", [data.batch_id]);
    // Quarantine linked orders
    const links = await db.all('SELECT order_id FROM batch_order_links WHERE batch_id = ?', [data.batch_id]);
    for (const l of links) {
      await db.query("UPDATE orders SET status = 'complaint' WHERE id = ? AND status NOT IN ('cancelled','delivered')", [l.order_id]);
      await db.query('INSERT INTO order_status_history (order_id, from_status, to_status, note, actor_type, actor_id) SELECT id, status, "complaint", ?, "admin", ? FROM orders WHERE id = ?',
        [`Recall initiated: ${data.title}`, req.session.admin.id, l.order_id]);
    }
    await adminLog(req.session.admin, 'recall_initiate', 'recall_records', r.insertId, data.title, req);
    flash(req, 'Recall recorded and linked orders flagged.', 'warning');
    res.redirect('/admin/quality');
  } catch (err) { next(err); }
});

module.exports = router;
