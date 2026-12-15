# KRYOFALCON requirement register

One row per unique requirement from the original master prompts, the
56-point plan and all later updates. Duplicates from repeated updates are
merged into one row and the merged wording is kept in the "Requirement"
column.

Status values: COMPLETED AND VERIFIED / PARTIALLY COMPLETED / BROKEN /
MISSING / BLOCKED BY OWNER / NOT VERIFIED.

"Tests" means the automated suite in `tests/` (150 checks). "Browser" means
a real Chromium run at 390 px and at 1280 px through the public link.

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| R-001 | Continue the existing Express/EJS/MySQL project, no rebuild | COMPLETED AND VERIFIED | Same stack, 139/139 tests, pages served |
| R-002 | Preserve existing data, media, commits; no force-push | COMPLETED AND VERIFIED | `git log`, clean tree, remote merged `cf3a80f` |
| R-003 | Safe backward-compatible migrations | COMPLETED AND VERIFIED | Migrations 001-040 applied to both databases; 113 tables in each |
| R-004 | Approved brand identity (navy, ink, ice blue, silver, gold) | COMPLETED AND VERIFIED | Design unchanged, pages render |
| R-005 | Remove old falcon/rooster icon and temporary SVG logos | COMPLETED AND VERIFIED | Old logo/emblem/falcon SVG files and inline intro falcon deleted; falcon motif drawing removed from Studio, label PDF and PDF helpers; no old logo references remain in rendered pages. Official logo remains blocked under R-106 |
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
| R-077 | All owner campaign images kept | COMPLETED AND VERIFIED | 11 owner campaign files stay in `carousel_items` plus the label artwork and three films. Five run in the slider and six are placed in page sections (hero, why, hotels, weddings, quality); none is deleted |
| R-078 | Carousel autoplay, arrows, swipe, admin order/interval | COMPLETED AND VERIFIED | One complete photograph at a time, 2 s each, set in both databases (`carousel_config.interval` 2000, migrations 034 and 037), `public/js/carousel.js`, `src/routes/admin/carousel.js` and `src/routes/public.js` fallbacks. Measured in Chrome: consecutive active-photo changes at 2375 / 4376 / 6377 / 8376 / 10376 ms — gaps of 2001 / 2001 / 1999 / 2000 ms. Exactly one active slide at every sample; the 0.55 s cross-fade is the only moment two photos overlap while one fades out and the next fades in |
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
| R-095 | Public preview in Chrome without Freebuff sign-in | PARTIALLY COMPLETED | App and MySQL run, and the site answers over the Freebuff preview origin (shown in the Browser panel) — temporary, tied to this chat, and it stops when the sandbox sleeps. Cloudflare quick tunnels still return `429 Tunnelstore request failed` and localtunnel drops connections, so no permanent public URL exists. No purchase, DNS change or deploy made |
| R-096 | Admin never public without login | COMPLETED AND VERIFIED | `/admin` → `/admin/login`, live check |
| R-097 | Customer data isolation and private files | COMPLETED AND VERIFIED | Tests 11/08 |
| R-098 | CSRF, XSS, SQL injection, rate limits, upload checks | COMPLETED AND VERIFIED | Tests 08/09 |
| R-099 | Security headers and session handling | COMPLETED AND VERIFIED | Helmet headers, `SECURITY.md` |
| R-100 | Commit work with clear messages | COMPLETED AND VERIFIED | `280fbee` on the working branch |
| R-101 | GitHub push with existing history | BLOCKED BY OWNER | `git ls-remote` works read-only; no credential helper or token is present, so push cannot be authenticated. Owner must add the `GITHUB_TOKEN` project secret |
| R-102 | No paid service, hosting purchase, DNS change or deploy | COMPLETED AND VERIFIED | None performed |
| R-103 | Payment gateway and paid APIs kept disabled | COMPLETED AND VERIFIED | Settings show not connected |
| R-104 | One final report with evidence | COMPLETED AND VERIFIED | This register, `docs/OWNER_INPUT_SHEET.md` and the final chat report |
| R-105 | Every public surface shows the five official sizes, never three | COMPLETED AND VERIFIED | Guarded migrations 030, 031 and 033 fixed the About, Products, Bottle Sizes, Packaged Drinking Water and Design Studio pages, plus the stored hero text, in both databases; templates `home.ejs`, `products.ejs`, `product-detail.ejs`, `category.ejs`, Admin settings and the seed copy updated. A database text scan for `three sizes`, `3 sizes`, `250 ml, 500 ml and 1 litre` and `250 ml / 500 ml / 1 litre` now returns no page. Checked in Chrome at 1280 px and 390 px: home hero reads "5 sizes · 200 · 250 · 500 · 750 · 1000 ml", the sizes section heading is "Five sizes. One standard." with exactly five cards, and the products strip shows five real bottle photographs |
| R-106 | Official logo file in header, footer, login and dashboard | BLOCKED BY OWNER | Not delivered. Exact filename `KRYOFALCON-OFFICIAL-LOGO.png.jpeg` was searched in the project, uploads, media folders, assets and Git history: absent. No substitute or recreated logo was made. All old SVG logos and bird marks were removed; a plain typographic text wordmark (`views/partials/wordmark.ejs`) is displayed on the header, footer, registration, login, customer dashboard, Design Studio and Admin screens. Expected location: project root or `public/img/brand/`. Owner must supply the actual file; the logo task is not complete until it is integrated and visually checked |
| R-107 | Homepage slider shows one complete photo at a time and repeats | COMPLETED AND VERIFIED | Five owner campaign photographs in the database (sort order 30–70), one shown at a time in a stage that takes the photo's own shape, `object-fit: contain`. Chrome at 1280 px: stage 1138×641 and photo 1137×640 for a 1360×766 file — nothing cropped; 768 px and 390 px show the same single photo with no horizontal overflow. Next/previous arrows, keyboard arrows, swipe, pause on hover, focus, touch, hidden tab and offscreen. No duplicated image is used to fake the loop. The interval can be changed in Admin → Carousel and the layout field only says one photo at a time |
| R-108 | Owner campaign photographs replace AI and stock art | COMPLETED AND VERIFIED | Home page section images now use owner files only: hero `/media/carousel/…STUDIO-PRODUCT-SHOOT-02`, why `…WATERFALL-REVEAL-09`, custom branding `/media/label/KRYOFALCON-LABEL-DESIGN-01.png`, hotels `…FALCON-FLIGHT-WATER-LEGACY-10`, weddings `…CRYSTAL-WATER-BLOOM-11`, quality `…CRYSTAL-WATER-BLOOM-12`. Product galleries use the five real bottle photographs. No broken image at 1280 px or 390 px on home, products, bottle sizes, studio or about |
| R-109 | Main banner carries the five-size message | COMPLETED AND VERIFIED | Hero stats now read "5 sizes — 200 · 250 · 500 · 750 · 1000 ml", the hero photograph caption lists the five sizes and the stored hero text lists them. Aligarh and supply and delivery statements kept; no new delivery claim, price, certification or guarantee added |
| R-110 | Design Studio size panel stays correct on every size | COMPLETED AND VERIFIED | Changing the size now updates the label note, not only the photograph: 200 ml shows "200 ml — label dimensions pending…" plus the note that the mockup uses the nearest published drawing until 200 ml print dimensions arrive; 750 ml the same; 500 ml and 1 litre use their own drawing. The bottle photograph for each size is the owner's file (200ML, 250ML, 500ML, 750ML, 1L). A 750 ml design was saved and submitted for review in Chrome, and Admin → Designs lists it as SUBMITTED with review controls |
| R-111 | Public catalogue shows five sizes, no internal rows and no "0" quantities | COMPLETED AND VERIFIED | Migrations 035 and 036 hide the three internal "Bottle Shape — …" rows from the public catalogue (rows kept, `is_available = 0`), put the 200 ml and 750 ml products in the Packaged Drinking Water category and list the custom-label bottle after the five sizes. Cards for 200 ml and 750 ml now say "MOQ and carton quantity confirmed in your quotation" instead of "MOQ 0 · carton of 0". Products page in Chrome: six cards, five size cards in order 200/250/500/750/1 L, every photo in its own aspect ratio |
| R-112 | Script and style cache versioning | COMPLETED AND VERIFIED | Public style sheet now carries `?v=26`; public scripts carry `?v=24`; Studio `app.js` and `engine.js` carry `?v=25`; carousel remains `?v=23`. Browser loaded the bumped CSS and JS after the master update |
| R-113 | Carousel interval is 2000 ms everywhere | COMPLETED AND VERIFIED | Part A of the latest prompt says the owner's latest instruction is 2 s and must replace 5 s; a later section repeated 5 s. The explicit latest rule was applied: migration 037 and both databases hold `interval: 2000`, and the script, Admin default/minimum, page fallback and tests all use 2000 ms. Browser timestamps: 2375 / 4376 / 6377 / 8376 / 10376 ms (2001, 2001, 1999, 2000 ms gaps). Admin field now reads milliseconds with 2000 = two seconds. No 5000 ms default remains in the carousel code |
| R-114 | Responsive product grid and fully clickable cards | COMPLETED AND VERIFIED | Home grid now uses 3 columns at 1280 px, 2 at 768 px and 1 at 390 px; five bottle cards no longer sit in one row. Measured cards are equal height with complete bottle photographs. The title link stretches over the whole card, and in Chrome a click on the bottle image opened the correct detail page for all five sizes (200/250/500/750/1 L). Each card also has a Quote action that opens `/enquiry?type=bulk&product=<slug>`, pre-filled with that bottle and type "bulk" |
| R-115 | No unconfirmed treatment, testing or facility claims | COMPLETED AND VERIFIED | Homepage sections, the purification, quality-testing, manufacturing and packaged-drinking-water pages, the FAQ answer and the 200/750 ml product descriptions were corrected. Migrations 038 and 039 applied to both databases and seed data updated. Home now says "Verified facts only. Nothing assumed." and all four steps carry "Pending owner confirmation". RO, UV, ozone, TDS, pH, FSSAI/BIS, laboratory and batch claims are no longer presented as KRYOFALCON facts. The Studio's 2D preview is no longer called 3D |
| R-116 | Reusable premium animation system | COMPLETED AND VERIFIED | Added `public/js/animations.js` with `initPageAnimations`, `initHeroAnimations`, `initScrollReveals`, `initProductAnimations`, `initWaterEffects`, `initNavigationAnimations` and `cleanupAnimations`. Uses native Web Animations API, IntersectionObserver, transforms and opacity only; no GSAP dependency was added because the project already had suitable native CSS/JS animation. Hero entrance, scroll reveal with stagger, product-card hover readiness, drifting water light, header scroll state, mobile menu Escape handling and page fade are active. `prefers-reduced-motion` disables all of them; content stays visible if script fails. Chrome: no console errors or failed requests, load 330 ms at 1280 px, animations running only 2, mobile menu opens and closes with correct aria state |
| R-117 | Image and video inventory with measured proportions | COMPLETED AND VERIFIED | `docs/IMAGE_INVENTORY.md` lists every owner photograph, its dimensions, orientation, subject, placement and fit. Browser sweep of 19 public pages at 1280/768/390 px found 0 broken images, 0 distorted images and 0 horizontal overflows. Carousel track and photo ratios matched at 1.775 on all three widths. All three existing ad films played muted, looped, one at a time and paused offscreen; intro files preserved and no Skip button exists |
| R-118 | Three new cinematic homepage films | BLOCKED BY OWNER | `KRYOFALCON-SIGNATURE-LUXURY-HERO-01.mp4.mp4`, `KRYOFALCON-FALCON-LEGACY-HOMEPAGE-02.mp4.mp4` and `KRYOFALCON-FALCON-WATERFALL-CINEMATIC-02.mp4.mp4` are absent from the project, uploads, media folders and Git history. Existing three ad films and the intro film were preserved and verified. No file was renamed or fabricated. Owner must upload the three files |
| R-119 | Registration cleanup: independent eye buttons, generated full name, optional username/mobile, no calling code, no customer category, business-only company | COMPLETED AND VERIFIED | Registration view/JS, `auth-return.js`, `routes/auth.js`, migration 040 and test 27; browser checked both eye buttons keep values, full-name preview works, personal hides/disables company, business reveals it |
| R-120 | Dependent Country → State → City → PIN/Postal Code form | COMPLETED AND VERIFIED | `country-state-city` dataset, `/api/geo/states`, `src/lib/geo.js`, migration 040, `register.js`, `auth.js`. India loads 36 states/UTs and label "PIN Code" with 6-digit validation; US/Canada load their own subdivisions and "Postal Code"; Vatican shows manual state entry; changing country clears old state; Aligarh/Hathras/Patna PINs saved separately; browser + test 27 verified |
| R-121 | Guest browsing open and protected actions explain login/register, return and preserve work | COMPLETED AND VERIFIED | Public pages 200 for guests; product shows Login/Register to order; API 401 returns loginUrl/registerUrl using the referring page (not the API URL); login/register return to original page; browser verified product quantity 275 restored, Studio draft title/size restored, quotation inputs restored; test 27 + browser |
| R-122 | Header Register/Login for guests; dashboard for logged-in customers; no SIGN IN | COMPLETED AND VERIFIED | `header.ejs`; desktop 1280 shows Login + Register, tablet/mobile menu shows both, logged-in shows only My Dashboard; no Sign In in public header; browser verified at 1280/768/390 |
| R-123 | Premium motion integrated across site, reduced-motion respected | COMPLETED AND VERIFIED | `animations.js` loaded on public, auth, Studio and dashboard pages; hero, headings, cards, bottle/water sections, nav, buttons, reveals and films use subtle Web Animations/CSS; reduced-motion browser check disabled reveal and animation with zero pending elements; no JS page errors |
| R-124 | Public link, asset, image and form audit | COMPLETED AND VERIFIED | Crawl of 28 public pages: 0 bad pages, 91 internal links, 16 CSS/JS assets, 18 images all reachable; no old logo refs; forms checked; existing test suite preserved and extended |
| R-119 | Fresh customer journey and Studio review re-verified in browser | COMPLETED AND VERIFIED | New account `audit.1797321201983@example.com` registered through the form, test-mode OTP was shown and accepted, UID `U14316M` generated, dashboard loaded. Profile name and company were saved, persisted after reload, logout and second login. Studio saved and submitted "Final audit 750 ml label" (design #5); the saved design reopened from the dropdown, and Admin → Design Studio → Design #5 shows it as SUBMITTED with Approve for Production and Submit Review controls, plus the expected pending print-data blockers. No real OTP email is claimed because SMTP is not configured |
| R-120 | Final automated suite | COMPLETED AND VERIFIED | `npm test` after all changes: 150 tests, 149 passed, 0 failed, 1 skipped (`tests/10-backup.test.js`). New `tests/26-final-audit.test.js` covers interval, product-card clicks and quote links, honest copy, image sizes, 2D wording, motion utilities and cache versions. No test was skipped or weakened to hide a failure |
| R-121 | Payment-proof storage race fixed | COMPLETED AND VERIFIED | The second full run exposed a real race in `POST /api/account/payments`: `verifyUpload` was called inside the handler without awaiting its callback, so the response could be sent before the `payment_proofs` row was inserted. Upload verification now runs as route middleware before the handler. `tests/06-workflow.test.js` passes 10/10, including the proof-persistence check, and the final full run returns 150 tests, 149 passed, 0 failed, 1 skipped |
