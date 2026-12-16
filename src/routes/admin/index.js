'use strict';
/**
 * KRYOFALCON Admin Panel router.
 * Every module is permission-checked, CSRF-protected and activity-logged.
 */
const express = require('express');
const db = require('../../db');
const { requireAdmin } = require('../../middleware/auth');
const { csrfProtect } = require('../../middleware/security');

const router = express.Router();

router.use(requireAdmin);
router.use(csrfProtect);

// English / Hinglish interface switch. The preference is a cookie so it
// survives navigation, refresh and a server restart; the views read it from
// res.locals.adminLang and /js/admin-i18n.js does the translating.
router.use((req, res, next) => {
  const lang = req.cookies && req.cookies.kfy_admin_lang === 'hi' ? 'hi' : 'en';
  res.locals.adminLang = lang;
  next();
});

router.get('/language', (req, res) => {
  const lang = req.query.lang === 'hi' ? 'hi' : 'en';
  res.cookie('kfy_admin_lang', lang, {
    maxAge: 365 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
  });
  const back = typeof req.query.back === 'string' && req.query.back.startsWith('/admin')
    ? req.query.back
    : '/admin';
  res.redirect(back);
});

// Shared admin locals: navigation with permission-aware visibility.
router.use(async (req, res, next) => {
  const admin = req.session.admin;
  const rows = await db.all(
    `SELECT p.permission_key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?`,
    [admin.roleId || 0]
  );
  const perms = new Set(rows.map((r) => r.permission_key));
  res.locals.perms = perms;
  res.locals.can = (key) => perms.has('*') || perms.has(key);
  res.locals.adminNav = [
    { href: '/admin', label: 'Dashboard', perm: 'dashboard.view' },
    { href: '/admin/designs', label: 'Design Studio', perm: 'designs.view' },
    { href: '/admin/products', label: 'Catalogue', perm: 'products.view' },
    { href: '/admin/pricing', label: 'Pricing & Offers', perm: 'products.view' },
    { href: '/admin/enquiries', label: 'Enquiries', perm: 'enquiries.view' },
    { href: '/admin/quotations', label: 'Quotations', perm: 'quotations.view' },
    { href: '/admin/orders', label: 'Orders', perm: 'orders.view' },
    { href: '/admin/payments', label: 'Payments', perm: 'payments.view' },
    { href: '/admin/delivery', label: 'Delivery', perm: 'delivery.view' },
    { href: '/admin/production', label: 'Production', perm: 'production.view' },
    { href: '/admin/inventory', label: 'Inventory', perm: 'inventory.view' },
    { href: '/admin/quality', label: 'Quality & Batches', perm: 'quality.view' },
    { href: '/admin/customers', label: 'User Management', perm: 'customers.view' },
    { href: '/admin/crm', label: 'CRM & Follow-up', perm: 'crm.view' },
    { href: '/admin/support', label: 'Support Inbox', perm: 'crm.view' },
    { href: '/admin/dealers', label: 'Dealers & Distributors', perm: 'dealers.view' },
    { href: '/admin/cms', label: 'Website Pages', perm: 'cms.view' },
    { href: '/admin/knowledge', label: 'Knowledge Centre', perm: 'knowledge.view' },
    { href: '/admin/cms-content', label: 'Content & Founders', perm: 'cms.view' },
    { href: '/admin/cms-menus', label: 'Menus & Navigation', perm: 'cms.view' },
    { href: '/admin/media', label: 'Banners & Posters', perm: 'media.view' },
    { href: '/admin/image-library', label: 'Image Library', perm: 'media.view' },
    { href: '/admin/carousel', label: 'Homepage Carousel', perm: 'media.view' },
    { href: '/admin/videos', label: 'Films', perm: 'media.view' },
    { href: '/admin/theme', label: 'Theme Studio', perm: 'settings.view' },
    { href: '/admin/document-centre', label: 'Document Centre', perm: 'cms.view' },
    { href: '/admin/compliance', label: 'Licenses & Compliance', perm: 'cms.view' },
    { href: '/admin/templates', label: 'Templates', perm: 'templates.view' },
    { href: '/admin/users', label: 'Admin & Roles', perm: 'users.view' },
    { href: '/admin/company-profile', label: 'Company & Label', perm: 'settings.view' },
    { href: '/admin/settings', label: 'Settings', perm: 'settings.view' },
    { href: '/admin/logs', label: 'Logs & Health', perm: 'logs.view' },
    { href: '/admin/backups', label: 'Backups', perm: 'backups.view' },
  ];
  next();
});

/* ------------------------------ Dashboard ------------------------------ */

router.get('/', async (req, res, next) => {
  try {
    const q = async (sql, params = []) => (await db.one(sql, params)).c;
    const [
      pendingDesigns, newEnquiries, quotesSent, advancePending, ordersInProduction,
      paymentProofs, expiringDocs, expSoon, lowStock, openComplaints, todaysOrders, totalCustomers,
    ] = await Promise.all([
      q(`SELECT COUNT(*) AS c FROM custom_designs WHERE status IN ('submitted','in_review','ready_for_approval') AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM enquiries WHERE status = 'new'`),
      q(`SELECT COUNT(*) AS c FROM quotations WHERE status = 'sent'`),
      q(`SELECT COUNT(*) AS c FROM orders WHERE status = 'advance_payment_pending' AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM orders WHERE status IN ('production_pending','production_started','filling','capping','quality_check','packaging') AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM payments WHERE status = 'proof_submitted'`),
      q(`SELECT COUNT(*) AS c FROM compliance_documents WHERE expiry_date IS NOT NULL AND expiry_date < UTC_DATE() AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM compliance_documents WHERE expiry_date IS NOT NULL AND expiry_date BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(), INTERVAL 60 DAY) AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM inventory_items WHERE is_active = 1 AND reorder_level > 0 AND current_stock <= reorder_level`),
      q(`SELECT COUNT(*) AS c FROM product_complaints WHERE status IN ('open','investigating')`),
      q(`SELECT COUNT(*) AS c FROM orders WHERE DATE(created_at) = UTC_DATE() AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) AS c FROM users WHERE deleted_at IS NULL`),
    ]);
    const recentActivity = await db.all('SELECT action, entity, entity_id, summary, admin_id, created_at FROM admin_activity_logs ORDER BY id DESC LIMIT 12');
    const revenue = await db.one(`SELECT COALESCE(SUM(amount),0) AS c FROM payments WHERE status = 'verified'`);
    res.render('admin/dashboard', {
      title: 'Admin Dashboard',
      stats: { pendingDesigns, newEnquiries, quotesSent, advancePending, ordersInProduction, paymentProofs, expiringDocs, expSoon, lowStock, openComplaints, todaysOrders, totalCustomers, verifiedPayments: revenue.c },
      recentActivity,
    });
  } catch (err) { next(err); }
});

router.use(require('./catalogue'));
router.use(require('./label'));
router.use(require('./designs'));
router.use(require('./sales'));
router.use('/delivery', require('./delivery'));
router.use(require('./operations'));
router.use(require('./dealers'));
router.use(require('./cms'));
router.use('/knowledge', require('./knowledge'));
router.use('/videos', require('./videos'));
router.use('/image-library', require('./mediaLibrary'));
router.use('/carousel', require('./carousel'));
router.use('/support', require('./support'));
router.use('/theme', require('./theme'));
router.use('/company-profile', require('./companyProfile'));
router.use('/document-centre', require('./documentCentre'));
router.use('/compliance', require('./compliance'));
router.use(require('./system'));

module.exports = router;
