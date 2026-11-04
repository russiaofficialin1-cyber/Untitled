# KRYOFALCON

Premium packaged drinking water, custom bottle branding and B2B platform — public website, customer
portal, browser design studio, and a full operations/admin panel, on MySQL 8 and Node.js/Express.

Brand: **KRYOFALCON** · deep navy, black, metallic gold, silver, ice blue, white · support@kryofalcon.com

---

## What this system does

| Area | Capability |
| --- | --- |
| Website | 34+ branded pages: products, bottle sizes, customisation, private label, manufacturing, purification, quality, certifications, segment landing pages, policies, FAQ |
| Catalogue | Products, bottle sizes (250 ml / 500 ml / 1 L seeded), variants, images, MOQ, carton and quantity slabs, coupons, price-on-request state |
| Design studio | Browser canvas label editor: front/back labels, text, logo, colours, undo/redo, versions, mockups, approval lock, print-ready output |
| Templates | 168 editable templates in 24 categories, admin-managed |
| Customers | Email-OTP registration, password reset, dashboard, addresses, saved designs, quotations, orders, invoices, complaints |
| Sales | Quotation builder with revisions, manual 50% advance verification gate, full order status history, cancellations |
| Delivery | Admin-defined zones/cities/PIN codes and rate bands; manual quotation fallback, no maps API |
| Manufacturing | Production orders, stages, batches, inventory, stock movements, quality checks, recalls |
| Channel | Distributors, dealer applications, documents, territory assignment |
| CMS | Pages, sections, menus, banners, posters, gallery, testimonials, FAQs, founders, offers, announcements, contact numbers, social links, SEO |
| Compliance | Licences & Compliance Documents register with expiry alerts and publish control |
| System | Admins, roles, permissions, settings, email logs, audit logs, backups, database health |
| Docs | 18 branded PDFs in `docs/` generated from live project data |

## Stack

Node.js 20+ (tested on 26) · Express 4 · EJS server rendering · MySQL 8 (InnoDB, utf8mb4, UTC) ·
pdfkit for documents · no paid external APIs (no SMS, WhatsApp, Maps, AI, payment gateway at launch).

## Quick start

```bash
npm ci                       # install from the lockfile
cp .env.example .env         # then set DB_*, SESSION_SECRET, SMTP_*
npm run db:setup             # create schema + migrations + seeds (never drops an existing DB)
npm test                     # automated suite (uses the TEST database only)
npm start                    # http://localhost:3000  ·  admin at /admin/login
```

Operator command files (Windows `.bat`, Linux `.sh`): `KRYOFALCON_SETUP`, `_START`, `_STOP`,
`_BACKUP`, `_RESTORE`, `_TEST`, `_GITHUB_SYNC`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm start` / `npm run dev` | Run the server / run with file watching |
| `npm run db:setup` | Create database, apply migrations, seed |
| `npm run migrate` / `npm run seed` | Apply migrations / seed reference data only |
| `npm test` | Automated suite against `kryofalcon_test_db` |
| `npm run backup -- [--app] [--list] [--restore f --into db --yes]` | Backup and restore CLI |
| `npm run docs:pdf` | Regenerate the 18 PDFs in `docs/` |
| `npm run assets` | Regenerate brand SVGs and palette (`--force` to overwrite) |
| `node scripts/set-admin-password.js` | Set/replace an administrator password |

## Structure

```
server.js            HTTP bootstrap (binds 0.0.0.0)
src/app.js           Express factory, middleware chain, router mounts, /health
src/config.js        Frozen, env-driven configuration
src/db.js            Pooled mysql2 access, transactions, parameter normalisation
src/routes/          public, auth, portal, admin/*, api/*
src/middleware/      security (CSP/CSRF/rate limits), auth, rbac, validate, upload, errors
views/               EJS: site/, account/, studio/, admin/, partials/, pdf/
public/              css/, js/, img/, brand/
database/            migrations, seeds, setup/migrate/seed runners
tests/               01–11 suites + helpers
scripts/             backup, doc PDFs, assets, admin password
docs/                18 generated PDFs
```

## Documentation

- `docs/` — 18 branded PDFs (overview, architecture, schema, dictionary, admin, customer, design, workflow, manufacturing, security, deployment, backup, testing, API, maintenance, GitHub, compliance, handover)
- `INSTALLATION.md`, `DATABASE_SETUP.md`, `DEPLOYMENT.md`, `SECURITY.md`, `TESTING.md`, `CHANGELOG.md`

## Status and honesty notes

- Automated suite: see `TESTING.md` and the generated testing report for the latest executed run.
- Browser-interaction and mobile-layout checks are manual: this build environment has no browser automation.
- Licences, certificates and laboratory reports are **not** included: upload them through Admin → Licenses & Compliance Documents. The platform never fabricates a licence number, certificate or compliance claim.
- No phone number is hard-coded; contacts are maintained in the admin panel.
- Products ship in a price-on-request state until real prices are entered.
