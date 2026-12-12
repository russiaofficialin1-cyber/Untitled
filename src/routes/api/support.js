'use strict';
/**
 * Website-only support chat API. No AI, no external provider.
 * Guests get a ticket tied to their browser session; signed-in customers
 * get a ticket linked to their permanent UID account.
 */
const express = require('express');
const db = require('../../db');
const { validate, str, email: vEmail, phone: vPhone, sanitizeText } = require('../../middleware/validate');
const { nextNumber } = require('../../lib/utils');
const { enquiryLimiter } = require('../../middleware/security');

const router = express.Router();

function guestIds(req) {
  if (!req.session.supportGuest) req.session.supportGuest = [];
  return req.session.supportGuest;
}

async function canOpen(req, conversation) {
  if (!conversation) return false;
  if (conversation.user_id && req.session.userId) return conversation.user_id === req.session.userId;
  return guestIds(req).map(Number).includes(Number(conversation.id));
}

router.get('/settings', async (req, res, next) => {
  try {
    const s = await db.one('SELECT display_name, country_code, phone, hours, welcome_text, phone_enabled FROM support_settings WHERE id = 1');
    res.json({
      ok: true,
      settings: {
        name: s ? s.display_name : 'KRYOFALCON Support',
        phone: s && s.phone_enabled && s.phone ? `${s.country_code || ''} ${s.phone}`.trim() : null,
        phoneLink: s && s.phone_enabled && s.phone ? `${s.country_code || ''}${s.phone}`.replace(/[^\d+]/g, '') : null,
        hours: s ? s.hours : null,
        welcome: s ? s.welcome_text : '',
      },
      signedIn: !!req.session.userId,
    });
  } catch (err) { next(err); }
});

router.post('/start', enquiryLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 120 }),
      email: (v) => vEmail(v, { required: false }),
      phone: (v) => vPhone(v),
      subject: (v) => str(v, { max: 190 }),
      message: (v) => str(v, { max: 4000, min: 2, required: true }),
    });
    let userId = null;
    let name = data.name;
    let mail = data.email;
    let phone = data.phone;
    if (req.session.userId) {
      const u = await db.one('SELECT u.id, u.email, p.full_name, p.phone FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?', [req.session.userId]);
      if (u) {
        userId = u.id;
        name = name || u.full_name;
        mail = u.email;
        phone = phone || u.phone;
      }
    }
    if (!userId && !mail && !phone) {
      return res.status(422).json({ ok: false, error: 'Add an email address or phone number so the team can reply.' });
    }
    const ticket = await nextNumber('support_conversations', 'ticket_number', 'KFY-SUP');
    const [r] = await db.query(
      `INSERT INTO support_conversations (ticket_number, user_id, guest_name, guest_email, guest_phone, subject, status, last_message_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', UTC_TIMESTAMP())`,
      [ticket, userId, userId ? null : name, userId ? null : mail, userId ? null : phone, data.subject]
    );
    await db.query('INSERT INTO support_messages (conversation_id, sender_type, sender_id, body) VALUES (?, "customer", ?, ?)',
      [r.insertId, userId, sanitizeText(data.message)]);
    if (!userId) {
      const ids = guestIds(req);
      ids.push(r.insertId);
      req.session.supportGuest = ids.slice(-20);
    }
    res.json({ ok: true, id: r.insertId, ticket });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const conv = await db.one('SELECT * FROM support_conversations WHERE id = ?', [req.params.id]);
    if (!(await canOpen(req, conv))) return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    const messages = await db.all('SELECT id, sender_type, body, created_at FROM support_messages WHERE conversation_id = ? ORDER BY id', [conv.id]);
    res.json({
      ok: true,
      ticket: conv.ticket_number,
      status: conv.status,
      messages: messages.map((m) => ({ id: m.id, from: m.sender_type === 'customer' ? 'you' : 'support', body: m.body, at: m.created_at })),
    });
  } catch (err) { next(err); }
});

router.post('/:id/messages', enquiryLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, { message: (v) => str(v, { max: 4000, min: 1, required: true }) });
    const conv = await db.one('SELECT * FROM support_conversations WHERE id = ?', [req.params.id]);
    if (!(await canOpen(req, conv))) return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    if (conv.status === 'resolved') return res.status(409).json({ ok: false, error: 'This conversation is closed. Start a new chat to continue.' });
    await db.query('INSERT INTO support_messages (conversation_id, sender_type, sender_id, body) VALUES (?, "customer", ?, ?)',
      [conv.id, req.session.userId || null, sanitizeText(data.message)]);
    await db.query("UPDATE support_conversations SET status = 'open', last_message_at = UTC_TIMESTAMP() WHERE id = ?", [conv.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
