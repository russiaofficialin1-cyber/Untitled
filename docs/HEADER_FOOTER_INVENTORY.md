# KRYOFALCON — Header, Footer and Page Inventory

Plain-language inventory of every header, footer, navigation and page template.
Nothing has been deleted. Items marked "consolidate?" are candidates only;
consolidation needs owner approval.

## Header templates

| Template | Purpose | Where it appears | Actively used | Admin-editable | Notes |
|---|---|---|---|---|---|
| views/partials/header.ejs | Main site header: announcement bar, topbar, brand wordmark/logo, nav, account buttons | Every public page via layout | Yes | Partially (nav via Admin → Menus; brand via code) | Keep. Single source of truth for the public header |
| views/partials/wordmark.ejs | Typographic KRYOFALCON wordmark used while the official logo is missing | Header, footer, login, register, dashboard, studio | Yes | No | Replace with the official logo only when the exact file is supplied |
| views/admin/partials/head.ejs | Admin panel HTML head (CSS, meta) | Every /admin/* page | Yes | No | Keep |
| views/admin/partials/sidebar.ejs | Admin navigation sidebar | Every /admin/* page | Yes | No | Keep |

## Footer templates

| Template | Purpose | Where it appears | Actively used | Admin-editable | Notes |
|---|---|---|---|---|---|
| views/partials/footer.ejs | Public footer: links, contact, social, legal | Every public page | Yes | Partially (contact/social via Admin settings) | Keep |

## Page templates (public)

| Template | Purpose | Route |
|---|---|---|
| views/site/home.ejs | Homepage with hero, sizes, carousel, videos | / |
| views/site/products.ejs | Product catalogue | /products |
| views/site/product-detail.ejs | Single product detail | /products/:slug |
| views/site/quotation.ejs | Quotation request form | /quotation |
| views/site/delivery-check.ejs | PIN serviceability checker | /delivery-check |
| views/site/studio/index.ejs | Design Studio | /studio |
| views/site/register.ejs | Customer registration | /register |
| views/site/login.ejs | Customer login | /login |
| views/site/dashboard (account) | Customer dashboard | /dashboard |
| views/site/contact.ejs, faq.ejs, knowledge*.ejs, industries.ejs, category.ejs, enquiry.ejs, page.ejs, message.ejs, forgot/reset/verify password | Supporting public pages | various |

## Page templates (admin)

| Template group | Purpose |
|---|---|
| views/admin/*.ejs | Admin modules: dashboard, products, customers, orders, quotations, delivery, designs, cms, menus, settings, users, logs, etc. |

## Admin-editable content

Admin → CMS/Pages/Settings/Menus control homepage sections, page text, banners, images, videos,
navigation, header/footer contact details, social links, delivery config and product catalogue.

## Consolidation notes

- The wordmark partial is the only logo representation until the official file is supplied.
- No header/footer template is duplicated in a way that requires deletion; each serves a distinct route or context.
- Consolidation should only happen after the owner approves which templates to merge.
