# Changelog

All notable changes to KRYOFALCON. Dates are UTC.

## [1.1.0] — 2026-11-15

### Brand identity
- Replaced the mountain-and-sun mark with an original falcon identity, generated as SVG masters by
  `scripts/generate-brand-assets.js`: primary/navy/white horizontal lockups, emblem, solid emblem for
  small sizes, gold lockup, social card, favicon and mobile icon. The falcon is drawn as a two-tone
  head in profile — gold skull, dark peregrine hood, hooked beak, ice-blue eye, two swept crest feathers.
- Fixed the palette to midnight navy `#061426`, dark blue `#0A1F38`, gold `#D6AD55`, ice `#8EDCF2`,
  crystal `#F7FBFF`, silver `#BFCBD7` and muted `#AAB8C8`.
- Self-hosted Cormorant Garamond (SIL OFL, `public/fonts/`) as the display face; 37 KB variable file,
  preloaded, no third-party font request at runtime.

### Product imagery
- Rebuilt all bottle artwork as clear PET renders with correct per-size proportions, shoulders, ribs,
  water line, specular highlights, condensation and contact shadows: 250 ml, 500 ml, 1 litre, family
  group, dark advertising composition and label close-up.
- Added bottle *shells* and a published `bottle-geometry.json` so the Design Studio mockup uses the same
  physical geometry as the product photography — the label aspect matches the 600×860 Studio canvas, so
  customer artwork is never stretched.

### Website
- New premium design system in `public/css/kfy.css` (typography scale, hero, cards, tiles, process steps,
  quote band, CTA band, forms, tables, gallery) while keeping every legacy class name.
- Rebuilt homepage in 13 sections: hero, three sizes, why, custom branding, industries, hotels,
  corporate/automobile, weddings, manufacturing, quality, delivery, enquiry CTA and footer.
- Rebuilt products and product detail (gallery thumbnails, quantity slabs, preserved cart/favourite
  actions) and replaced the old inline vector bottle partial with the new renders.
- Header now uses the solid emblem with an HTML wordmark; footer uses the white lockup; head partial uses
  admin-managed favicon, social image and font preload. Rewrote the About page copy (no fabricated
  certifications, capacity or statistics).

### Design Studio
- Bottle mockup now renders the real bottle shell with the customer label fitted to the measured label
  box, a curvature shade, cap tinting for the cap-colour control, and facet/taper variants. The back
  panel is drawn on the bottle itself instead of a floating card.

### Admin
- Brand settings now control the header emblem, footer logo, favicon, social image, hero eyebrow,
  headline, supporting text, hero image and alt text — with live previews and a datalist of shipped
  assets. Verified round-trip: saving in admin changes the live homepage.

### Tests
- `tests/12-frontend-assets.test.js` now validates the shipped bottle artwork (fitted `textLength` on
  every label run), the published geometry (label inside the bottle, aspect equal to the Studio canvas)
  and the presence of the Studio shells. 64/64 pass.

## [1.0.0] — 2026-11-04

### Added (platform)
- Complete MySQL 8 schema: 101 tables across identity, administration, catalogue, design, enquiries,
  quotations, orders, payments, delivery, manufacturing, quality, channel, CMS and system groups;
  InnoDB, utf8mb4, UTC, foreign keys, soft deletes, migrations and seeds.
- Isolated `kryofalcon_db` / `kryofalcon_test_db` with a dedicated database account.
- Public website with 34+ pages, SEO endpoints (sitemap, robots, structured data) and dynamic
  contact numbers managed in the admin panel.
- Customer portal: email-OTP registration, password reset, dashboard, addresses, saved designs,
  quotations, orders, invoices, complaints.
- Browser design studio with versioning, undo/redo, size-specific mockups, admin review and a locked
  customer approval before production.
- Template library: 168 editable templates across 24 categories.
- Catalogue, pricing slabs, coupons, cart/quote flow with a price-on-request state instead of ₹0.
- Quotation engine with revisions; manual 50% advance verification gate enforced server-side.
- Order status machine with full history, cancellation requests and complaint workflow.
- Delivery zones, cities, PIN codes and rate bands with a manual-quotation fallback (no maps API).
- Manufacturing: production orders, stages, batches, inventory, stock movements, quality checks, recalls.
- Dealers/distributors with documents and territory assignment.
- CMS covering pages, sections, menus, banners, posters, gallery, testimonials, FAQs, founders,
  offers, announcements, contacts, social links and SEO.
- Licences & Compliance Documents module with expiry tracking and explicit publish control.
- Admin system module: admins, roles, permissions, settings, email logs, audit logs, backups,
  database health, error reports.
- Security: helmet + strict CSP, double-submit CSRF, bcrypt hashing, httpOnly sessions, RBAC,
  upload validation, separate rate limiters per surface, optional TOTP 2FA, audit trails.
- Backup/restore CLI with checksum verification, retention policy, safe-target rules and backup logs.
- 18 branded PDF documents generated from live schema/route/test data, plus operator command files
  for Windows and Linux.
- Automated test suite (11 files) covering public pages, auth/OTP, admin, catalogue, studio, workflow,
  CMS, security, rate limits, backup/restore and database isolation.

### Fixed
- DML results were destructured as arrays although mysql2 returns a result-header object — normalised
  centrally in the data layer.
- Validator rule factories (`int`, `decimal`, `oneOf`) did not match call sites, and plain-value rules
  silently produced `undefined` — validator rewritten to support both styles.
- `ValidationError` did not set `.name`, making the structured error handler unreachable; restored
  field-level JSON errors and HTML PRG redirects.
- Account API was mounted at the wrong prefix, so authenticated customer API calls failed.
- PDF responses never ended, hanging invoice/artwork downloads.
- Redundant `JSON.parse` on auto-parsed JSON columns caused 500s.
- Email-OTP verification crashed on `Date` values and lost validation messages.
- Customer and admin logins shared one rate-limit counter, locking customers out during admin
  activity; split into independent limiters.
- Added `/health` liveness/readiness probe used by the deployment guide and uptime monitoring.

### Security
- Secrets are environment-only; `.env` is git-ignored and excluded from application archives.
- Production start-up refuses the default development session secret.

### Fixed (preview + visual verification session)
- **Blank cloud preview.** The app sent `frame-ancestors 'none'` and `X-Frame-Options: SAMEORIGIN`,
  so the preview panel could not embed it and showed an empty frame. Development now allows only
  the preview origins (`*.style.dev`, plus `PREVIEW_FRAME_ANCESTORS` for custom hosts) and drops
  `X-Frame-Options` (which cannot express a wildcard); production keeps `frame-ancestors 'none'`
  and `SAMEORIGIN`.
- Desktop header rendered the mobile CTA block (duplicate Sign In / Register), included a second
  "Design Studio" button that duplicated a nav item, and wrapped the navigation onto two lines with
  44–217 px horizontal overflow between 1001 px and 1250 px. Header now runs one line at every width
  from 1280 px, with the drawer taking over below 1150 px.
- Hero outline buttons were invisible on the navy hero (dark text on dark background); a scoped
  light variant fixes the contrast.
- Bottle mockup labels overflowed the label panel and the vertical brand text spilled outside it;
  label geometry is now derived from the bottle and every text run is width-fitted, with the size
  badge text fitted to its circle.
- `/js/vendor/JsBarcode.all.min.js` returned 404, so the studio barcode silently failed under the
  strict MIME policy. The MIT-licensed JsBarcode 3.12.3 build is now vendored in `public/js/vendor/`.
- Documentation generator undercounted HTTP routes (reported 91; the app registers 249 unique
  method+path pairs) — now de-duplicated by method and path, and the counts are printed when the
  PDFs are generated.

### Security
- Rotated the development administrator password that had been shared in a chat transcript. It was
  never committed (verified against git history) and the new value is generated locally by
  `node scripts/set-admin-password.js`, outside version control.

### Testing
- Added `tests/12-frontend-assets.test.js`: every asset referenced by the main pages must be served,
  the studio vendor script must exist, development must permit preview embedding without relaxing
  `script-src`, and bottle mockups must render width-fitted label text.
- Suite is now 64 tests, all passing.

## [Unreleased]
- Payment provider (PayPal) remains disabled pending owner credentials and explicit approval.
- Production SMTP delivery requires owner credentials (delivery is logged to `email_logs` meanwhile).
