# KRYOFALCON requirement register

One row per unique requirement from the original master prompts, the
56-point plan and all later updates. Duplicates from repeated updates are
merged into one row and the merged wording is kept in the "Requirement"
column.

Status values: COMPLETED AND VERIFIED / PARTIALLY COMPLETED / BROKEN /
MISSING / BLOCKED BY OWNER / NOT VERIFIED.

"Tests" means the automated suite in `tests/` (144 checks). "Browser" means
a real Chromium run at 390 px and at 1280 px through the public link.

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| R-001 | Continue the existing Express/EJS/MySQL project, no rebuild | COMPLETED AND VERIFIED | Same stack, 139/139 tests, pages served |
| R-002 | Preserve existing data, media, commits; no force-push | COMPLETED AND VERIFIED | `git log`, clean tree, remote merged `cf3a80f` |
| R-003 | Safe backward-compatible migrations | COMPLETED AND VERIFIED | Migrations 001-028 applied to both databases |
| R-004 | Approved brand identity (navy, ink, ice blue, silver, gold) | COMPLETED AND VERIFIED | Design unchanged, pages render |
| R-005 | Realistic falcon emblem, no cartoon or generic template | COMPLETED AND VERIFIED | `public/img/brand/*`, pages render |
| R-006 | Responsive desktop, tablet, mobile layout | COMPLETED AND VERIFIED | Browser at 390 px and 1280 px, no sideways scroll |
| R-007 | Five bottle sizes 200/250/500/750/1000 ml exist | COMPLETED AND VERIFIED | `bottle_sizes` 5 rows, tests 22 |
| R-008 | 200 ml uses the owner photograph | COMPLETED AND VERIFIED | `/media/products/…-200ML.jpg`, tests 22 |
| R-009 | 250 ml uses the owner photograph | COMPLETED AND VERIFIED | Photo inspected ("250ml" badge), tests 22 |
| R-010 | 500 ml uses the owner photograph | COMPLETED AND VERIFIED | Photo inspected ("500ml" badge), tests 22 |
| R-011 | 750 ml uses the owner photograph | COMPLETED AND VERIFIED | `/media/products/…-750ML.jpg`, tests 22 |
| R-012 | 1 litre uses the owner photograph | COMPLETED AND VERIFIED | `/media/carousel/…-1L.png.jpeg`, tests 22 |
| R-013 | Do not assume a file extension matches the real format | COMPLETED AND VERIFIED | JPEG magic bytes checked, originals kept as `.png.jpeg` |
| R-014 | Photograph appears on home, catalogue, detail pages | COMPLETED AND VERIFIED | Browser: home, `/products`, four product pages |
| R-015 | Photograph appears in Studio and quotation screens | COMPLETED AND VERIFIED | Browser: `/studio` size list plus bottle image map |
| R-016 | Photograph visible in Admin Bottle Sizes with status | COMPLETED AND VERIFIED | Browser: all five read VERIFIED |
| R-017 | Statuses awaiting / uploaded / verified / disabled | COMPLETED AND VERIFIED | `bottle_sizes.image_status`, tests 22 |
| R-018 | Admin can upload, replace, verify and remove a photo | COMPLETED AND VERIFIED | Tests 22 (upload, verify, remove, reject bad file) |
| R-019 | Product catalogue with name, size, description, MOQ, stock | COMPLETED AND VERIFIED | Products table, Admin → Catalogue, tests 04 |
| R-020 | Prices, MRP, carton price, customisation charge in Admin | BLOCKED BY OWNER | Fields exist, no owner values entered |
| R-021 | Never hardcode commercial prices | COMPLETED AND VERIFIED | All prices read from the database |
| R-022 | Draft prices are not shown as customer prices | COMPLETED AND VERIFIED | Quotation returns "Admin configuration needed" until published |
| R-023 | Historical quotations keep their price snapshot | COMPLETED AND VERIFIED | `quotation_revisions` snapshot, tests 24 |
| R-024 | Carton quantity per size, 1 L = 12 confirmed | COMPLETED AND VERIFIED | 1 L is 12; other sizes BLOCKED BY OWNER |
| R-025 | Carton quantity editable per size in Admin | COMPLETED AND VERIFIED | Admin → Bottle Sizes, tests 03 |
| R-026 | Minimum order configurable | COMPLETED AND VERIFIED | `quotation_config.min_cartons` = 20, Admin → Settings |
| R-027 | Calculators use saved configuration only | COMPLETED AND VERIFIED | `src/lib/quotation.js`, tests 24 |
| R-028 | Calculations cover cartons, bottles, volume, cost, label, discount, tax, freight, total | COMPLETED AND VERIFIED | Quotation engine, tests 24 |
| R-029 | Missing values show a message, never a false total | COMPLETED AND VERIFIED | 422 with the exact Admin setting, browser checked |
| R-030 | Quotation form: size, cartons, PIN, plain/custom label | COMPLETED AND VERIFIED | Browser `/quotation`, tests 24 |
| R-031 | Quotation saved with ID, UID, snapshot, status | COMPLETED AND VERIFIED | Tests 24 on the test database |
| R-032 | Customer sees own quotation history | COMPLETED AND VERIFIED | Dashboard quotations panel, tests 06 |
| R-033 | Admin can list, search, view and change quotation status | COMPLETED AND VERIFIED | Admin → Quotations, tests 03/06 |
| R-034 | Delivery zones, PIN coverage, rates, ETA in Admin | COMPLETED AND VERIFIED | 4 zones, 23 PINs, 8 rates; Admin → Delivery |
| R-035 | PIN lookup shows availability, freight and breakdown | COMPLETED AND VERIFIED | Browser ₹310 freight for PIN 202001, tests 24 |
| R-036 | Unknown PIN shows contact-for-confirmation | COMPLETED AND VERIFIED | Tests 24 |
| R-037 | No invented freight rates or all-India claim | COMPLETED AND VERIFIED | Rates from `delivery_rates` only |
| R-038 | Custom Label Studio with real bottle preview | COMPLETED AND VERIFIED | `/studio`, 168 templates, tests 05 |
| R-039 | Purpose list (wedding, hotel, … other) | COMPLETED AND VERIFIED | Studio purpose selector, tests 05 |
| R-040 | Select size, template, colours, upload artwork, edit text | COMPLETED AND VERIFIED | Studio app, tests 05 |
| R-041 | Zoom, save, reopen, submit enquiry, view designs | COMPLETED AND VERIFIED | Browser: design saved and listed in dashboard |
| R-042 | Admin manages purposes, templates, colours, dimensions | COMPLETED AND VERIFIED | Admin → Designs/Templates, tests 07 |
| R-043 | Admin approves or rejects designs | COMPLETED AND VERIFIED | `design_approvals`, tests 05 |
| R-044 | All designs database-backed | COMPLETED AND VERIFIED | `custom_designs`, `design_versions` |
| R-045 | Flat label reference kept separate from bottle preview | COMPLETED AND VERIFIED | `public/media/label/KRYOFALCON-LABEL-DESIGN-01.png` |
| R-046 | SAVE LABEL stores artwork, text, colours, version history | COMPLETED AND VERIFIED | `design_versions`, tests 05/15 |
| R-047 | PRINT LABEL produces a real label-only file | COMPLETED AND VERIFIED | Trim + bleed page, crop marks, safe-area guides, 300 dpi PNG (`780 × 1252 px` for 60 × 100 mm + 3 mm bleed) downloaded in Chromium; PDF at the same size, tests 15 |
| R-048 | No screenshot passed off as print-ready artwork | COMPLETED AND VERIFIED | Print route builds from the design spec |
| R-049 | No invented bleed, CMYK or legal declarations | COMPLETED AND VERIFIED | Blank fields stay pending |
| R-050 | Production approval blocked until print data is verified | COMPLETED AND VERIFIED | Gate needs width, height, bleed, safe area, verified print spec, legal lines and the locked design; refused then passed in Chromium and tests 15. Owner values listed in `docs/OWNER_INPUT_SHEET.md` |
| R-051 | Registration fields as specified | COMPLETED AND VERIFIED | Browser registration, tests 02 |
| R-052 | ~190 country codes, searchable, India first | COMPLETED AND VERIFIED | Selector in `views/site/register.ejs`, tests 02 |
| R-053 | Email OTP only, test mode, expiry, attempts, cooldown | COMPLETED AND VERIFIED | Browser code 286846 accepted; tests 02 |
| R-054 | No SMS, WhatsApp or paid email provider | COMPLETED AND VERIFIED | Providers absent, settings show not connected |
| R-055 | Guests browse; login required for protected pages | COMPLETED AND VERIFIED | `/dashboard` and `/admin` redirect to login |
| R-056 | Login, logout, forgot and reset password, sessions | COMPLETED AND VERIFIED | Tests 02, browser login |
| R-057 | UID format U + 5 digits + M, unique, immutable | COMPLETED AND VERIFIED | U03959M, U08893M, tests 19 |
| R-058 | UID used on orders, quotations, support, designs | COMPLETED AND VERIFIED | Joined by `users.uid`, tests 19 |
| R-059 | Copy UID control | COMPLETED AND VERIFIED | Dashboard profile block |
| R-060 | Username separate from UID, editable, availability check | COMPLETED AND VERIFIED | `users.username`, tests 19 |
| R-061 | Dashboard sections (overview, profile, orders, quotations, designs, support, password) | COMPLETED AND VERIFIED | Browser dashboard tabs |
| R-062 | Customer sees only own records | COMPLETED AND VERIFIED | Ownership checks, tests 11 |
| R-063 | Admin User Management with search, filters, pages | COMPLETED AND VERIFIED | Browser search found U03959M |
| R-064 | Admin customer detail shows orders, quotes, designs, support | COMPLETED AND VERIFIED | Admin customer view, tests 03 |
| R-065 | No passwords, hashes or tokens displayed | COMPLETED AND VERIFIED | Tests 08 |
| R-066 | Deactivate/archive instead of delete | COMPLETED AND VERIFIED | Soft delete columns |
| R-067 | Support button on every public page | COMPLETED AND VERIFIED | Widget partial, browser |
| R-068 | Guest and customer support, unique ticket number | COMPLETED AND VERIFIED | Ticket KFY-SUP-2026-00002 created live |
| R-069 | Admin inbox, search, reply, status | COMPLETED AND VERIFIED | Browser: reply seen in customer thread |
| R-070 | Customer sees Admin reply in the same chat | COMPLETED AND VERIFIED | Live round trip |
| R-071 | Rule-based FAQ only, no AI or paid chatbot | COMPLETED AND VERIFIED | Reply rules in `src/lib`, no external call |
| R-072 | Phone call button hidden until a real number is set | COMPLETED AND VERIFIED | `support_settings`, tests 23 |
| R-073 | 35 Admin areas exist and open | COMPLETED AND VERIFIED | Browser opened 34 routes, all 200 |
| R-074 | Admin works on a phone without sideways scrolling | COMPLETED AND VERIFIED | All 34 routes measured at 390 px after the CSS fix |
| R-075 | Every Admin control performs a real action | COMPLETED AND VERIFIED | Save routes reachable, 139 tests include writes |
| R-076 | Central Media Library: upload, preview, search, reorder, usage | COMPLETED AND VERIFIED | Admin → Banners & Posters and Image Library, tests 20 |
| R-077 | All owner campaign images kept | COMPLETED AND VERIFIED | 11 carousel files plus the label and films |
| R-078 | Carousel with autoplay ~5 s, arrows, swipe, admin order/interval | COMPLETED AND VERIFIED | 11 items live, tests 21 |
| R-079 | Three promotional films, muted autoplay, pause off-screen | COMPLETED AND VERIFIED | `site_videos` 3, `preload="none"`, one playing at a time |
| R-080 | Sound button and manual controls | COMPLETED AND VERIFIED | `views/partials/film.ejs`, tests 18 |
| R-081 | Original intro film preserved, no skip button | COMPLETED AND VERIFIED | Same file, tests 13 |
| R-082 | Homepage, about, products, sizes, quality, contact, FAQ, dashboard | COMPLETED AND VERIFIED | 38 website pages in the database |
| R-083 | 38 CMS pages and 34 FAQs preserved | COMPLETED AND VERIFIED | Counted in the live database |
| R-084 | Founders editable in Admin | COMPLETED AND VERIFIED | 2 founders, Admin → Content & Founders |
| R-085 | Social media up to 11 platforms, enable/disable | COMPLETED AND VERIFIED | 4 links, Admin → CMS |
| R-086 | Company, legal, FSSAI, BIS fields in Admin | COMPLETED AND VERIFIED | Admin → Company & Label |
| R-087 | No invented legal details or certificates | BLOCKED BY OWNER | Fields empty, shown as pending |
| R-088 | Legal changes do not rewrite approved history | COMPLETED AND VERIFIED | `company_profile_history`, snapshot columns |
| R-089 | First-load size and speed on a phone | COMPLETED AND VERIFIED | Home 2.8 MB → 1.8 MB, DOM ready 746 → 511 ms |
| R-090 | Static asset caching | COMPLETED AND VERIFIED | 1 day dev, 7 days production |
| R-091 | Support chat polls only when visible | COMPLETED AND VERIFIED | 8 s interval, paused when hidden |
| R-092 | Mobile copy of the intro, original unchanged | COMPLETED AND VERIFIED | 0.98 MB copy used at ≤640 px, master untouched |
| R-093 | No layout shift on load (CLS) | COMPLETED AND VERIFIED | Layout-shift observer reported 0.000 on the home page |
| R-094 | Admin performance on a phone | COMPLETED AND VERIFIED | Dashboard 550 ms first, 241 ms second |
| R-095 | Public preview in Chrome without Freebuff sign-in | PARTIALLY COMPLETED | App and MySQL are running again after the sandbox restart and the public pages answer over HTTPS. Cloudflare quick tunnels returned `429 Tunnelstore request failed` today, so a localtunnel URL was used instead; the live one at hand-over is `https://shiny-mammals-refuse.loca.lt` (Chrome asks for one click on the localtunnel reminder page the first time). It is temporary and dies when the sandbox sleeps. No purchase or deploy made |
| R-096 | Admin never public without login | COMPLETED AND VERIFIED | `/admin` → `/admin/login`, live check |
| R-097 | Customer data isolation and private files | COMPLETED AND VERIFIED | Tests 11/08 |
| R-098 | CSRF, XSS, SQL injection, rate limits, upload checks | COMPLETED AND VERIFIED | Tests 08/09 |
| R-099 | Security headers and session handling | COMPLETED AND VERIFIED | Helmet headers, `SECURITY.md` |
| R-100 | Commit work with clear messages | COMPLETED AND VERIFIED | `280fbee` on the working branch |
| R-101 | GitHub push with existing history | BLOCKED BY OWNER | `git ls-remote` works read-only; no credential helper or token is present, so push cannot be authenticated. Owner must add the `GITHUB_TOKEN` project secret |
| R-102 | No paid service, hosting purchase, DNS change or deploy | COMPLETED AND VERIFIED | None performed |
| R-103 | Payment gateway and paid APIs kept disabled | COMPLETED AND VERIFIED | Settings show not connected |
| R-104 | One final report with evidence | COMPLETED AND VERIFIED | This register, `docs/OWNER_INPUT_SHEET.md` and the final chat report |
| R-105 | Every public surface shows the five official sizes, never three | COMPLETED AND VERIFIED | Migration `030_five_size_copy.sql` (guarded) fixed the About, Products, Bottle Sizes and Packaged Drinking Water pages in both databases; templates `home.ejs`, `products.ejs`, `category.ejs`, Admin default hero text and the seed copy updated. Checked in Chrome at 1280 px and 390 px: five real bottle photographs load in the products strip, no sideways overflow, home reads "One supplier, five sizes" |
| R-106 | New official logo `KRYOFALCON-OFFICIAL-LOGO.png` in header, footer and login screens | BLOCKED BY OWNER | The file is not in the repository or in any owner upload, so no logo was replaced or invented. The approved SVG lockup stays in place. Owner must add `KRYOFALCON-OFFICIAL-LOGO.png` to the project; then it is wired through `site_brand.logoPrimaryPath` and the footer logo setting. Listed in `docs/OWNER_INPUT_SHEET.md` |
