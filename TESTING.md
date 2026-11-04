# Testing

## Running the suite

```bash
npm test                      # node --test --test-concurrency=1 tests/
./KRYOFALCON_TEST.sh          # Linux wrapper (tee to logs/test-full.log)
KRYOFALCON_TEST.bat           # Windows wrapper
```

Tests run against `kryofalcon_test_db` only. `tests/helpers.js` forces `DB_NAME` before configuration
loads, so a test run cannot touch development or production data. Each file runs in its own process
(fresh rate-limit counters) and sequentially for determinism.

## Suites

| File | Coverage |
| --- | --- |
| `01-public.test.js` | Public pages, sitemap/robots, enquiry capture |
| `02-auth.test.js` | Registration, email OTP verification, login, password reset, session cookie |
| `03-admin-pages.test.js` | Admin authentication, permission enforcement, module pages render |
| `04-catalogue.test.js` | Catalogue JSON, product detail, pricing preview, cart maths |
| `05-studio.test.js` | Studio metadata, template feed, design save/version/approve lifecycle |
| `06-workflow.test.js` | Enquiry → quotation → advance verification → production → dispatch, invoices, status emails |
| `07-admin-cms.test.js` | CMS create/update/publish, contacts, banners, founders, compliance documents |
| `08-security.test.js` | CSRF enforcement, upload validation, RBAC denials, escaping, headers |
| `09-ratelimit.test.js` | Login, admin login, OTP and enquiry limiter thresholds |
| `10-backup.test.js` | Dump validity, restore drill into a scratch DB, retention safety, archive exclusions |
| `11-isolation.test.js` | Test/development database isolation |

## Latest executed run

See `logs/test-full.log` (full output) and `docs/KRYOFALCON_TESTING_REPORT.pdf` (generated from that
log, so the numbers always match the last executed run). Do not cite results from an older run — rerun
`npm test` and regenerate the PDFs after changes.

## Defects the suite caught and fixed

DML result destructuring, validator rule factories and plain-value rules, `ValidationError.name`
breaking the error handler, wrong account API mount, missing `doc.end()` on PDF streams, redundant
`JSON.parse` on JSON columns, OTP Date comparison, and the shared customer/admin login limiter.

## Manual checks (no browser automation here)

| Check | How |
| --- | --- |
| Responsive layout | Open the site at 360 / 768 / 1280 px; check nav, forms, tables, studio |
| Design studio | Create a design, undo/redo, switch sizes, save versions, approve, download |
| Email delivery | Configure SMTP, register with a real address, confirm OTP arrival and template rendering |
| Advance gate | Try creating a production order before verification — it must be refused |
| Print proof | Print one label at the manufacturer's real dimensions before a paid run |
| Mobile performance | Throttle to 3G in devtools; homepage and catalogue must stay usable |

## Test data

Test rows use unique markers (`QA-…-<timestamp>`). The backup suite creates files under `backups/`
and removes them afterwards; it drops its scratch schema in a `finally` block.
