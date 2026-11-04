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
    ['header', 'About', '/about', null, 6, 1], ['header', 'Contact', '/contact', null, 7, 1],
    ['footer', 'About KRYOFALCON', '/about', null, 1, 1], ['footer', 'Our Products', '/products', null, 2, 1],
    ['footer', 'Bottle Sizes', '/bottle-sizes', null, 3, 1], ['footer', 'Design Studio', '/studio', null, 4, 1],
    ['footer', 'Manufacturing Facility', '/manufacturing-facility', null, 5, 1], ['footer', 'Purification Process', '/purification-process', null, 6, 1],
    ['footer', 'Quality & Testing', '/quality-testing', null, 7, 1], ['footer', 'Certifications', '/certifications', null, 8, 1],
    ['footer', 'Distributor Enquiry', '/distributor-enquiry', null, 9, 1], ['footer', 'Dealer Enquiry', '/dealer-enquiry', null, 10, 1],
    ['footer', 'Bulk Orders', '/bulk-orders', null, 11, 1], ['footer', 'FAQ', '/faq', null, 12, 1],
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

  if (!(await count('faqs'))) {
    const faqs = [
      ['General', 'How do I design my own bottle?', 'Open the Custom Bottle Design Studio, pick a size and template, add your logo/name/text, preview it on a realistic bottle, save your design and submit it for review. Nothing is printed until you approve the final artwork.'],
      ['Orders', 'Is there a minimum order quantity?', 'Yes — MOQ and carton quantities are shown on each product and confirmed on your quotation. Typical custom orders start at 100 bottles.'],
      ['Payments', 'How does the 50% advance work?', 'After you accept a quotation, you pay 50% advance. Our team verifies the payment against our records before production begins. Uploading a payment screenshot alone does not mark the payment as received.'],
      ['Delivery', 'Do you deliver to my city?', 'Our hub is Aligarh with initial coverage of about 150 km plus the Delhi NCR belt. Enter your PIN code in the delivery calculator to check availability and an estimated charge.'],
      ['Designs', 'Can I correct my design after submitting?', 'Yes. Our team reviews every design and can request corrections. You edit and resubmit until the artwork is approved, then the approved version is locked for production.'],
      ['Pricing', 'Why does the website show "Price on request"?', 'All prices are set by our team and published through the admin panel. Until a valid price is published you will see Price on request — never a misleading ₹0.'],
      ['Bulk', 'Do you offer distributor and dealer programmes?', 'Yes. Submit a distributor or dealer enquiry; applications are reviewed manually with territory planning and wholesale terms.'],
      ['Support', 'How do I raise a complaint?', 'Use the complaint form in your dashboard or contact support. Every complaint is investigated against the production batch and answered in writing.'],
    ];
    for (let i = 0; i < faqs.length; i++) {
      await ins('faqs', { category: faqs[i][0], question: faqs[i][1], answer: faqs[i][2], sort_order: i, status: 'published' });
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

  const tables = await db.one("SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = ?", [process.env.DB_NAME || 'kryofalcon_db']);
  console.log(`Seed complete. Database now has ${tables.c} tables.`);
  process.exit(0);
}

main().catch((err) => {
  logger.error('seed_failed', { err: err.message });
  console.error('Seed failed:', err);
  process.exit(1);
});
