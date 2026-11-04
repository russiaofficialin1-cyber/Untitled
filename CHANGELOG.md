# Changelog

All notable changes to KRYOFALCON. Dates are UTC.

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
