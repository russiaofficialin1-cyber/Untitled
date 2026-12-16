'use strict';
/** Shared helpers for KRYOFALCON. */
const db = require('../db');

function pagination(req, { defaultLimit = 12, maxLimit = 60 } = {}) {
  let page = parseInt(req.query.page, 10);
  let limit = parseInt(req.query.limit, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(limit) || limit < 1) limit = defaultLimit;
  if (limit > maxLimit) limit = maxLimit;
  return { page, limit, offset: (page - 1) * limit };
}

function pageMeta(total, { page, limit }) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    hasPrev: page > 1,
    hasNext: page * limit < total,
  };
}

/** Sequential document numbers: KFY-Q-2026-000123 */
async function nextNumber(table, column, prefix) {
  const year = new Date().getUTCFullYear();
  const like = `${prefix}-${year}-%`;
  const row = await db.one(
    `SELECT ${column} AS v FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`,
    [like]
  );
  let seq = 1;
  if (row && row.v) {
    const m = String(row.v).match(/(\d+)$/);
    if (m) seq = parseInt(m[1], 10) + 1;
  }
  return `${prefix}-${year}-${String(seq).padStart(5, '0')}`;
}

async function audit({ actorType = 'system', actorId = null, actorEmail = null, action, entity = null, entityId = null, summary = null, ip = null }) {
  try {
    await db.query(
      `INSERT INTO audit_logs (actor_type, actor_id, actor_email, action, entity, entity_id, summary, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [actorType, actorId, actorEmail, String(action).slice(0, 120), entity, entityId != null ? String(entityId) : null, summary ? String(summary).slice(0, 500) : null, ip]
    );
  } catch (_) { /* logging must never break a request */ }
}

async function adminLog(admin, action, entity, entityId, summary, req) {
  try {
    await db.query(
      `INSERT INTO admin_activity_logs (admin_id, action, entity, entity_id, summary, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [admin ? admin.id : null, String(action).slice(0, 120), entity, entityId != null ? String(entityId) : null,
        summary ? String(summary).slice(0, 500) : null, req ? req.ip || null : null,
        req ? String(req.get('user-agent') || '').slice(0, 255) : null]
    );
  } catch (_) { /* ignore */ }
}

function inr(amount) {
  const n = Number(amount || 0);
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(d, withTime = false) {
  if (!d) return '—';
  const date = d instanceof Date ? d : new Date(String(d).replace(' ', 'T') + (String(d).length === 19 ? 'Z' : ''));
  if (Number.isNaN(date.getTime())) return String(d);
  const options = { day: '2-digit', month: 'short', year: 'numeric' };
  if (withTime) { options.hour = '2-digit'; options.minute = '2-digit'; }
  return date.toLocaleString('en-IN', options);
}

function statusLabel(s) {
  return String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Build SET of allowed order transitions (enforces the commercial workflow). */
const ORDER_FLOW = {
  enquiry: ['design_pending', 'cancelled'],
  design_pending: ['design_review', 'cancelled'],
  design_review: ['customer_approval_pending', 'design_pending'],
  customer_approval_pending: ['quotation_pending', 'design_review', 'cancelled'],
  quotation_pending: ['advance_payment_pending', 'customer_approval_pending', 'cancelled'],
  advance_payment_pending: ['advance_verified', 'cancelled'],
  advance_verified: ['production_pending'],
  production_pending: ['production_started'],
  production_started: ['filling'],
  filling: ['capping'],
  capping: ['quality_check'],
  quality_check: ['packaging', 'complaint'],
  packaging: ['dispatch_ready'],
  dispatch_ready: ['dispatched'],
  dispatched: ['delivered', 'complaint'],
  delivered: ['complaint'],
  complaint: ['delivered', 'cancelled'],
  cancelled: [],
};

function canTransition(from, to) {
  const allowed = ORDER_FLOW[from] || [];
  return allowed.includes(to);
}

module.exports = { pagination, pageMeta, nextNumber, audit, adminLog, inr, formatDate, statusLabel, ORDER_FLOW, canTransition };
