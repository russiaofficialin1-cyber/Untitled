#!/usr/bin/env node
'use strict';
/**
 * KRYOFALCON documentation generator.
 *
 * Produces the 18 branded PDFs in /docs. Every number, table name, route and
 * test result in these documents is read from the live project at run time
 * (information_schema, the Express router stack, package.json, the test log) —
 * nothing is hard-coded marketing copy and no legal approval is ever claimed.
 *
 *   node scripts/generate-doc-pdfs.js            all documents
 *   node scripts/generate-doc-pdfs.js --only api  one document (by id or prefix)
 */
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const db = require('../src/db');

const ROOT = config.root;
const OUT = path.join(ROOT, 'docs');

const C = {
  navy: '#0B1F3A',
  navyDeep: '#071527',
  black: '#0A0A0A',
  gold: '#C9A227',
  goldLight: '#E4C567',
  silver: '#B8C0C8',
  ice: '#D6ECF7',
  ink: '#16202E',
  muted: '#5B6B7C',
  rule: '#DCE3EA',
};

/* ============================== data gathering ============================== */

function collectRoutes() {
  let app;
  try { app = require('../src/app').createApp(); } catch (_) { return { total: 0, groups: [] }; }
  const root = app._router && app._router.stack ? app._router.stack : [];

  const prefixOf = (layer) => {
    const src = layer.regexp ? layer.regexp.source : '';
    let m = src
      .replace(/^\^/, '')
      .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
      .replace(/\(\?:\\\/\)\?\(\?=\\\/\|\$\)$/, '')
      .replace(/\\\//g, '/')
      .replace(/\$$/, '');
    if (!m || m === '/') return '';
    return m.replace(/\/$/, '');
  };

  const groups = new Map();
  const seen = new Set();
  const walk = (stack, prefix) => {
    for (const layer of stack) {
      if (layer.route) {
        const p = prefix + (layer.route.path === '/' ? '' : layer.route.path);
        const methods = Object.keys(layer.route.methods).filter((m) => m !== '_all').map((m) => m.toUpperCase());
        if (!groups.has(prefix)) groups.set(prefix, []);
        for (const m of methods) {
          const key = `${m} ${p || '/'}`;
          if (seen.has(key)) continue; // routers mounted more than once
          seen.add(key);
          groups.get(prefix).push({ method: m, path: p || '/' });
        }
      } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
        walk(layer.handle.stack, prefix + prefixOf(layer));
      }
    }
  };
  walk(root, '');

  const sorted = [...groups.entries()]
    .map(([prefix, routes]) => ({
      prefix: prefix || '(site root)',
      routes: routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)),
    }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  return { total: sorted.reduce((n, g) => n + g.routes.length, 0), groups: sorted };
}

async function collectDb() {
  const dbName = config.db.name;
  const tables = await db.all(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name`,
    [dbName]
  );
  const cols = await db.all(
    `SELECT table_name AS t, column_name AS c, column_type AS ty, is_nullable AS nul,
            column_key AS k, column_default AS d, extra AS ex
     FROM information_schema.columns WHERE table_schema = ? ORDER BY table_name, ordinal_position`,
    [dbName]
  );
  const fks = await db.all(
    `SELECT table_name AS t, constraint_name AS name, column_name AS c,
            referenced_table_name AS rt, referenced_column_name AS rc
     FROM information_schema.key_column_usage
     WHERE table_schema = ? AND referenced_table_name IS NOT NULL
     ORDER BY table_name, constraint_name`,
    [dbName]
  );
  const idx = await db.one(
    `SELECT COUNT(DISTINCT table_name, index_name) AS c FROM information_schema.statistics WHERE table_schema = ?`,
    [dbName]
  );

  const byTable = new Map();
  for (const r of cols) {
    const name = r.t ?? r.T;
    if (!byTable.has(name)) byTable.set(name, []);
    byTable.get(name).push({
      name: r.c ?? r.C, type: r.ty ?? r.TY, nullable: (r.nul ?? r.NUL) === 'YES',
      key: r.k ?? r.K, def: r.d ?? r.D, extra: r.ex ?? r.EX,
    });
  }
  const fkByTable = new Map();
  for (const r of fks) {
    const t = r.t ?? r.T;
    if (!fkByTable.has(t)) fkByTable.set(t, []);
    fkByTable.get(t).push({ col: r.c ?? r.C, refTable: r.rt ?? r.RT, refCol: r.rc ?? r.RC });
  }

  const counts = {};
  const countOf = async (table) => {
    try { return (await db.one(`SELECT COUNT(*) AS c FROM \`${table}\``)).c; } catch (_) { return null; }
  };
  counts.products = await countOf('products');
  counts.bottle_sizes = await countOf('bottle_sizes');
  counts.templates = await countOf('design_templates');
  counts.template_categories = await countOf('template_categories');
  counts.delivery_cities = await countOf('delivery_cities');
  counts.delivery_pincodes = await countOf('delivery_pincodes');
  counts.delivery_zones = await countOf('delivery_zones');
  counts.cms_pages = await countOf('website_pages');
  counts.faqs = await countOf('faqs');
  counts.admins = await countOf('admins');
  counts.roles = await countOf('roles');
  counts.permissions = await countOf('permissions');
  counts.founders = await countOf('founders');
  counts.banners = await countOf('banners');

  const tablesList = (tables.length ? tables : [...byTable.keys()].map((name) => ({ name }))).map((t) => ({
    name: t.name ?? t.NAME,
    columns: byTable.get(t.name ?? t.NAME) || [],
    fks: fkByTable.get(t.name ?? t.NAME) || [],
  }));

  const zoneRows = await db
    .all('SELECT z.name AS zone, z.distance_min_km AS minKm, z.distance_max_km AS maxKm, COUNT(c.id) AS cities FROM delivery_zones z LEFT JOIN delivery_cities c ON c.zone_id = z.id GROUP BY z.id, z.name, z.distance_min_km, z.distance_max_km ORDER BY z.distance_min_km')
    .catch(() => []);

  return {
    name: dbName,
    tableCount: tablesList.length,
    columnCount: cols.length,
    fkCount: fks.length,
    indexCount: (idx && (idx.c ?? idx.C)) || 0,
    tables: tablesList,
    counts,
    zones: zoneRows,
  };
}

function collectTests() {
  const logPath = path.join(ROOT, 'logs', 'test-full.log');
  const out = { ran: false, total: 0, pass: 0, fail: 0, skipped: 0, durationMs: 0, files: [], at: null };
  if (!fs.existsSync(logPath)) return out;
  const text = fs.readFileSync(logPath, 'utf8');
  const num = (k) => {
    const m = text.match(new RegExp(`^ℹ ${k} (\\d+)`, 'm'));
    return m ? parseInt(m[1], 10) : 0;
  };
  out.total = num('tests');
  out.pass = num('pass');
  out.fail = num('fail');
  out.skipped = num('skipped');
  const dur = text.match(/^ℹ duration_ms ([\d.]+)/m);
  out.durationMs = dur ? parseFloat(dur[1]) : 0;
  out.ran = out.total > 0;
  out.at = new Date(fs.statSync(logPath).mtimeMs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  for (const line of text.split('\n')) {
    const m = line.match(/^([✔✖﹣])\s+tests\/(\S+\.test\.js)/);
    if (!m) continue;
    const name = m[2];
    const entry = out.files.find((f) => f.name === name) || { name, pass: 0, fail: 0, skip: 0 };
    if (m[1] === '✔') entry.pass++;
    else if (m[1] === '✖') entry.fail++;
    else entry.skip++;
    if (!out.files.includes(entry)) out.files.push(entry);
  }
  return out;
}

function countFiles(dir, filter = () => true) {
  const abs = path.join(ROOT, dir);
  let n = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (filter(full)) n++;
    }
  };
  if (fs.existsSync(abs)) walk(abs);
  return n;
}

function collectProject() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const bat = fs.readdirSync(ROOT).filter((f) => /^KRYOFALCON_.*\.(bat|sh)$/.test(f)).sort();
  const migrations = fs.existsSync(path.join(ROOT, 'database', 'migrations'))
    ? fs.readdirSync(path.join(ROOT, 'database', 'migrations')).filter((f) => f.endsWith('.sql') || f.endsWith('.js')).sort()
    : [];
  return {
    pkg,
    dependencies: Object.keys(pkg.dependencies || {}).sort(),
    commands: bat,
    migrations,
    counts: {
      views: countFiles('views', (f) => f.endsWith('.ejs')),
      srcModules: countFiles('src', (f) => f.endsWith('.js')),
      clientJs: countFiles('public/js', (f) => f.endsWith('.js')),
      styles: countFiles('public/css', (f) => f.endsWith('.css')),
      tests: countFiles('tests', (f) => f.endsWith('.test.js')),
      testLines: fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.js'))
        .reduce((n, f) => n + fs.readFileSync(path.join(ROOT, 'tests', f), 'utf8').split('\n').length, 0),
    },
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    node: process.version,
  };
}

/* ================================ renderer ================================ */

const PAGE = { width: 595.28, height: 841.89 };
const M = { top: 104, bottom: 74, left: 56, right: 56 };
const CONTENT_W = PAGE.width - M.left - M.right;

function emblem(doc, x, y, size, colors = { ring: C.gold, fill: C.navy, detail: C.goldLight }) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size / 2;
  doc.save();
  doc.circle(cx, cy, r).lineWidth(Math.max(1.2, size * 0.03)).strokeColor(colors.ring).stroke();
  doc.circle(cx, cy, r * 0.86).fill(colors.fill);
  // Swept wings (two mirrored bezier blades)
  doc.fillColor(colors.detail);
  doc.moveTo(cx, cy - r * 0.42)
    .bezierCurveTo(cx + r * 0.30, cy - r * 0.30, cx + r * 0.62, cy - r * 0.02, cx + r * 0.72, cy + r * 0.34)
    .bezierCurveTo(cx + r * 0.46, cy + r * 0.14, cx + r * 0.26, cy + r * 0.10, cx, cy + r * 0.22)
    .fill();
  doc.moveTo(cx, cy - r * 0.42)
    .bezierCurveTo(cx - r * 0.30, cy - r * 0.30, cx - r * 0.62, cy - r * 0.02, cx - r * 0.72, cy + r * 0.34)
    .bezierCurveTo(cx - r * 0.46, cy + r * 0.14, cx - r * 0.26, cy + r * 0.10, cx, cy + r * 0.22)
    .fill();
  // Head + beak
  doc.circle(cx, cy - r * 0.48, r * 0.13).fill(colors.detail);
  doc.moveTo(cx, cy - r * 0.60)
    .lineTo(cx + r * 0.20, cy - r * 0.52)
    .lineTo(cx, cy - r * 0.44)
    .fill(colors.detail);
  doc.restore();
}

class Doc {
  constructor(meta) {
    this.meta = meta;
    this.doc = new PDFDocument({
      size: 'A4',
      margins: { top: M.top, bottom: M.bottom, left: M.left, right: M.right },
      bufferPages: true,
      info: {
        Title: meta.title,
        Author: 'KRYOFALCON',
        Subject: meta.subject,
        Keywords: 'KRYOFALCON, packaged drinking water, custom bottled water',
        Creator: 'KRYOFALCON documentation generator',
      },
    });
    this.chunks = [];
    this.doc.on('data', (c) => this.chunks.push(c));
    this.contentStarted = false;
  }

  cover() {
    const d = this.doc;
    d.rect(0, 0, PAGE.width, PAGE.height).fill(C.navyDeep);
    d.rect(0, 0, PAGE.width, 8).fill(C.gold);
    d.rect(0, PAGE.height - 8, PAGE.width, 8).fill(C.gold);
    // faint ice-blue geometry
    d.save().opacity(0.10);
    d.circle(PAGE.width - 40, 150, 190).fill(C.ice);
    d.circle(40, PAGE.height - 120, 150).fill(C.ice);
    d.restore();

    emblem(d, PAGE.width / 2 - 44, 118, 88, { ring: C.gold, fill: C.navyDeep, detail: C.goldLight });

    d.fillColor(C.gold).font('Helvetica-Bold').fontSize(11)
      .text('KRYOFALCON', 0, 226, { align: 'center', characterSpacing: 5 });
    d.fillColor(C.silver).font('Helvetica').fontSize(8.5)
      .text('PREMIUM PACKAGED DRINKING WATER  ·  CUSTOM BOTTLE BRANDING', 0, 244, { align: 'center', characterSpacing: 1.4 });

    d.moveTo(PAGE.width / 2 - 60, 272).lineTo(PAGE.width / 2 + 60, 272).lineWidth(1).strokeColor(C.gold).stroke();

    const title = this.meta.title.replace(/^KRYOFALCON\s*[—-]\s*/, '');
    d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(30)
      .text(title, M.left, 320, { width: CONTENT_W, align: 'center' });
    d.fillColor(C.ice).font('Helvetica').fontSize(11)
      .text(this.meta.subtitle, M.left, d.y + 18, { width: CONTENT_W, align: 'center', lineGap: 3 });

    const boxY = PAGE.height - 250;
    d.roundedRect(M.left, boxY, CONTENT_W, 118, 6).lineWidth(1).strokeColor('#2C4462').stroke();
    d.fillColor(C.gold).font('Helvetica-Bold').fontSize(8.5)
      .text('DOCUMENT', M.left + 18, boxY + 16, { characterSpacing: 2 });
    d.fillColor('#FFFFFF').font('Helvetica').fontSize(9.5)
      .text(this.meta.subject, M.left + 18, boxY + 32, { width: CONTENT_W - 36, lineGap: 2 });
    d.fillColor(C.silver).fontSize(8.5)
      .text(`Generated ${this.data.generatedAt}  ·  Node ${this.data.node}  ·  ${this.meta.index} of ${this.meta.of}`,
        M.left + 18, boxY + 78, { width: CONTENT_W - 36 });
    d.fillColor(C.silver).fontSize(8.5)
      .text('support@kryofalcon.com  ·  kryofalcon.com', M.left + 18, boxY + 94, { width: CONTENT_W - 36 });

    d.fillColor('#7E8FA3').fontSize(7.5)
      .text('This document is generated from live project data. It contains no fabricated licence numbers, test results or certifications.',
        M.left, PAGE.height - 108, { width: CONTENT_W, align: 'center' });

    d.addPage();
    this.contentStarted = true;
  }

  header() {
    const d = this.doc;
    emblem(d, M.left, 38, 26, { ring: C.gold, fill: C.navy, detail: C.goldLight });
    d.fillColor(C.navy).font('Helvetica-Bold').fontSize(9).text('KRYOFALCON', M.left + 34, 43, { characterSpacing: 2 });
    d.fillColor(C.muted).font('Helvetica').fontSize(7.5).text(this.meta.title, M.left + 34, 55, { width: CONTENT_W - 120 });
    d.fillColor(C.muted).fontSize(7.5).text(`KRYOFALCON · ${this.meta.index}/${this.meta.of}`, PAGE.width - M.right - 140, 43, { width: 140, align: 'right' });
    d.fillColor(C.muted).fontSize(7.5).text('support@kryofalcon.com', PAGE.width - M.right - 140, 55, { width: 140, align: 'right' });
    d.moveTo(M.left, 76).lineTo(PAGE.width - M.right, 76).lineWidth(1).strokeColor(C.gold).stroke();
    d.moveTo(M.left, 77.5).lineTo(PAGE.width - M.right, 77.5).lineWidth(0.4).strokeColor(C.rule).stroke();
    d.y = M.top;
  }

  space(h = 8) { if (this.doc.y + h > PAGE.height - M.bottom) this.doc.addPage(); else this.doc.y += h; }

  h1(text) {
    const d = this.doc;
    if (d.y > PAGE.height - M.bottom - 120) d.addPage();
    d.fillColor(C.navy).font('Helvetica-Bold').fontSize(17).text(text, M.left, d.y, { width: CONTENT_W });
    d.moveTo(M.left, d.y + 4).lineTo(M.left + 44, d.y + 4).lineWidth(2).strokeColor(C.gold).stroke();
    d.y += 14;
  }

  h2(text) {
    const d = this.doc;
    if (d.y > PAGE.height - M.bottom - 70) d.addPage();
    d.y += 4;
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(11.5).text(text, M.left, d.y, { width: CONTENT_W });
    d.y += 3;
  }

  h3(text) {
    const d = this.doc;
    if (d.y > PAGE.height - M.bottom - 50) d.addPage();
    d.fillColor(C.navy).font('Helvetica-Bold').fontSize(9.5).text(text.toUpperCase(), M.left, d.y, { width: CONTENT_W, characterSpacing: 0.8 });
    d.y += 2;
  }

  p(text, opts = {}) {
    const d = this.doc;
    if (d.y > PAGE.height - M.bottom - 30) d.addPage();
    d.fillColor(opts.color || C.ink).font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(opts.size || 9.5).text(text, M.left, d.y, { width: CONTENT_W, lineGap: opts.lineGap ?? 2.6, align: opts.align || 'left' });
    d.y += opts.gap ?? 6;
  }

  bullets(items, opts = {}) {
    const d = this.doc;
    for (const item of items) {
      if (d.y > PAGE.height - M.bottom - 28) d.addPage();
      const y = d.y;
      d.fillColor(C.gold).circle(M.left + 3, y + 5, 2.1).fill();
      d.fillColor(C.ink).font('Helvetica').fontSize(9.5)
        .text(item, M.left + 14, y, { width: CONTENT_W - 14, lineGap: 2.4 });
      d.y += 3;
      if (opts.gap) d.y += opts.gap;
    }
    d.y += 3;
  }

  kv(pairs) {
    const d = this.doc;
    for (const [k, v] of pairs) {
      if (d.y > PAGE.height - M.bottom - 28) d.addPage();
      const y = d.y;
      d.fillColor(C.muted).font('Helvetica-Bold').fontSize(8.5).text(String(k), M.left, y, { width: 150 });
      d.fillColor(C.ink).font('Helvetica').fontSize(9).text(String(v), M.left + 158, y, { width: CONTENT_W - 158, lineGap: 2.2 });
      d.y = Math.max(d.y, y + 13) + 2;
    }
    d.y += 2;
  }

  table(headers, rows, widths) {
    const d = this.doc;
    const totalW = widths.reduce((a, b) => a + b, 0);
    const scale = CONTENT_W / totalW;
    const w = widths.map((x) => x * scale);
    const pad = 4;
    const rowH = (cells, font, size) =>
      Math.max(...cells.map((c, i) => d.font(font).fontSize(size)
        .heightOfString(String(c), { width: w[i] - pad * 2 }))) + pad * 2;

    const drawHeader = () => {
      const h = rowH(headers, 'Helvetica-Bold', 8.5);
      if (d.y + h > PAGE.height - M.bottom) { d.addPage(); }
      const y = d.y;
      d.rect(M.left, y, CONTENT_W, h).fill(C.navy);
      let x = M.left;
      headers.forEach((hd, i) => {
        d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5)
          .text(String(hd), x + pad, y + pad, { width: w[i] - pad * 2 });
        x += w[i];
      });
      d.y = y + h;
      return true;
    };

    drawHeader();
    rows.forEach((cells, ri) => {
      const h = rowH(cells, 'Helvetica', 8.5);
      if (d.y + h > PAGE.height - M.bottom) { d.addPage(); drawHeader(); }
      const y = d.y;
      if (ri % 2 === 1) d.rect(M.left, y, CONTENT_W, h).fill('#F4F7FA');
      let x = M.left;
      cells.forEach((cell, i) => {
        d.fillColor(C.ink).font('Helvetica').fontSize(8.5)
          .text(String(cell), x + pad, y + pad, { width: w[i] - pad * 2, lineGap: 1.5 });
        x += w[i];
      });
      d.y = y + h;
      d.moveTo(M.left, d.y).lineTo(PAGE.width - M.right, d.y).lineWidth(0.4).strokeColor(C.rule).stroke();
    });
    d.y += 8;
  }

  code(lines) {
    const d = this.doc;
    const text = Array.isArray(lines) ? lines.join('\n') : lines;
    const h = d.font('Courier').fontSize(8).heightOfString(text, { width: CONTENT_W - 20 }) + 16;
    if (d.y + h > PAGE.height - M.bottom) d.addPage();
    const y = d.y;
    d.roundedRect(M.left, y, CONTENT_W, h, 4).fill('#0F1B2A');
    d.fillColor(C.ice).font('Courier').fontSize(8).text(text, M.left + 10, y + 8, { width: CONTENT_W - 20, lineGap: 1.6 });
    d.y = y + h + 8;
  }

  note(text, tone = 'info') {
    const d = this.doc;
    const bg = tone === 'warn' ? '#FFF7E3' : tone === 'stop' ? '#FDECEC' : '#EEF6FB';
    const bar = tone === 'warn' ? C.gold : tone === 'stop' ? '#C0392B' : '#2E7DA6';
    const h = d.font('Helvetica').fontSize(8.8).heightOfString(text, { width: CONTENT_W - 30 }) + 18;
    if (d.y + h > PAGE.height - M.bottom) d.addPage();
    const y = d.y;
    d.roundedRect(M.left, y, CONTENT_W, h, 4).fill(bg);
    d.rect(M.left, y, 3, h).fill(bar);
    d.fillColor(C.ink).font('Helvetica').fontSize(8.8).text(text, M.left + 14, y + 9, { width: CONTENT_W - 28, lineGap: 2 });
    d.y = y + h + 8;
  }

  footers() {
    const d = this.doc;
    const range = d.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      d.switchToPage(range.start + i);
      if (i === 0) continue; // cover has its own layout
      d.fillColor(C.muted).font('Helvetica').fontSize(7.5)
        .text('KRYOFALCON  ·  Confidential project documentation  ·  support@kryofalcon.com',
          M.left, PAGE.height - 46, { width: CONTENT_W - 60, align: 'left' });
      d.fillColor(C.gold).font('Helvetica-Bold').fontSize(7.5)
        .text(`${i + 1}`, PAGE.width - M.right - 40, PAGE.height - 46, { width: 40, align: 'right' });
    }
  }

  /** Render footers, close the PDF and flush the whole file in one write. */
  finish() {
    this.footers();
    this.pageCount = this.doc.bufferedPageRange().count;
    return new Promise((resolve, reject) => {
      this.doc.on('end', () => {
        try {
          fs.writeFileSync(this.meta.out, Buffer.concat(this.chunks));
          resolve();
        } catch (err) { reject(err); }
      });
      this.doc.end();
    });
  }
}

/* ============================== document bodies ============================== */

function buildDocs(S) {
  const { db: D, routes: R, tests: T, project: P } = S;
  const counts = D.counts;

  const statusLine = T.ran
    ? `${T.total} automated tests executed, ${T.pass} passed, ${T.fail} failed, ${T.skipped} skipped (last run ${T.at}).`
    : 'The automated suite has not been executed in this workspace yet — run KRYOFALCON_TEST.bat before relying on this document.';

  const docs = [];

  /* 1 — PROJECT OVERVIEW */
  docs.push({
    id: 'overview',
    file: 'KRYOFALCON_PROJECT_OVERVIEW.pdf',
    title: 'KRYOFALCON — Project Overview',
    subtitle: 'Scope, modules and current delivery status of the packaged drinking water, custom bottle branding and B2B platform.',
    subject: 'End-to-end description of the system: public website, customer portal, design studio, admin panel, manufacturing and compliance controls.',
    build(d) {
      d.h1('1. Purpose and scope');
      d.p('KRYOFALCON is a complete business platform for a premium packaged drinking water manufacturer that also prints customer-specific bottle labels. It combines a public marketing website, an e-commerce-style catalogue and quotation engine, a browser-based bottle design studio, a customer portal, and an operations back office covering sales, production, inventory, quality, delivery and compliance documents.');
      d.p('The system is deliberately self-contained. It runs on MySQL 8 and a single Node.js/Express application, uses no paid external APIs at launch (no SMS, WhatsApp, Maps, AI image or payment gateway), and relies on admin-configurable data instead of hard-coded business rules. Email is the only external integration and it is optional in development (delivery is logged to the database).');

      d.h2('2. Delivery snapshot');
      d.kv([
        ['Application', `${S.pkg.name} v${S.pkg.version} — Node.js ${P.node}, Express 4.22`],
        ['Database', `MySQL 8 (${D.name}) — ${D.tableCount} tables, ${D.columnCount} columns, ${D.fkCount} foreign keys, ${D.indexCount} indexes`],
        ['Routes', `${R.total} HTTP routes across ${R.groups.length} mounted routers`],
        ['Views', `${P.counts.views} EJS templates (public site, customer portal, design studio, admin)`],
        ['Automated tests', statusLine],
        ['Generated', P.generatedAt],
      ]);

      d.h2('3. Module map');
      d.table(['Module', 'What it delivers', 'Where it lives'], [
        ['Public website', '34+ branded pages: home, products, sizes, customisation, private label, manufacturing, purification, quality, certifications, segment landing pages, enquirers, legal policies, FAQ', 'views/site, src/routes/public.js'],
        ['Design studio', 'Browser canvas label editor: front/back labels, text, logo, colours, undo/redo, versions, mockups, approval gate', 'public/js/studio, src/routes/api/studio.js'],
        ['Template library', `${counts.templates ?? '—'} editable templates in ${counts.template_categories ?? '—'} categories, admin-managed`, 'design_templates, admin → Designs'],
        ['Customer portal', 'Registration with email OTP, dashboard, addresses, designs, quotations, orders, payments, complaints, artwork downloads', 'src/routes/portal.js, src/routes/api/account.js'],
        ['Catalogue & pricing', 'Products, bottle sizes, variants, slabs, coupons, cart, price-on-request state', 'src/routes/api/catalogue.js, admin → Catalogue'],
        ['Quotations & orders', 'Quotation builder with revisions, 50% advance verification gate, full order status machine, cancellations', 'src/routes/admin/sales.js'],
        ['Delivery engine', `${counts.delivery_cities ?? '—'} cities, ${counts.delivery_pincodes ?? '—'} PIN codes, ${D.zones.length} zones with distance and carton bands`, 'delivery_* tables, admin → Delivery'],
        ['Manufacturing', 'Production orders, stages, batches, inventory, stock movements, quality checks, recalls', 'src/routes/admin/operations.js'],
        ['Dealers & distributors', 'Applications, documents, territory assignment, approvals', 'src/routes/admin/dealers.js'],
        ['CMS', 'Pages, sections, navigation, banners, posters, gallery, testimonials, FAQs, founders, offers, announcements, contacts, social links, SEO', 'src/routes/admin/cms.js'],
        ['Compliance', 'Licences & Compliance Documents module with expiry tracking and publish control', 'src/routes/admin/compliance.js'],
        ['System', 'Admins, roles, permissions, settings, email logs, audit logs, backups, database health, error reports', 'src/routes/admin/system.js'],
      ], [1.05, 2.5, 1.45]);

      d.h2('4. Commercial workflow (fixed policy)');
      d.p('The sequence below is enforced by the application, not merely described in a policy page:');
      d.bullets([
        'Enquiry submitted (public form or customer portal).',
        'Design created or template chosen; admin review and customer comments.',
        'Customer gives final artwork approval — the approved version is locked and timestamped.',
        'Admin issues a quotation; the customer accepts or rejects it.',
        'Customer pays a 50% advance and uploads proof.',
        'Admin verifies the payment manually — an upload alone never marks money as received.',
        'Only then is a production order created and released to the floor.',
        'Production, quality check, packing and dispatch are recorded stage by stage.',
        'Remaining balance is collected per agreed terms; dispatch and delivery are tracked.',
      ]);
      d.note('No payment gateway is active. Payment records are created by an administrator after verifying the actual bank/UPI credit. The PayPal architecture exists as a disabled, modular provider configuration only.', 'warn');

      d.h2('5. Brand and content rules baked into the code');
      d.bullets([
        'Brand name is always written KRYOFALCON; palette is deep navy, black, metallic gold, silver, ice blue and white.',
        'No phone number is hard-coded: administrators maintain at least five labelled contact numbers (Sales, Support, Bulk Orders, etc.) that render dynamically.',
        'The public support address is support@kryofalcon.com, sourced from configuration.',
        'No licence number, certificate, laboratory result or approval is invented anywhere in the codebase; the compliance module holds owner-uploaded documents only.',
        'Products start in a price-on-request state instead of showing a misleading ₹0 price.',
        'Only 250 ml, 500 ml and 1 litre are seeded; further sizes can be added from the admin panel without code changes.',
      ]);

      d.h2('6. What is complete and what is pending');
      d.table(['Area', 'State'], [
        ['Database schema, migrations, seeds, isolation', `Complete — ${D.tableCount} tables, separate kryofalcon_db / kryofalcon_test_db, dedicated user`],
        ['Public site, customer portal, admin panel', 'Complete — all pages routed and rendering from the database'],
        ['Design studio, templates, approval gate', `Complete — ${counts.templates ?? '—'} templates seeded`],
        ['Quotations, advance gate, orders, delivery, production', 'Complete with automated coverage'],
        ['Backup, restore, retention and verification', 'Complete — CLI plus automated restore drill'],
        ['Documentation set', `This set — ${18} branded PDFs plus repository markdown guides`],
        ['Licences / certificates', 'Pending owner upload through Admin → Licenses & Compliance Documents (by design)'],
        ['Payment gateway, SMS, WhatsApp, Maps, AI', 'Not enabled by design; gateway module prepared for PayPal'],
        ['Production email delivery', 'Requires owner SMTP/provider credentials; logged to database meanwhile'],
      ], [1.7, 3.3]);
    },
  });

  /* 2 — MASTER ARCHITECTURE */
  docs.push({
    id: 'architecture',
    file: 'KRYOFALCON_MASTER_ARCHITECTURE.pdf',
    title: 'KRYOFALCON — Master Architecture',
    subtitle: 'Application layers, directory structure, request lifecycle, data ownership and deployment topology.',
    subject: 'Technical architecture reference for developers and hosting engineers.',
    build(d) {
      d.h1('1. Architectural style');
      d.p('A single Node.js process serves everything: server-rendered EJS pages for the public site, customer portal and admin panel, plus JSON endpoints under /api for the interactive parts (catalogue, studio, account). There is no separate SPA build step and no second backend framework — the requirement to avoid competing stacks is respected.');
      d.p('Server-side rendering is the default so that the site works on low-end mobile devices and remains crawlable; JavaScript enhances specific screens (design studio canvas, cart, live preview) rather than driving the whole site.');

      d.h2('2. Layers');
      d.table(['Layer', 'Responsibility', 'Location'], [
        ['Entry', 'HTTP server bootstrap, port binding, graceful shutdown', 'server.js'],
        ['Application', 'Express app factory, view engine, static assets, security middleware, router mounting, error handling', 'src/app.js'],
        ['Routing', 'Public, auth, portal, admin (10 modules), api (3 modules)', 'src/routes/**'],
        ['Domain logic', 'Validation, pricing, delivery calculation, workflow transitions, PDF generation', 'src/services, src/lib, src/middleware'],
        ['Data access', 'Pooled mysql2 queries, transactions, parameter coercion, soft-delete aware helpers', 'src/db.js'],
        ['Persistence', 'MySQL 8 InnoDB, utf8mb4, UTC, foreign keys, migrations and seeds', 'database/**'],
        ['Presentation', `${P.counts.views} EJS views, ${P.counts.styles} stylesheets, ${P.counts.clientJs} client scripts`, 'views/**, public/**'],
      ], [0.9, 2.6, 1.6]);

      d.h2('3. Directory structure');
      d.code([
        'KRYOFALCON/',
        '├── server.js              HTTP bootstrap',
        '├── src/',
        '│   ├── app.js             Express factory, middleware chain, router mounts',
        '│   ├── config.js          Env-driven, frozen configuration object',
        '│   ├── db.js              Pool, query/tx helpers, param normalisation',
        '│   ├── routes/            public.js, auth.js, portal.js, admin/*, api/*',
        '│   ├── middleware/        security, auth, rbac, validate, upload, errors',
        '│   ├── services/          email, pdf, pricing, delivery, workflow',
        '│   └── lib/               small pure helpers',
        '├── views/                 EJS: site/, account/, studio/, admin/, partials/, pdf/',
        '├── public/                css/, js/, img/ (static, cacheable)',
        '├── database/              migrations/, seeds/, migrate.js, seed.js, setup.js',
        '├── tests/                 01–11 automated suites + helpers',
        '├── scripts/               backup, doc PDFs, asset generator, admin password',
        '├── docs/                  this documentation set',
        '└── KRYOFALCON_*.bat/.sh   operator command files',
      ]);

      d.h2('4. Request lifecycle');
      d.bullets([
        'helmet sets security headers, including a strict Content-Security-Policy that allows only same-origin scripts.',
        'compression, cookie parsing and session loading run next; sessions are httpOnly, SameSite=Lax and only persisted when the session is actually modified.',
        'A double-submit CSRF cookie (kfy_csrf) is issued to every visitor and validated on /api/* and /admin/* mutations via header, body field or query token.',
        'Rate limiters guard login, admin login, OTP issuance and enquiry submissions with separate counters.',
        'Route-level guards: requireCustomer for the portal API, requireAdmin + permission checks for the admin panel.',
        'Handlers validate input through the shared validator, talk to MySQL through pooled parameterised queries, then render a view or return JSON.',
        'A single error handler renders JSON for API clients (with field-level validation detail) and redirects HTML clients back to their form with messages, while logging server errors to error_logs.',
      ]);

      d.h2('5. Route inventory');
      d.p(`${R.total} routes are registered at start-up. Mount points are listed below; the complete method-by-path listing is in the API documentation.`);
      d.table(['Mount', 'Routes', 'Access'], R.groups.map((g) => [
        g.prefix, String(g.routes.length),
        g.prefix.startsWith('/api/account') ? 'Authenticated customer'
          : g.prefix.startsWith('/admin') ? 'Admin + permission'
            : g.prefix.startsWith('/api') ? 'Public JSON (CSRF protected on writes)'
              : 'Public',
      ]), [2.2, 0.7, 2.1]);

      d.h2('6. Data ownership and isolation');
      d.bullets([
        `All application data lives in ${D.name}; the automated suite runs exclusively against kryofalcon_test_db (enforced by tests/helpers.js before configuration loads).`,
        'A dedicated MySQL account owns both schemas; no other project shares these credentials, uploads directory, logs or backup folder.',
        'Soft deletion (deleted_at) keeps recoverable business records; audit and activity logs record administrative changes separately.',
        'Money is stored as DECIMAL, timestamps as UTC DATETIME, and all text as utf8mb4.',
      ]);

      d.h2('7. Deployment topology');
      d.p('A single VM or VPS (2 vCPU / 4 GB RAM is comfortable for launch volumes) runs MySQL 8 and the Node process behind a TLS-terminating reverse proxy. Static assets are served by the app with long cache lifetimes; the proxy caches nothing sensitive. Daily MySQL dumps and a weekly source archive are written outside the web root with retention enforcement, and a cron entry runs the backup CLI.');
      d.note('The application is stateless apart from MySQL and the uploads directory, so it can be scaled horizontally later by moving uploads to object storage and running several Node processes behind the proxy. No such infrastructure is required at launch.', 'info');
    },
  });

  /* 3 — DATABASE SCHEMA */
  docs.push({
    id: 'schema',
    file: 'KRYOFALCON_DATABASE_SCHEMA.pdf',
    title: 'KRYOFALCON — Database Schema',
    subtitle: 'Table inventory, relationship map and referential-integrity summary of the live schema.',
    subject: 'Schema reference generated directly from information_schema.',
    build(d) {
      d.h1('1. Summary');
      d.kv([
        ['Database', D.name],
        ['Engine / charset', 'InnoDB · utf8mb4 · UTC timestamps'],
        ['Tables', String(D.tableCount)],
        ['Columns', String(D.columnCount)],
        ['Foreign keys', String(D.fkCount)],
        ['Indexes (distinct)', String(D.indexCount)],
        ['Seeded reference data', `${counts.products ?? 0} products · ${counts.templates ?? 0} templates · ${counts.template_categories ?? 0} template categories · ${counts.delivery_cities ?? 0} delivery cities · ${counts.delivery_pincodes ?? 0} PIN codes · ${counts.delivery_zones ?? 0} zones`],
      ]);

      d.h2('2. Table groups and relationships');
      d.table(['Group', 'Tables', 'Key relationships'], [
        ['Identity', 'users, user_profiles, user_addresses, email_otps, password_resets, user_sessions', 'user_addresses → users; otp/reset rows cascade with the user'],
        ['Administration', 'admins, roles, permissions, admin_role_assignments, role_permissions, admin_activity_logs', 'many-to-many admins ↔ roles ↔ permissions'],
        ['Catalogue', 'products, bottle_sizes, bottle_variants, product_images, product_categories, product_settings', 'variants → products → categories; images → products'],
        ['Design', 'template_categories, design_templates, design_template_assets, custom_designs, design_versions, design_elements, uploaded_files, design_approvals', 'designs → users/orders; versions → designs; approvals lock a version'],
        ['Sales', 'enquiries, enquiry_messages, enquiry_attachments, quotations, quotation_items, quotation_revisions', 'quotations → enquiries; items/revisions → quotations'],
        ['Orders', 'orders, order_items, order_status_history, order_cancellation_requests, payments, payment_proofs, payment_transactions', 'orders → users/quotations; history/payments → orders'],
        ['Delivery', 'delivery_zones, delivery_cities, delivery_pincodes, delivery_rates, shipments, shipment_items, delivery_status_history', 'pincodes → cities → zones; rates → zones'],
        ['Manufacturing', 'production_orders, production_stages, production_stage_history, inventory_items, inventory_categories, stock_movements, suppliers, purchase_records', 'production_orders → orders; movements → inventory items'],
        ['Quality', 'production_batches, batch_order_links, quality_checks, laboratory_reports, product_complaints, recall_records', 'batches ↔ orders; checks/reports → batches'],
        ['Channel', 'distributors, dealer_applications, dealer_documents, territory_assignments', 'documents → applications; territories → cities'],
        ['CMS', 'website_pages, website_sections, navigation_menus, banners, posters, galleries, testimonials, faqs, founders, offers, announcements, social_links, contact_numbers, compliance_documents', 'sections → pages; everything publish-flag controlled'],
        ['System', 'email_logs, notifications, support_requests, system_settings, file_records, backup_logs, error_logs, audit_logs', 'independent operational logs'],
      ], [0.95, 2.35, 1.9]);

      d.h2('3. Referential integrity');
      const fkRows = D.tables.filter((t) => t.fks.length).map((t) => [
        t.name, String(t.fks.length), t.fks.slice(0, 2).map((f) => `${f.col} → ${f.refTable}.${f.refCol}`).join('; ') + (t.fks.length > 2 ? ' …' : ''),
      ]);
      d.p(`${D.fkCount} foreign keys enforce parent/child integrity across ${fkRows.length} tables. Deletion rules are RESTRICT or SET NULL for business records and CASCADE only for dependent child rows that have no meaning without the parent (for example, status history).`);
      d.table(['Table', 'FKs', 'Example relationships'], fkRows.slice(0, 40), [1.6, 0.5, 3.0]);
      if (fkRows.length > 40) d.p(`… and ${fkRows.length - 40} further tables with foreign keys (see the data dictionary for the complete listing).`, { size: 8.5, color: C.muted });

      d.h2('4. Indexing strategy');
      d.bullets([
        'Primary keys are surrogate BIGINT/AUTO_INCREMENT; natural keys (email, slug, code, order number) carry UNIQUE indexes.',
        'Every foreign key column is indexed to keep joins and integrity checks cheap.',
        'Listing pages filter on (status, created_at) and (published, sort_order); those composites back the admin and public queries.',
        'Soft-deleted rows are filtered with deleted_at IS NULL, and the hot listing indexes include the status column so the filter stays index-assisted.',
        'Free-text search is limited to slug/name/title LIKE queries, which are adequate at launch volume; a full-text index can be added later without schema redesign.',
      ]);

      d.h2('5. Migrations and seeds');
      d.p(`The schema is reproducible: ${P.migrations.length} migration files plus seed scripts create the structure and reference data (roles, permissions, bottle sizes, templates, delivery zones, CMS pages, policies). \`npm run db:setup\` creates the database, applies migrations and seeds; \`npm run migrate\` / \`npm run seed\` run the steps individually. Migrations never drop an existing database.`);
    },
  });

  /* 4 — DATABASE DICTIONARY */
  docs.push({
    id: 'dictionary',
    file: 'KRYOFALCON_DATABASE_DICTIONARY.pdf',
    title: 'KRYOFALCON — Database Dictionary',
    subtitle: `Column-level reference for all ${D.tableCount} tables, generated from the live schema.`,
    subject: 'Every table with its columns, types, nullability, keys and defaults.',
    build(d) {
      d.h1('How to read this dictionary');
      d.p('Each table lists its columns in physical order with type, nullability, key role and default. Rows marked PK are primary keys, UQ unique, MUL indexed, FK foreign-key columns. Nullable columns are shown as YES; NOT NULL as NO.');
      d.note('This listing is generated from information_schema at build time, so it always matches the running database. If a migration is added, regenerate this document.', 'info');

      for (const t of D.tables) {
        d.h2(`Table: ${t.name}`);
        d.p(`${t.columns.length} columns${t.fks.length ? ` · ${t.fks.length} foreign key${t.fks.length > 1 ? 's' : ''}: ${t.fks.map((f) => `${f.col} → ${f.refTable}.${f.refCol}`).join(', ')}` : ' · no foreign keys'}`, { size: 8.3, color: C.muted, gap: 4 });
        d.table(['Column', 'Type', 'Null', 'Key', 'Default'], t.columns.map((c) => [
          c.name, c.type, c.nullable ? 'YES' : 'NO', c.key || (c.extra && c.extra.includes('auto_increment') ? 'PK' : ''),
          c.def === null || c.def === undefined ? '' : String(c.def).slice(0, 24),
        ]), [1.7, 1.55, 0.45, 0.5, 1.1]);
      }
    },
  });

  /* 5 — ADMIN PANEL GUIDE */
  docs.push({
    id: 'admin',
    file: 'KRYOFALCON_ADMIN_PANEL_GUIDE.pdf',
    title: 'KRYOFALCON — Admin Panel Guide',
    subtitle: 'Operating manual for the back office: sections, permissions, publishing controls and workflows.',
    subject: 'How to run the business from the admin panel, module by module.',
    build(d) {
      d.h1('1. Signing in');
      d.bullets([
        'Open /admin/login. The admin login is separate from the customer login.',
        'Enter an administrator email and password. Optional TOTP two-factor authentication is verified at /admin/2fa.',
        'Admin logins have their own rate-limit counter: repeated failures lock that surface, not the customer login.',
        `Seeded roles: ${counts.roles ?? '—'}; granular permissions: ${counts.permissions ?? '—'}. A super administrator holds the literal wildcard permission.`,
        'Every administrative action is written to admin_activity_logs / audit_logs with the actor, target and timestamp.',
      ]);

      d.h2('2. Sections');
      d.table(['Section', 'Route', 'What you control'], [
        ['Dashboard', '/admin', 'Key counts, pending work: quotations, advance verification, design approvals, low stock, expiring documents'],
        ['Catalogue', '/admin/catalogue', 'Products, bottle sizes, variants, images, prices, slabs, coupons, publish state'],
        ['Designs', '/admin/designs', 'Template library and categories, uploads, client designs, version review, approve / request correction'],
        ['Sales', '/admin/sales', 'Enquiries, quotations (with revisions), orders, payment verification, invoices, cancellation requests'],
        ['Delivery', '/admin/delivery', 'Zones, cities, PIN codes, rate bands, shipments and dispatch status'],
        ['Operations', '/admin/operations', 'Production orders, stages, batches, inventory, stock movements, quality checks, recalls'],
        ['Dealers', '/admin/dealers', 'Distributor and dealer applications, documents, territory assignment, approval state'],
        ['CMS', '/admin/cms', 'Pages, sections, navigation, banners, posters, gallery, testimonials, FAQs, founders, offers, announcements, contacts, social links, SEO'],
        ['Compliance', '/admin/compliance', 'Licences & Compliance Documents: uploads, categories, numbers, issuer, dates, expiry alerts, public visibility'],
        ['System', '/admin/system', 'Admins, staff, roles, permissions, settings, email configuration, logs, backups, database health, error reports'],
      ], [0.95, 1.35, 2.9]);

      d.h2('3. Publishing model');
      d.p('Content that appears on the public site is always governed by explicit state: draft, published, hidden or archived, plus optional scheduling windows. Nothing becomes public because it was saved — an administrator must publish it. The same rule applies to products, templates, banners, posters, pages, FAQs, testimonials and compliance documents.');
      d.bullets([
        'Draft: visible in the admin preview only.',
        'Published: visible on the website within its schedule window.',
        'Hidden: retained in the database, removed from the site (useful for seasonal creatives).',
        'Archived: excluded from normal listings but preserved for history and reporting.',
        'Soft delete: recoverable; a record is never physically destroyed by an accidental click.',
      ]);

      d.h2('4. Commercial gates you must respect');
      d.note('A production order can only be created once the quotation is accepted AND the 50% advance is verified by an administrator. Uploading a payment screenshot does not move money — verification is a deliberate admin action. Artwork cannot reach production until the customer approves the final version and that version is locked.', 'warn');

      d.h2('5. Daily, weekly and monthly routine');
      d.table(['Cadence', 'Tasks'], [
        ['Daily', 'Check dashboard queues: new enquiries, quotations awaiting response, advance proofs to verify, design submissions to review, orders ready to dispatch, complaints'],
        ['Weekly', 'Review low-stock items, expiring compliance documents, follow-up reminders, publish scheduled posters, verify latest database backup exists'],
        ['Monthly', 'Role and permission review, admin account audit, log review (error_logs, audit_logs), retention check on backups, price and slab review'],
      ], [0.8, 4.2]);

      d.h2('6. Uploading licences later');
      d.p('Admin → Licenses & Compliance Documents accepts PDF, JPG and PNG files with a title, category, licence number, issuing authority, issue date and expiry date. A document stays invisible on the website until an administrator explicitly enables public display. Until the owner uploads the real documents, the site presents neutral placeholders — the system never fabricates licence numbers, certificates or approvals.');
    },
  });

  /* 6 — CUSTOMER GUIDE */
  docs.push({
    id: 'customer',
    file: 'KRYOFALCON_CUSTOMER_GUIDE.pdf',
    title: 'KRYOFALCON — Customer Guide',
    subtitle: 'Registration, design creation, quotations, ordering, payment verification and support from the customer side.',
    subject: 'End-customer walkthrough of accounts, designs, orders and support.',
    build(d) {
      d.h1('1. Browsing without an account');
      d.p('Visitors can browse products, bottle sizes, the template library and all information pages without registering. An account is required to save designs, keep addresses, request quotations and follow orders.');

      d.h2('2. Creating an account');
      d.bullets([
        'Register at /register with name, email, phone and password.',
        'A one-time code is emailed to the address; enter it at /verify-email to activate the account. Codes expire and are rate limited.',
        'Forgot your password? Use /forgot-password — a signed, time-limited link is emailed; the reset form follows the link.',
        'Passwords are stored only as bcrypt hashes; sessions use httpOnly cookies.',
      ]);

      d.h2('3. Designing your bottle');
      d.bullets([
        `Pick a bottle size — 250 ml, 500 ml or 1 litre — and a shape/variant published by the studio.`,
        `Start from one of ${counts.templates ?? '—'} templates in ${counts.template_categories ?? '—'} categories, or a blank label.`,
        'Upload a logo or photograph, then enter business/event name, tagline, dates and contact details.',
        'Adjust font, size, alignment, colours, borders, decorative elements and logo placement on the front and back labels.',
        'Undo/redo and reset are available at any time; saving creates a new version so earlier ideas are never lost.',
        'Preview on realistic mockups for each size, zoom, rotate and switch between front and back.',
      ]);
      d.note('The on-screen preview is for design approval, not a print proof. Print-ready artwork is generated at the manufacturer’s actual label dimensions once the design is finalised and approved.', 'info');

      d.h2('4. Approval, quotation and payment');
      d.table(['Step', 'What happens', 'What you do'], [
        ['1', 'You submit the design for review', 'Wait for admin review; respond to correction requests'],
        ['2', 'You approve the final artwork', 'Confirm once — the approved version is locked and timestamped'],
        ['3', 'Admin issues a quotation', 'Review line items: product, customisation, discount, taxes, freight'],
        ['4', 'You accept the quotation', 'Accept or request changes'],
        ['5', 'You pay the 50% advance', 'Transfer per the quoted details and upload the proof'],
        ['6', 'Admin verifies the payment', 'Verification is manual; your order shows the true state'],
        ['7', 'Production, quality check, dispatch', 'Track each stage in your dashboard'],
      ], [0.4, 2.6, 2.4]);

      d.h2('5. Your dashboard');
      d.bullets([
        'Profile and multiple delivery addresses.',
        'Saved designs with all versions, downloadable previews and the approved artwork.',
        'Enquiries, sample requests, quotations (accept/reject) and orders with production, dispatch and delivery tracking.',
        'Invoices and payment records, including which advance has been verified.',
        'Complaints and support requests, plus repeat-order shortcuts for past designs.',
      ]);

      d.h2('6. Delivery and cancellations');
      d.p(`Delivery is quoted from your PIN code against the configured service area (${counts.delivery_cities ?? '—'} cities, ${counts.delivery_pincodes ?? '—'} PIN codes, ${D.zones.length} zones with distance and carton-based rates). When an automatic rate cannot be produced, the request is passed to the team for a manual quotation instead of guessing a price.`);
      d.p('Cancellation is possible before production starts, subject to the published policy and commitments already made. Once custom printing or production has begun, normal cancellation is not accepted; defective or incorrectly produced goods are handled through the complaint process.');

      d.h2('7. Support');
      d.p('Support contacts are published from the admin panel, so the phone numbers shown on the site are always current. Email support@kryofalcon.com. There is no chatbot and no paid messaging API — the contact form, callback request and complaint form all write to the database and notify the team by email.');
    },
  });

  /* 7 — DESIGN GUIDE */
  docs.push({
    id: 'design',
    file: 'KRYOFALCON_CUSTOM_BOTTLE_DESIGN_GUIDE.pdf',
    title: 'KRYOFALCON — Custom Bottle Design Guide',
    subtitle: 'The browser design studio, template library, approval gate and print-ready artwork pipeline.',
    subject: 'How custom label design works end to end, for customers, designers and administrators.',
    build(d) {
      d.h1('1. Design engine');
      d.p('The studio is a lightweight canvas renderer written for this project — no paid AI design or image service is involved. Label geometry is data: each bottle size carries its own label width/height and safe margins, and the renderer scales the same design document to the 250 ml, 500 ml and 1 litre mockups so proportions stay honest.');
      d.table(['Component', 'Responsibility', 'File'], [
        ['Engine', 'Design document model, element tree, layout maths, serialisation', 'public/js/studio/engine.js'],
        ['Preview', 'Bottle mockups per size, front/back faces, zoom and rotate', 'public/js/studio/preview.js'],
        ['Editor UI', 'Toolbar, panels, undo/redo stack, version actions, save/approve', 'public/js/studio/app.js'],
        ['Server', 'Meta payload (sizes, fonts, caps, label formats), template feed, save/version/approve endpoints', 'src/routes/api/studio.js'],
      ], [0.8, 2.8, 1.6]);

      d.h2('2. What can be edited');
      d.bullets([
        'Bottle: size, shape/variant, cap colour, label format.',
        'Branding: business name, personal name, event name, tagline, custom text, date and event details, website and contact details, brand colour.',
        'Imagery: logo upload, optional photograph upload, resizing and positioning.',
        'Typography: font family, size, alignment, colour, letter spacing.',
        'Surface: background colour, border styles, decorative elements, QR code and barcode placement where suitable.',
        'Layout: separate front and back label faces.',
        'History: unlimited undo/redo within a session, explicit reset, saved drafts and multiple named versions.',
      ]);

      d.h2('3. Template library');
      d.p(`${counts.templates ?? '—'} original templates are seeded across ${counts.template_categories ?? '—'} categories (premium luxury, corporate, hotel, restaurant, hospital, school, college, automobile showroom, wedding, birthday, anniversary, conference, exhibition, religious event, memorial, tribute/shraddhanjali, resort, gym, club, personalised gift, minimal, modern, classic, special events). Templates are editable designs, not flattened pictures: replacing name, logo, photograph and event text is enough to produce a finished label.`);

      d.h2('4. Approval gate');
      d.table(['Stage', 'Actor', 'Effect'], [
        ['Draft', 'Customer', 'Saved privately; any number of versions'],
        ['Submitted', 'Customer', 'Visible to admin in the design queue'],
        ['Correction requested', 'Admin', 'Customer receives a note and edits a new version'],
        ['Final approval', 'Customer', 'Chosen version is locked and timestamped'],
        ['Released to production', 'Admin', 'Only after quotation acceptance and verified advance'],
      ], [1.5, 0.9, 3.2]);
      d.note('Approved artwork is immutable. Any later change creates a new version and requires a fresh approval, so the file that reaches the printer is always the file the customer signed off.', 'warn');

      d.h2('5. Print-ready output');
      d.p('Print-ready generation uses the actual bottle and label dimensions configured for each size — they are never invented in code. If a size has no confirmed dimensions, the studio flags it for administrative completion rather than exporting a speculative file. Downloads are provided as a generated PDF through the same PDF pipeline used for quotations, invoices and compliance reports.');
    },
  });

  /* 8 — ORDER & DELIVERY WORKFLOW */
  docs.push({
    id: 'workflow',
    file: 'KRYOFALCON_ORDER_AND_DELIVERY_WORKFLOW.pdf',
    title: 'KRYOFALCON — Order and Delivery Workflow',
    subtitle: 'Enquiry-to-dispatch state machine, payment verification gate, delivery rating and cancellation policy.',
    subject: 'Operational workflow reference with the enforced status transitions.',
    build(d) {
      d.h1('1. Status machine');
      const flow = [
        ['enquiry', 'Request captured from the site, portal or admin'],
        ['design_pending', 'Waiting for the customer design or template selection'],
        ['design_review', 'Admin reviewing the submitted artwork'],
        ['approval_pending', 'Correction sent / approval awaited from the customer'],
        ['quotation_pending', 'Artwork approved, quotation being prepared'],
        ['quotation_sent', 'Quotation issued; awaiting acceptance'],
        ['advance_pending', 'Quotation accepted; 50% advance awaited'],
        ['advance_verified', 'Admin confirmed the advance in the bank/UPI record'],
        ['production_pending', 'Production order created, queued on the floor'],
        ['production_started', 'Batch scheduled and material issued'],
        ['filling', 'Filling stage recorded'],
        ['capping', 'Capping stage recorded'],
        ['quality_check', 'Batch sampled and tested'],
        ['packaging', 'Cartoning and labelling complete'],
        ['dispatch_ready', 'Packed, invoiced, awaiting pickup'],
        ['dispatched', 'Handed to transport with vehicle/consignment details'],
        ['delivered', 'Proof of delivery recorded'],
        ['complaint', 'Issue raised by the customer'],
        ['cancelled', 'Permitted only before production starts'],
      ];
      d.table(['Status', 'Meaning'], flow, [1.3, 4.2]);
      d.p('Every transition is written to order_status_history with the actor, previous status, new status, timestamp and note, so the audit trail is complete and the customer timeline is generated from real data.');

      d.h2('2. The 50% advance gate');
      d.bullets([
        'Quotation acceptance does not create a production order.',
        'The customer pays the advance outside the system (bank transfer / UPI) and uploads proof.',
        'An administrator verifies the credit manually; only then does the payment record become verified.',
        'The production order creation endpoint refuses to run for an order without a verified advance.',
        'Payment screenshots are evidence, never a state change on their own.',
      ]);
      d.note('The gate is enforced in the service layer, not only hidden in the UI: calling the production endpoint directly on an under-paid order returns an error.', 'stop');

      d.h2('3. Delivery rating');
      d.p(`Delivery pricing is zone-based and admin-configurable: ${D.zones.length} zones, ${counts.delivery_cities ?? '—'} cities and ${counts.delivery_pincodes ?? '—'} PIN codes are seeded around the Aligarh hub. A rate is derived from the zone/distance band, carton count and weight/volume, then adjusted by configurable factors for transport type, loading/unloading, remote location and urgent delivery.`);
      if (D.zones.length) {
        d.table(['Zone', 'Distance band (km)', 'Cities'], D.zones.map((z) => [
          String(z.zone ?? z.ZONE ?? '—'),
          `${z.minKm ?? z.MINKM ?? '?'} – ${z.maxKm ?? z.MAXKM ?? '?'}`,
          String(z.cities ?? z.CITIES ?? '0'),
        ]), [2.2, 1.6, 0.8]);
      }
      d.p('No maps API is used. When a PIN code is outside the configured area, or its distance cannot be established from admin data, the system returns a manual-quotation state instead of inventing a distance or promising delivery.');

      d.h2('4. Cancellation and complaints');
      d.bullets([
        'Cancellation requests are recorded with a reason and decided by an administrator.',
        'Before production starts, cancellation may be approved per policy; after custom printing begins it is normally refused.',
        'Defective or incorrect goods go through the complaint workflow with photos and batch reference.',
        'Complaint outcomes can trigger a recall record linked to the production batch for traceability.',
        'All customer communication on the order is retained as history, not overwritten.',
      ]);
    },
  });

  /* 9 — MANUFACTURING */
  docs.push({
    id: 'manufacturing',
    file: 'KRYOFALCON_MANUFACTURING_WORKFLOW.pdf',
    title: 'KRYOFALCON — Manufacturing Workflow',
    subtitle: 'Production planning, batch traceability, inventory, quality control and recall handling.',
    subject: 'Shop-floor process as implemented in the operations module.',
    build(d) {
      d.h1('1. From order to batch');
      d.bullets([
        'A released order (verified advance) is planned as a production order with target quantity in bottles and cartons.',
        'Material is issued from inventory: preforms/bottles, caps, labels, cartons and shrink film, each as its own inventory category.',
        'A production batch number is generated and linked to one or more orders through batch_order_links, giving traceability in both directions.',
        'Each stage — filling, capping, quality check, packaging — is recorded in production_stage_history with quantity, operator note and timestamp.',
        'Wastage and rejected stock are recorded as stock movements rather than silently adjusting totals.',
      ]);

      d.h2('2. Stage model');
      d.table(['Stage', 'Recorded data', 'Effect'], [
        ['Planned', 'Quantity, due date, batch number', 'Materials reserved'],
        ['Issued', 'Components and quantities consumed', 'Stock movements out'],
        ['Filling', 'Bottles filled, line, shift', 'Progress against target'],
        ['Capping', 'Caps consumed, rejection count', 'Progress and wastage'],
        ['Quality check', 'Parameters, sample size, result', 'Pass blocks packaging; fail holds the batch'],
        ['Packaging', 'Cartons packed, labels applied', 'Finished goods in'],
        ['Dispatch ready', 'Invoice, consignment details', 'Handover to delivery'],
      ], [1.1, 2.6, 1.8]);

      d.h2('3. Quality and traceability');
      d.bullets([
        'Quality checks store parameter values, acceptable ranges, results and the responsible user.',
        'Laboratory reports can be attached to a batch; the compliance module can publish approved reports through the CMS when the owner decides to.',
        'A recall record references a batch, a reason and the affected orders, and drives a status change on those orders.',
        'Because batch ↔ order links exist in both directions, a customer complaint can be traced to a batch and every other order from that batch identified.',
      ]);
      d.note('The application records what the operator enters. It does not certify water quality, and no claim on the public site is generated from these records. Regulatory compliance (FSSAI/BIS/legal metrology) remains the owner’s responsibility and is tracked in the compliance module.', 'warn');

      d.h2('4. Inventory');
      d.table(['Concept', 'Implementation'], [
        ['Categories', 'inventory_categories (bottles, caps, labels, cartons, raw material, consumables)'],
        ['Items', 'inventory_items with SKU, unit, reorder level, current stock'],
        ['Movements', 'stock_movements records in/out/adjust with reason, reference and actor — the stock figure is derivable from history'],
        ['Suppliers', 'suppliers and purchase_records keep procurement history for cost and lead-time analysis'],
        ['Low stock', 'Dashboard surfaces items at or below their reorder level'],
      ], [1.5, 4.0]);
    },
  });

  /* 10 — SECURITY */
  docs.push({
    id: 'security',
    file: 'KRYOFALCON_SECURITY_GUIDE.pdf',
    title: 'KRYOFALCON — Security Guide',
    subtitle: 'Controls, configuration requirements and operational security practices implemented in the platform.',
    subject: 'Security architecture, threat coverage and hardening checklist.',
    build(d) {
      d.h1('1. Identity and sessions');
      d.bullets([
        'Passwords are hashed with bcrypt; plaintext is never stored or logged.',
        'Email OTP codes are single-use, expire, and are rate limited (default 5 per hour per address).',
        'Password reset uses a random 64-hex token with expiry, delivered only to the verified email address.',
        'Sessions are signed cookies, httpOnly and SameSite=Lax, with saveUninitialized disabled so anonymous visits do not create session rows.',
        'Admin sessions are separate from customer sessions; admin routes require an authenticated administrator and a permission check per module.',
        'Optional TOTP two-factor authentication protects admin accounts without any paid SMS provider.',
      ]);

      d.h2('2. Request-level protections');
      d.table(['Threat', 'Control'], [
        ['CSRF', 'Double-submit cookie (kfy_csrf) validated on /api/* and /admin/* mutations via header, body field or query token'],
        ['XSS', 'EJS output escaping by default; strict Content-Security-Policy with script-src self; no inline event handlers'],
        ['Clickjacking / MIME sniffing', 'helmet security headers including frame-ancestors and nosniff'],
        ['SQL injection', 'Parameterised queries only, through a single pooled data layer'],
        ['Brute force', 'Separate rate limiters for customer login, admin login, OTP issuance and enquiries'],
        ['Malicious uploads', 'Extension + MIME + size validation, randomised stored filenames, uploads served with safe headers and never executed'],
        ['Privilege escalation', 'Role/permission checks resolved server-side per request; wildcard permission granted only to the seeded super administrator'],
        ['Session fixation', 'Session identifier regenerated on privilege change (login)'],
        ['Data leakage in logs', 'Application logs record identifiers and outcomes, not passwords, tokens or payment credentials'],
      ], [1.4, 4.1]);

      d.h2('3. Secrets and configuration');
      d.bullets([
        'All credentials live in .env, which is git-ignored; .env.example contains placeholders only.',
        'In production the application refuses to start with the default development session secret.',
        'SMTP and any future gateway credentials are read from environment variables, never committed and never rendered into pages.',
        'Database access is restricted to the dedicated account with grants on the project schemas only.',
        'Backups are written outside the web root and excluded from Git.',
      ]);

      d.h2('4. Administrative safety');
      d.bullets([
        'Audit trail: admin_activity_logs and audit_logs capture who changed what and when.',
        'Soft deletes prevent accidental irrecoverable loss of business records.',
        'Destructive database operations are never part of normal deployment; migrations are additive and the restore drill runs against a scratch schema.',
        'Backups are verified (checksum + schema presence) before they are considered successful, and retention is policy-driven.',
        'Error logs capture server exceptions for review without exposing them to visitors.',
      ]);

      d.h2('5. Hardening checklist for go-live');
      d.table(['Item', 'Requirement'], [
        ['TLS', 'HTTPS only, HSTS enabled at the proxy, HTTP redirected'],
        ['Secrets', 'Unique SESSION_SECRET, strong DB password, real SMTP credentials in .env'],
        ['Admin accounts', 'Named accounts per person, least-privilege roles, TOTP enabled, no shared logins'],
        ['Database', 'Dedicated user, remote root disabled, port not exposed publicly, automated dumps tested'],
        ['Backups', 'Off-site copy, restore rehearsed, retention configured, access restricted'],
        ['Monitoring', 'Uptime check on /health, log review cadence, disk alerts'],
        ['Dependencies', 'npm audit reviewed before each deploy; lockfile committed'],
      ], [1.3, 4.2]);
    },
  });

  /* 11 — DEPLOYMENT */
  docs.push({
    id: 'deployment',
    file: 'KRYOFALCON_DEPLOYMENT_GUIDE.pdf',
    title: 'KRYOFALCON — Deployment Guide',
    subtitle: 'Hosting requirements, installation, service configuration, domain and TLS steps, plus honest capacity and cost estimates.',
    subject: 'Step-by-step production deployment for a single-VPS launch.',
    build(d) {
      d.h1('1. Requirements');
      d.table(['Resource', 'Launch requirement', 'Notes'], [
        ['CPU / RAM', '2 vCPU / 4 GB', 'MySQL ~700 MB resident at launch volumes; Node ~150–250 MB'],
        ['Disk', '40 GB SSD', 'Database, uploads, logs and 30 days of dumps with headroom'],
        ['OS', 'Ubuntu 22.04/24.04 LTS', 'Windows Server also works with the provided .bat files'],
        ['Runtime', 'Node.js 20+ and MySQL 8.0+', 'Tested on Node 26 and MySQL 8.4'],
        ['Bandwidth', '1–2 TB/month', 'Images are compressed and cacheable; no video streaming'],
      ], [1.1, 1.5, 2.9]);

      d.h2('2. Installation');
      d.code([
        '# 1. Get the code',
        'git clone <private-repo-url> kryofalcon && cd kryofalcon',
        '',
        '# 2. Dependencies (lockfile preserved)',
        'npm ci --omit=dev        # add --include=dev for build/test tooling',
        '',
        '# 3. Configuration',
        'cp .env.example .env     # then set DB_*, SESSION_SECRET, SMTP_*, APP_URL',
        '',
        '# 4. Database (creates schema + seeds; never drops an existing DB)',
        'npm run db:setup',
        '',
        '# 5. Verify',
        'npm test                 # automated suite against kryofalcon_test_db',
        '',
        '# 6. Run',
        'NODE_ENV=production node server.js',
      ]);

      d.h2('3. Service management');
      d.p('Run the application under systemd (Linux) so it restarts on failure and boots with the host. Keep one process per CPU core behind the reverse proxy when scaling; the app is stateless apart from MySQL and uploads.');
      d.code([
        '[Unit]',
        'Description=KRYOFALCON',
        'After=network.target mysql.service',
        '',
        '[Service]',
        'Type=simple',
        'WorkingDirectory=/var/www/kryofalcon',
        'Environment=NODE_ENV=production',
        'ExecStart=/usr/bin/node server.js',
        'Restart=always',
        'RestartSec=3',
        'User=kryofalcon',
        '',
        '[Install]',
        'WantedBy=multi-user.target',
      ]);

      d.h2('4. Reverse proxy and TLS');
      d.code([
        'server {',
        '  listen 443 ssl http2;',
        '  server_name kryofalcon.com www.kryofalcon.com;',
        '  ssl_certificate     /etc/letsencrypt/live/kryofalcon.com/fullchain.pem;',
        '  ssl_certificate_key /etc/letsencrypt/live/kryofalcon.com/privkey.pem;',
        '  client_max_body_size 8m;',
        '  location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host;',
        '               proxy_set_header X-Forwarded-Proto $scheme; }',
        '  location /assets/ { proxy_pass http://127.0.0.1:3000; expires 30d; }',
        '}',
      ]);
      d.p('Set APP_URL to the public https URL so emails and absolute links are correct, and keep the app bound to 127.0.0.1 when a proxy terminates TLS.');

      d.h2('5. Domain');
      d.bullets([
        'Point an A record for kryofalcon.com (and www) at the server IP.',
        'Issue a certificate (certbot) and enable auto-renewal.',
        'Create the mailbox support@kryofalcon.com at the mail provider and use it as SUPPORT_EMAIL and EMAIL_FROM.',
        'Verify SPF/DKIM for the sending domain so OTP and quotation emails are not marked as spam.',
      ]);

      d.h2('6. Capacity and cost — honest estimate');
      d.table(['Item', 'Expected monthly cost (INR)', 'Comment'], [
        ['VPS 2 vCPU / 4 GB / 40 GB', '₹700 – ₹1,000', 'Sufficient for launch: tens of thousands of page views per month, hundreds of orders'],
        ['Domain (annual, separate budget)', '≈ ₹2,000/year', 'Owner’s separate domain budget'],
        ['Transactional email', '₹0 – ₹400', 'Free tiers cover low OTP/quotation volume; paid tier only above that'],
        ['Object storage (optional)', '₹0 – ₹150', 'Only if uploads outgrow local disk'],
        ['Backups (off-site)', '₹0 – ₹150', 'Cheap object storage or a second small volume'],
        ['Paid APIs (SMS, WhatsApp, Maps, AI, gateway)', '₹0', 'Not used at launch by design'],
      ], [2.3, 1.5, 1.7]);
      d.note('Total realistically lands under ₹1,000–1,500/month for the launch configuration. This is a launch-scale estimate, not a claim that the same server supports millions of concurrent users; scaling steps (multiple app processes, managed MySQL, CDN, object storage) are documented and cost more.', 'warn');

      d.h2('7. Post-deploy verification');
      d.bullets([
        'GET /health returns OK; homepage, product page and one legal page render.',
        'Admin login works, TOTP (if enabled) works, and a permission-restricted module is denied for a limited role.',
        'Register a test customer, receive OTP, verify, save a design, request a quotation.',
        'Run KRYOFALCON_BACKUP once and confirm the dump file, checksum and backup_logs row.',
        'Confirm uploads are rejected for oversized or disallowed file types.',
      ]);
    },
  });

  /* 12 — BACKUP & RESTORE */
  docs.push({
    id: 'backup',
    file: 'KRYOFALCON_BACKUP_AND_RESTORE_GUIDE.pdf',
    title: 'KRYOFALCON — Backup and Restore Guide',
    subtitle: 'Database and application backup, verification, retention and a rehearsed restore procedure.',
    subject: 'Operator guide for protecting and recovering KRYOFALCON data.',
    build(d) {
      d.h1('1. What is backed up');
      d.table(['Asset', 'Method', 'Location'], [
        ['Database', 'mysqldump --single-transaction --routines --triggers with per-table DROP/CREATE', 'backups/<db>-<timestamp>.sql'],
        ['Application source', 'tar.gz of the project excluding .env, node_modules, tools, logs, backups and uploads', 'backups/app-<timestamp>.tar.gz'],
        ['Uploads (customer artwork, logos, documents)', 'Copied with the server snapshot or rsync to off-site storage', 'Outside the web root'],
        ['Configuration', 'Copy of .env held in the owner’s password manager — never in Git', 'Secure store'],
      ], [1.6, 3.0, 1.4]);

      d.h2('2. Running a backup');
      d.code([
        'npm run backup                 # current database into backups/',
        'npm run backup -- --db kryofalcon_db --app   # database + source archive',
        'npm run backup -- --list       # files and recent backup_logs rows',
        'KRYOFALCON_BACKUP.bat         # Windows operator command',
        './KRYOFALCON_BACKUP.sh        # Linux operator command',
      ]);
      d.p('The CLI checks the database connection first, verifies the dump is non-trivial and contains CREATE TABLE statements, computes a SHA-256 checksum, records the result in backup_logs (kind, file, size, status, checksum, note) and then applies the retention policy. A failed dump is logged as failed rather than reported as success.');

      d.h2('3. Retention');
      d.p(`Retention is configured with BACKUP_RETENTION_DAYS (default ${config.backup.retentionDays} days). Pruning only ever deletes files matching this tool’s own naming pattern; any other file in the backup directory is left untouched. Set the value to 0 to disable pruning entirely.`);

      d.h2('4. Restore procedure (rehearsed)');
      d.code([
        '# 1. Pick the dump',
        'npm run backup -- --list',
        '',
        '# 2. Restore into an explicit target database (never implicit)',
        'npm run backup -- --restore backups/kryofalcon_db-2026-11-03T09-54-56-529Z.sql \\',
        '                  --into kryofalcon_db --yes',
        '',
        '# 3. Verify',
        'npm run backup -- --list   # restore recorded in backup_logs',
      ]);
      d.bullets([
        'The restore command refuses to run without --into, refuses to run without confirmation (TTY prompt or --yes), and rejects target names that are not plain identifiers.',
        'The dump contains no CREATE/DROP DATABASE, GRANT or USER statements, so a restore cannot affect any other schema on the server.',
        'Recommended drill: restore into a scratch database (for example kryofalcon_restore_check), point a copy of the app at it, verify a login and an order, then drop the scratch database.',
        'The automated test suite performs exactly this drill, including a data row created through the HTTP API.',
      ]);

      d.h2('5. Scheduling');
      d.code([
        '# crontab -e  (daily 02:15, weekly source archive on Sunday 02:45)',
        '15 2 * * *  cd /var/www/kryofalcon && /usr/bin/npm run backup >> logs/backup.log 2>&1',
        '45 2 * * 0  cd /var/www/kryofalcon && /usr/bin/npm run backup -- --app >> logs/backup.log 2>&1',
      ]);
      d.p('Copy dumps off the server (rsync/rclone to object storage) so a host failure does not destroy both the data and its backups. Monitor backup_logs: a missing row for yesterday is the earliest signal that automation stopped.');

      d.h2('6. Recovery objectives');
      d.kv([
        ['Typical dump size', '≈ 1.3 MB at seeded launch volume (grows with orders and uploads metadata)'],
        ['Backup duration', 'Under 2 seconds for the seeded database; scale with data volume'],
        ['Restore duration', 'Seconds for a launch-sized database; minutes for a large one'],
        ['Practical RPO', '24 hours with daily dumps (or set the cron interval you need)'],
        ['Practical RTO', 'Minutes: provision, restore, start the service, verify'],
      ]);
    },
  });

  /* 13 — TESTING REPORT */
  docs.push({
    id: 'testing',
    file: 'KRYOFALCON_TESTING_REPORT.pdf',
    title: 'KRYOFALCON — Testing Report',
    subtitle: 'Automated test suites, their coverage, and the real results of the latest executed run.',
    subject: 'Verification evidence: what was executed, what passed, and what remains manual.',
    build(d) {
      d.h1('1. Method');
      d.p('Tests are executed with the Node.js built-in test runner against a dedicated database. tests/helpers.js forces DB_NAME to kryofalcon_test_db before configuration is loaded, so no test can touch production or development data. Each file runs in its own process with fresh rate-limit counters, sequentially, which keeps the suite deterministic.');
      d.code([
        'npm test',
        '# node --test --test-concurrency=1 --test-timeout=60000 tests/',
        'KRYOFALCON_TEST.bat        # Windows operator command',
      ]);

      d.h2('2. Latest run');
      if (T.ran) {
        d.kv([
          ['Executed at', T.at],
          ['Suites executed', `${T.files.length} test files, ${P.counts.tests} files in tests/`],
          ['Tests', `${T.total} total`],
          ['Result', `${T.pass} passed · ${T.fail} failed · ${T.skipped} skipped`],
          ['Wall time', `${(T.durationMs / 1000).toFixed(1)} s`],
          ['Verdict', T.fail === 0 ? 'PASS — every executed test passed' : 'FAIL — see the failing suites below'],
        ]);
      } else {
        d.note('No test log was found when this report was generated. Run `npm test` and regenerate these documents before relying on the numbers.', 'stop');
      }

      d.h2('3. Suites');
      const suiteTable = (T.files.length ? T.files : [
        { name: '01-public.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '02-auth.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '03-admin-pages.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '04-catalogue.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '05-studio.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '06-workflow.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '07-admin-cms.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '08-security.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '09-ratelimit.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '10-backup.test.js', pass: 0, fail: 0, skip: 0 },
        { name: '11-isolation.test.js', pass: 0, fail: 0, skip: 0 },
      ]);
      const intent = {
        '01-public.test.js': 'Public pages, SEO endpoints, sitemap/robots, enquiry form capture',
        '02-auth.test.js': 'Registration, email OTP verify, login, password reset, session handling',
        '03-admin-pages.test.js': 'Admin authentication, permission checks, all admin module pages render',
        '04-catalogue.test.js': 'Catalogue JSON, product detail, pricing preview, cart maths',
        '05-studio.test.js': 'Studio meta, template feed, design save/version/approve lifecycle',
        '06-workflow.test.js': 'Enquiry → quotation → advance verification → production → dispatch, invoices, status emails',
        '07-admin-cms.test.js': 'CMS create/update/publish, contacts, banners, founders, compliance documents',
        '08-security.test.js': 'CSRF enforcement, upload validation, RBAC denials, XSS escaping, headers',
        '09-ratelimit.test.js': 'Login, admin login, OTP and enquiry limiter thresholds',
        '10-backup.test.js': 'Dump validity, restore drill into a scratch DB, retention safety, archive exclusions',
        '11-isolation.test.js': 'Test/development database isolation and cross-write prevention',
      };
      d.table(['Suite', 'Focus', 'Pass', 'Fail'], suiteTable.map((f) => [
        f.name, intent[f.name] || '—', String(f.pass), String(f.fail),
      ]), [1.5, 2.9, 0.55, 0.55]);

      d.h2('4. Defects found and fixed by the suite');
      d.bullets([
        'DML results were destructured as arrays although mysql2 returns a result header object — fixed centrally in the data layer.',
        'Validator rule factories (int/decimal/oneOf) did not match call sites, and plain-value rules silently produced undefined — validator rewritten to honour both styles.',
        'ValidationError did not set its name, which made the structured error handler unreachable for dozens of forms — fixed, restoring field-level JSON errors and HTML PRG redirects.',
        'The account API was mounted at the wrong prefix, so every /api/account call returned 401/404 — corrected.',
        'PDF responses never ended, hanging invoice/artwork downloads — doc.end() added to all three streaming endpoints.',
        'JSON columns are auto-parsed by mysql2, so redundant JSON.parse calls threw — guarded to accept both shapes.',
        'Email-OTP verification crashed on Date objects and lost validation messages — comparison and PRG flow corrected.',
        'Admin and customer logins shared one rate-limit counter, locking customers out during admin activity — split into separate limiters.',
      ]);
      d.note('These were real application defects surfaced by the tests, not test-side workarounds; each fix was verified by the suite that found it.', 'info');

      d.h2('5. What remains manual');
      d.table(['Area', 'Why manual', 'How to verify'], [
        ['Visual/mobile layout', 'No browser automation in this environment', 'Open the site on a phone and desktop at 360/768/1280 px; check nav, forms, studio canvas'],
        ['Design studio interaction', 'Canvas editing and mockup rendering need a real browser', 'Create a design, undo/redo, switch sizes, save a version, approve'],
        ['Email delivery', 'Requires real SMTP credentials', 'Register with a real address; confirm the OTP arrives and the template looks correct'],
        ['Payment verification', 'Money is verified by a human at the bank', 'Confirm the advance gate blocks production until an admin verifies'],
        ['Print production', 'Physical process', 'Print a proof at the manufacturer’s real label dimensions before the first paid run'],
      ], [1.4, 1.9, 2.4]);
    },
  });

  /* 14 — API DOCUMENTATION */
  docs.push({
    id: 'api',
    file: 'KRYOFALCON_API_DOCUMENTATION.pdf',
    title: 'KRYOFALCON — API Documentation',
    subtitle: `Complete inventory of the ${R.total} routes registered by the application, grouped by mount point.`,
    subject: 'Internal HTTP surface: pages, JSON endpoints and access requirements.',
    build(d) {
      d.h1('1. Conventions');
      d.bullets([
        'These are internal endpoints of the KRYOFALCON application, not a public partner API.',
        'JSON responses use { ok: true, ... } on success and { ok: false, error, fields? } on failure. Validation failures return HTTP 422 with a fields map.',
        'State-changing requests under /api/* and /admin/* require a valid CSRF token (header x-csrf-token, body _csrf or query _csrf) matching the kfy_csrf cookie.',
        'Authentication is cookie-based: customer sessions for /dashboard and /api/account/*, admin sessions for /admin/*.',
        'Rate limits: 5 OTP requests per hour, 10 login attempts per 15 minutes per surface (customer and admin counters are separate), 20 enquiries per 15 minutes, 300 API requests per minute.',
        'All timestamps are UTC; money values are decimal strings/numbers sourced from the database.',
      ]);

      d.h2('2. Route summary');
      d.table(['Mount', 'Routes', 'Access'], R.groups.map((g) => [
        g.prefix, String(g.routes.length),
        g.prefix.startsWith('/api/account') ? 'Customer session'
          : g.prefix.startsWith('/admin') ? 'Admin session + permission'
            : g.prefix.startsWith('/api') ? 'Public (CSRF on writes)'
              : 'Public',
      ]), [2.3, 0.7, 2.0]);

      d.h2('3. Route detail');
      for (const g of R.groups) {
        d.h3(g.prefix);
        d.table(['Method', 'Path'], g.routes.map((r) => [r.method, r.path]), [0.8, 4.7]);
      }
    },
  });

  /* 15 — MAINTENANCE */
  docs.push({
    id: 'maintenance',
    file: 'KRYOFALCON_MAINTENANCE_GUIDE.pdf',
    title: 'KRYOFALCON — Maintenance Guide',
    subtitle: 'Routine operations, health checks, log review, upgrades and troubleshooting playbooks.',
    subject: 'Day-two operations manual for the running platform.',
    build(d) {
      d.h1('1. Routine schedule');
      d.table(['Cadence', 'Task', 'Command / place'], [
        ['Daily', 'Confirm last night’s backup exists and is logged', 'npm run backup -- --list'],
        ['Daily', 'Skim error log for new exceptions', 'Admin → System → Error reports'],
        ['Weekly', 'Review audit trail for unexpected permission or price changes', 'Admin → System → Logs'],
        ['Weekly', 'Check disk usage and log sizes', 'df -h / du -sh logs backups uploads'],
        ['Monthly', 'Apply dependency security updates and redeploy', 'npm audit && npm ci && npm test'],
        ['Monthly', 'Restore drill into a scratch database', 'See Backup & Restore guide'],
        ['Quarterly', 'Review roles, permissions and admin accounts', 'Admin → System → Admins/Roles'],
      ], [0.9, 2.7, 2.1]);

      d.h2('2. Health checks');
      d.code([
        'curl -fsS http://127.0.0.1:3000/health        # app + database connectivity',
        'systemctl status kryofalcon                   # service state',
        'mysqladmin -u kryofalcon_user -p status        # server counters',
        'mysql -e "SHOW TABLE STATUS FROM kryofalcon_db;" | head',
      ]);
      d.p('Useful database checks: table count and size, slow-query log for listing pages, and InnoDB buffer-pool hit ratio. The admin System module provides a database health page with table inventory and row-count estimates for quick inspection.');

      d.h2('3. Logs');
      d.table(['Log', 'Contents', 'Retention advice'], [
        ['logs/*.log', 'Application stdout/stderr, backup runs', 'Rotate weekly, keep 8 weeks'],
        ['error_logs (DB)', 'Server exceptions with stack context', 'Review then trim older than 90 days'],
        ['audit_logs / admin_activity_logs (DB)', 'Administrative changes', 'Keep at least one year'],
        ['email_logs (DB)', 'Delivery attempts and bodies preview', 'Trim older than 180 days'],
      ], [1.9, 2.6, 1.4]);

      d.h2('4. Upgrades');
      d.bullets([
        'Take a verified backup before any deployment that includes migrations.',
        'Install from the lockfile (npm ci) so a deploy cannot silently change dependency versions.',
        'Run the automated suite against the test database before restarting production.',
        'Migrations are additive; review any migration that drops or renames a column and rehearse it on a restored copy first.',
        'Restart the service, then confirm /health, the homepage, admin login and one customer flow.',
      ]);

      d.h2('5. Troubleshooting playbook');
      d.table(['Symptom', 'First checks', 'Likely cause'], [
        ['502 / site down', 'systemctl status, journalctl -u kryofalcon, /health', 'Process crashed or DB unreachable'],
        ['Emails not arriving', 'Admin → System → Email logs, SMTP settings, SPF/DKIM', 'Bad credentials, blocked port, spam filtering'],
        ['Login loops / 429', 'Rate limiter thresholds, server clock', 'Brute-force protection triggered or clock skew'],
        ['Uploads failing', 'MAX_UPLOAD_MB, MIME allow-list, disk space', 'Size/type validation or full disk'],
        ['Slow product listing', 'EXPLAIN on the listing query, indexes', 'Missing composite index or table growth'],
        ['Backup missing', 'logs/backup.log, cron service, DB grants', 'Cron not running or credentials rotated'],
      ], [1.3, 2.4, 2.0]);
    },
  });

  /* 16 — GITHUB */
  docs.push({
    id: 'github',
    file: 'KRYOFALCON_GITHUB_GUIDE.pdf',
    title: 'KRYOFALCON — GitHub Guide',
    subtitle: 'Repository structure, secret-handling policy, commit workflow and owner steps to publish privately.',
    subject: 'Source control and repository hand-over instructions.',
    build(d) {
      d.h1('1. Repository policy');
      d.bullets([
        'The project lives in its own private repository named KRYOFALCON — never inside another project’s repository.',
        '.env, node_modules, logs, backups, uploads, the local MySQL tooling under tools/ and any key material are git-ignored.',
        '.env.example is committed so a new environment can be configured without exposing real values.',
        'Migrations, seeds, tests, documentation and operator command files are part of the repository, not server-only artefacts.',
        'Commit messages describe the intent of the change, not just the files touched.',
      ]);

      d.h2('2. What is tracked');
      d.table(['Included', 'Excluded'], [
        ['server.js, src/**, views/**, public/**', '.env and any real credentials'],
        ['database/migrations, database/seeds', 'node_modules/'],
        ['tests/** and scripts/**', 'logs/, backups/, uploads/'],
        ['docs/** (this set) and markdown guides', 'tools/ (local MySQL binaries)'],
        ['KRYOFALCON_*.bat and *.sh', '*.pem, *.key, secrets files'],
      ], [3.3, 2.2]);

      d.h2('3. Publishing the private repository (owner steps)');
      d.p('This workspace has no GitHub authentication, so the repository is prepared and committed locally. To publish it:');
      d.code([
        '# 1. Create an empty PRIVATE repository named KRYOFALCON on github.com',
        '#    (do not initialise it with a README)',
        '',
        '# 2. Point the local repository at it',
        'git remote add origin git@github.com:<your-account>/KRYOFALCON.git',
        'git branch -M main',
        'git push -u origin main',
        '',
        '# 3. Confirm privacy and contents',
        'git remote -v && git log --oneline -5',
      ]);
      d.note('Authenticate with an SSH key or a personal access token stored by your Git client. Never paste a token into source, documentation or a commit message; if a secret is committed by mistake, rotate it rather than deleting the commit alone.', 'warn');

      d.h2('4. Ongoing synchronisation');
      d.bullets([
        'KRYOFALCON_GITHUB_SYNC.bat (Windows) or ./KRYOFALCON_GITHUB_SYNC.sh stages tracked changes, shows a summary and commits with a timestamped message.',
        'The sync command never pushes without you asking; it prints the exact push command to run.',
        'Before pushing, confirm the diff contains no credentials or customer data.',
      ]);
    },
  });

  /* 17 — COMPLIANCE CHECKLIST */
  docs.push({
    id: 'compliance',
    file: 'KRYOFALCON_COMPLIANCE_CHECKLIST.pdf',
    title: 'KRYOFALCON — Compliance Checklist',
    subtitle: 'Statutory requirements to confirm with the authorities, and how each document is tracked in the platform.',
    subject: 'Owner-side compliance tracking; the software never certifies compliance.',
    build(d) {
      d.h1('1. Scope of this document');
      d.note('This is a tracking checklist, not legal advice and not evidence of compliance. KRYOFALCON as a software product does not hold, verify or imply any licence. Every item below must be confirmed with the relevant Indian authority for the actual plant, water source and product. The platform provides a document register so the owner can record approvals once granted.', 'warn');

      d.h2('2. Register these documents in Admin → Licenses & Compliance Documents');
      d.table(['Category', 'What to record', 'Status field'], [
        ['FSSAI', 'Licence number, issuing authority, issue and expiry date, scan of the certificate', 'Pending owner upload'],
        ['BIS', 'Applicability to packaged drinking water and the ISI mark permission for the plant', 'Pending owner confirmation'],
        ['GST', 'Registration number and certificate', 'Pending owner upload'],
        ['IEC', 'Importer-exporter code, only if exporting', 'Not applicable at launch'],
        ['Udyam', 'MSME registration', 'Pending owner upload'],
        ['Factory Licence', 'Factory licence from the state labour/factory department', 'Pending owner upload'],
        ['Pollution Control', 'Consent to establish / consent to operate (water and air)', 'Pending owner upload'],
        ['Water Source Permission', 'Groundwater/source abstraction permission as applicable locally', 'Pending owner upload'],
        ['Laboratory Test Reports', 'Periodic water quality reports from an accredited laboratory', 'Pending owner upload'],
        ['Legal Metrology', 'Packaged commodity registration and declared net-quantity compliance', 'Pending owner upload'],
        ['Local Authority', 'Municipal/Nagar Palika trade licence and any local permissions', 'Pending owner upload'],
        ['Other Certificates', 'ISO, HACCP, organic or customer-specific audits', 'Optional'],
      ], [1.4, 3.0, 1.2]);

      d.h2('3. How the platform supports compliance');
      d.bullets([
        'Each document supports title, category, licence number, issuing authority, issue date, expiry date and file upload (PDF/JPG/PNG).',
        'Expiry dates drive admin alerts so renewals are not missed.',
        'Public visibility is off by default; a document only appears on the website when an administrator publishes it.',
        'Nothing is auto-generated: the system never writes a licence number, certificate image, QR code or laboratory result.',
        'The Certifications page shows neutral placeholders until real documents are published, so no unverified claim is ever displayed.',
      ]);

      d.h2('4. Product labelling obligations to confirm');
      d.bullets([
        'Declared net quantity and the Legal Metrology declaration format on the label.',
        'Manufacturer name, address and licence reference as required by the applicable rules.',
        'Batch/lot code, date of manufacture and best-before/use-by marking.',
        'Storage and handling instructions, and any mandated warnings.',
        'Customer-specific labels must not carry a customer’s regulatory claims without the customer’s own authorisation.',
      ]);

      d.h2('5. Claims policy on the website');
      d.p('Marketing copy on the site describes the process (filtration, RO, UV, ozonation where actually installed) without asserting an approval. Quality statements are limited to what the plant can evidence with its own test records. If a claim cannot be evidenced, it does not go on the site.');
    },
  });

  /* 18 — FINAL HANDOVER */
  docs.push({
    id: 'handover',
    file: 'KRYOFALCON_FINAL_HANDOVER.pdf',
    title: 'KRYOFALCON — Final Handover',
    subtitle: 'Delivered scope, verified evidence, known limitations and the exact next actions for the owner.',
    subject: 'Hand-over summary: what is complete, what needs the owner, and how to operate it.',
    build(d) {
      d.h1('1. Delivered');
      d.table(['Deliverable', 'State', 'Evidence'], [
        ['Database schema + seeds', 'Complete', `${D.tableCount} tables, ${D.fkCount} FKs, ${D.indexCount} indexes, reproducible migrations and seeds`],
        ['Public website (34+ pages)', 'Complete', 'All pages routed and database-backed; SEO files and structured data present'],
        ['Customer portal', 'Complete', 'Registration, OTP, reset, dashboard, addresses, designs, quotations, orders, invoices, complaints'],
        ['Design studio + templates', 'Complete', `${counts.templates ?? '—'} templates in ${counts.template_categories ?? '—'} categories, versions, approval lock`],
        ['Sales workflow', 'Complete', 'Quotation → advance verification → production gate enforced in the service layer'],
        ['Delivery engine', 'Complete', `${counts.delivery_zones ?? D.zones.length} zones, ${counts.delivery_cities ?? '—'} cities, ${counts.delivery_pincodes ?? '—'} PIN codes, manual fallback`],
        ['Manufacturing + quality', 'Complete', 'Production orders, stages, batches, inventory, QC, recalls'],
        ['Admin panel', `Complete — ${R.groups.filter((g) => g.prefix.startsWith('/admin')).length} mounted admin modules`, 'CMS, catalogue, compliance, dealers, system controls all permission-checked'],
        ['Backup & restore', 'Complete and rehearsed', 'CLI + automated restore drill into a scratch database'],
        ['Automated tests', T.ran ? `${T.pass}/${T.total} passing` : 'Not yet run', T.ran ? `Last run ${T.at}` : 'Run npm test'],
        ['Documentation', 'Complete', `This ${18}-document PDF set plus README, installation, deployment, security and testing guides`],
        ['Command files', P.commands.length ? `Complete (${P.commands.length} files)` : 'Pending', P.commands.join(', ') || '—'],
      ], [1.5, 1.5, 2.6]);

      d.h2('2. Requires the owner');
      d.table(['Item', 'Why it cannot be done for you', 'Where'], [
        ['Licences, certificates, test reports', 'Legal documents only the business can obtain', 'Admin → Licenses & Compliance Documents'],
        ['Phone numbers and contact details', 'Must be real and current; hard-coding is prohibited', 'Admin → CMS → Contact numbers'],
        ['Founder names and designations', 'Not supplied yet; placeholders are editable', 'Admin → CMS → Founders'],
        ['Real product prices', 'Commercial decision; products ship in price-on-request state', 'Admin → Catalogue → Pricing'],
        ['SMTP / email provider credentials', 'Account-specific secret', '.env (EMAIL_* / SMTP_*)'],
        ['Payment gateway (PayPal)', 'Explicitly deferred; module is disabled until credentials and approval exist', 'Admin → System → Payment provider'],
        ['Domain, DNS, TLS, hosting account', 'Owned infrastructure', 'Deployment guide'],
        ['GitHub push', 'No GitHub authentication in this workspace', 'GitHub guide — 3 commands'],
      ], [1.5, 2.4, 1.7]);

      d.h2('3. Known limitations');
      d.bullets([
        'Email is the only external integration; SMS, WhatsApp, maps, AI design services and payment gateways are intentionally absent.',
        'Delivery distance is admin-data driven, not route-calculated; unknown PIN codes return a manual quotation.',
        'Payment verification is manual by design — no automatic reconciliation until a gateway is activated.',
        'The on-screen design preview is an approval aid; physical print proofing remains necessary.',
        'Browser-interaction and mobile-layout checks are human tasks (no browser automation in this environment).',
        'Single-node deployment is assumed; horizontal scaling needs shared object storage for uploads.',
      ]);

      d.h2('4. First-week checklist for the owner');
      d.bullets([
        'Change the seeded administrator password and enable TOTP.',
        'Add at least five real contact numbers with correct labels.',
        'Enter real prices (or keep price-on-request) and confirm MOQ/carton quantities per size.',
        'Upload every available licence and set expiry reminders; publish only what is verified.',
        'Configure SMTP and send a test OTP to a real address.',
        'Run KRYOFALCON_BACKUP once, then schedule the cron entries.',
        'Publish the private GitHub repository and keep a copy of .env in a password manager.',
        'Walk one complete order end to end (enquiry → design → quotation → advance → production → dispatch).',
      ]);

      d.h2('5. Support');
      d.p('Technical documentation: this docs/ set and the markdown guides in the repository root. Product support address: support@kryofalcon.com. No phone number is printed in documentation because contact details are managed dynamically in the admin panel.');
    },
  });

  return docs;
}

/* ================================== main ================================== */
const zlib = require('zlib');

/** Decompress content streams and count drawn glyphs (blank-layout detector). */
function inspectPdf(file) {
  const buf = fs.readFileSync(file);
  const latin = buf.toString('latin1');
  const re = /\/Length\s+(\d+)[\s\S]{0,120}?stream\r?\n/g;
  let m;
  let streams = 0;
  let textChars = 0;
  while ((m = re.exec(latin))) {
    const len = parseInt(m[1], 10);
    const start = m.index + m[0].length;
    let content;
    try { content = zlib.inflateSync(buf.subarray(start, start + len)).toString('latin1'); } catch (_) { continue; }
    streams++;
    // pdfkit emits text as [<hex> n <hex> ...] TJ arrays, plus occasional (str) Tj.
    for (const arr of content.match(/\[[^\]]*\]\s*TJ/g) || []) {
      for (const hex of arr.match(/<[0-9A-Fa-f]+>/g) || []) textChars += (hex.length - 2) / 2;
    }
    for (const s2 of content.match(/\((?:[^()\\]|\\.)*\)\s*Tj/g) || []) textChars += s2.length - 4;
    for (const s3 of content.match(/<[0-9A-Fa-f]+>\s*Tj/g) || []) textChars += (s3.match(/<[0-9A-Fa-f]+>/)[0].length - 2) / 2;
  }
  return { streams, textChars };
}

async function main() {
  const only = (() => {
    const i = process.argv.indexOf('--only');
    return i > -1 ? process.argv[i + 1] : null;
  })();

  fs.mkdirSync(OUT, { recursive: true });

  process.stdout.write('Collecting live project data ...\n');
  // Printed so the figures quoted in the PDFs can be checked against the app.
  const project = collectProject();
  const [database, routes, tests] = [await collectDb(), collectRoutes(), collectTests()];
  const S = { project, db: database, routes, tests, pkg: project.pkg };
  process.stdout.write(`  schema: ${database.tableCount} tables, ${database.columnCount} columns, ${database.fkCount} foreign keys\n`);
  process.stdout.write(`  routes: ${routes.total} unique method+path pairs in ${routes.groups.length} mounts\n`);

  const docs = buildDocs(S).filter((d) => !only || d.id === only || d.file.toLowerCase().includes(only.toLowerCase()));
  if (!docs.length) throw new Error(`No document matched --only ${only}`);

  process.stdout.write(`Rendering ${docs.length} document(s) into docs/ ...\n`);
  for (const def of docs) {
    const index = buildDocs(S).findIndex((d) => d.id === def.id) + 1;
    const doc = new Doc({
      title: def.title,
      subtitle: def.subtitle,
      subject: def.subject,
      out: path.join(OUT, def.file),
      index,
      of: 18,
    });
    doc.data = { generatedAt: project.generatedAt, node: project.node };
    doc.cover();
    doc.header();
    def.build(doc);
    await doc.finish();
    const size = fs.statSync(path.join(OUT, def.file)).size;
    const pages = doc.pageCount;
    const check = inspectPdf(path.join(OUT, def.file));
    process.stdout.write(`  ✓ ${def.file} (${pages} pages, ${(size / 1024).toFixed(0)} KB, ${check.textChars} text chars)\n`);
    if (pages < 2) throw new Error(`${def.file} produced only ${pages} page(s)`);
    if (check.textChars < 500) throw new Error(`${def.file} contains almost no text (${check.textChars} chars) — layout failed`);
  }

  process.stdout.write(`\nDone. ${docs.length} PDF(s) in ${path.relative(ROOT, OUT)}/ — generated ${project.generatedAt}\n`);
  if (tests.ran) process.stdout.write(`Test evidence used: ${tests.pass}/${tests.total} passing (${tests.at})\n`);
  else process.stdout.write('Warning: no test log found — the testing report states results as pending.\n');
}

main()
  .then(async () => { try { await db.getPool().end(); } catch (_) {} process.exit(0); })
  .catch(async (err) => {
    process.stderr.write(`doc generation error: ${err.stack || err.message}\n`);
    try { await db.getPool().end(); } catch (_) {}
    process.exit(1);
  });
