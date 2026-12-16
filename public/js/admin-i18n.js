/**
 * KRYOFALCON Admin Panel — English / Hinglish switch.
 *
 * The panel is written in English. This script translates the interface
 * chrome (navigation, headings, buttons, form labels, table headers, status
 * words) into Hinglish on every admin screen without touching the stored
 * data: only text nodes, placeholders, titles and option labels whose whole
 * trimmed value matches a dictionary entry are replaced. Anything not in
 * the dictionary stays in English, so nothing is ever mangled or half
 * translated, and customer-entered data is never altered.
 *
 * The choice is a cookie set by GET /admin/language?lang=hi|en, which the
 * server reads into <html lang> and the body class below.
 */
(function () {
  'use strict';

  var DICT = {
    /* ----------------------------- navigation ---------------------------- */
    'Dashboard': 'Dashboard',
    'Design Studio': 'Design Studio',
    'Catalogue': 'Product List',
    'Pricing & Offers': 'Rate aur Offers',
    'Enquiries': 'Enquiries',
    'Quotations': 'Quotations',
    'Orders': 'Orders',
    'Payments': 'Payments',
    'Delivery': 'Delivery',
    'Production': 'Production',
    'Inventory': 'Stock',
    'Quality & Batches': 'Quality aur Batches',
    'Customers': 'Customers',
    'CRM & Follow-up': 'CRM aur Follow-up',
    'Dealers & Distributors': 'Dealers aur Distributors',
    'Website Pages': 'Website ke Pages',
    'Content & Founders': 'Content aur Founders',
    'Menus & Navigation': 'Menu aur Navigation',
    'Banners & Posters': 'Banners aur Posters',
    'Theme Studio': 'Theme Studio',
    'Document Centre': 'Document Centre',
    'Licenses & Compliance': 'Licenses aur Compliance',
    'Templates': 'Templates',
    'Admin & Roles': 'Admin aur Roles',
    'Settings': 'Settings',
    /* --------------------------- theme studio --------------------------- */
    'Theme presets': 'Theme Presets',
    'Colours': 'Rang',
    'Type & shape': 'Font aur Shape',
    'Live preview': 'Live Preview',
    'Publish theme': 'Theme Publish karein',
    'Save as draft': 'Draft mein save karein',
    'Reset to brand defaults': 'Brand default par reset karein',
    'Restore previous theme': 'Pichhla theme wapas laayein',
    'Theme history': 'Theme History',
    'Primary brand colour': 'Main brand colour',
    'Accent colour': 'Accent colour',
    'Page background': 'Page ka background',
    'Card / surface': 'Card ka colour',
    'Main text': 'Main text',
    'Secondary text': 'Doosra text',
    'Heading colour': 'Heading ka colour',
    'Button background': 'Button ka background',
    'Button text': 'Button ka text',
    'Border colour': 'Border ka colour',
    'Header background': 'Header ka background',
    'Footer background': 'Footer ka background',
    'Corner radius (0–24 px)': 'Corner radius (0–24 px)',
    'Shadow strength (0–10)': 'Shadow (0–10)',
    /* ------------------------- document centre -------------------------- */
    'Legal entities': 'Legal Entities',
    'Document types': 'Document Types',
    'Add a document': 'Document jodein',
    'Documents': 'Documents',
    'Coverage': 'Coverage',
    'Expiry reminders': 'Expiry reminders',
    'Version history': 'Version history',
    'Access log': 'Access log',
    'Upload to private vault': 'Private vault mein upload karein',
    'Mark verified': 'Verified mark karein',
    'Remove verification': 'Verification hataayein',
    'Archive document': 'Document archive karein',
    'Save changes': 'Changes save karein',
    'Add an entity': 'Entity jodein',
    'Entities on file': 'Entity list',
    'Save entity': 'Entity save karein',
    'Update entity': 'Entity update karein',
    'Logs & Health': 'Logs aur Health',
    'Backups': 'Backups',
    'System Health': 'System Health',
    'Control Centre': 'Control Centre',

    /* ------------------------------- topbar ------------------------------ */
    'Search catalogue…': 'Catalogue search karein…',
    'View website ↗': 'Website dekhein ↗',
    'Sign out': 'Sign out',
    'Sign In': 'Sign In',
    'Language': 'Bhasha',
    'Menu': 'Menu',
    'Dismiss': 'Band karein',

    /* ------------------------------ dashboard ---------------------------- */
    'Everything needing attention today, across designs, sales, production and compliance.':
      'Aaj ka poora kaam ek jagah — designs, sales, production aur compliance.',
    'Review designs': 'Designs review karein',
    'New quotation': 'Nayi quotation',
    'Designs awaiting review': 'Review ka intezaar kar rahe designs',
    'New enquiries': 'Nayi enquiries',
    'Quotations sent': 'Bheji gayi quotations',
    'Advance payment pending': 'Advance payment pending',
    'Orders in production': 'Production mein orders',
    'Payment proofs to verify': 'Verify karne ke liye payment proofs',
    'Expired documents': 'Expire ho gaye documents',
    'Expiring in 60 days': '60 din mein expire honge',
    'Low-stock items': 'Kam stock wale items',
    'Open complaints': 'Khuli complaints',
    'Orders today': 'Aaj ke orders',
    'Registered customers': 'Registered customers',
    'Verified revenue': 'Verified revenue',
    'Only manually verified payments count — submitted proofs are excluded.':
      'Sirf manually verified payments gine jaate hain — submitted proofs nahi.',
    'Open payments →': 'Payments kholo →',
    'Recent activity': 'Recent activity',
    'All logs →': 'Saare logs →',
    'Quick actions': 'Quick actions',
    'Founders & content': 'Founders aur content',
    'Banners & posters': 'Banners aur posters',
    'Licence documents': 'Licence documents',
    'Run backup': 'Backup chalayein',
    '+ Product': '+ Product',

    /* ------------------------------ settings ----------------------------- */
    'Brand, email, payments, design, delivery, SEO, support, policies, compliance and backups.':
      'Brand, email, payments, design, delivery, SEO, support, policies, compliance aur backups.',
    'Brand': 'Brand',
    'Email': 'Email',
    'Design & labels': 'Design aur labels',
    'SEO': 'SEO',
    'Support': 'Support',
    'Order policy': 'Order policy',
    'Compliance': 'Compliance',
    'Brand name': 'Brand ka naam',
    'Tagline': 'Tagline',
    'Support email': 'Support email',
    'Website': 'Website',
    'Currency': 'Currency',
    'Logo & emblem files': 'Logo aur emblem files',
    'Header emblem': 'Header emblem',
    'Footer logo (white)': 'Footer logo (white)',
    'Favicon / mobile icon': 'Favicon / mobile icon',
    'Social preview image': 'Social preview image',
    'Homepage hero': 'Homepage hero',
    'Hero eyebrow': 'Hero eyebrow',
    'Hero headline': 'Hero headline',
    'Hero supporting text': 'Hero supporting text',
    'Hero image': 'Hero image',
    'Hero image alt text': 'Hero image ka alt text',
    'Homepage intro animation': 'Homepage intro animation',
    'Total time on screen (seconds)': 'Screen par total time (seconds)',
    'Animation speed': 'Animation ki speed',
    'Falcon artwork': 'Falcon artwork',
    'Bottle artwork': 'Bottle artwork',
    'Backdrop': 'Backdrop',
    'Preview': 'Preview',
    'Save brand settings': 'Brand settings save karein',
    'Save changes': 'Changes save karein',
    'Email provider': 'Email provider',

    /* --------------------------- shared controls ------------------------- */
    'Save': 'Save karein',
    'Cancel': 'Cancel',
    'Delete': 'Delete',
    'Edit': 'Edit',
    'View': 'Dekhein',
    'Back': 'Wapas',
    'Search': 'Search',
    'Filter': 'Filter',
    'Reset': 'Reset',
    'Apply': 'Apply',
    'Upload': 'Upload',
    'Publish': 'Publish',
    'Update': 'Update',
    'Create': 'Banayein',
    'Add': 'Jodein',
    'Remove': 'Hatayein',
    'Close': 'Band karein',
    'Notes': 'Notes',
    'Status': 'Sthiti',
    'Actions': 'Kaam',
    'Name': 'Naam',
    'Email address': 'Email address',
    'Phone': 'Phone',
    'Date': 'Date',
    'Total': 'Total',
    'Amount': 'Raqam',
    'Quantity': 'Quantity',
    'Description': 'Description',
    'Title': 'Title',
    'Slug': 'Slug',
    'Active': 'Active',
    'Inactive': 'Inactive',
    'Published': 'Published',
    'Draft': 'Draft',
    'Pending': 'Pending',
    'Approved': 'Approved',
    'Rejected': 'Rejected',
    'All': 'Sab',
    'Yes': 'Haan',
    'No': 'Nahi',
    'Loading…': 'Load ho raha hai…',
    'No records found.': 'Koi record nahi mila.',
    'Nothing here yet.': 'Abhi yahan kuch nahi hai.',
    'Search…': 'Search karein…',
    'Sign in': 'Sign in',
    'Password': 'Password',
    'Dashboard overview': 'Dashboard overview',

    /* ------------------------ table headers / columns --------------- */
    'Product': 'Product',
    'Products': 'Products',
    'Category': 'Category',
    'Size': 'Size',
    'Price': 'Daam',
    'Stock': 'Stock',
    'Customer': 'Customer',
    'Company': 'Company',
    'Created': 'Banaya',
    'Updated': 'Update kiya',
    'Payment': 'Payment',
    'Design': 'Design',
    'Template': 'Template',
    'Role': 'Role',
    'Permission': 'Permission',
    'Question': 'Sawaal',
    'Answer': 'Jawaab',
    'Photo': 'Photo',
    'Banner': 'Banner',
    'Location': 'Location',
    'Expiry': 'Expiry',
    'Type': 'Type',
    'File': 'File',
    'Action': 'Action',
    'Value': 'Value',
    'Key': 'Key',
    'Group': 'Group',
    'Order': 'Order',
    'Order #': 'Order #',
    'Reference': 'Reference',
    'Design reference': 'Design reference',
    'New product': 'Naya product',
    'Bottle sizes': 'Bottle sizes',
    'Shapes & caps': 'Shapes aur caps',
    'Coupons': 'Coupons',
    'Filter': 'Filter',
    'Export CSV': 'CSV export karein',
    'Showing': 'Dikh raha hai'
  };

  var root = document.documentElement;
  var lang = root.getAttribute('data-admin-lang') || 'en';
  if (lang !== 'hi') return;

  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, SVG: 1 };

  function translate(value) {
    if (!value) return null;
    var key = value.trim();
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(DICT, key)) return DICT[key];
    /* table headers are often written in lower case and upper-cased by CSS,
       so fall back to a case-insensitive lookup before giving up */
    var lower = key.toLowerCase();
    for (var k in DICT) {
      if (k.toLowerCase() === lower) return DICT[k];
    }
    /* tolerate a trailing arrow / ellipsis difference */
    var stripped = key.replace(/\s*→$/, '');
    if (stripped !== key && Object.prototype.hasOwnProperty.call(DICT, stripped)) {
      return DICT[stripped] + ' →';
    }
    return null;
  }

  function walk(node) {
    if (node.nodeType === 3) {
      var parent = node.parentNode;
      if (!parent || SKIP[parent.nodeName]) return;
      var hit = translate(node.nodeValue);
      if (hit !== null) node.nodeValue = hit;
      return;
    }
    if (node.nodeType !== 1) return;
    if (SKIP[node.nodeName]) return;
    if (node.hasAttribute('data-no-i18n')) return;

    ['placeholder', 'title', 'aria-label'].forEach(function (attr) {
      if (!node.hasAttribute(attr)) return;
      var hit = translate(node.getAttribute(attr));
      if (hit !== null) node.setAttribute(attr, hit);
    });

    for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
  }

  walk(document.body);

  /* keep the switch itself in the reader's language */
  var badge = document.querySelector('[data-lang-badge]');
  if (badge) badge.textContent = 'हिंग्लिश';
  root.setAttribute('lang', 'hi');
})();
