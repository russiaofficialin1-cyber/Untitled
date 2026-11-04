'use strict';
/**
 * PDF generation for KRYOFALCON using pdfkit (no external services).
 * Used for quotations, invoices and the branded documentation set.
 * Brand cover: deep navy + metallic gold + falcon emblem drawn as vectors.
 */
const PDFDocument = require('pdfkit');

const BRAND = {
  navy: '#0a1b33',
  navyDark: '#071426',
  gold: '#c9a227',
  goldLight: '#e6c65c',
  silver: '#c0c6cf',
  ice: '#8fd3e8',
  white: '#ffffff',
  text: '#22303f',
  muted: '#66778a',
};

/** Draw the KRYOFALCON falcon emblem (original vector art) centred at (x, y). */
function drawFalcon(doc, x, y, size, color = BRAND.gold) {
  const s = size / 100;
  doc.save();
  doc.translate(x, y).scale(s).translate(-50, -50);
  doc.fillColor(color).strokeColor(color).lineWidth(1.2);
  // Stylised falcon in flight: body, spread wings, swept tail.
  doc.path('M 50 30 L 58 40 L 74 26 L 66 44 L 86 40 L 68 52 L 84 62 L 62 58 L 58 74 L 50 62 L 42 74 L 38 58 L 16 62 L 32 52 L 14 40 L 34 44 L 26 26 L 42 40 Z').fillAndStroke();
  // Head + beak
  doc.circle(50, 24, 5).fill();
  doc.path('M 54 22 L 60 24 L 54 27 Z').fill();
  doc.restore();
}

function drawMountainBand(doc, x, y, w, h, color = BRAND.ice, opacity = 0.35) {
  doc.save().fillColor(color).opacity(opacity);
  doc.path(
    `M ${x} ${y + h} L ${x + w * 0.18} ${y + h * 0.25} L ${x + w * 0.32} ${y + h * 0.72} ` +
    `L ${x + w * 0.5} ${y} L ${x + w * 0.68} ${y + h * 0.66} L ${x + w * 0.84} ${y + h * 0.3} ` +
    `L ${x + w} ${y + h} Z`
  ).fill();
  doc.restore();
}

function goldRule(doc, x, y, w) {
  doc.save().strokeColor(BRAND.gold).lineWidth(1.6).moveTo(x, y).lineTo(x + w, y).stroke();
  doc.strokeColor(BRAND.goldLight).lineWidth(0.6).moveTo(x, y + 3).lineTo(x + w, y + 3).stroke();
  doc.restore();
}

/** Branded cover page used by documentation PDFs. */
function drawCover(doc, title, subtitle, meta) {
  const { width, height } = doc.page;
  doc.rect(0, 0, width, height).fill(BRAND.navyDark);
  drawMountainBand(doc, 0, height * 0.52, width, height * 0.2, BRAND.ice, 0.12);
  doc.save().rect(40, 40, width - 80, height - 80).lineWidth(1.5).strokeColor(BRAND.gold).stroke();
  doc.rect(46, 46, width - 92, height - 92).lineWidth(0.5).strokeColor(BRAND.gold).stroke();

  drawFalcon(doc, width / 2, height * 0.3, 96);

  doc.fillColor(BRAND.gold).font('Times-Bold').fontSize(34)
    .text('KRYOFALCON', 0, height * 0.42, { align: 'center', characterSpacing: 6 });
  doc.fillColor(BRAND.ice).font('Helvetica').fontSize(10)
    .text('PACKAGED DRINKING WATER', 0, height * 0.42 + 44, { align: 'center', characterSpacing: 5 });

  goldRule(doc, width * 0.28, height * 0.52, width * 0.44);

  doc.fillColor(BRAND.white).font('Times-Roman').fontSize(22)
    .text(title, 60, height * 0.56, { align: 'center', width: width - 120 });
  if (subtitle) {
    doc.fillColor(BRAND.silver).font('Helvetica').fontSize(11)
      .text(subtitle, 60, doc.y + 8, { align: 'center', width: width - 120 });
  }

  doc.fillColor(BRAND.silver).font('Helvetica').fontSize(9)
    .text(meta || 'KRYOFALCON — Confidential', 60, height - 96, { align: 'center', width: width - 120 });
  doc.fillColor(BRAND.gold).font('Times-Italic').fontSize(11)
    .text('Pure by Nature. Safe for You.', 60, height - 78, { align: 'center', width: width - 120 });
  doc.addPage();
}

function inr(amount) {
  const n = Number(amount || 0);
  return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Stream a quotation PDF. */
function quotationPdf(quote, items, opts = {}) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });
  doc.rect(0, 0, doc.page.width, 120).fill(BRAND.navy);
  drawFalcon(doc, 90, 62, 54);
  doc.fillColor(BRAND.gold).font('Times-Bold').fontSize(22).text('KRYOFALCON', 140, 34, { characterSpacing: 4 });
  doc.fillColor(BRAND.ice).font('Helvetica').fontSize(9).text('PACKAGED DRINKING WATER  •  PURE BY NATURE, SAFE FOR YOU', 140, 64);
  doc.fillColor(BRAND.white).font('Helvetica-Bold').fontSize(13).text('QUOTATION', doc.page.width - 200, 40, { width: 150, align: 'right' });
  doc.fillColor(BRAND.silver).font('Helvetica').fontSize(9)
    .text(`Quote No: ${quote.quote_number}`, doc.page.width - 200, 60, { width: 150, align: 'right' })
    .text(`Date: ${new Date(quote.created_at).toISOString().slice(0, 10)}`, doc.page.width - 200, 74, { width: 150, align: 'right' })
    .text(`Revision: ${quote.revision}`, doc.page.width - 200, 88, { width: 150, align: 'right' });

  let y = 150;
  doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(11).text('Prepared for', 50, y);
  doc.fillColor(BRAND.text).font('Helvetica').fontSize(10)
    .text(quote.customer_name || 'Customer', 50, y + 16)
    .text(quote.customer_email || '', 50, y + 30)
    .text(quote.customer_company || '', 50, y + 44);
  doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(11).text('Validity', doc.page.width - 220, y);
  doc.fillColor(BRAND.text).font('Helvetica').fontSize(10)
    .text(quote.valid_until ? `Valid until ${quote.valid_until}` : 'As mentioned in terms', doc.page.width - 220, y + 16);

  y += 76;
  goldRule(doc, 50, y, doc.page.width - 100);
  y += 14;

  // Table header
  doc.rect(50, y, doc.page.width - 100, 22).fill(BRAND.navy);
  doc.fillColor(BRAND.white).font('Helvetica-Bold').fontSize(9);
  doc.text('DESCRIPTION', 58, y + 7);
  doc.text('QTY', doc.page.width - 250, y + 7, { width: 60, align: 'right' });
  doc.text('RATE', doc.page.width - 185, y + 7, { width: 60, align: 'right' });
  doc.text('AMOUNT', doc.page.width - 120, y + 7, { width: 62, align: 'right' });
  y += 26;

  doc.font('Helvetica').fontSize(9).fillColor(BRAND.text);
  for (const item of items) {
    const lines = doc.heightOfString(String(item.description), { width: 300 });
    if (y + lines + 14 > doc.page.height - 220) {
      doc.addPage();
      y = 60;
    }
    doc.fillColor(BRAND.text).text(item.description, 58, y, { width: 300 });
    doc.text(String(item.quantity), doc.page.width - 250, y, { width: 60, align: 'right' });
    doc.text(inr(item.unit_price), doc.page.width - 185, y, { width: 60, align: 'right' });
    doc.text(inr(item.amount), doc.page.width - 120, y, { width: 62, align: 'right' });
    y += Math.max(16, lines + 6);
    doc.strokeColor('#dfe6ee').lineWidth(0.5).moveTo(50, y - 4).lineTo(doc.page.width - 50, y - 4).stroke();
  }

  y += 8;
  const rows = [
    ['Subtotal', inr(quote.subtotal)],
    [quote.discount_type === 'flat' ? 'Discount' : `Discount (${quote.discount_value}%)`, '- ' + inr(quote.discount_amount)],
    ['Freight', inr(quote.freight)],
    [quote.other_charges_label || 'Other charges', inr(quote.other_charges)],
    [`GST (${quote.tax_rate}%)`, inr(quote.tax_amount)],
  ];
  for (const [k, v] of rows) {
    doc.fillColor(BRAND.muted).font('Helvetica').fontSize(10).text(k, doc.page.width - 260, y, { width: 120, align: 'right' });
    doc.fillColor(BRAND.text).text(v, doc.page.width - 130, y, { width: 80, align: 'right' });
    y += 16;
  }
  doc.rect(doc.page.width - 270, y - 4, 220, 26).fill(BRAND.navy);
  doc.fillColor(BRAND.gold).font('Helvetica-Bold').fontSize(11).text('TOTAL', doc.page.width - 260, y + 3, { width: 110, align: 'right' });
  doc.fillColor(BRAND.white).text(inr(quote.total), doc.page.width - 140, y + 3, { width: 90, align: 'right' });
  y += 44;

  if (quote.terms) {
    doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(10).text('Terms', 50, y);
    doc.fillColor(BRAND.muted).font('Helvetica').fontSize(9).text(quote.terms, 50, y + 14, { width: doc.page.width - 100 });
    y += 14 + doc.heightOfString(quote.terms, { width: doc.page.width - 100 }) + 10;
  }

  doc.fillColor(BRAND.muted).font('Helvetica').fontSize(8.5)
    .text('Advance: 50% of order value payable before production begins. Production commences only after payment verification.', 50, y, { width: doc.page.width - 100 })
    .text(opts.footerNote || 'KRYOFALCON — support@kryofalcon.com', 50, doc.page.height - 60, { width: doc.page.width - 100, align: 'center' });

  return doc;
}

/** Stream a customer invoice PDF. */
function invoicePdf(order, items, payments) {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.rect(0, 0, doc.page.width, 100).fill(BRAND.navy);
  drawFalcon(doc, 80, 52, 44);
  doc.fillColor(BRAND.gold).font('Times-Bold').fontSize(19).text('KRYOFALCON', 124, 30, { characterSpacing: 3 });
  doc.fillColor(BRAND.ice).font('Helvetica').fontSize(8.5).text('PACKAGED DRINKING WATER', 124, 52);
  doc.fillColor(BRAND.white).font('Helvetica-Bold').fontSize(12).text('INVOICE / ORDER SUMMARY', doc.page.width - 210, 36, { width: 160, align: 'right' });
  doc.fillColor(BRAND.silver).font('Helvetica').fontSize(9).text(order.order_number, doc.page.width - 210, 54, { width: 160, align: 'right' });

  let y = 130;
  doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(11).text('Bill to', 50, y);
  doc.fillColor(BRAND.text).font('Helvetica').fontSize(10)
    .text(order.customer_name || '', 50, y + 16)
    .text(order.customer_email || '', 50, y + 30);
  if (order.delivery_address) {
    const a = order.delivery_address;
    doc.text([a.address_line1, a.address_line2, `${a.city}, ${a.state} - ${a.pincode}`].filter(Boolean).join(', '), 50, y + 44, { width: 260 });
  }
  doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(11).text('Order status', doc.page.width - 220, y);
  doc.fillColor(BRAND.text).font('Helvetica').fontSize(10).text(String(order.status).replace(/_/g, ' ').toUpperCase(), doc.page.width - 220, y + 16);

  y += 90;
  goldRule(doc, 50, y, doc.page.width - 100);
  y += 14;
  doc.fillColor(BRAND.text).font('Helvetica-Bold').fontSize(9);
  doc.text('ITEM', 58, y);
  doc.text('QTY', doc.page.width - 200, y, { width: 50, align: 'right' });
  doc.text('AMOUNT', doc.page.width - 140, y, { width: 90, align: 'right' });
  y += 18;
  doc.font('Helvetica').fontSize(9.5);
  for (const it of items) {
    doc.fillColor(BRAND.text).text(it.description, 58, y, { width: 320 });
    doc.text(String(it.quantity), doc.page.width - 200, y, { width: 50, align: 'right' });
    doc.text(inr(it.amount), doc.page.width - 140, y, { width: 90, align: 'right' });
    y += 18;
  }
  y += 6;
  const rows = [
    ['Subtotal', inr(order.subtotal)],
    ['Discount', '- ' + inr(order.discount_amount)],
    ['Delivery & transport', inr(order.delivery_charge + order.other_charges)],
    ['GST', inr(order.tax_amount)],
  ];
  for (const [k, v] of rows) {
    doc.fillColor(BRAND.muted).text(k, doc.page.width - 260, y, { width: 110, align: 'right' });
    doc.fillColor(BRAND.text).text(v, doc.page.width - 145, y, { width: 95, align: 'right' });
    y += 15;
  }
  doc.rect(doc.page.width - 270, y, 220, 24).fill(BRAND.navy);
  doc.fillColor(BRAND.gold).font('Helvetica-Bold').fontSize(10.5).text('ORDER TOTAL', doc.page.width - 260, y + 6, { width: 100, align: 'right' });
  doc.fillColor(BRAND.white).text(inr(order.total), doc.page.width - 150, y + 6, { width: 100, align: 'right' });
  y += 42;

  doc.fillColor(BRAND.navy).font('Helvetica-Bold').fontSize(11).text('Payment records', 50, y);
  y += 18;
  doc.font('Helvetica').fontSize(9);
  for (const p of payments) {
    doc.fillColor(BRAND.text)
      .text(`${new Date(p.created_at).toISOString().slice(0, 10)}  ${p.type}  ${inr(p.amount)}  —  ${p.status}`, 50, y);
    y += 14;
  }
  doc.fillColor(BRAND.muted).fontSize(8.5)
    .text('Payment status is updated only after manual verification by KRYOFALCON.', 50, y + 8, { width: doc.page.width - 100 });
  return doc;
}

module.exports = { BRAND, drawFalcon, drawCover, goldRule, quotationPdf, invoicePdf, inr };
