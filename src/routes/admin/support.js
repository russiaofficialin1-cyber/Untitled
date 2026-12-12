'use strict';
/** Admin → Support Inbox: website conversations, replies, status, phone settings. */
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { validate, str, phone: vPhone, bool } = require('../../middleware/validate');
const { adminLog, pagination, pageMeta } = require('../../lib/utils');

const router = express.Router();
function flash(req, text, type = 'success') { req.session.notice = { type, text }; }

router.get('/', requirePermission(['crm.view', 'customers.view']), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req, { defaultLimit: 25 });
    const where = ['1=1'];
    const params = [];
    if (req.query.status) { where.push('c.status = ?'); params.push(req.query.status); }
    if (req.query.q) {
      where.push('(c.ticket_number LIKE ? OR c.guest_email LIKE ? OR c.guest_name LIKE ? OR u.email LIKE ? OR u.uid LIKE ?)');
      const q = `%${req.query.q}%`;
      params.push(q, q, q, q, q);
    }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM support_conversations c LEFT JOIN users u ON u.id = c.user_id WHERE ${where.join(' AND ')}`, params)).c;
    const conversations = await db.all(
      `SELECT c.*, u.uid, u.email AS account_email, p.full_name AS account_name,
              (SELECT body FROM support_messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_body,
              (SELECT COUNT(*) FROM support_messages m WHERE m.conversation_id = c.id AND m.sender_type = 'customer' AND m.is_read = 0) AS unread
       FROM support_conversations c
       LEFT JOIN users u ON u.id = c.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    let open = null;
    let messages = [];
    if (req.query.id) {
      open = await db.one(
        `SELECT c.*, u.uid, u.email AS account_email, p.full_name AS account_name, p.phone AS account_phone
         FROM support_conversations c LEFT JOIN users u ON u.id = c.user_id
         LEFT JOIN user_profiles p ON p.user_id = u.id WHERE c.id = ?`, [req.query.id]);
      if (open) {
        messages = await db.all('SELECT * FROM support_messages WHERE conversation_id = ? ORDER BY id', [open.id]);
        await db.query("UPDATE support_messages SET is_read = 1 WHERE conversation_id = ? AND sender_type = 'customer'", [open.id]);
      }
    }
    const settings = await db.one('SELECT * FROM support_settings WHERE id = 1');
    res.render('admin/support', { title: 'Support Inbox', conversations, open, messages, settings, meta: pageMeta(total, { page, limit }), query: req.query });
  } catch (err) { next(err); }
});

router.post('/:id/reply', requirePermission(['crm.edit', 'customers.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, { message: (v) => str(v, { max: 4000, min: 1, required: true }) });
    const conv = await db.one('SELECT * FROM support_conversations WHERE id = ?', [req.params.id]);
    if (!conv) return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    await db.query('INSERT INTO support_messages (conversation_id, sender_type, sender_id, body, is_read) VALUES (?, "admin", ?, ?, 1)',
      [conv.id, req.session.admin.id, data.message]);
    await db.query("UPDATE support_conversations SET status = 'pending', last_message_at = UTC_TIMESTAMP() WHERE id = ?", [conv.id]);
    if (conv.user_id) {
      await db.query('INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)',
        [conv.user_id, 'Support reply', data.message.slice(0, 400), '/dashboard/support']);
    }
    await adminLog(req.session.admin, 'support_reply', 'support_conversation', conv.id, conv.ticket_number, req);
    flash(req, 'Reply sent to the customer chat.');
    res.redirect(`/admin/support?id=${conv.id}`);
  } catch (err) { next(err); }
});

router.post('/:id/status', requirePermission(['crm.edit', 'customers.edit']), async (req, res, next) => {
  try {
    const status = ['open', 'pending', 'resolved'].includes(req.body.status) ? req.body.status : null;
    if (!status) return res.status(422).json({ ok: false, error: 'Invalid status.' });
    await db.query('UPDATE support_conversations SET status = ? WHERE id = ?', [status, req.params.id]);
    await adminLog(req.session.admin, 'support_status', 'support_conversation', req.params.id, status, req);
    flash(req, `Conversation marked ${status}.`);
    res.redirect(`/admin/support?id=${req.params.id}`);
  } catch (err) { next(err); }
});

router.post('/settings', requirePermission(['crm.edit', 'settings.edit']), async (req, res, next) => {
  try {
    const data = validate(req.body, {
      display_name: (v) => str(v, { max: 120, required: true }),
      country_code: (v) => str(v, { max: 8, required: true }),
      phone: (v) => vPhone(v),
      hours: (v) => str(v, { max: 190 }),
      welcome_text: (v) => str(v, { max: 400, required: true }),
      phone_enabled: bool,
    });
    await db.query(
      `UPDATE support_settings SET display_name = ?, country_code = ?, phone = ?, hours = ?, welcome_text = ?, phone_enabled = ? WHERE id = 1`,
      [data.display_name, data.country_code, data.phone, data.hours, data.welcome_text,
        (req.body.phone_enabled === 'on' || req.body.phone_enabled === '1' || data.phone_enabled.value) ? 1 : 0]
    );
    await adminLog(req.session.admin, 'support_settings', 'support_settings', 1, null, req);
    flash(req, 'Support settings saved.');
    res.redirect('/admin/support');
  } catch (err) { next(err); }
});

module.exports = router;
