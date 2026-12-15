'use strict';
/**
 * KRYOFALCON Express application factory.
 * Single backend framework (Node.js/Express) serving:
 *   - public website (CMS-driven)
 *   - customer portal (auth + dashboard)
 *   - internal REST-style API (studio, catalogue, cart, delivery, account)
 *   - admin panel (/admin)
 */
const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const db = require('./db');
const MysqlStore = require('./lib/sessionStore');
const { csrfIssue, csrfProtect } = require('./middleware/security');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { inr, formatDate, statusLabel } = require('./lib/utils');
const themeLib = require('./lib/theme');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', path.join(config.root, 'views'));
  app.disable('x-powered-by');

  // Preview embedding. The site is designed to sit inside the Freebuff cloud
  // preview panel. The panel's origin has moved between hostnames over time
  // (*.style.dev, then *.freebuff.site, now *.agent37.app), so development
  // allows every family the panel has used (override with
  // PREVIEW_FRAME_ANCESTORS). Production keeps the strict "no embedding at all"
  // policy.
  const previewAncestors = (process.env.PREVIEW_FRAME_ANCESTORS || '')
    .split(',').map((v) => v.trim()).filter(Boolean);
  const DEV_FRAME_ANCESTORS = [
    'https://*.style.dev', 'http://*.style.dev',
    'https://*.freebuff.site', 'http://*.freebuff.site',
    'https://*.agent37.app', 'http://*.agent37.app',
    'https://freebuff.com', 'https://*.freebuff.com',
    'http://localhost:*', 'http://127.0.0.1:*',
  ];
  const frameAncestors = config.isProd
    ? ["'none'"]
    : ["'self'", ...(previewAncestors.length ? previewAncestors : DEV_FRAME_ANCESTORS)];

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // inline style attributes used for layout utilities; scripts stay strict 'self'
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors,
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // X-Frame-Options cannot express a wildcard origin, and it would override
    // the policy above inside the preview panel. Production keeps SAMEORIGIN.
    frameguard: config.isProd ? { action: 'sameorigin' } : false,
  }));
  app.use(compression());
  app.use(express.urlencoded({ extended: true, limit: '1mb' })); // extended: arrays/objects for forms like quantity slabs
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(session({
    name: 'kfy_sid',
    secret: config.session.secret,
    store: new MysqlStore({ ttlMs: config.session.maxAgeMs }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      maxAge: config.session.maxAgeMs,
    },
  }));

  // Uploaded files: private location, served with strict content types.
  app.use('/uploads', express.static(path.join(config.root, config.upload.dir), {
    dotfiles: 'deny',
    index: false,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, max-age=3600');
    },
  }));
  // Static files (CSS, JS, images, films) rarely change between deploys and the
  // page links bump their ?v= query when they do. Caching them for a day stops
  // the browser from re-downloading the 2 MB intro film and the CSS on every
  // page view, which was the main cause of slow mobile navigation.
  app.use(express.static(path.join(config.root, 'public'), {
    maxAge: config.isProd ? '7d' : '1d',
    etag: true,
    setHeaders(res, filePath) {
      if (/\.(mp4|webm|jpg|jpeg|png|webp|svg|woff2|css|js)$/i.test(filePath)) {
        res.setHeader('Cache-Control', config.isProd
          ? 'public, max-age=604800'
          : 'public, max-age=86400');
      }
    },
  }));

  app.use(csrfIssue);

  // Shared template locals
  app.use(async (req, res, next) => {
    try {
      const [brand, contacts, socials, navHeader, navFooter, announcement, pages, themeRow] = await Promise.all([
        db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_brand'"),
        db.all('SELECT label, number, whatsapp FROM contact_numbers WHERE is_active = 1 AND number IS NOT NULL AND number != "" ORDER BY sort_order'),
        db.all('SELECT platform, url, icon FROM social_links WHERE is_active = 1 ORDER BY sort_order'),
        db.all('SELECT label, url FROM navigation_menus WHERE location = "header" AND is_active = 1 ORDER BY sort_order'),
        db.all('SELECT label, url FROM navigation_menus WHERE location = "footer" AND is_active = 1 ORDER BY sort_order'),
        db.one("SELECT title, message, style, link_url FROM announcements WHERE status = 'published' AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP()) AND (expire_at IS NULL OR expire_at >= UTC_TIMESTAMP()) ORDER BY id DESC LIMIT 1"),
        db.all("SELECT slug, title FROM website_pages WHERE status = 'published' AND show_in_footer = 1 ORDER BY sort_order"),
        db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_theme'"),
      ]);
      // Theme Studio tokens. The admin can preview a saved draft with
      // ?theme_preview=1; anonymous visitors always get the published theme.
      let themeRaw = null;
      if (themeRow && themeRow.setting_value) {
        try { themeRaw = JSON.parse(themeRow.setting_value); } catch (_) { themeRaw = null; }
      }
      res.locals.themePreview = req.query.theme_preview === '1' && !!(req.session && req.session.admin);
      if (res.locals.themePreview) {
        const draftRow = await db.one("SELECT setting_value FROM system_settings WHERE setting_key = 'site_theme_draft'");
        if (draftRow && draftRow.setting_value) {
          try { themeRaw = JSON.parse(draftRow.setting_value); } catch (_) { /* keep published */ }
        }
      }
      res.locals.theme = themeLib.normalize(themeRaw || {});
      res.locals.themeStyle = themeRaw ? themeLib.toCss(res.locals.theme) : '';
      res.locals.brand = brand && brand.setting_value ? JSON.parse(brand.setting_value) : { name: 'KRYOFALCON', supportEmail: 'support@kryofalcon.com' };
      res.locals.contacts = contacts;
      res.locals.socials = socials;
      res.locals.navHeader = navHeader;
      res.locals.navFooter = navFooter;
      res.locals.footerPages = pages;
      res.locals.announcement = announcement;
      res.locals.currentUser = req.session.user || null;
      res.locals.currentAdmin = req.session.admin || null;
      res.locals.csrfToken = req.csrfToken;
      res.locals.path = req.path;
      res.locals.inr = inr;
      res.locals.fmtDate = formatDate;
      res.locals.fmtDateTime = (d) => formatDate(d, true);
      res.locals.statusLabel = statusLabel;
      res.locals.year = new Date().getUTCFullYear();
      res.locals.notice = req.session.notice || null;
      res.locals.formErrors = req.session.formErrors || null;
      res.locals.formBody = req.session.formBody || null;
      delete req.session.notice;
      delete req.session.formErrors;
      delete req.session.formBody;
      next();
    } catch (err) {
      next(err);
    }
  });

  // Lightweight API rate limit (generous; specific limits exist on auth/enquiry)
  app.use('/api/', rateLimit({ windowMs: 60000, limit: 300, standardHeaders: true, legacyHeaders: false,
    message: { ok: false, error: 'Rate limit exceeded.' } }));

  // Liveness/readiness probe for the reverse proxy and uptime monitoring.
  // Never exposes configuration; reports database reachability only.
  app.get('/health', async (req, res) => {
    const started = Date.now();
    let database = 'ok';
    try {
      await db.query('SELECT 1');
    } catch (_) {
      database = 'unreachable';
    }
    res.status(database === 'ok' ? 200 : 503).json({
      ok: database === 'ok',
      app: config.app.name,
      env: config.env,
      database,
      uptimeSeconds: Math.round(process.uptime()),
      responseMs: Date.now() - started,
      time: new Date().toISOString(),
    });
  });

  // Routes
  app.use('/', require('./routes/auth'));
  app.use('/', require('./routes/portal'));
  app.use('/api/studio', csrfProtect, require('./routes/api/studio'));
  app.use('/api', csrfProtect, require('./routes/api/catalogue'));
  app.use('/api/account', csrfProtect, require('./routes/api/account'));
  app.use('/api/support', csrfProtect, require('./routes/api/support'));
  app.use('/api/quotation', csrfProtect, require('./routes/api/quotation'));
  app.use('/admin', require('./routes/admin'));
  app.use('/', require('./routes/geo'));
  app.use('/', require('./routes/knowledge'));
  app.use('/', require('./routes/public'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
