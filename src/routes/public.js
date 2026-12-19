'use strict';
/**
 * Public website routes. CMS-driven pages with a reserved-path pass-through:
 * any slug not claimed by the application routes resolves to website_pages.
 */
const express = require('express');
const db = require('../db');
const config = require('../config');
const delivery = require('../lib/delivery');
const { enquiryLimiter } = require('../middleware/security');
const { validate, str, email: vEmail, phone: vPhone, pincode: vPin, sanitizeText } = require('../middleware/validate');
const { audit, pagination, pageMeta } = require('../lib/utils');
const emailLib = require('../lib/email');

const router = express.Router();

/* --------------------------------- Home --------------------------------- */

router.get('/', async (req, res, next) => {
  try {
    const [banners, products, featuredTemplates, founders, testimonials, offers, categories, films, carouselItems, carouselRow] = await Promise.all([
      db.all("SELECT * FROM banners WHERE location = 'home_hero' AND status = 'published' AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP()) AND (expire_at IS NULL OR expire_at >= UTC_TIMESTAMP()) ORDER BY sort_order LIMIT 5"),
      db.all('SELECT p.*, bs.name AS size_name, bs.volume_ml, bs.badge_text, bs.image_path AS size_image, bs.image_status AS size_image_status FROM products p LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id WHERE p.is_available = 1 AND p.deleted_at IS NULL ORDER BY p.sort_order, p.id LIMIT 6'),
      db.all("SELECT id, name, slug, category_id, thumbnail_svg, is_featured FROM design_templates WHERE status = 'published' ORDER BY is_featured DESC, usage_count DESC, id LIMIT 8"),
      // Placeholder rows stay unpublished until the owner supplies real people
      // and photographs — a public "Founder Name — placeholder" card is not honest.
      db.all("SELECT * FROM founders WHERE status = 'published' AND deleted_at IS NULL AND name NOT LIKE '%placeholder%' AND COALESCE(designation,'') NOT LIKE '%placeholder%' ORDER BY sort_order"),
      db.all("SELECT author_name, author_role, company, content, rating FROM testimonials WHERE status = 'published' ORDER BY id DESC LIMIT 6"),
      db.all("SELECT * FROM offers WHERE status = 'published' AND (valid_from IS NULL OR valid_from <= UTC_DATE()) AND (valid_until IS NULL OR valid_until >= UTC_DATE()) ORDER BY id DESC LIMIT 4"),
      db.all('SELECT id, name, slug, landing_title, landing_content FROM customer_categories WHERE is_active = 1 ORDER BY sort_order LIMIT 12'),
      db.all('SELECT * FROM site_videos ORDER BY sort_order, id'),
      db.all('SELECT * FROM carousel_items WHERE is_active = 1 AND deleted_at IS NULL ORDER BY sort_order, id'),
      db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'carousel_config'"),
    ]);
    // The three owner films have dedicated homepage placements: Signature
    // Luxury is the hero background, Falcon Legacy is the brand-story section
    // and Waterfall Cinematic is the nature section. They are never repeated
    // as ordinary film cards. The other active films keep their film cards.
    const OFFICIAL_FILMS = {
      hero: 'KRYOFALCON-SIGNATURE-LUXURY-HERO-01.mp4',
      legacy: 'KRYOFALCON-FALCON-LEGACY-HOMEPAGE-02.mp4',
      waterfall: 'KRYOFALCON-FALCON-WATERFALL-CINEMATIC-02.mp4',
    };
    function findFilm(key, fallback) {
      const rows = films.filter((f) => String(f.file_path || '').indexOf(OFFICIAL_FILMS[key]) !== -1);
      if (rows.length) {
        const active = rows.find((r) => r.is_active === 1 || r.is_active === true);
        if (!active) return null;
        if (!active.poster_path) active.poster_path = fallback.poster_path;
        return active;
      }
      return fallback;
    }
    const brandStoryFilm = findFilm('legacy', {
      id: 'falcon-legacy', title: 'The Falcon Legacy', subtitle: 'The brand-story film.',
      file_path: '/media/video/' + OFFICIAL_FILMS.legacy, poster_path: '/media/video/poster-falcon-legacy.jpg',
    });
    const waterfallFilm = findFilm('waterfall', {
      id: 'waterfall-cinematic', title: 'Waterfall Cinematic', subtitle: 'The waterfall and nature film.',
      file_path: '/media/video/' + OFFICIAL_FILMS.waterfall, poster_path: '/media/video/poster-waterfall-cinematic.jpg',
    });
    const filmsBySection = films.reduce((acc, v) => {
      if (!(v.is_active === 1 || v.is_active === true)) return acc;
      const p = String(v.file_path || '');
      if (Object.values(OFFICIAL_FILMS).some((name) => p.indexOf(name) !== -1)) return acc;
      (acc[v.section_key] = acc[v.section_key] || []).push(v);
      return acc;
    }, {});
    // One photograph at a time; 2 s per photo unless the owner changes it.
    let carouselConfig = { autoplay: true, interval: 2000 };
    if (carouselRow && carouselRow.setting_value) {
      try {
        const c = JSON.parse(carouselRow.setting_value);
        carouselConfig = {
          autoplay: c.autoplay !== false,
          interval: Math.min(60000, Math.max(1000, Number(c.interval) || 2000)),
        };
      } catch (_) { /* keep defaults */ }
    }
    const page = await db.one("SELECT * FROM website_pages WHERE slug = 'home'");
    res.render('site/home', { title: 'KRYOFALCON — Premium Packaged Drinking Water & Custom Bottle Branding', page, banners, products, featuredTemplates, founders, testimonials, offers, categories, filmsBySection, brandStoryFilm, waterfallFilm, carouselItems, carouselConfig, introPreview: req.query.intro_preview === '1' });
  } catch (err) { next(err); }
});

/* ------------------------------ Product pages ------------------------------ */

router.get('/products', async (req, res, next) => {
  try {
    const { page: pg, limit } = pagination(req, { defaultLimit: 12 });
    const catSlug = req.query.category ? String(req.query.category) : null;
    const where = ['p.deleted_at IS NULL', 'p.is_available = 1'];
    const params = [];
    if (catSlug) { where.push('c.slug = ?'); params.push(catSlug); }
    const total = (await db.one(`SELECT COUNT(*) AS c FROM products p LEFT JOIN product_categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`, params)).c;
    const products = await db.all(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug, bs.name AS size_name, bs.volume_ml, bs.badge_text,
              bs.image_path AS size_image, bs.image_status AS size_image_status,
              (SELECT file_path FROM product_media pm WHERE pm.product_id = p.id AND pm.media_type = 'image' ORDER BY pm.is_primary DESC, pm.sort_order LIMIT 1) AS primary_image
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.sort_order, p.is_featured DESC, p.id
       LIMIT ? OFFSET ?`,
      [...params, limit, (pg - 1) * limit]
    );
    const cats = await db.all(`SELECT c.id, c.name, c.slug FROM product_categories c
      WHERE c.is_active = 1
        AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id AND p.is_available = 1 AND p.deleted_at IS NULL)
      ORDER BY c.sort_order`);
    const pageRow = await db.one("SELECT * FROM website_pages WHERE slug = 'products'");
    res.render('site/products', {
      title: (pageRow && pageRow.meta_title) || 'Our Products',
      page: pageRow, products, categories: cats, activeCategory: catSlug,
      meta: pageMeta(total, { page: pg, limit }), query: req.query,
    });
  } catch (err) { next(err); }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const product = await db.one(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug, bs.name AS size_name, bs.badge_text, bs.volume_ml,
              bs.image_path AS size_image, bs.image_status AS size_image_status,
              bs.label_width_mm, bs.label_height_mm
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
       WHERE p.slug = ? AND p.deleted_at IS NULL AND p.is_available = 1`,
      [req.params.slug]
    );
    if (!product) return res.status(404).render('site/message', { title: 'Not found', message: 'That product does not exist.' });
    const [media, slabs, related] = await Promise.all([
      db.all('SELECT * FROM product_media WHERE product_id = ? ORDER BY is_primary DESC, sort_order', [product.id]),
      db.all('SELECT * FROM quantity_slabs WHERE product_id = ? ORDER BY min_qty', [product.id]),
      db.all(`SELECT p.id, p.name, p.slug, p.short_desc, p.price_status, p.selling_price, bs.image_path AS size_image, bs.volume_ml
              FROM products p LEFT JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
              WHERE p.category_id = ? AND p.id != ? AND p.deleted_at IS NULL AND p.is_available = 1 ORDER BY p.sort_order LIMIT 4`,
        [product.category_id, product.id]),
    ]);
    product.specifications = product.specifications
      ? (typeof product.specifications === 'string' ? JSON.parse(product.specifications) : product.specifications)
      : [];
    res.render('site/product-detail', { title: product.name, product, media, slabs, related });
  } catch (err) { next(err); }
});

/* ------------------------------- Industries ------------------------------- */

router.get('/industries', async (req, res, next) => {
  try {
    const categories = await db.all('SELECT * FROM customer_categories WHERE is_active = 1 ORDER BY sort_order');
    res.render('site/industries', { title: 'Industries We Serve', categories });
  } catch (err) { next(err); }
});

router.get('/category/:slug', async (req, res, next) => {
  try {
    const cat = await db.one('SELECT * FROM customer_categories WHERE slug = ? AND is_active = 1', [req.params.slug]);
    if (!cat) return res.status(404).render('site/message', { title: 'Not found', message: 'That industry page does not exist.' });
    res.render('site/category', { title: cat.landing_title || cat.name, cat });
  } catch (err) { next(err); }
});

/* ------------------------------ Studio teaser ------------------------------ */

/* ------------------------------ Contact / forms ------------------------------ */

router.get('/contact', async (req, res, next) => {
  try {
    const cats = await db.all('SELECT id, name, slug FROM customer_categories WHERE is_active = 1 ORDER BY sort_order');
    const pageRow = await db.one("SELECT * FROM website_pages WHERE slug = 'contact'");
    res.render('site/contact', { title: 'Contact KRYOFALCON', page: pageRow, categories: cats });
  } catch (err) { next(err); }
});

router.post('/contact', enquiryLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      name: (v) => str(v, { max: 160, min: 2, required: true }),
      email: vEmail,
      phone: vPhone,
      subject: (v) => str(v, { max: 255, required: true }),
      topic: (v) => ({ value: ['support', 'callback', 'complaint', 'feedback'].includes(v) ? v : 'support' }),
      message: (v) => str(sanitizeText(v), { max: 4000, min: 5, required: true }),
    });
    await db.query(
      `INSERT INTO support_requests (user_id, name, email, phone, topic, subject, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.session.userId || null, data.name, data.email, data.phone || null, data.topic, data.subject, data.message]
    );
    await emailLib.sendMail({
      to: config.app.supportEmail,
      ...emailLib.brandLayout('New support request', `${data.topic} request from ${data.name} (${data.email}${data.phone ? ', ' + data.phone : ''}): <br><br>${String(data.message).replace(/</g, '&lt;')}`),
    });
    await audit({ actorType: req.session.userId ? 'customer' : 'system', actorId: req.session.userId || null, action: 'support_request', summary: data.subject, ip: req.ip });
    res.json({ ok: true, message: 'Thank you — we have received your message and will respond on business days.' });
  } catch (err) { next(err); }
});

router.post('/enquiry', enquiryLimiter, async (req, res, next) => {
  try {
    const data = validate(req.body, {
      type: (v) => ({ value: ['general', 'distributor', 'dealer', 'bulk', 'sample', 'support', 'callback'].includes(v) ? v : 'general' }),
      category: (v) => str(v, { max: 80 }),
      subject: (v) => str(v, { max: 255, required: true }),
      message: (v) => str(sanitizeText(v), { max: 6000, min: 5, required: true }),
      contact_name: (v) => str(v, { max: 160, min: 2, required: true }),
      contact_email: vEmail,
      contact_phone: vPhone,
      company: (v) => str(v, { max: 190 }),
      city: (v) => str(v, { max: 120 }),
      pincode: vPin,
      quantity_hint: (v) => str(v, { max: 120 }),
    });
    const [result] = await db.query(
      `INSERT INTO enquiries (user_id, category_id, type, subject, message, contact_name, contact_email, contact_phone, company, city, pincode, quantity_hint, source)
       VALUES (?, (SELECT id FROM customer_categories WHERE slug = ? LIMIT 1), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.session.userId || null, data.category || null, data.type, data.subject, data.message, data.contact_name,
        data.contact_email, data.contact_phone || null, data.company || null, data.city || null, data.pincode || null,
        data.quantity_hint || null, 'website']
    );
    await db.query('INSERT INTO enquiry_messages (enquiry_id, sender_type, message) VALUES (?, "customer", ?)', [result.insertId, data.message]);
    // Lead record for CRM follow-up
    await db.query(
      'INSERT INTO crm_leads (enquiry_id, name, email, phone, company, source, category, stage) VALUES (?, ?, ?, ?, ?, ?, ?, "new")',
      [result.insertId, data.contact_name, data.contact_email, data.contact_phone || null, data.company || null, 'website', data.category || null]
    );
    await emailLib.sendMail({
      to: data.contact_email,
      ...emailLib.brandLayout('We received your enquiry', `Thank you, ${data.contact_name}. Your enquiry (<strong>${data.subject}</strong>) has been received — our team will respond on business days. Reference: KFY-ENQ-${String(result.insertId).padStart(5, '0')}`),
    });
    await audit({ actorType: 'system', action: 'enquiry_created', entity: 'enquiry', entityId: result.insertId, summary: data.subject, ip: req.ip });
    res.json({ ok: true, message: 'Enquiry submitted — we will get back to you shortly.', reference: `KFY-ENQ-${String(result.insertId).padStart(5, '0')}` });
  } catch (err) { next(err); }
});

/* ------------------------------ Delivery estimate ------------------------------ */

router.get('/delivery-check', async (req, res, next) => {
  try {
    const result = req.query.pin ? await delivery.calculate({ pincode: req.query.pin, cartons: Number(req.query.cartons || 1) }) : null;
    const zones = await db.all('SELECT name, description, distance_min_km, distance_max_km FROM delivery_zones WHERE is_active = 1 ORDER BY sort_order');
    const pageRow = await db.one("SELECT * FROM website_pages WHERE slug = 'delivery-policy'");
    let deliveryCfg = {};
    const cfgRow = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'delivery_config'");
    if (cfgRow && cfgRow.setting_value) {
      try { deliveryCfg = JSON.parse(cfgRow.setting_value) || {}; } catch (_) { deliveryCfg = {}; }
    }
    const radiusKm = Number(deliveryCfg.referenceRadiusKm) > 0 ? Number(deliveryCfg.referenceRadiusKm) : 200;
    res.render('site/delivery-check', {
      title: 'Delivery & Freight Estimate', result, pin: req.query.pin || '', cartons: req.query.cartons || '', zones, page: pageRow,
      hubCity: deliveryCfg.hubCity || '', referenceRadiusKm: radiusKm,
    });
  } catch (err) { next(err); }
});

/* ------------------------------ FAQ ------------------------------ */

router.get('/faq', async (req, res, next) => {
  try {
    const faqs = await db.all("SELECT * FROM faqs WHERE status = 'published' ORDER BY category, sort_order");
    const pageRow = await db.one("SELECT * FROM website_pages WHERE slug = 'faq'");
    res.render('site/faq', { title: 'FAQ — KRYOFALCON', faqs, page: pageRow });
  } catch (err) { next(err); }
});

/* ------------------------------ SEO files ------------------------------ */

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /studio/my\nSitemap: ${config.app.url}/sitemap.xml\n`);
});

router.get('/sitemap.xml', async (req, res, next) => {
  try {
    const pages = await db.all("SELECT slug, updated_at FROM website_pages WHERE status = 'published' AND show_in_sitemap = 1 AND deleted_at IS NULL");
    const products = await db.all('SELECT slug, updated_at FROM products WHERE deleted_at IS NULL AND is_available = 1');
    const cats = await db.all('SELECT slug, updated_at FROM customer_categories WHERE is_active = 1');
    const articles = await db.all(`SELECT slug, updated_at FROM knowledge_articles
      WHERE status = 'published' AND deleted_at IS NULL
        AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP())`);
    const urls = [
      ...pages.map((p) => [`/${p.slug}`, p.updated_at]),
      ['/products', null], ...products.map((p) => [`/products/${p.slug}`, p.updated_at]),
      ['/industries', null], ...cats.map((c) => [`/category/${c.slug}`, c.updated_at]),
      ['/studio', null], ['/delivery-check', null], ['/knowledge', null],
      ...articles.map((a) => [`/knowledge/${a.slug}`, a.updated_at]),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.map(([loc, upd]) => `  <url><loc>${config.app.url}${loc}</loc>${upd ? `<lastmod>${new Date(upd).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('\n') +
      `\n</urlset>`;
    res.type('application/xml').send(xml);
  } catch (err) { next(err); }
});

/* --------------------------- CMS page pass-through --------------------------- */

// Reserved application paths that must never fall through to the CMS.
const RESERVED = new Set([
  'login', 'register', 'verify-email', 'forgot-password', 'reset-password', 'logout',
  'dashboard', 'admin', 'api', 'studio', 'uploads', 'products', 'industries', 'category',
  'contact', 'faq', 'delivery-check', 'knowledge', 'sitemap.xml', 'robots.txt', 'cart', 'checkout',
]);

router.get('/:slug', async (req, res, next) => {
  const slug = req.params.slug;
  if (RESERVED.has(slug) || slug.includes('.')) return next();
  try {
    const page = await db.one(
      `SELECT * FROM website_pages WHERE slug = ? AND deleted_at IS NULL
        AND status = 'published'
        AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP())
        AND (unpublish_at IS NULL OR unpublish_at >= UTC_TIMESTAMP())`,
      [slug]
    );
    if (!page) return next();
    await db.query('UPDATE website_pages SET view_count = view_count + 1 WHERE id = ?', [page.id]);
    const [sections, complianceDocs] = await Promise.all([
      db.all('SELECT * FROM website_sections WHERE page_id = ? AND is_active = 1 ORDER BY sort_order', [page.id]),
      slug === 'certifications'
        ? db.all(`SELECT cd.title, cd.licence_number, cd.issuing_authority, cd.issue_date, cd.expiry_date, cc.name AS category
                  FROM compliance_documents cd
                  LEFT JOIN compliance_categories cc ON cc.id = cd.category_id
                  WHERE cd.status = 'published' AND cd.is_public = 1 AND cd.deleted_at IS NULL
                  ORDER BY cc.sort_order, cd.id`)
        : Promise.resolve([]),
    ]);
    res.render('site/page', {
      title: page.meta_title || page.title,
      page, sections, complianceDocs,
      meta: {
        title: page.meta_title, description: page.meta_description,
        keywords: page.meta_keywords, ogImage: page.og_image,
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
