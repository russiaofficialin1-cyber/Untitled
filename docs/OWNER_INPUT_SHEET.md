# KRYOFALCON — Owner input sheet

Everything below is real business data that only you can supply. Nothing here
is filled in, guessed or copied from the QA test data. The website, the Admin
Panel, the quotation engine, the label workflow and the print gate all work
now; they stay in "pending" state until these values are entered.

How to send it back: fill the "Your value" column and give the sheet to the
team, or enter the values yourself in the Admin Panel screen named in each row.

---

## 1. Carton packing

Admin screen: **Bottle Sizes & Images** (`/admin/bottle-sizes`) → field
"Bottles per carton".

| Bottle size | Your value |
|---|---|
| 200 ml | |
| 250 ml | |
| 500 ml | |
| 750 ml | |
| 1 litre | 12 (already confirmed) |

## 2. Prices

Admin screen: **Catalogue → Products** (`/admin/products`) and **Pricing &
Offers** (`/admin/pricing`). The quotation engine refuses to quote until a
price is published, so a missing price can never become ₹0.

For each of the five sizes:

| Bottle size | Selling price (₹ per bottle) | MRP (₹ per bottle) | Carton price (₹ per carton) | Your value |
|---|---|---|---|---|
| 200 ml | | | | |
| 250 ml | | | | |
| 500 ml | | | | |
| 750 ml | | | | |
| 1 litre | | | | |

Also needed:

| Item | Admin screen | Your value |
|---|---|---|
| Custom label charge (₹ per bottle or per carton — say which) | Pricing & Offers / Products | |
| Minimum order quantity (cartons) | Pricing & Offers → Quotation settings | |
| Tax rate (%) and the tax note shown on quotes | Pricing & Offers → Quotation settings | |
| Quotation validity (days) | Pricing & Offers → Quotation settings | |

## 3. Delivery and freight

Admin screen: **Delivery & Zones** (`/admin/delivery`).

| Item | Your value |
|---|---|
| Freight rate per carton for each zone (or flat rate) | |
| Minimum order value for free delivery, if any | |
| Serviceable PIN codes (list, or the area list you want covered) | |
| Delivery time (days) per zone | |

The site does not claim all-India delivery. A PIN code that is not listed
shows "contact us to confirm".

## 4. Legal and licence details printed on the label

Admin screen: **Company & Label** (`/admin/company-profile`). Each of these is
printed on the label exactly as entered.

| Item | Admin field | Your value |
|---|---|---|
| Legal entity name | Legal entity name | |
| Registered / operational address | Registered / operational address | |
| Manufacturer / bottler name and address | Manufacturer name, Manufacturer address | |
| Packer name and address (if different) | Packer / bottler, Packer address | |
| Marketer / brand owner | Marketer / brand owner | |
| FSSAI licence number (14 digits) | FSSAI licence number | |
| BIS licence number (only if valid) | BIS licence number | |
| Net quantity wording | Net quantity wording | |
| Official contact number printed on labels | Official contact number | |
| Support phone number and working hours for the website | Support settings (`/admin/support-settings`) | |

Do not send a licence number you do not hold. An empty field is safe; a wrong
number on a printed bottle is not.

## 5. Label print specification

Admin screen: **Bottle Sizes & Images** (`/admin/bottle-sizes`) → label width,
label height, bleed, safe area, and "Print specification".

Ask your label printer or bottle manufacturer for each size:

| Item | Your value |
|---|---|
| Label width (mm), trim | |
| Label height (mm), trim | |
| Bleed (mm) — usually 2 to 3 mm | |
| Safe area (mm) — margin with no text | |
| Material and finish (paper / BOPP / matte / gloss) | |
| Print process and colour reference, if the printer gives one | |

When you enter these and set "Print specification" to **Verified**, the
production approval gate opens. Until then a label can be designed, saved as a
PDF and printed as a proof, but it cannot be approved for production.

---

## Three cinematic films

Admin screen: **Films & Videos**. The three files named in the latest brief
are not in the project or its history yet:

| Requested file | Intended placement | Your file |
|---|---|---|
| `KRYOFALCON-SIGNATURE-LUXURY-HERO-01.mp4.mp4` | Primary homepage hero film | |
| `KRYOFALCON-FALCON-LEGACY-HOMEPAGE-02.mp4.mp4` | Separate homepage brand-story film | |
| `KRYOFALCON-FALCON-WATERFALL-CINEMATIC-02.mp4.mp4` | Separate homepage purity/falcon film | |

Upload them without renaming so the website can keep the exact filenames.
The three existing promotional films and the intro film are preserved.

## Verified treatment and quality facts

The current website does not claim RO, UV, ozone, carbon filters, micron
ratings, TDS, pH, mineral content, laboratory results, batch testing, FSSAI or
BIS approval, or a facility until you confirm them in writing. Send the actual
installed treatment stages, test reports, licence numbers and facility details
to replace the "Pending owner confirmation" notes.

## Brand logo file

The official logo file is not in the project yet, even though the owner
confirmed the exact filename `KRYOFALCON-OFFICIAL-LOGO.png.jpeg`. A search of
the project, uploads, media/assets folders and Git history finds no such file.
Please upload the original file (project root or `public/img/brand/`).

All old falcon/rooster emblems and temporary SVG logos were removed. Until the
official file arrives, the site uses only a plain typographic text wordmark in
the header, footer, registration, login, customer dashboard, Design Studio and
Admin screens. No substitute logo is drawn, recreated or stretched. The logo
task stays blocked until the real file is integrated and visually verified.

---

## What happens after you send this

1. The team enters the values in the Admin Panel screens named above.
2. A real quotation is generated end to end and checked against your numbers.
3. One label is saved as a PDF at your exact print size, printed on paper and
   checked against the bottle.
4. Production approval is recorded for that label version.
