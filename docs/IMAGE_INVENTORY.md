# KRYOFALCON image and video inventory

Audit date: 15 December 2026. Dimensions are read from the original files
with `file`. Orientation is `portrait` when height is greater than width.
Owner files are kept at their original filenames and are not altered.

## 1. Product bottle photographs

| File | Dimensions | Orientation | Subject | Final placement | Fit |
|---|---|---|---|---|---|
| `public/media/products/KRYOFALCON-PRODUCT-BOTTLE-200ML.jpg` | 896 × 1120 | Portrait (4:5) | Owner photo, 200 ml bottle | Home product card, `/products` card, `/products/kryofalcon-water-200ml` main image and related cards, Design Studio bottle map, Admin → Bottle Sizes | `object-fit: contain` inside the 4:5 card/gallery frame. Never stretched or cropped |
| `public/media/products/KRYOFALCON-PRODUCT-BOTTLE-250ML.jpg` | 896 × 1120 | Portrait (4:5) | Owner photo, 250 ml bottle | Home card, `/products` card, 250 ml detail page and related cards, Studio, Admin → Bottle Sizes | `object-fit: contain` |
| `public/media/products/KRYOFALCON-PRODUCT-BOTTLE-500ML.jpg` | 896 × 1120 | Portrait (4:5) | Owner photo, 500 ml bottle | Home card, `/products` card, 500 ml detail page and related cards, Studio, Admin → Bottle Sizes | `object-fit: contain` |
| `public/media/products/KRYOFALCON-PRODUCT-BOTTLE-750ML.jpg` | 896 × 1120 | Portrait (4:5) | Owner photo, 750 ml bottle | Home card, `/products` card, 750 ml detail page and related cards, Studio, Admin → Bottle Sizes | `object-fit: contain` |
| `public/media/carousel/KRYOFALCON-PRODUCT-BOTTLE-1L.png.jpeg` | 1281 × 1600 | Portrait (0.80) | Owner photo, 1 litre bottle (JPEG data with the owner's double extension) | Home card, `/products` card, 1 litre detail page and related cards, Studio, Admin → Bottle Sizes; inactive carousel row 1 | `object-fit: contain` |

## 2. Owner campaign photographs

| File | Dimensions | Orientation | Subject | Final placement | Fit |
|---|---|---|---|---|---|
| `public/media/carousel/KRYOFALCON-STUDIO-PRODUCT-SHOOT-02.png.jpeg` | 1360 × 766 | Landscape | Studio bottle shoot | Home hero figure; stored carousel row 2 (inactive) | Hero: fluid width, `height: auto`, `object-fit: contain`; max-width 560 px |
| `public/media/carousel/KRYOFALCON-COMPLETE-BOTTLE-COLLECTION-03.png.jpeg` | 1360 × 766 | Landscape | Complete bottle collection | Active homepage carousel, slide 1 of 5 | Carousel stage copies the 1.775 photo ratio; `object-fit: contain` |
| `public/media/carousel/KRYOFALCON-PURE-WATER-LUXURY-CAMPAIGN-04.png.jpeg` | 1360 × 765 | Landscape | Pure water luxury campaign | Active carousel, slide 2 of 5 | Same as above |
| `public/media/carousel/KRYOFALCON-FIVE-SIZE-SIGNATURE-CAMPAIGN-05.png.jpeg` | 1344 × 756 | Landscape | Five-size signature campaign | Active carousel, slide 3 of 5 | Same as above |
| `public/media/carousel/KRYOFALCON-ART-OF-PURE-REFRESHMENT-AD-06.png.jpeg` | 1344 × 756 | Landscape | Refreshment campaign | Active carousel, slide 4 of 5 | Same as above |
| `public/media/carousel/KRYOFALCON-FALCON-LEGACY-BRAND-AD-07.png.jpeg` | 1344 × 756 | Landscape | Falcon legacy brand artwork | Active carousel, slide 5 of 5 | Same as above |
| `public/media/carousel/KRYOFALCON-WATERFALL-REVEAL-09.png.jpeg` | 1344 × 756 | Landscape | Waterfall reveal | Home “Why KRYOFALCON” split image; stored carousel row 8 (inactive) | `.split-media img`: fluid width, `height: auto`, `object-fit: contain` |
| `public/media/carousel/KRYOFALCON-FALCON-FLIGHT-WATER-LEGACY-10.png.jpeg` | 1344 × 756 | Landscape | Falcon in flight over water | Home Hotels &amp; Restaurants split image; carousel row 9 (inactive) | `object-fit: contain`, fluid width |
| `public/media/carousel/KRYOFALCON-CRYSTAL-WATER-BLOOM-11.png.jpeg` | 1344 × 756 | Landscape | Crystal water bloom | Home Weddings &amp; Celebrations split image; carousel row 10 (inactive) | `object-fit: contain`, fluid width |
| `public/media/carousel/KRYOFALCON-CRYSTAL-WATER-BLOOM-12.png.jpeg` | 1344 × 756 | Landscape | Crystal water bloom, second frame | Home Quality &amp; Testing split image; carousel row 11 (inactive) | `object-fit: contain`, fluid width |

Only the five active carousel rows are loaded into the homepage slider. The
other six campaign rows remain in the database and are hidden, not deleted.

## 3. Label artwork

| File | Dimensions | Orientation | Subject | Final placement | Fit |
|---|---|---|---|---|---|
| `public/media/label/KRYOFALCON-LABEL-DESIGN-01.png` | 450 × 1102 | Portrait | Owner-supplied flat KRYOFALCON label artwork | Home Custom Bottle Branding panel; `/products` custom-label card; custom-label product page; Design Studio reference panel | `.label-art` / `.card-media` / Studio reference keep the true portrait ratio with `object-fit: contain`; home display capped at 460 px height |

## 4. Brand assets (official logo still missing — text wordmark in use)

The old falcon/rooster SVG logos and temporary lockups were removed from the
project (`public/img/logo.svg`, `public/img/brand/logo-*.svg`,
`public/img/brand/emblem*.svg`, `falcon-flight.svg`, `favicon.svg`,
`social-card.svg`). No substitute logo image is drawn or redrawn.

`KRYOFALCON-OFFICIAL-LOGO.png.jpeg` (the exact owner filename) was searched
for across the project, uploads, media folders and Git history. It is not
present. Until the owner supplies it, a plain typographic text label
(`views/partials/wordmark.ejs`) is used in the header, footer, registration,
login, customer dashboard, Design Studio and Admin screens.

Expected upload location: `public/img/brand/KRYOFALCON-OFFICIAL-LOGO.png.jpeg`
(or project root / uploads folder). The original artwork must be preserved
with its own proportions and colours. No substitute or recreated logo is used.

## 5. Video assets

| File | File size | Dimensions measured in browser | Section / placement | Behaviour |
|---|---|---|---|---|
| `public/media/video/kryofalcon-cinematic-intro-10s.mp4` | 2.2 MB | Desktop intro film | Homepage intro overlay (desktop) | Plays once; no Skip button; removed before first paint after first session view |
| `public/media/video/kryofalcon-cinematic-intro-10s-mobile.mp4` | 955 KB | Mobile intro copy | Homepage intro overlay at ≤640 px | Same intro, lighter file; master file unchanged |
| `public/media/video/kryofalcon-intro-poster.jpg` | 478 × 850 | Portrait poster | Intro poster | Poster only; not stretched |
| `public/media/video/KRYOFALCON-LUXURY-WATER-AD-01.mp4` | 1.5 MB | 848 × 478 | Homepage brand film (`#brand-film`, section `brand_showcase`) | Muted autoplay on view, loop, 16:9 frame, sound button, paused offscreen |
| `public/media/video/KRYOFALCON-FIVE-STAR-HOTEL-AD-02.mp4` | 1.5 MB | 848 × 478 | Homepage hospitality film (`#hotel-film`, section `hotel_hospitality`) | Same; only one film plays at a time |
| `public/media/video/KRYOFALCON-WEDDING-CELEBRATION-AD-03.mp4` | 1.5 MB | 848 × 480 | Homepage wedding film (`#wedding-film`, section `wedding_events`) | Same; only one film plays at a time |

The three newer cinematic films named in the latest prompt are not present in
the filesystem, uploads, media folders or Git history:

- `KRYOFALCON-SIGNATURE-LUXURY-HERO-01.mp4.mp4`
- `KRYOFALCON-FALCON-LEGACY-HOMEPAGE-02.mp4.mp4`
- `KRYOFALCON-FALCON-WATERFALL-CINEMATIC-02.mp4.mp4`

They are recorded as an owner asset blocker. Existing films are preserved.

## 6. Measured rendering proof

Chrome measurements after the final layout change:

| Width | Carousel track | Active photo box | Photo natural size | Track ratio / photo ratio | Product grid columns | Homepage horizontal overflow |
|---|---|---|---|---|---|---|
| 1280 px | 1138 × 641 | 1137 × 640 | 1360 × 766 | 1.775 / 1.775 | 3 | None (`scrollWidth` 1265) |
| 768 px | 678 × 382 | 676 × 380 | 1360 × 766 | 1.776 / 1.775 | 2 | None (`scrollWidth` 753) |
| 390 px | 338 × 190 | 336 × 189 | 1360 × 766 | 1.775 / 1.775 | 1 | None (`scrollWidth` 375) |

Product card photographs measured 322 × 412 px at 1280 px, 291 × 372 px at
768 px and 298 × 381 px at 390 px. All keep `object-fit: contain`; the complete
bottle is visible in every card.

A browser sweep of 19 public pages at 1280, 768 and 390 px found no broken
images, no images with a changed shape under a non-`contain` rule, and no
horizontal overflow. The sweep covered home, products, 500 ml detail, about,
industries, customised bottled water, private label, quality, purification,
manufacturing, contact, knowledge, FAQ, login, registration, Studio, quotation
and delivery check.

## 7. Image layout rules

- `.carousel-item img` and every product card, hero, split and strip image use
  `object-fit: contain`.
- `.carousel-track` takes its shape from the active photo's own dimensions, so
  a portrait photo gets a portrait-shaped stage and a landscape photo gets a
  landscape-shaped stage.
- Product cards no longer sit five in one row: desktop uses 3 columns, tablet 2,
  mobile 1, with equal card heights and no cropped bottles.
- `onerror`/missing owner images are not replaced with fake bottle renders in
  the five product cards, product detail gallery or Studio. Optional fallback
  SVG shells remain only as last-resort placeholders for products without an
  owner file.
