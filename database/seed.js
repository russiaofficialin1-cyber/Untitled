'use strict';
/**
 * KRYOFALCON master seed — idempotent (safe to re-run).
 * Populates: RBAC, admin bootstrap, settings, catalogue with admin-managed
 * pricing, 168 template library, CMS pages/menus/FAQs/founders/contacts,
 * delivery zones with verified PINs, manufacturing master data and the
 * compliance document categories.
 *
 * Usage: node database/seed.js [--db=name]
 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../src/db');
const { generateLibrary, thumbnailFor } = require('./seeds/templateLibrary');
const { permissionList, ROLES } = require('./seeds/data/rbac');
const { ZONES, CITIES, RATES } = require('./seeds/data/delivery');
const { PAGES } = require('./seeds/data/pages');
const { FAQS } = require('./seeds/data/faqs');
const { CATEGORIES: KNOWLEDGE_CATEGORIES, ARTICLES: KNOWLEDGE_ARTICLES } = require('./seeds/data/knowledge');
const logger = require('../src/logger');

const arg = process.argv.find((a) => a.startsWith('--db='));
const TARGET_DB = arg ? arg.split('=')[1] : null;
if (TARGET_DB) process.env.DB_NAME = TARGET_DB;

async function ins(table, row) {
  const cols = Object.keys(row);
  const ph = cols.map(() => '?').join(', ');
  await db.query(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${ph})`, Object.values(row));
}

async function upsert(table, keyCol, row) {
  const cols = Object.keys(row);
  const updates = cols.filter((c) => c !== keyCol).map((c) => `${c} = VALUES(${c})`).join(', ');
  await db.query(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
     ON DUPLICATE KEY UPDATE ${updates}`,
    Object.values(row)
  );
}

async function count(table) {
  const r = await db.one(`SELECT COUNT(*) AS c FROM ${table}`);
  return r.c;
}

async function seedRbac() {
  for (const p of permissionList()) {
    await upsert('permissions', 'permission_key', { permission_key: p.key, module: p.module, description: p.description });
  }
  for (const role of ROLES) {
    await upsert('roles', 'slug', { name: role.name, slug: role.slug, description: role.description, is_system: 1 });
  }
  const roleRows = await db.all('SELECT id, slug FROM roles');
  const permRows = await db.all('SELECT id, permission_key FROM permissions');
  for (const role of ROLES) {
    const r = roleRows.find((x) => x.slug === role.slug);
    for (const key of role.permissions) {
      if (key === '*') continue;
      const p = permRows.find((x) => x.permission_key === key);
      if (p) await db.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [r.id, p.id]);
    }
  }

  // Bootstrap super admin — credentials from env or generated once and printed.
  const email = (process.env.ADMIN_EMAIL || 'admin@kryofalcon.com').toLowerCase();
  const existing = await db.one('SELECT id FROM admins WHERE email = ?', [email]);
  if (!existing) {
    let password = process.env.ADMIN_PASSWORD;
    let generated = false;
    if (!password) {
      password = crypto.randomBytes(9).toString('base64url');
      generated = true;
    }
    const hash = await bcrypt.hash(password, 12);
    await ins('admins', { email, password_hash: hash, full_name: 'Super Administrator', status: 'active', must_change_password: 1 });
    const admin = await db.one('SELECT id FROM admins WHERE email = ?', [email]);
    const superRole = roleRows.find((r) => r.slug === 'super_admin');
    // Grant '*' as an implicit permission by assigning super_admin role
    await db.query('INSERT IGNORE INTO admin_role_assignments (admin_id, role_id) VALUES (?, ?)', [admin.id, superRole.id]);
    // Store '*' in role_permissions for super admin so permission cache sees it
    await upsert('permissions', 'permission_key', { permission_key: '*', module: 'system', description: 'super admin wildcard' });
    const wildcard = await db.one('SELECT id FROM permissions WHERE permission_key = ?', ['*']);
    await db.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [superRole.id, wildcard.id]);
    if (generated) {
      console.log('\n==================== ADMIN BOOTSTRAP ====================');
      console.log(`  Email:    ${email}`);
      console.log(`  Password: ${password}`);
      console.log('  (shown once — change it after first login; or set ADMIN_EMAIL/ADMIN_PASSWORD in .env)');
      console.log('=========================================================\n');
    }
  } else {
    // Ensure wildcard exists for existing super admins
    await upsert('permissions', 'permission_key', { permission_key: '*', module: 'system', description: 'super admin wildcard' });
    const wildcard = await db.one('SELECT id FROM permissions WHERE permission_key = ?', ['*']);
    const superRole = roleRows.find((r) => r.slug === 'super_admin');
    if (wildcard && superRole) await db.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [superRole.id, wildcard.id]);
  }
}

async function seedSettings() {
  const settings = [
    ['site_brand', JSON.stringify({
      name: 'KRYOFALCON',
      tagline: 'Pure by Nature. Safe for You.',
      supportEmail: 'support@kryofalcon.com',
      website: 'kryofalcon.com',
      currency: 'INR',
    }), 'json', 'general', 'Core brand details used across the site and PDFs'],
    ['order_policy', JSON.stringify({
      advancePercent: 50,
      productionRequires: ['approved_design', 'accepted_quotation', 'verified_advance'],
      cancellationNote: 'Cancellation may be requested before production starts. Once custom printing or production has started, normal cancellation is not accepted.',
      manualPaymentVerification: true,
    }), 'json', 'orders', 'Commercial workflow rules (50% advance, design approval)'],
    ['payment_config', JSON.stringify({
      provider: 'manual',
      futureProvider: 'paypal',
      enabled: false,
      mode: 'sandbox',
      clientId: '',
      clientSecretEnc: '',
      webhookId: '',
      note: 'No gateway is active. Credentials are supplied and activation approved by the owner only.',
    }), 'json', 'payments', 'Modular payment gateway configuration (inactive by default)'],
    ['email_config', JSON.stringify({
      provider: process.env.EMAIL_PROVIDER || 'log',
      host: process.env.SMTP_HOST || '',
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || '',
      from: process.env.EMAIL_FROM || 'KRYOFALCON <support@kryofalcon.com>',
      smtpPassEnc: '',
    }), 'json', 'email', 'Email provider settings (password stored encrypted)'],
    ['compliance_info', JSON.stringify({
      fssaiNumber: '', bisNumber: '', gstin: '', iec: '', udyam: '',
      manufacturerName: '', manufacturerAddress: '',
      note: 'All licence fields remain empty until real certificates are uploaded in Licenses & Compliance Documents.',
    }), 'json', 'compliance', 'Editable compliance fields — never auto-filled'],
    ['design_config', JSON.stringify({
      labelWidth250: null, labelHeight250: null,
      labelWidth500: null, labelHeight500: null,
      labelWidth1000: null, labelHeight1000: null,
      note: 'Actual print dimensions (mm) are supplied by the manufacturer/printer. NULL = not yet supplied; print-ready export then uses design resolution with a note.',
      autoApprove: false,
    }), 'json', 'design', 'Label dimensions and design approval rules'],
    ['delivery_config', JSON.stringify({
      hubCity: 'Aligarh',
      referenceRadiusKm: 150,
      ratesArePlaceholder: true,
      note: 'Seed delivery rates are placeholders — confirm with transporters before launch. All rates editable in Delivery module.',
    }), 'json', 'delivery', 'Delivery configuration and rate reminder'],
    ['backup_config', JSON.stringify({ retentionDays: 30, lastRunAt: null }), 'json', 'system', 'Backup retention policy'],
    ['seo_defaults', JSON.stringify({
      siteName: 'KRYOFALCON',
      defaultTitle: 'KRYOFALCON — Premium Packaged Drinking Water & Custom Bottle Branding',
      defaultDescription: 'KRYOFALCON — premium packaged drinking water, custom bottle branding, private label solutions and B2B supply from Aligarh.',
      twitterCard: '@kryofalcon',
    }), 'json', 'seo', 'Default SEO tags and social preview text'],
    ['support_config', JSON.stringify({
      whatsappNumber: '', salesNumber: '', supportNumber: '',
      callbackEnabled: true, chatbotEnabled: false,
      note: 'Phone/WhatsApp numbers are managed as dynamic contact entries — never hardcoded.',
    }), 'json', 'support', 'Support channel settings'],
  ];
  for (const [key, value, type, group, desc] of settings) {
    await db.query(
      'INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, description) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)',
      [key, value, type, group, desc]
    );
  }
}

async function seedCatalogue() {
  await upsert('product_categories', 'slug', { name: 'Packaged Drinking Water', slug: 'packaged-drinking-water', description: 'KRYOFALCON filled packaged drinking water bottles', sort_order: 1, is_active: 1 });
  await upsert('product_categories', 'slug', { name: 'Bottle Designs & Shapes', slug: 'bottle-designs', description: 'Empty bottle shape references for label design (not separately sold unless enabled)', sort_order: 2, is_active: 1 });
  await upsert('product_categories', 'slug', { name: 'Customised Filled Bottles', slug: 'customised-filled', description: 'Filled bottles with customer-specific approved labels', sort_order: 3, is_active: 1 });

  const cat = await db.one("SELECT id FROM product_categories WHERE slug = 'packaged-drinking-water'");
  const shapeCat = await db.one("SELECT id FROM product_categories WHERE slug = 'bottle-designs'");
  const customCat = await db.one("SELECT id FROM product_categories WHERE slug = 'customised-filled'");

  const sizes = [
    { name: '250 ml', slug: '250ml', volume_ml: 250, badge_text: '250ml', mockup_height: 220, sort_order: 1 },
    { name: '500 ml', slug: '500ml', volume_ml: 500, badge_text: '500ml', mockup_height: 300, sort_order: 2 },
    { name: '1 litre', slug: '1litre', volume_ml: 1000, badge_text: '1L', mockup_height: 400, sort_order: 3 },
  ];
  for (const s of sizes) await upsert('bottle_sizes', 'slug', s);

  const products = [
    { name: 'KRYOFALCON Packaged Drinking Water 250 ml', slug: 'kryofalcon-water-250ml', size: '250ml', cat: cat.id,
      short: 'Compact 250 ml bottle — events, schools and welcome trays.',
      desc: '<p>Single-serve 250 ml premium packaged drinking water. Carton configuration, MOQ and all pricing are managed by the admin and confirmed on your quotation.</p>' },
    { name: 'KRYOFALCON Packaged Drinking Water 500 ml', slug: 'kryofalcon-water-500ml', size: '500ml', cat: cat.id,
      short: 'Everyday 500 ml bottle — meetings, dining and daily hydration.',
      desc: '<p>The everyday 500 ml size. Indicative pricing, MOQ and carton quantities are admin-managed; bulk pricing is always confirmed in writing.</p>' },
    { name: 'KRYOFALCON Packaged Drinking Water 1 litre', slug: 'kryofalcon-water-1litre', size: '1litre', cat: cat.id,
      short: 'Larger 1 litre serve for tables, desks and journeys.',
      desc: '<p>Larger 1 litre serve. All prices and availability are controlled from the admin panel.</p>' },
  ];
  for (const p of products) {
    const size = await db.one('SELECT id, sort_order FROM bottle_sizes WHERE slug = ?', [p.size]);
    await upsert('products', 'slug', {
      category_id: p.cat, bottle_size_id: size.id, name: p.name, slug: p.slug,
      short_desc: p.short, description: p.desc,
      moq_units: 100, carton_qty: p.size === '250ml' ? 48 : p.size === '500ml' ? 24 : 12,
      unit_label: 'bottle', indicative_price: null, price_note: 'Price on request',
      price_status: 'draft', product_kind: 'filled', allow_direct_purchase: 0,
      in_stock: 1, is_available: 1, is_featured: 1, sort_order: size.sort_order,
      specifications: JSON.stringify([{ label: 'Bottle size', value: p.size === '1litre' ? '1 litre' : p.size.replace('ml', ' ml') }]),
      meta_description: `${p.name} — premium packaged drinking water by KRYOFALCON.`,
    });
  }

  // Empty bottle design references (not purchasable by default)
  const shapes = [
    { slug: 'classic-cylindrical', name: 'Classic Cylindrical', material: 'PET', dimensions: 'Standard cylindrical body' },
    { slug: 'faceted-premium', name: 'Faceted Premium', material: 'PET', dimensions: 'Faceted vertical ribbing' },
    { slug: 'tapered-sport', name: 'Tapered Sport', material: 'PET', dimensions: 'Tapered grip body' },
  ];
  for (const s of shapes) {
    await upsert('products', 'slug', {
      category_id: shapeCat.id, name: `Bottle Shape — ${s.name}`, slug: `bottle-shape-${s.slug}`,
      short_desc: `${s.name} empty bottle reference for label design.`,
      description: '<p>Reference shape for the Design Studio. Enable direct purchase in admin if you want to sell empty bottles.</p>',
      product_kind: 'bottle_design', allow_direct_purchase: 0, price_status: 'draft',
      material: s.material, dimensions: s.dimensions, moq_units: 1, carton_qty: 1,
      is_available: 1, in_stock: 1, sort_order: 90,
    });
  }

  // Customised filled bottle product (quotation-driven)
  await upsert('products', 'slug', {
    category_id: customCat.id, name: 'Customised Filled Bottle (your label)', slug: 'customised-filled-bottle',
    short_desc: 'Your approved artwork on our filled bottles — quotation based.',
    description: '<p>Design your label in the Studio, get it approved, and we produce filled bottles carrying your brand. Pricing is always quoted in writing.</p>',
    product_kind: 'filled', allow_direct_purchase: 0, price_status: 'draft',
    price_note: 'Price on request', customisation_price: null,
    moq_units: 100, carton_qty: 24, is_available: 1, in_stock: 1, sort_order: 4, is_featured: 1,
  });

  const variants = [
    ['shape', 'Classic Cylindrical', 'classic_cylindrical', null],
    ['shape', 'Faceted Premium', 'faceted_premium', null],
    ['shape', 'Tapered Sport', 'tapered_sport', null],
    ['cap_color', 'Black', '#111111', null],
    ['cap_color', 'Deep Navy', '#0a1b33', null],
    ['cap_color', 'Metallic Gold', '#c9a227', null],
    ['cap_color', 'White', '#ffffff', null],
    ['cap_color', 'Silver', '#c0c6cf', null],
    ['label_format', 'Classic Vertical', 'classic_vertical', null],
    ['label_format', 'Modern Band', 'modern_band', null],
    ['label_format', 'Premium Frame', 'premium_frame', null],
  ];
  for (const [kind, name, value, sizeId] of variants) {
    const exists = await db.one('SELECT id FROM bottle_variants WHERE variant_kind = ? AND value = ?', [kind, value]);
    if (!exists) await ins('bottle_variants', { variant_kind: kind, name, value, bottle_size_id: sizeId, sort_order: 0, is_active: 1 });
  }

  if (!(await count('quantity_slabs'))) {
    const prod500 = await db.one("SELECT id FROM products WHERE slug = 'kryofalcon-water-500ml'");
    const slabs = [
      { min_qty: 100, max_qty: 499, unit_price: null, carton_price: null },
      { min_qty: 500, max_qty: 1999, unit_price: null, carton_price: null },
      { min_qty: 2000, max_qty: null, unit_price: null, carton_price: null },
    ];
    for (let i = 0; i < slabs.length; i++) {
      await ins('quantity_slabs', { product_id: prod500.id, min_qty: slabs[i].min_qty, max_qty: slabs[i].max_qty, unit_price: slabs[i].unit_price, carton_price: slabs[i].carton_price, sort_order: i });
    }
  }
}

async function seedTemplates() {
  if (await count('design_templates')) return;
  const { categories, templates } = generateLibrary();
  const catIds = {};
  for (let i = 0; i < categories.length; i++) {
    const c = categories[i];
    await upsert('template_categories', 'slug', { name: c.name, slug: c.slug, description: c.audience, sort_order: i, is_active: 1 });
    const row = await db.one('SELECT id FROM template_categories WHERE slug = ?', [c.slug]);
    catIds[c.slug] = row.id;
  }
  for (let i = 0; i < templates.length; i++) {
    const t = templates[i];
    await ins('design_templates', {
      category_id: catIds[t.categorySlug],
      name: t.name,
      slug: t.slug,
      description: t.description,
      design_spec: JSON.stringify(t.spec),
      applicable_sizes: null,
      style_tags: JSON.stringify([t.layout]),
      thumbnail_svg: thumbnailFor(t.spec),
      status: 'published',
      is_featured: t.isFeatured ? 1 : 0,
      sort_order: i,
    });
  }
  console.log(`Seeded ${templates.length} design templates across ${categories.length} categories.`);
}

async function seedCms() {
  for (const p of PAGES) {
    await upsert('website_pages', 'slug', {
      title: p.title, slug: p.slug, template: p.template, summary: p.summary,
      content: p.content, hero_title: p.hero_title, hero_subtitle: p.hero_subtitle,
      meta_title: p.meta_title, meta_description: p.meta_description, meta_keywords: p.meta_keywords,
      status: 'published', sort_order: p.sort_order, show_in_footer: p.show_in_footer ? 1 : 0, show_in_sitemap: 1,
    });
  }

  const menus = [
    ['header', 'Home', '/', null, 0, 1], ['header', 'Products', '/products', null, 1, 1],
    ['header', 'Custom Bottles', '/customised-bottled-water', null, 2, 1], ['header', 'Design Studio', '/studio', null, 3, 1],
    ['header', 'Private Label', '/private-label-solutions', null, 4, 1], ['header', 'Industries', '/industries', null, 5, 1],
    ['header', 'About', '/about', null, 6, 1], ['header', 'Knowledge', '/knowledge', null, 7, 1],
    ['header', 'Contact', '/contact', null, 8, 1],
    ['footer', 'About KRYOFALCON', '/about', null, 1, 1], ['footer', 'Our Products', '/products', null, 2, 1],
    ['footer', 'Bottle Sizes', '/bottle-sizes', null, 3, 1], ['footer', 'Design Studio', '/studio', null, 4, 1],
    ['footer', 'Manufacturing Facility', '/manufacturing-facility', null, 5, 1], ['footer', 'Purification Process', '/purification-process', null, 6, 1],
    ['footer', 'Quality & Testing', '/quality-testing', null, 7, 1], ['footer', 'Certifications', '/certifications', null, 8, 1],
    ['footer', 'Distributor Enquiry', '/distributor-enquiry', null, 9, 1], ['footer', 'Dealer Enquiry', '/dealer-enquiry', null, 10, 1],
    ['footer', 'Bulk Orders', '/bulk-orders', null, 11, 1],     ['footer', 'Knowledge Centre', '/knowledge', null, 12, 1], ['footer', 'FAQ', '/faq', null, 13, 1],
    ['footer', 'Privacy Policy', '/privacy-policy', null, 13, 1], ['footer', 'Terms & Conditions', '/terms-conditions', null, 14, 1],
    ['footer', 'Delivery Policy', '/delivery-policy', null, 15, 1], ['footer', 'Cancellation Policy', '/cancellation-policy', null, 16, 1],
    ['footer', 'Refund & Complaint Policy', '/refund-complaint-policy', null, 17, 1],
  ];
  for (const [location, label, url, pageId, order, active] of menus) {
    const exists = await db.one('SELECT id FROM navigation_menus WHERE location = ? AND url = ?', [location, url]);
    if (!exists) await ins('navigation_menus', { location, label, url, page_id: pageId, sort_order: order, is_active: active });
  }

  if (!(await count('banners'))) {
    await ins('banners', {
      title: 'KRYOFALCON', subtitle: 'Premium Packaged Drinking Water — Pure by Nature. Safe for You.',
      link_url: '/products', cta_label: 'Explore Products', location: 'home_hero',
      sort_order: 0, status: 'published',
    });
  }

  // FAQs are matched by question, so re-running the seed updates the seeded
  // answer without deleting FAQs the owner added in Admin.
  for (let i = 0; i < FAQS.length; i++) {
    const [category, question, answer] = FAQS[i];
    const exists = await db.one('SELECT id FROM faqs WHERE question = ?', [question]);
    if (exists) {
      await db.query('UPDATE faqs SET category = ?, answer = ?, sort_order = ? WHERE id = ?', [category, answer, i, exists.id]);
    } else {
      await ins('faqs', { category, question, answer, sort_order: i, status: 'published' });
    }
  }

  if (!(await count('founders'))) {
    await ins('founders', { name: 'Founder Name — placeholder', designation: 'Designation — placeholder', description: 'A short profile will be published here once confirmed by the owner. This placeholder can be edited, reordered or hidden from the admin panel.', sort_order: 0, status: 'published' });
    await ins('founders', { name: 'Co-Founder Name — placeholder', designation: 'Designation — placeholder', description: 'Second founder profile placeholder — editable from the admin panel.', sort_order: 1, status: 'published' });
  }

  const contacts = [
    ['Sales', 1], ['Support', 2], ['Bulk Orders', 3], ['Dealer Enquiry', 4], ['Distributor Enquiry', 5],
  ];
  for (const [label, order] of contacts) {
    const exists = await db.one('SELECT id FROM contact_numbers WHERE label = ?', [label]);
    if (!exists) await ins('contact_numbers', { label, number: null, whatsapp: null, sort_order: order, is_active: 1 });
  }

  const socials = [['Instagram', ''], ['Facebook', ''], ['LinkedIn', ''], ['YouTube', '']];
  for (const [platform, url] of socials) {
    const exists = await db.one('SELECT id FROM social_links WHERE platform = ?', [platform]);
    if (!exists) await ins('social_links', { platform, url: url || '#', icon: platform.toLowerCase(), sort_order: 0, is_active: 0 });
  }

  if (!(await count('announcements'))) {
    await ins('announcements', {
      title: 'Custom Bottle Design Studio — now live',
      message: 'Design your own label, preview it on a real bottle and submit for approval.',
      style: 'info', link_url: '/studio', status: 'published',
    });
  }

  if (!(await count('testimonials'))) {
    // Draft placeholders — never publicly shown until the owner publishes real ones.
    await ins('testimonials', { author_name: 'Placeholder — replace with a real customer', author_role: 'Draft', company: '', content: 'Draft testimonial slot. Publish only genuine customer feedback.', rating: 5, sort_order: 0, status: 'draft' });
  }
}

async function seedCustomerCategories() {
  const cats = ['Hospitals', 'Hotels', 'Restaurants', 'Schools', 'Colleges', 'Corporate offices', 'Companies',
    'Car showrooms', 'Automobile dealers', 'Resorts', 'Gyms', 'Clubs', 'Banquet halls', 'Event managers',
    'Wedding organisers', 'Exhibition organisers', 'Retail stores', 'Distributors', 'Dealers', 'Individual customers'];
  for (let i = 0; i < cats.length; i++) {
    const slug = cats[i].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    await upsert('customer_categories', 'slug', {
      name: cats[i], slug, sort_order: i, is_active: 1,
      landing_title: `${cats[i]} — KRYOFALCON Supply`,
      landing_content: `Tailored packaged drinking water supply for ${cats[i].toLowerCase()} — standard or custom-branded labels, scheduled delivery and written quotations.`,
      enquiry_subject: `Enquiry — ${cats[i]}`,
    });
  }
}

async function seedDelivery() {
  for (const z of ZONES) {
    await upsert('delivery_zones', 'slug', { name: z.name, slug: z.slug, description: z.desc, distance_min_km: z.dmin, distance_max_km: z.dmax, is_active: 1, sort_order: z.order });
  }
  const zoneRows = await db.all('SELECT id, slug FROM delivery_zones');
  for (const [name, state, zoneSlug, remote, pins] of CITIES) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const zone = zoneRows.find((z) => z.slug === zoneSlug);
    await upsert('delivery_cities', 'slug', { name, slug, state, zone_id: zone.id, is_active: 1, is_remote: remote });
    const city = await db.one('SELECT id FROM delivery_cities WHERE slug = ?', [slug]);
    for (const pin of pins) {
      await db.query('INSERT IGNORE INTO delivery_pincodes (city_id, pincode, is_active) VALUES (?, ?, 1)', [city.id, pin]);
    }
  }
  if (!(await count('delivery_rates'))) {
    for (const r of RATES) {
      const zone = zoneRows.find((z) => z.slug === r.zone);
      await ins('delivery_rates', {
        zone_id: zone.id, transport_type: r.transport, base_charge: r.base, per_carton_charge: r.perCarton,
        per_kg_charge: r.perKg, min_charge: r.min, remote_surcharge: r.remote, urgent_surcharge_pct: r.urgentPct,
        loading_unloading_per_carton: r.lu, eta_days_min: r.etaMin, eta_days_max: r.etaMax, is_active: 1,
      });
    }
  }
}

async function seedManufacturing() {
  const invCats = [['PET Preforms', 'preforms', 'pcs'], ['Caps', 'caps', 'pcs'], ['Labels', 'labels', 'pcs'],
    ['Cartons & Packaging', 'packaging', 'pcs'], ['Water Treatment Inputs', 'treatment', 'litre'], ['Other Consumables', 'consumables', 'pcs']];
  for (const [name, slug, unit] of invCats) {
    await upsert('inventory_categories', 'slug', { name, slug, unit });
  }
  const stages = [['Filling', 'filling', 1], ['Capping', 'capping', 2], ['Labelling', 'labelling', 3],
    ['Quality Check', 'quality-check', 4], ['Packing', 'packing', 5]];
  for (const [name, slug, order] of stages) {
    await upsert('production_stages', 'slug', { name, slug, sort_order: order });
  }
  const invItems = [
    ['PET Preform 250ml', 'PF-250', 'pcs', 'preforms'],
    ['PET Preform 500ml', 'PF-500', 'pcs', 'preforms'],
    ['PET Preform 1L', 'PF-1000', 'pcs', 'preforms'],
    ['CAP 28mm Black', 'CAP-28-BK', 'pcs', 'caps'],
    ['CAP 28mm Navy', 'CAP-28-NV', 'pcs', 'caps'],
    ['Label Stock — Premium Vertical', 'LBL-PV', 'pcs', 'labels'],
    ['Shipper Carton 500ml x24', 'CTN-500-24', 'pcs', 'packaging'],
  ];
  for (const [name, sku, unit, catSlug] of invItems) {
    const exists = await db.one('SELECT id FROM inventory_items WHERE sku = ?', [sku]);
    if (!exists) {
      const cat = await db.one('SELECT id FROM inventory_categories WHERE slug = ?', [catSlug]);
      await ins('inventory_items', { category_id: cat.id, name, sku, unit, opening_stock: 0, current_stock: 0, reorder_level: 0, is_active: 1 });
    }
  }
  if (!(await count('suppliers'))) {
    await ins('suppliers', { name: 'Supplier placeholder — add real suppliers in admin', contact_person: null, phone: null, email: null, supplies: 'Preforms, caps, labels', is_active: 0 });
  }
}

async function seedCompliance() {
  const cats = ['FSSAI', 'BIS (where applicable)', 'GST', 'IEC', 'Udyam', 'Factory Licence',
    'Pollution Control permissions', 'Water Source Permissions', 'Laboratory Test Reports',
    'Legal Metrology', 'Local Authority Permissions', 'Other Certificates'];
  for (let i = 0; i < cats.length; i++) {
    const slug = cats[i].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    await upsert('compliance_categories', 'slug', { name: cats[i], slug, sort_order: i, is_active: 1 });
  }

  // Document Centre categories (internal vault). Kept separate from the public
  // certificate categories above because these describe company records.
  const vaultCats = [
    ['Company Registration', 'company-registration'],
    ['Tax & Government Registrations', 'tax-registrations'],
    ['Banking & Financial', 'banking-financial'],
    ['Water, Product & Regulatory', 'water-product-regulatory'],
    ['Brand & Intellectual Property', 'brand-intellectual-property'],
    ['Product & Packaging Records', 'product-packaging'],
    ['Supplier & Business Agreements', 'supplier-agreements'],
    ['Other Documents', 'other-documents'],
  ];
  for (let i = 0; i < vaultCats.length; i++) {
    await upsert('compliance_categories', 'slug', {
      name: vaultCats[i][0], slug: vaultCats[i][1], sort_order: 100 + i, is_active: 1,
    });
  }
  await seedDocumentSlots();
}

/**
 * Document types for the private Document Centre.
 * applicability: mandatory = needed for any commercial operation;
 * conditional = depends on the actual business structure or activity;
 * optional = good practice, not required by law.
 * Texts are guidance only — the owner must confirm applicability.
 */
async function seedDocumentSlots() {
  const slots = [
    // Company registration
    ['certificate-of-incorporation', 'company-registration', 'Certificate of Incorporation', 'conditional', 'Registered company or LLP only — not applicable to a proprietorship or partnership firm', 'The certificate issued by the Registrar of Companies that proves the company legally exists from its date of incorporation.', 'Needed for opening a corporate bank account, filing returns and signing contracts in the company name.', 'Ministry of Corporate Affairs (MCA), through the Registrar of Companies', 'MCA portal (mca.gov.in) or the company secretary who filed the incorporation', 1, 0],
    ['cin', 'company-registration', 'Company Identification Number (CIN)', 'conditional', 'Registered company only', 'A 21-character number printed on the incorporation certificate that identifies the company and its state of registration.', 'Quoted on invoices, statutory filings and tenders to identify the company.', 'Ministry of Corporate Affairs', 'Shown on the Certificate of Incorporation and MCA master data', 0, 0],
    ['moa', 'company-registration', 'Memorandum of Association (MOA)', 'conditional', 'Registered company only', 'The charter that states the company name, registered office, objects and liability of members.', 'Defines what the company is allowed to do; banks and authorities may ask for it.', 'Filed with the Registrar of Companies at incorporation', 'Company records / MCA portal', 1, 0],
    ['aoa', 'company-registration', 'Articles of Association (AOA)', 'conditional', 'Registered company only', 'The internal rulebook that governs shares, directors, meetings and decision-making.', 'Needed for share transfers, board changes and bank mandates.', 'Filed with the Registrar of Companies at incorporation', 'Company records / MCA portal', 1, 0],
    ['company-registration-records', 'company-registration', 'Registration application and approval records', 'optional', 'Registered company or LLP', 'SPICe+ or AGILE application copies, approval letters and payment receipts kept for reference.', 'Useful when a bank or authority asks how the incorporation was completed.', 'MCA filing portal', 'MCA portal download / filing agent', 1, 0],
    ['registered-office-proof', 'company-registration', 'Registered office proof', 'mandatory', 'Every business entity', 'Rent agreement, ownership deed or NOC together with a recent utility bill for the registered address.', 'Proves the business has a real address for notices, GST and bank verification.', 'Self-held documents; utility provider for the bill', 'Own records', 1, 1],
    ['director-records', 'company-registration', 'Director and shareholder records', 'conditional', 'Registered company only', 'Director Identification Numbers, consent letters, shareholding details and board resolutions.', 'Required for bank mandates, statutory filings and changes in ownership.', 'MCA / company secretary', 'MCA portal and internal records', 1, 0],
    ['other-company-registration', 'company-registration', 'Other company registration documents', 'optional', 'All entities', 'Any additional registration paperwork that does not fit the slots above.', 'Keeps the company file complete.', 'Varies', 'Varies', 1, 0],

    // Tax and government registrations
    ['pan-card', 'tax-registrations', 'PAN card', 'mandatory', 'Every business entity (proprietor PAN for a proprietorship)', 'The Income Tax Department permanent account number issued to the business or its proprietor.', 'Required for banking, GST, TDS and every tax filing.', 'Income Tax Department', 'Income Tax e-filing portal or the assessing office', 1, 0],
    ['tan', 'tax-registrations', 'TAN (Tax Deduction Account Number)', 'conditional', 'Entities that deduct TDS on salaries or vendor payments', 'A ten-character number issued for deducting and depositing tax at source.', 'Needed before the first TDS payment and for quarterly TDS returns.', 'Income Tax Department', 'Income Tax e-filing portal (Form 49B)', 1, 0],
    ['gst-certificate', 'tax-registrations', 'GST registration certificate', 'conditional', 'Entities whose turnover or activity requires registration', 'Form GST REG-06 showing the GSTIN, registered address and applicable taxes.', 'Needed to issue tax invoices and to claim input credit.', 'Central or State GST authority', 'GST portal (gst.gov.in)', 1, 0],
    ['gst-amendments', 'tax-registrations', 'GST amendment certificates', 'optional', 'Registered GST holders', 'REG-06 issued again after a change of address, trade name or additional place of business.', 'Keeps the certificate matching current operations.', 'GST authority', 'GST portal', 1, 0],
    ['gst-returns', 'tax-registrations', 'GST returns and acknowledgements', 'conditional', 'Registered GST holders', 'Filed GSTR-1 and GSTR-3B returns with their acknowledgement receipts.', 'Evidence of regular filing; buyers and lenders often ask for the last three returns.', 'GST authority', 'GST portal download', 1, 0],
    ['udyam-certificate', 'tax-registrations', 'Udyam registration certificate', 'optional', 'Micro, small and medium enterprises', 'The MSME registration certificate with the Udyam number.', 'Gives access to MSME schemes, delayed-payment protection and some tender preferences.', 'Ministry of MSME', 'udyamregistration.gov.in', 1, 0],
    ['iec', 'tax-registrations', 'Import Export Code (IEC)', 'conditional', 'Entities that import or export goods', 'A ten-digit code issued by the DGFT that allows cross-border trade.', 'Required at customs for any import or export shipment.', 'Directorate General of Foreign Trade', 'dgft.gov.in', 1, 0],
    ['other-government-registrations', 'tax-registrations', 'Other government registrations', 'optional', 'All entities', 'Professional tax, shop and establishment or similar registrations that apply locally.', 'Local authorities and banks may ask for them.', 'State or local authority', 'State portal or municipal office', 1, 1],

    // Banking and financial
    ['cancelled-cheque', 'banking-financial', 'Cancelled cheque', 'mandatory', 'Every entity with a bank account', 'A cheque from the business account with “cancelled” written across it.', 'Used to verify the account number, IFSC and account holder name for payments.', 'The business bank', 'Own cheque book', 1, 0],
    ['bank-account-proof', 'banking-financial', 'Bank account proof', 'conditional', 'Every entity with a bank account', 'Bank statement header, passbook copy or bank letter confirming the account.', 'Confirms the account belongs to the entity named on the invoice.', 'The business bank', 'Bank branch or net banking', 1, 0],
    ['bank-confirmation-letter', 'banking-financial', 'Bank account confirmation letter', 'optional', 'Entities onboarding with large buyers', 'A signed letter from the bank confirming the account details.', 'Some corporate buyers require it before the first payment.', 'The business bank', 'Bank branch', 1, 0],
    ['bank-statements', 'banking-financial', 'Bank statements', 'conditional', 'Entities applying for credit or empanelment', 'Monthly statements for the period requested by the buyer, lender or tender.', 'Financial proof; keep access restricted because it contains transaction data.', 'The business bank', 'Bank branch or net banking', 1, 0],
    ['authorised-signatory', 'banking-financial', 'Authorised signatory documents', 'conditional', 'Companies, LLPs and partnership firms', 'Board resolution or partnership authority naming who may operate the account.', 'Banks and buyers check who is allowed to sign on behalf of the entity.', 'Board / partners', 'Internal records', 1, 0],
    ['other-banking-records', 'banking-financial', 'Other banking records', 'optional', 'All entities', 'Loan sanction letters, overdraft agreements or similar documents.', 'Keeps the financial file complete.', 'The business bank', 'Bank branch', 1, 1],

    // Water, product and regulatory
    ['fssai-licence', 'water-product-regulatory', 'FSSAI licence or registration', 'conditional', 'Any entity that manufactures, stores, transports or sells food, including packaged drinking water', 'The FSSAI registration or licence certificate with the 14-digit licence number and the category of business.', 'Food businesses must hold the registration or licence that matches their turnover and activity. Packaged drinking water is a specified food category, so the correct licence type matters.', 'Food Safety and Standards Authority of India (through the State food safety department)', 'foscos.fssai.gov.in', 1, 1],
    ['bis-certification', 'water-product-regulatory', 'BIS certification (where applicable)', 'conditional', 'Manufacturers of packaged drinking water covered by the relevant Indian Standard', 'BIS licence and supporting test records for the applicable Indian Standard.', 'Packaged drinking water is regulated under BIS. Applicability depends on the product and the manufacturing arrangement — confirm with BIS or a consultant before claiming compliance.', 'Bureau of Indian Standards', 'bis.gov.in', 1, 1],
    ['water-test-report', 'water-product-regulatory', 'Water test report', 'conditional', 'Any entity selling packaged water', 'Laboratory report on the treated water covering the parameters required by the applicable standard.', 'Shows the water was tested by a laboratory; buyers and inspectors ask for recent reports.', 'NABL-accredited or approved laboratory', 'Testing laboratory', 1, 1],
    ['chemical-analysis', 'water-product-regulatory', 'Chemical analysis report', 'conditional', 'Bottling operations', 'Chemical parameter results such as pH, hardness, chlorides, sulphates and heavy metals.', 'Part of the routine quality programme required for packaged drinking water.', 'Approved laboratory', 'Testing laboratory', 1, 1],
    ['microbiological-report', 'water-product-regulatory', 'Microbiological test report', 'conditional', 'Bottling operations', 'Results for total coliform, E. coli, colony count and other microbiological parameters.', 'Confirms the water is microbiologically safe before dispatch.', 'Approved laboratory', 'Testing laboratory', 1, 1],
    ['product-quality-report', 'water-product-regulatory', 'Product quality report', 'optional', 'Bottling operations', 'Internal or third-party summary of quality checks for a production period.', 'Useful for buyer audits and internal review.', 'Internal QA or laboratory', 'Internal records', 1, 0],
    ['batch-test-report', 'water-product-regulatory', 'Batch-wise test report', 'conditional', 'Bottling operations', 'Test results linked to a specific production batch and date.', 'Traceability: if a batch is questioned, the matching report shows what was tested.', 'Internal QA or laboratory', 'Internal records', 1, 1],
    ['coa', 'water-product-regulatory', 'Certificate of Analysis (COA)', 'optional', 'Where a buyer requests it per consignment', 'A signed certificate listing the tested parameters and their results for a batch.', 'Some institutional buyers ask for a COA with each delivery.', 'Laboratory or manufacturer QA', 'Testing laboratory', 1, 0],
    ['packaging-material-test', 'water-product-regulatory', 'Packaging material test report', 'optional', 'Bottling operations', 'Food-grade compliance and migration test reports for preforms, caps and labels.', 'Packaging that touches water must be food grade; buyers may ask for proof.', 'Packaging supplier or laboratory', 'Supplier / laboratory', 1, 1],
    ['supplier-quality-certificates', 'water-product-regulatory', 'Supplier quality certificates', 'optional', 'Bottling operations', 'Quality certificates issued by suppliers of preforms, caps, labels and cartons.', 'Supports a traceable supply chain during audits.', 'Packaging suppliers', 'Supplier', 1, 1],
    ['other-regulatory', 'water-product-regulatory', 'Other regulatory documents', 'optional', 'All entities', 'Any additional licence, permission or report not listed above.', 'Keeps the regulatory file complete.', 'Varies', 'Varies', 1, 0],

    // Brand and intellectual property
    ['trademark-application', 'brand-intellectual-property', 'Trademark application', 'optional', 'Brand owners', 'The TM application number and filing receipt for the brand name or logo.', 'Priority evidence while the application is pending.', 'Trade Marks Registry (IP India)', 'ipindia.gov.in', 1, 0],
    ['trademark-certificate', 'brand-intellectual-property', 'Trademark registration certificate', 'optional', 'Brand owners with a granted mark', 'The registration certificate for the word mark or device mark.', 'Exclusive rights and stronger enforcement against copyists.', 'Trade Marks Registry (IP India)', 'ipindia.gov.in', 1, 1],
    ['brand-ownership', 'brand-intellectual-property', 'Brand ownership documents', 'optional', 'Brand owners', 'Assignment deeds or agreements showing who owns the brand assets.', 'Prevents disputes between founders, designers and agencies.', 'Parties to the agreement', 'Internal / legal counsel', 1, 0],
    ['official-logo-files', 'brand-intellectual-property', 'Official logo files', 'optional', 'All entities', 'Master logo files in vector and print-ready formats with usage notes.', 'Keeps every printer and designer on the approved artwork.', 'Internal design owner', 'Internal', 0, 0],
    ['brand-guidelines', 'brand-intellectual-property', 'Brand guidelines', 'optional', 'All entities', 'Document describing colours, typography, clear space and correct logo usage.', 'Stops inconsistent branding across bottles, packaging and print.', 'Internal design owner', 'Internal', 0, 0],
    ['design-ownership', 'brand-intellectual-property', 'Design ownership records', 'optional', 'Brand owners', 'Design registration or designer assignment documents.', 'Protects bottle and label designs from being copied.', 'Design registry / designer', 'ipindia.gov.in or designer', 1, 0],
    ['domain-ownership', 'brand-intellectual-property', 'Domain ownership records', 'optional', 'All entities with a website', 'Domain registration receipt and registrar account details.', 'Proves control of the website address and helps at renewal time.', 'Domain registrar', 'Registrar account', 1, 1],
    ['other-ip', 'brand-intellectual-property', 'Other intellectual property documents', 'optional', 'All entities', 'Copyright, NDA or licensing records connected to brand assets.', 'Completes the IP file.', 'Varies', 'Varies', 1, 0],

    // Product and packaging
    ['approved-label', 'product-packaging', 'Approved product label', 'conditional', 'All product sellers', 'The final label artwork that was approved before printing, with the version and date.', 'Proves what was approved and prevents printing the wrong version.', 'Internal approval', 'Internal design records', 1, 0],
    ['packaging-artwork', 'product-packaging', 'Packaging artwork', 'conditional', 'All product sellers', 'Carton, shrink-wrap and shipper artwork files.', 'Keeps secondary packaging consistent with the label.', 'Internal design owner', 'Internal', 1, 0],
    ['bottle-design-spec', 'product-packaging', 'Bottle design specification', 'optional', 'Bottling operations', 'Preform weight, bottle dimensions, cap type and label size for each SKU.', 'Repeatable production and correct label fit.', 'Internal / mould supplier', 'Internal', 1, 0],
    ['packaging-supplier-docs', 'product-packaging', 'Packaging supplier documents', 'optional', 'Bottling operations', 'Supply agreements, food-grade declarations and batch certificates from packaging suppliers.', 'Traceability and audit readiness.', 'Packaging suppliers', 'Supplier', 1, 1],
    ['packaging-compliance-docs', 'product-packaging', 'Packaging compliance documents', 'conditional', 'Bottling operations', 'Food-grade compliance declarations and any recycling or EPR registration records that apply.', 'Packaging rules differ by material and state; keep what applies to your operation.', 'Supplier / pollution control board', 'Supplier or state board', 1, 1],
    ['product-specifications', 'product-packaging', 'Product specifications', 'optional', 'All product sellers', 'Written specification for each SKU: volume, material, cap, label, carton count.', 'Prevents mismatches between the quote, the label and the delivery.', 'Internal', 'Internal', 1, 0],
    ['batch-records', 'product-packaging', 'Batch records', 'conditional', 'Bottling operations', 'Production log for each batch: date, shift, line, quantity and quality result.', 'Traceability from raw material to dispatch.', 'Internal QA', 'Internal', 1, 0],
    ['other-product-docs', 'product-packaging', 'Other product documents', 'optional', 'All product sellers', 'Any other product or packaging record.', 'Completes the product file.', 'Varies', 'Varies', 1, 0],

    // Supplier and business agreements
    ['supplier-agreement', 'supplier-agreements', 'Supplier agreement', 'optional', 'Entities buying materials or services', 'Signed terms with a supplier covering price, quality, delivery and payment.', 'Protects both sides and supports audit trails.', 'Both parties', 'Internal / legal counsel', 1, 1],
    ['vendor-documents', 'supplier-agreements', 'Vendor documents', 'optional', 'Entities buying materials or services', 'Vendor registration forms, KYC and bank details.', 'Needed to pay vendors and to keep records for tax purposes.', 'Vendor', 'Vendor', 1, 0],
    ['purchase-agreement', 'supplier-agreements', 'Purchase agreement', 'optional', 'Entities buying equipment or bulk material', 'Contract covering scope, price, delivery and warranty.', 'Defines obligations for larger purchases.', 'Both parties', 'Internal / legal counsel', 1, 0],
    ['distributor-agreement', 'supplier-agreements', 'Distributor agreement', 'optional', 'Entities appointing distributors', 'Territory, pricing, targets and termination terms for a distributor.', 'Sets clear expectations before stock is supplied on credit.', 'Both parties', 'Internal / legal counsel', 1, 1],
    ['business-contracts', 'supplier-agreements', 'Business contracts', 'optional', 'All entities', 'Supply contracts with hotels, offices, institutions or event clients.', 'Records what was promised at what price.', 'Both parties', 'Internal', 1, 1],
    ['nda', 'supplier-agreements', 'Non-disclosure agreement', 'optional', 'All entities', 'Confidentiality agreement signed before sharing designs, recipes or commercial data.', 'Protects confidential information shared with partners and agencies.', 'Both parties', 'Internal / legal counsel', 1, 0],
    ['other-commercial-agreements', 'supplier-agreements', 'Other commercial agreements', 'optional', 'All entities', 'Any other commercial agreement.', 'Completes the agreements file.', 'Varies', 'Varies', 1, 0],

    // Other
    ['other-document', 'other-documents', 'Other document', 'optional', 'All entities', 'A free slot for a record that does not fit any listed type. Create your own document types for anything recurring.', 'Flexibility as the business grows.', 'Varies', 'Varies', 1, 0],
  ];

  for (let i = 0; i < slots.length; i++) {
    const [slug, categoryKey, name, applicability, appliesTo, whatItIs, whyRequired, issuedBy, whereToGet, needsIssue, needsExpiry] = slots[i];
    await upsert('document_slots', 'slug', {
      category_key: categoryKey,
      slug,
      name,
      what_it_is: whatItIs,
      why_required: whyRequired,
      issued_by: issuedBy,
      applies_to: appliesTo,
      where_to_get: whereToGet,
      applicability,
      accepted_types: 'PDF, JPG, PNG, WEBP',
      needs_issue_date: needsIssue,
      needs_expiry: needsExpiry,
      sort_order: i,
      is_active: 1,
    });
  }
}

/*
 * Drinking Water Knowledge Centre. Articles are seeded as published because
 * the owner asked for a filled section; every word is editable in Admin.
 */
async function seedKnowledge() {
  for (let i = 0; i < KNOWLEDGE_CATEGORIES.length; i++) {
    const [name, slug, description, sort] = KNOWLEDGE_CATEGORIES[i];
    await upsert('knowledge_categories', 'slug', { name, slug, description, sort_order: sort, is_active: 1 });
  }
  const cats = await db.all('SELECT id, slug FROM knowledge_categories');
  for (let i = 0; i < KNOWLEDGE_ARTICLES.length; i++) {
    const a = KNOWLEDGE_ARTICLES[i];
    const cat = cats.find((c) => c.slug === a.category);
    await upsert('knowledge_articles', 'slug', {
      category_id: cat ? cat.id : null,
      slug: a.slug,
      title: a.title,
      summary: a.summary,
      body: a.body.trim(),
      author_name: 'KRYOFALCON Editorial',
      read_minutes: a.readMinutes || null,
      meta_title: `${a.title} | KRYOFALCON Knowledge Centre`,
      meta_description: a.metaDescription,
      status: 'published',
      sort_order: i * 10,
    });
  }
}

/*
 * Website advertisement films. These are the owner's real uploaded MP4 files.
 * Rows are inserted only when the path is missing, so an admin who renames or
 * reorders a film keeps that change on the next seed.
 */
async function seedSiteVideos() {
  const videos = [
    {
      title: 'KRYOFALCON — Luxury Water',
      subtitle: 'A short brand film on the presentation of KRYOFALCON bottled water.',
      section_key: 'brand_showcase',
      file_path: '/media/video/KRYOFALCON-LUXURY-WATER-AD-01.mp4',
      sort_order: 10,
    },
    {
      title: 'KRYOFALCON — Five-Star Hospitality',
      subtitle: 'The KRYOFALCON film for hotel, restaurant and hospitality service.',
      section_key: 'hotel_hospitality',
      file_path: '/media/video/KRYOFALCON-FIVE-STAR-HOTEL-AD-02.mp4',
      sort_order: 20,
    },
    {
      title: 'KRYOFALCON — Wedding Celebration',
      subtitle: 'A short film on KRYOFALCON bottles for weddings and celebrations.',
      section_key: 'wedding_events',
      file_path: '/media/video/KRYOFALCON-WEDDING-CELEBRATION-AD-03.mp4',
      sort_order: 30,
    },
  ];
  for (const v of videos) {
    await db.query(
      `INSERT IGNORE INTO site_videos (title, subtitle, section_key, file_path, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [v.title, v.subtitle, v.section_key, v.file_path, v.sort_order]
    );
  }
}

/*
 * Homepage photo carousel. These are the owner's real uploaded images.
 * INSERT IGNORE keeps admin edits (order, visibility, titles) on re-seed.
 */
async function seedCarousel() {
  const items = [
    ['KRYOFALCON — 1L Product Bottle', 'KRYOFALCON 1 litre bottle', '/media/carousel/KRYOFALCON-PRODUCT-BOTTLE-1L.png.jpeg', 10],
    ['Studio Product Shoot', 'KRYOFALCON bottle in the studio', '/media/carousel/KRYOFALCON-STUDIO-PRODUCT-SHOOT-02.png.jpeg', 20],
    ['Complete Bottle Collection', 'The KRYOFALCON bottle range', '/media/carousel/KRYOFALCON-COMPLETE-BOTTLE-COLLECTION-03.png.jpeg', 30],
    ['Pure Water, Luxury Campaign', 'KRYOFALCON pure water campaign', '/media/carousel/KRYOFALCON-PURE-WATER-LUXURY-CAMPAIGN-04.png.jpeg', 40],
    ['Five-Size Signature Campaign', 'KRYOFALCON five bottle sizes', '/media/carousel/KRYOFALCON-FIVE-SIZE-SIGNATURE-CAMPAIGN-05.png.jpeg', 50],
    ['Art of Pure Refreshment', 'KRYOFALCON refreshment campaign', '/media/carousel/KRYOFALCON-ART-OF-PURE-REFRESHMENT-AD-06.png.jpeg', 60],
    ['Falcon Legacy Brand', 'KRYOFALCON falcon brand artwork', '/media/carousel/KRYOFALCON-FALCON-LEGACY-BRAND-AD-07.png.jpeg', 70],
    ['Waterfall Reveal', 'KRYOFALCON water and waterfall', '/media/carousel/KRYOFALCON-WATERFALL-REVEAL-09.png.jpeg', 80],
    ['Falcon Flight, Water Legacy', 'Falcon in flight over water', '/media/carousel/KRYOFALCON-FALCON-FLIGHT-WATER-LEGACY-10.png.jpeg', 90],
    ['Crystal Water Bloom I', 'KRYOFALCON crystal water bloom', '/media/carousel/KRYOFALCON-CRYSTAL-WATER-BLOOM-11.png.jpeg', 100],
    ['Crystal Water Bloom II', 'KRYOFALCON crystal water bloom, second frame', '/media/carousel/KRYOFALCON-CRYSTAL-WATER-BLOOM-12.png.jpeg', 110],
  ];
  for (const [title, alt, file, sort] of items) {
    await db.query(
      `INSERT IGNORE INTO carousel_items (title, alt_text, file_path, sort_order, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [title, alt, file, sort]
    );
  }
}

async function main() {
  console.log(`Seeding database: ${process.env.DB_NAME || 'kryofalcon_db'} ...`);
  await seedRbac();
  await seedSettings();
  await seedCatalogue();
  await seedTemplates();
  await seedCms();
  await seedCustomerCategories();
  await seedDelivery();
  await seedManufacturing();
  await seedCompliance();
  await seedKnowledge();
  await seedSiteVideos();
  await seedCarousel();

  const tables = await db.one("SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = ?", [process.env.DB_NAME || 'kryofalcon_db']);
  console.log(`Seed complete. Database now has ${tables.c} tables.`);
  process.exit(0);
}

main().catch((err) => {
  logger.error('seed_failed', { err: err.message });
  console.error('Seed failed:', err);
  process.exit(1);
});
