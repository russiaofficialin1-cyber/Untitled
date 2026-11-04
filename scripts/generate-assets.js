#!/usr/bin/env node
'use strict';
/**
 * KRYOFALCON brand asset generator.
 *
 * Produces the SVG assets the interface needs but which should not be
 * hand-drawn in a hurry: proportionate bottle mockups for the three seeded
 * sizes, a social preview card, a neutral product placeholder and the brand
 * palette as data.
 *
 * These are UI mockups, not print specifications. Real label/print dimensions
 * live in the database and are entered by an administrator — the studio reads
 * them from there, never from these files.
 *
 *   node scripts/generate-assets.js            write missing assets
 *   node scripts/generate-assets.js --force    overwrite existing files
 */
const fs = require('fs');
const path = require('path');
const config = require('../src/config');

const ROOT = config.root;
const FORCE = process.argv.includes('--force');

const PALETTE = {
  navy: '#0B1F3A',
  navyDeep: '#071527',
  black: '#0A0A0A',
  gold: '#C9A227',
  goldLight: '#E4C567',
  silver: '#B8C0C8',
  ice: '#D6ECF7',
  white: '#FFFFFF',
};

/**
 * Bottle mockup. Heights are relative proportions only (250 ml = 1.00,
 * 500 ml = 1.22, 1 L = 1.55) so the three sizes look correct side by side.
 */
function bottleSvg({ ml, ratio, label }) {
  const w = 120;
  const bodyH = Math.round(300 * ratio);
  const h = bodyH + 130;
  const neckW = 34;
  const bodyW = 92;
  const cx = w / 2;
  const capH = 26;
  const shoulder = bodyH * 0.16;

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- KRYOFALCON ${ml} ml bottle mockup — visual reference for the interface.
     Not a print specification: real label dimensions are configured in Admin. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="KRYOFALCON ${ml} ml bottle">
  <defs>
    <linearGradient id="glass${ml}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#E8F4FB" stop-opacity="0.95"/>
      <stop offset="38%" stop-color="#FFFFFF" stop-opacity="0.98"/>
      <stop offset="62%" stop-color="#D6ECF7" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#B9D8E8" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="water${ml}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#EAF7FD" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#9FD3EA" stop-opacity="0.85"/>
    </linearGradient>
    <linearGradient id="cap${ml}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${PALETTE.navy}"/>
      <stop offset="45%" stop-color="#1B3A5F"/>
      <stop offset="100%" stop-color="${PALETTE.navyDeep}"/>
    </linearGradient>
    <linearGradient id="gold${ml}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${PALETTE.goldLight}"/>
      <stop offset="55%" stop-color="${PALETTE.gold}"/>
      <stop offset="100%" stop-color="#9C7C18"/>
    </linearGradient>
  </defs>

  <!-- cap -->
  <rect x="${cx - neckW / 2 - 3}" y="6" width="${neckW + 6}" height="${capH}" rx="4" fill="url(#cap${ml})"/>
  <rect x="${cx - neckW / 2 - 3}" y="6" width="${neckW + 6}" height="4" rx="2" fill="url(#gold${ml})"/>

  <!-- neck -->
  <rect x="${cx - neckW / 2}" y="${6 + capH}" width="${neckW}" height="30" fill="url(#glass${ml})" stroke="#B9D8E8" stroke-width="0.8"/>
  <rect x="${cx - neckW / 2}" y="${6 + capH + 6}" width="${neckW}" height="3" fill="url(#gold${ml})" opacity="0.85"/>

  <!-- shoulder + body -->
  <path d="M ${cx - neckW / 2} ${36 + capH}
           C ${cx - neckW / 2} ${36 + capH + shoulder * 0.6},
             ${cx - bodyW / 2} ${36 + capH + shoulder * 0.45},
             ${cx - bodyW / 2} ${36 + capH + shoulder}
           L ${cx - bodyW / 2} ${h - 34}
           Q ${cx - bodyW / 2} ${h - 16} ${cx - bodyW / 2 + 14} ${h - 16}
           L ${cx + bodyW / 2 - 14} ${h - 16}
           Q ${cx + bodyW / 2} ${h - 16} ${cx + bodyW / 2} ${h - 34}
           L ${cx + bodyW / 2} ${36 + capH + shoulder}
           C ${cx + bodyW / 2} ${36 + capH + shoulder * 0.45},
             ${cx + neckW / 2} ${36 + capH + shoulder * 0.6},
             ${cx + neckW / 2} ${36 + capH} Z"
        fill="url(#glass${ml})" stroke="#ACCBDD" stroke-width="1"/>

  <!-- water -->
  <path d="M ${cx - bodyW / 2 + 1} ${h - 30}
           L ${cx - bodyW / 2 + 1} ${36 + capH + shoulder + bodyH * 0.30}
           L ${cx + bodyW / 2 - 1} ${36 + capH + shoulder + bodyH * 0.30}
           L ${cx + bodyW / 2 - 1} ${h - 30} Z"
        fill="url(#water${ml})"/>

  <!-- label -->
  <rect x="${cx - bodyW / 2 + 1}" y="${36 + capH + shoulder + bodyH * 0.34}" width="${bodyW - 2}" height="${bodyH * 0.42}" fill="${PALETTE.navyDeep}"/>
  <rect x="${cx - bodyW / 2 + 1}" y="${36 + capH + shoulder + bodyH * 0.34}" width="${bodyW - 2}" height="3" fill="url(#gold${ml})"/>
  <rect x="${cx - bodyW / 2 + 1}" y="${36 + capH + shoulder + bodyH * 0.34 + bodyH * 0.42 - 3}" width="${bodyW - 2}" height="3" fill="url(#gold${ml})"/>
  <g transform="translate(${cx}, ${36 + capH + shoulder + bodyH * 0.34 + bodyH * 0.21})">
    <path d="M0 -16 C 5 -10, 11 -4, 13 6 C 7 1, 4 0, 0 3 C -4 0, -7 1, -13 6 C -11 -4, -5 -10, 0 -16 Z" fill="url(#gold${ml})"/>
    <text x="0" y="16" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="7"
          font-weight="bold" fill="#FFFFFF" letter-spacing="0.6">KRYOFALCON</text>
    <text x="0" y="25" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="4.6"
          fill="${PALETTE.ice}" letter-spacing="0.4">${label}</text>
    <text x="0" y="33" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="4.2"
          fill="${PALETTE.silver}">${ml} ml</text>
  </g>

  <!-- highlights -->
  <rect x="${cx - bodyW / 2 + 8}" y="${36 + capH + shoulder + 12}" width="4" height="${bodyH * 0.55}" rx="2" fill="#FFFFFF" opacity="0.55"/>
  <ellipse cx="${cx}" cy="${h - 14}" rx="${bodyW / 2}" ry="4" fill="${PALETTE.navyDeep}" opacity="0.08"/>
</svg>
`;
}

function ogCardSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="KRYOFALCON — premium packaged drinking water">
  <defs>
    <linearGradient id="ogBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${PALETTE.navyDeep}"/>
      <stop offset="55%" stop-color="${PALETTE.navy}"/>
      <stop offset="100%" stop-color="#12283F"/>
    </linearGradient>
    <linearGradient id="ogGold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${PALETTE.goldLight}"/>
      <stop offset="100%" stop-color="${PALETTE.gold}"/>
    </linearGradient>
    <radialGradient id="ogGlow" cx="0.78" cy="0.2" r="0.6">
      <stop offset="0%" stop-color="${PALETTE.ice}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${PALETTE.ice}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#ogBg)"/>
  <rect width="1200" height="630" fill="url(#ogGlow)"/>
  <rect x="0" y="0" width="1200" height="6" fill="url(#ogGold)"/>
  <g transform="translate(96, 168)">
    <circle cx="44" cy="44" r="44" fill="none" stroke="url(#ogGold)" stroke-width="2.5"/>
    <path d="M44 18 C 58 32, 76 50, 82 76 C 64 62, 54 60, 44 68 C 34 60, 24 62, 6 76 C 12 50, 30 32, 44 18 Z" fill="url(#ogGold)"/>
    <text x="110" y="42" font-family="Helvetica, Arial, sans-serif" font-size="42" font-weight="bold" fill="#FFFFFF" letter-spacing="7">KRYOFALCON</text>
    <text x="112" y="70" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="${PALETTE.silver}" letter-spacing="4">PREMIUM PACKAGED DRINKING WATER</text>
    <text x="0" y="150" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="bold" fill="#FFFFFF">Custom bottle branding,</text>
    <text x="0" y="196" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="bold" fill="url(#ogGold)">engineered for your brand.</text>
    <text x="0" y="244" font-family="Helvetica, Arial, sans-serif" font-size="17" fill="${PALETTE.ice}">250 ml · 500 ml · 1 litre  —  corporate, hotel, hospital, wedding and event labels</text>
    <text x="0" y="300" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="${PALETTE.silver}">kryofalcon.com  ·  support@kryofalcon.com</text>
  </g>
</svg>
`;
}

function placeholderSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480" role="img" aria-label="KRYOFALCON image placeholder">
  <rect width="640" height="480" fill="#F4F7FA"/>
  <rect x="1" y="1" width="638" height="478" fill="none" stroke="${PALETTE.silver}" stroke-width="2" stroke-dasharray="10 8"/>
  <g transform="translate(320, 208)" opacity="0.75">
    <circle cx="0" cy="0" r="46" fill="none" stroke="${PALETTE.gold}" stroke-width="2"/>
    <path d="M0 -26 C 12 -8, 26 4, 30 28 C 16 14, 8 12, 0 18 C -8 12, -16 14, -30 28 C -26 4, -12 -8, 0 -26 Z" fill="${PALETTE.navy}" opacity="0.85"/>
  </g>
  <text x="320" y="300" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="${PALETTE.navy}" letter-spacing="2">KRYOFALCON</text>
  <text x="320" y="326" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#5B6B7C">Image to be uploaded from the admin panel</text>
</svg>
`;
}

function patternSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" fill="none"/>
  <g fill="none" stroke="${PALETTE.ice}" stroke-width="1" opacity="0.5">
    <path d="M0 60 Q 60 20 120 60 T 240 60"/>
    <path d="M0 120 Q 60 80 120 120 T 240 120"/>
    <path d="M0 180 Q 60 140 120 180 T 240 180"/>
  </g>
</svg>
`;
}

const FILES = [
  { rel: 'public/img/bottles/bottle-250.svg', make: () => bottleSvg({ ml: 250, ratio: 1.0, label: 'PREMIUM WATER' }) },
  { rel: 'public/img/bottles/bottle-500.svg', make: () => bottleSvg({ ml: 500, ratio: 1.22, label: 'PREMIUM WATER' }) },
  { rel: 'public/img/bottles/bottle-1000.svg', make: () => bottleSvg({ ml: 1000, ratio: 1.55, label: 'PREMIUM WATER' }) },
  { rel: 'public/img/og-default.svg', make: ogCardSvg },
  { rel: 'public/img/placeholder-product.svg', make: placeholderSvg },
  { rel: 'public/img/pattern-ice.svg', make: patternSvg },
  {
    rel: 'public/brand/palette.json',
    make: () => JSON.stringify({
      brand: 'KRYOFALCON',
      note: 'Brand palette used across the website, admin panel and generated PDFs.',
      colors: PALETTE,
      usage: {
        primary: ['navy', 'navyDeep', 'black'],
        secondary: ['gold', 'goldLight', 'silver'],
        accent: ['ice', 'white'],
      },
      typography: { display: 'Helvetica/Arial bold, generous letter-spacing', body: 'Helvetica/Arial regular, 1.5–1.65 line height' },
    }, null, 2) + '\n',
  },
];

let written = 0;
let skipped = 0;
for (const f of FILES) {
  const abs = path.join(ROOT, f.rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) {
    process.stdout.write(`  = ${f.rel} (exists, use --force to overwrite)\n`);
    skipped++;
    continue;
  }
  fs.writeFileSync(abs, f.make());
  const kb = (fs.statSync(abs).size / 1024).toFixed(1);
  process.stdout.write(`  ✓ ${f.rel} (${kb} KB)\n`);
  written++;
}

process.stdout.write(`\n${written} asset(s) written, ${skipped} skipped. Assets are UI mockups — print dimensions are configured in the admin panel.\n`);
