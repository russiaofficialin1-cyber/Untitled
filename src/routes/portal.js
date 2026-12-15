'use strict';
/**
 * Customer portal pages: Design Studio, Dashboard, Enquiry form page.
 * Data is loaded from /api/studio and /api/account by the browser;
 * these routes only render the branded shells and gate access.
 */
const express = require('express');
const db = require('../db');
const { requireCustomer } = require('../middleware/auth');
const { pagination, pageMeta } = require('../lib/utils');
const geo = require('../lib/geo');

const router = express.Router();

/* ------------------------------ Studio page ------------------------------ */

router.get('/studio', async (req, res, next) => {
  try {
    const [sizes, variants, categories, settings] = await Promise.all([
      db.all(`SELECT id, name, slug, volume_ml, badge_text, mockup_height, label_width_mm, label_height_mm,
                     image_path, image_status, bottles_per_carton, description
              FROM bottle_sizes WHERE is_active = 1 ORDER BY sort_order`),
      db.all('SELECT id, variant_kind, name, value, bottle_size_id FROM bottle_variants WHERE is_active = 1 ORDER BY sort_order'),
      db.all('SELECT id, name, slug FROM template_categories WHERE is_active = 1 ORDER BY sort_order'),
      db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'design_config'"),
    ]);
    const productId = req.query.productId ? parseInt(req.query.productId, 10) : null;
    let linkedProduct = null;
    if (productId) {
      linkedProduct = await db.one(
        `SELECT p.id, p.name, p.slug, p.customisation_price, bs.id AS size_id, bs.name AS size_name
         FROM products p LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
         WHERE p.id = ? AND p.deleted_at IS NULL AND p.is_available = 1`, [productId]);
    }
    res.render('studio/index', {
      title: 'Custom Bottle Design Studio',
      sizes, variants, categories,
      designConfig: settings && settings.setting_value ? JSON.parse(settings.setting_value) : {},
      fonts: ['Georgia', 'Palatino Linotype', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Arial', 'Courier New'],
      palette: {
        navy: '#0a1b33', black: '#071426', gold: '#c9a227', goldLight: '#e6c65c',
        silver: '#c0c6cf', ice: '#8fd3e8', white: '#ffffff',
      },
      initialDesignId: req.query.designId ? parseInt(req.query.designId, 10) : null,
      linkedProduct,
    });
  } catch (err) { next(err); }
});

/* ------------------------------ Dashboard ------------------------------ */

router.get('/dashboard', requireCustomer, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [user, profile, counts, recentNotices] = await Promise.all([
      db.one('SELECT id, uid, username, email, status, email_verified_at, created_at FROM users WHERE id = ?', [userId]),
      db.one(
        `SELECT p.*, c.name AS category_name FROM user_profiles p
         LEFT JOIN customer_categories c ON c.id = p.category_id WHERE p.user_id = ?`, [userId]),
      (async () => {
        const one = async (sql) => (await db.one(sql, [userId])).c;
        return {
          designs: await one('SELECT COUNT(*) AS c FROM custom_designs WHERE user_id = ? AND deleted_at IS NULL'),
          designsApproved: await one("SELECT COUNT(*) AS c FROM custom_designs WHERE user_id = ? AND status = 'approved' AND deleted_at IS NULL"),
          enquiries: await one('SELECT COUNT(*) AS c FROM enquiries WHERE user_id = ?'),
          quotations: await one('SELECT COUNT(*) AS c FROM quotations WHERE user_id = ? AND deleted_at IS NULL'),
          orders: await one('SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND deleted_at IS NULL'),
          addresses: await one('SELECT COUNT(*) AS c FROM user_addresses WHERE user_id = ? AND deleted_at IS NULL'),
          paymentsDue: await one("SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = 'advance_payment_pending' AND deleted_at IS NULL"),
          complaints: await one('SELECT COUNT(*) AS c FROM product_complaints WHERE user_id = ?'),
        };
      })(),
      db.all('SELECT id, title, body, link, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 5', [userId]),
    ]);
    res.render('account/dashboard', {
      title: 'My Dashboard',
      user, profile, counts, recentNotices,
      countries: geo.countries,
      indiaStates: geo.statesForCountryCode('IN'),
      tab: null,
    });
  } catch (err) { next(err); }
});

// Deep links from emails: /dashboard/quotations/12 etc.
router.get('/dashboard/:a/:b?', requireCustomer, (req, res) => {
  const tab = String(req.params.a || '').replace(/[^a-z-]/g, '');
  const id = req.params.b ? parseInt(req.params.b, 10) : null;
  res.render('account/dashboard', {
    title: 'My Dashboard',
    user: null, profile: null, counts: {}, recentNotices: [],
    countries: geo.countries,
    indiaStates: geo.statesForCountryCode('IN'),
    tab: tab || null, tabId: id,
  });
});

/* --------------------------- Quotation page (GET) --------------------------- */

router.get('/quotation', async (req, res, next) => {
  try {
    const [sizes, config] = await Promise.all([
      db.all(`SELECT id, name, volume_ml, bottles_per_carton FROM bottle_sizes
              WHERE is_active = 1 AND deleted_at IS NULL ORDER BY sort_order`),
      require('../lib/quotation').getConfig(),
    ]);
    res.render('site/quotation', { title: 'Instant Quotation', sizes, config });
  } catch (err) { next(err); }
});

/* --------------------------- Enquiry page (GET) --------------------------- */

router.get('/enquiry', async (req, res, next) => {
  try {
    const cats = await db.all('SELECT id, name, slug FROM customer_categories WHERE is_active = 1 ORDER BY sort_order');
    // A product card can open this form pre-filled with that bottle's name.
    let product = null;
    if (typeof req.query.product === 'string' && req.query.product) {
      product = await db.one(
        'SELECT name, slug FROM products WHERE slug = ? AND is_available = 1 AND deleted_at IS NULL',
        [req.query.product.slice(0, 220)]
      );
    }
    res.render('site/enquiry', {
      title: 'Send an Enquiry',
      type: ['general', 'distributor', 'dealer', 'bulk', 'sample', 'support', 'callback'].includes(req.query.type)
        ? String(req.query.type) : 'general',
      categories: cats,
      product,
    });
  } catch (err) { next(err); }
});

module.exports = router;
