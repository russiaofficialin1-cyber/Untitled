#!/usr/bin/env node
'use strict';
/**
 * KRYOFALCON brand asset generator.
 *
 * Produces the original falcon identity (emblem, lockups, favicon, social card)
 * and the product renders used across the site. Everything is parametric SVG so
 * the whole set stays visually consistent and stays tiny on disk — the site ships
 * no third-party photography and no external image hosts.
 *
 * Run: node scripts/generate-brand-assets.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BRAND_DIR = path.join(ROOT, 'public', 'img', 'brand');
const PRODUCT_DIR = path.join(ROOT, 'public', 'img', 'products');

const C = {
  navy950: '#061426',
  navy900: '#0A1F38',
  navy800: '#0d2a48',
  gold: '#D6AD55',
  goldLight: '#F2DCA0',
  goldDeep: '#9C7430',
  ice: '#8EDCF2',
  iceDeep: '#4FA9C9',
  crystal: '#F7FBFF',
  silver: '#BFCBD7',
  muted: '#AAB8C8',
};

/* ---------------------------------------------------------------------------
 * The falcon emblem. A faceted profile head cut from sharp planes: brow ridge,
 * hooked beak with tomial tooth, swept crest feathers. Drawn on a 128x112 grid
 * so it reads cleanly at 24 px and still has detail at 400 px.
 * ------------------------------------------------------------------------- */
const FALCON = {
  // Two-tone falcon head facing right: gold skull, dark peregrine hood over the
  // crown and eye, hooked upper mandible and a short lower jaw beneath it.
  skull: 'M14 46 Q14 26 34 23 L50 22 Q62 26 63 40 L62 56 Q62 72 46 76 L32 76 Q16 72 14 58 Z',
  hood: 'M14 46 Q14 26 34 23 L50 22 Q62 26 63 40 L54 42 L46 49 L34 47 L14 53 Z',
  beak: 'M62 40 C76 45 86 55 91 66 C93 74 85 80 82 73 L74 60 C68 56 63 54 60 54 Z',
  beakTop: 'M62 40 C76 45 86 55 91 66 C92 69 88 71 86 68 L72 50 Z',
  hook: 'M91 66 C93 74 85 80 82 73 L87 70 Z',
  jaw: 'M60 54 C68 56 74 60 79 67 L70 66 C64 63 60 60 58 57 Z',
  gape: 'M60 54 C68 56 74 60 79 67',
  crest: ['M24 29 L2 5 L20 35 Z', 'M17 41 L-4 29 L15 53 Z'],
  eye: 'M44 42 m-4.6 0 a4.6 4.6 0 1 0 9.2 0 a4.6 4.6 0 1 0 -9.2 0',
};

function falconGroup({ x = 0, y = 0, scale = 1, id = 'f', gold, goldLight, goldDeep, navy, accent, solid = false }) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <defs>
      <linearGradient id="${id}gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${goldLight}"/>
        <stop offset=".42" stop-color="${gold}"/>
        <stop offset="1" stop-color="${goldDeep}"/>
      </linearGradient>
      <linearGradient id="${id}crest" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${gold}"/>
        <stop offset="1" stop-color="${goldDeep}" stop-opacity=".92"/>
      </linearGradient>
      <linearGradient id="${id}beak" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${goldLight}"/>
        <stop offset="1" stop-color="${gold}"/>
      </linearGradient>
      <linearGradient id="${id}hood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${navy}"/>
        <stop offset="1" stop-color="${navy}" stop-opacity=".78"/>
      </linearGradient>
    </defs>
    <g fill="url(#${id}crest)">
      ${FALCON.crest.map((d) => `<path d="${d}"/>`).join('\n      ')}
    </g>
    <path d="${FALCON.skull}" fill="url(#${id}gold)"/>
    ${solid ? '' : `<path d="${FALCON.hood}" fill="url(#${id}hood)" opacity=".92"/>`}
    <path d="${FALCON.jaw}" fill="${goldDeep}" opacity=".9"/>
    <path d="${FALCON.beak}" fill="url(#${id}beak)"/>
    <path d="${FALCON.beakTop}" fill="${goldLight}" opacity=".55"/>
    <path d="${FALCON.hook}" fill="${goldDeep}"/>
    <path d="${FALCON.gape}" stroke="${navy}" stroke-opacity=".45" stroke-width="1.2" fill="none" stroke-linecap="round"/>
    <circle cx="85" cy="45" r="1.5" fill="${navy}" opacity=".35"/>
    <path d="${FALCON.eye}" fill="${accent}" opacity=".95"/>
    <circle cx="38.6" cy="39.6" r="1.5" fill="#061426"/>
  </g>`;
}

function themeOf(name) {
  const themes = {
    gold: { gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice, word: C.goldLight, sub: C.silver, rule: C.gold },
    dark: { gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice, word: C.navy900, sub: C.navy800, rule: C.gold },
    white: { gold: C.crystal, goldLight: '#ffffff', goldDeep: '#dbe7f2', navy: C.navy950, accent: C.ice, word: C.crystal, sub: '#cfe0ee', rule: C.gold },
  };
  return themes[name] || themes.gold;
}

/* Wordmark lockup ---------------------------------------------------------- */
function lockup(name) {
  const t = themeOf(name);
  const id = `lock${name}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 132" width="600" height="132" role="img" aria-label="KRYOFALCON — packaged drinking water">
  ${falconGroup({ x: 4, y: 8, scale: 0.94, id, ...t })}
  <text x="156" y="66" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="52" letter-spacing="7.5" fill="${t.word}" textLength="410" lengthAdjust="spacingAndGlyphs">KRYOFALCON</text>
  <rect x="158" y="80" width="404" height="1.2" fill="${t.rule}" opacity=".55"/>
  <text x="158" y="103" font-family="Helvetica, Arial, sans-serif" font-size="13.4" letter-spacing="7.4" fill="${t.sub}" textLength="404" lengthAdjust="spacingAndGlyphs">PACKAGED DRINKING WATER</text>
</svg>
`;
}

function emblem(name, solid = false) {
  const t = themeOf(name);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 112" width="132" height="112" role="img" aria-label="KRYOFALCON falcon emblem">
  ${falconGroup({ x: 2, y: 0, scale: 1, id: `em${name}${solid ? 's' : ''}`, ...t, solid })}
</svg>
`;
}

function favicon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="KRYOFALCON">
  <defs>
    <linearGradient id="favbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.navy900}"/><stop offset="1" stop-color="${C.navy950}"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#favbg)"/>
  <rect x="1.2" y="1.2" width="61.6" height="61.6" rx="13" fill="none" stroke="${C.gold}" stroke-opacity=".55" stroke-width="1.4"/>
  <g transform="translate(2 6) scale(0.47)">${falconGroup({ solid: true, id: 'fav', gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice })}</g>
</svg>
`;
}

function socialCard() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="KRYOFALCON — premium packaged drinking water">
  <defs>
    <linearGradient id="ogbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.navy900}"/><stop offset=".55" stop-color="${C.navy950}"/><stop offset="1" stop-color="#030c17"/>
    </linearGradient>
    <radialGradient id="ogglow" cx=".78" cy=".12" r=".7">
      <stop offset="0" stop-color="${C.ice}" stop-opacity=".18"/><stop offset="1" stop-color="${C.ice}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="oggold" cx=".2" cy="1" r=".6">
      <stop offset="0" stop-color="${C.gold}" stop-opacity=".18"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#ogbg)"/>
  <rect width="1200" height="630" fill="url(#ogglow)"/>
  <rect width="1200" height="630" fill="url(#oggold)"/>
  <g transform="translate(96 118) scale(1.35)">${falconGroup({ id: 'og', gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice })}</g>
  <text x="96" y="402" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="86" letter-spacing="13" fill="${C.goldLight}">KRYOFALCON</text>
  <rect x="100" y="432" width="470" height="2" fill="${C.gold}" opacity=".6"/>
  <text x="100" y="486" font-family="Helvetica, Arial, sans-serif" font-size="26" letter-spacing="8.6" fill="${C.silver}">PURE WATER. DISTINCTIVE IDENTITY.</text>
  <text x="100" y="536" font-family="Helvetica, Arial, sans-serif" font-size="20" letter-spacing="1.2" fill="${C.muted}">250 ml · 500 ml · 1 litre · custom bottle branding</text>
</svg>
`;
}

/* ---------------------------------------------------------------------------
 * Product renders. Layered gradients, specular highlights, refraction bands,
 * condensation and a soft contact shadow — a studio rendering of a clear PET
 * bottle rather than a flat icon.
 * ------------------------------------------------------------------------- */
const SIZES = {
  250: { label: '250 ml', W: 210, H: 372, bw: 132, capW: 62, capH: 44, neckH: 34, bodyTop: 92, base: 352, labelY: 0.34, labelH: 0.40, water: 0.90 },
  500: { label: '500 ml', W: 216, H: 470, bw: 138, capW: 64, capH: 46, neckH: 38, bodyTop: 104, base: 448, labelY: 0.32, labelH: 0.38, water: 0.92 },
  1000: { label: '1 litre', W: 224, H: 596, bw: 146, capW: 66, capH: 48, neckH: 42, bodyTop: 118, base: 570, labelY: 0.30, labelH: 0.36, water: 0.93 },
};

function bottleBodyPath(W, bw, bodyTop, base) {
  const cx = W / 2;
  const l = cx - bw / 2;
  const r = cx + bw / 2;
  const shoulder = bodyTop + 30;
  const foot = base - 26;
  const taper = 6;
  return {
    cx, l, r,
    d: `M${l + taper} ${bodyTop}
        C${l + 2} ${bodyTop + 16} ${l} ${shoulder - 12} ${l} ${shoulder}
        L${l} ${foot}
        C${l} ${foot + 18} ${l + 14} ${base} ${cx - bw * 0.28} ${base}
        L${cx + bw * 0.28} ${base}
        C${r - 14} ${base} ${r} ${foot + 18} ${r} ${foot}
        L${r} ${shoulder}
        C${r} ${shoulder - 12} ${r - 2} ${bodyTop + 16} ${r - taper} ${bodyTop} Z`,
  };
}

function condensation(cx, l, r, y0, y1, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  let out = '';
  for (let i = 0; i < 26; i++) {
    const x = l + 8 + rnd() * (r - l - 16);
    const y = y0 + rnd() * (y1 - y0);
    const rad = 0.9 + rnd() * 2.2;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(2)}" fill="#ffffff" opacity="${(0.18 + rnd() * 0.32).toFixed(2)}"/>`;
  }
  return out;
}

function bottleSVG(key, opts = {}) {
  const s = SIZES[key];
  const { W, H, bw, capW, capH, neckH, base } = s;
  const cx = W / 2;
  const neckW = capW * 0.88;
  const neckBot = capH + neckH;
  const sh = neckBot + 44;            // shoulder ends
  const footY = base - 20;
  const half = bw / 2;
  const uid = `b${key}`;

  const bodyD = `M${cx - neckW / 2} ${capH}
    L${cx - neckW / 2} ${neckBot - 8}
    C${cx - neckW / 2} ${neckBot + 6} ${cx - half + 3} ${sh - 20} ${cx - half} ${sh}
    L${cx - half + 1.5} ${footY - 34}
    C${cx - half + 2.5} ${footY + 2} ${cx - bw * 0.29} ${base} ${cx - bw * 0.24} ${base}
    L${cx + bw * 0.24} ${base}
    C${cx + bw * 0.29} ${base} ${cx + half - 2.5} ${footY + 2} ${cx + half - 1.5} ${footY - 34}
    L${cx + half} ${sh}
    C${cx + half - 3} ${sh - 20} ${cx + neckW / 2} ${neckBot + 6} ${cx + neckW / 2} ${neckBot - 8}
    L${cx + neckW / 2} ${capH} Z`;

  const bodyH = footY - sh;
  // Portrait label whose aspect matches the Design Studio canvas (600x860),
  // so a customer's artwork sits on the bottle without being stretched.
  const labW = bw * 0.62;
  const labH = labW * (860 / 600);
  const labY = sh + (bodyH - labH) / 2;
  const labX = cx - labW / 2;
  const waterTop = sh + 3;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="KRYOFALCON ${s.label} transparent PET bottle">
  <defs>
    <linearGradient id="${uid}glass" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#a9c9de" stop-opacity=".85"/>
      <stop offset=".06" stop-color="#e8f4fb" stop-opacity=".95"/>
      <stop offset=".2" stop-color="#ffffff" stop-opacity=".55"/>
      <stop offset=".45" stop-color="#dceef8" stop-opacity=".38"/>
      <stop offset=".72" stop-color="#b9d7e9" stop-opacity=".42"/>
      <stop offset=".92" stop-color="#ffffff" stop-opacity=".72"/>
      <stop offset="1" stop-color="#8fb2c9" stop-opacity=".9"/>
    </linearGradient>
    <linearGradient id="${uid}edge" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0a2338" stop-opacity=".38"/>
      <stop offset=".1" stop-color="#0a2338" stop-opacity="0"/>
      <stop offset=".9" stop-color="#0a2338" stop-opacity="0"/>
      <stop offset="1" stop-color="#0a2338" stop-opacity=".4"/>
    </linearGradient>
    <linearGradient id="${uid}water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e6f6fd" stop-opacity=".62"/>
      <stop offset=".55" stop-color="#c3e6f5" stop-opacity=".42"/>
      <stop offset="1" stop-color="#7fbedd" stop-opacity=".5"/>
    </linearGradient>
    <linearGradient id="${uid}cap" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#01060d"/>
      <stop offset=".16" stop-color="#13273f"/>
      <stop offset=".5" stop-color="#1e3c5e"/>
      <stop offset=".78" stop-color="#0f2237"/>
      <stop offset="1" stop-color="#030b14"/>
    </linearGradient>
    <linearGradient id="${uid}label" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0e2a47"/>
      <stop offset=".5" stop-color="#071a2e"/>
      <stop offset="1" stop-color="#03101d"/>
    </linearGradient>
    <linearGradient id="${uid}labelShade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#000" stop-opacity=".5"/>
      <stop offset=".16" stop-color="#000" stop-opacity="0"/>
      <stop offset=".52" stop-color="#fff" stop-opacity=".12"/>
      <stop offset=".86" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".5"/>
    </linearGradient>
    <linearGradient id="${uid}gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.goldLight}"/>
      <stop offset=".5" stop-color="${C.gold}"/>
      <stop offset="1" stop-color="${C.goldDeep}"/>
    </linearGradient>
    <linearGradient id="${uid}bounce" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".0"/>
      <stop offset=".55" stop-color="#fff" stop-opacity=".55"/>
      <stop offset="1" stop-color="#fff" stop-opacity=".0"/>
    </linearGradient>
    <radialGradient id="${uid}ground" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#000" stop-opacity=".5"/>
      <stop offset=".6" stop-color="#000" stop-opacity=".18"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <filter id="${uid}blur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.4"/></filter>
    <filter id="${uid}soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="${uid}drop" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#02101f" flood-opacity=".35"/>
    </filter>
    <clipPath id="${uid}clip"><path d="${bodyD}"/></clipPath>
    <clipPath id="${uid}labelClip"><rect x="${labX}" y="${labY}" width="${labW}" height="${labH}" rx="2.5"/></clipPath>
    <clipPath id="${uid}capClip"><rect x="${cx - capW / 2}" y="10" width="${capW}" height="${capH}" rx="6"/></clipPath>
  </defs>

  <!-- contact shadow and reflection -->
  <ellipse cx="${cx}" cy="${base + 9}" rx="${bw * 0.56}" ry="13" fill="url(#${uid}ground)"/>
  <ellipse cx="${cx}" cy="${base + 30}" rx="${bw * 0.34}" ry="8" fill="#8eb6cd" opacity=".12" filter="url(#${uid}soft)"/>

  <!-- neck finish -->
  <rect x="${cx - neckW / 2}" y="${capH - 4}" width="${neckW}" height="${neckH + 6}" fill="url(#${uid}glass)"/>
  <g stroke="#ffffff" stroke-opacity=".5" stroke-width="1.6">
    <line x1="${cx - neckW / 2 + 2}" y1="${capH + 10}" x2="${cx + neckW / 2 - 2}" y2="${capH + 10}"/>
    <line x1="${cx - neckW / 2 + 2}" y1="${capH + 22}" x2="${cx + neckW / 2 - 2}" y2="${capH + 22}"/>
  </g>

  <!-- body -->
  <path d="${bodyD}" fill="url(#${uid}glass)" filter="url(#${uid}drop)"/>
  <g clip-path="url(#${uid}clip)">
    <!-- water -->
    <rect x="${cx - half}" y="${waterTop}" width="${bw}" height="${base - waterTop}" fill="url(#${uid}water)"/>
    <rect x="${cx - half}" y="${waterTop}" width="${bw}" height="2" fill="#ffffff" opacity=".75"/>
    <ellipse cx="${cx}" cy="${waterTop + 1.5}" rx="${half * 0.92}" ry="2.6" fill="#ffffff" opacity=".28"/>
    <!-- refraction + ribs -->
    <rect x="${cx - half + bw * 0.16}" y="${sh - 10}" width="${bw * 0.68}" height="${bodyH + 20}" fill="#ffffff" opacity=".07" filter="url(#${uid}soft)"/>
    <g stroke="#ffffff" stroke-opacity=".13" stroke-width="1">
      ${Array.from({ length: 7 }, (_, i) => {
        const x = cx - half + bw * (0.19 + i * 0.105);
        return `<line x1="${x.toFixed(1)}" y1="${sh + 6}" x2="${x.toFixed(1)}" y2="${footY - 12}"/>`;
      }).join('\n      ')}
    </g>
    <!-- specular highlights -->
    <rect x="${cx - half + bw * 0.075}" y="${sh - 6}" width="${bw * 0.075}" height="${bodyH + 8}" fill="#ffffff" opacity=".85" filter="url(#${uid}blur)"/>
    <rect x="${cx - half + bw * 0.19}" y="${sh + 4}" width="${bw * 0.028}" height="${bodyH - 20}" fill="url(#${uid}bounce)" opacity=".8"/>
    <rect x="${cx + half - bw * 0.115}" y="${sh + 2}" width="${bw * 0.05}" height="${bodyH - 10}" fill="#ffffff" opacity=".55" filter="url(#${uid}blur)"/>
    <path d="${bodyD}" fill="url(#${uid}edge)"/>
    ${condensation(cx, cx - half, cx + half, sh + 14, footY - 14, key)}

    <!-- label -->
    ${opts.shell ? '' : `    <rect x="${labX}" y="${labY}" width="${labW}" height="${labH}" rx="2.5" fill="url(#${uid}label)"/>
    <g clip-path="url(#${uid}labelClip)">
      <g transform="translate(${cx} ${(labY + labH * 0.19).toFixed(1)}) scale(${(labW / 430).toFixed(3)})">
        ${falconGroup({ id: uid + 'lf', gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice })}
      </g>
      <text x="${cx}" y="${(labY + labH * 0.42).toFixed(1)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${(labW * 0.132).toFixed(1)}" letter-spacing="${(labW * 0.008).toFixed(1)}" fill="url(#${uid}gold)" textLength="${(labW * 0.74).toFixed(1)}" lengthAdjust="spacingAndGlyphs">KRYOFALCON</text>
      <text x="${cx}" y="${(labY + labH * 0.505).toFixed(1)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${(labW * 0.05).toFixed(1)}" letter-spacing="${(labW * 0.014).toFixed(1)}" fill="#eaf5fb" textLength="${(labW * 0.64).toFixed(1)}" lengthAdjust="spacingAndGlyphs">PACKAGED DRINKING WATER</text>
      <rect x="${(cx - labW * 0.19).toFixed(1)}" y="${(labY + labH * 0.55).toFixed(1)}" width="${(labW * 0.38).toFixed(1)}" height="0.9" fill="${C.gold}" opacity=".75"/>
      <text x="${cx}" y="${(labY + labH * 0.635).toFixed(1)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="${(labW * 0.056).toFixed(1)}" fill="${C.ice}" textLength="${(labW * 0.62).toFixed(1)}" lengthAdjust="spacingAndGlyphs">Pure by Nature. Safe for You.</text>
      <text x="${cx}" y="${(labY + labH * 0.80).toFixed(1)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${(labW * 0.105).toFixed(1)}" letter-spacing="1" fill="#f7fbff" textLength="${(labW * 0.46).toFixed(1)}" lengthAdjust="spacingAndGlyphs">${s.label.toUpperCase()}</text>
      <rect x="${labX}" y="${labY}" width="${labW}" height="${labH}" fill="url(#${uid}labelShade)"/>
    </g>
    <rect x="${labX}" y="${labY}" width="${labW}" height="${labH}" rx="2.5" fill="none" stroke="${C.gold}" stroke-opacity=".55" stroke-width="1"/>`}

    <!-- foot ring -->
    <ellipse cx="${cx}" cy="${footY + 2}" rx="${half * 0.86}" ry="9" fill="#ffffff" opacity=".18"/>
    <path d="${bodyD}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.2"/>
  </g>

  <!-- cap -->
  <rect x="${cx - capW / 2}" y="10" width="${capW}" height="${capH}" rx="6" fill="url(#${uid}cap)"/>
  <g clip-path="url(#${uid}capClip)">
    <g stroke="#ffffff" stroke-opacity=".12" stroke-width="1.5">
      ${Array.from({ length: 18 }, (_, i) => {
        const x = cx - capW / 2 + 2.5 + i * (capW / 18);
        return `<line x1="${x.toFixed(1)}" y1="11" x2="${x.toFixed(1)}" y2="${8 + capH}"/>`;
      }).join('\n      ')}
    </g>
    <rect x="${cx - capW * 0.40}" y="12" width="${capW * 0.11}" height="${capH - 8}" fill="#fff" opacity=".22" filter="url(#${uid}blur)"/>
    <ellipse cx="${cx}" cy="${10 + capH - 5}" rx="${capW * 0.44}" ry="4" fill="#000" opacity=".35"/>
  </g>
  <ellipse cx="${cx}" cy="12" rx="${capW / 2 - 3}" ry="4.5" fill="#24425f"/>
  <ellipse cx="${cx}" cy="12" rx="${capW / 2 - 9}" ry="2.6" fill="#40627f" opacity=".8"/>
  <rect x="${cx - capW / 2}" y="${8 + capH - 10}" width="${capW}" height="5" fill="url(#${uid}gold)"/>
  <rect x="${cx - capW / 2}" y="${8 + capH - 16}" width="${capW}" height="1.5" fill="#fff" opacity=".18"/>
  <rect x="${cx - capW / 2 + 1}" y="${10 + capH}" width="${capW - 2}" height="4.5" rx="2" fill="#0a1f38" opacity=".9"/>
</svg>
`;
}

/* Family group: three bottles with a shared ground shadow ------------------ */
function family() {
  const parts = [];
  const gap = 26;
  const sizes = [SIZES[250], SIZES[500], SIZES[1000]];
  const totalW = sizes.reduce((a, s) => a + s.W, 0) + gap * 2;
  const H = Math.max(...sizes.map((s) => s.H)) + 24;
  let x = 0;
  const order = [0, 1, 2];
  const heights = sizes.map((s) => s.H);
  order.forEach((i) => {
    const s = sizes[i];
    const inner = bottleSVG([250, 500, 1000][i]).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect width="[^"]*" height="[^"]*" fill="none"\/>/, '');
    const yOff = H - s.H - 12;
    parts.push(`<g transform="translate(${x} ${yOff})">${inner}</g>`);
    x += s.W + gap;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${H}" width="${totalW}" height="${H}" role="img" aria-label="KRYOFALCON 250 ml, 500 ml and 1 litre bottles">
  <ellipse cx="${totalW / 2}" cy="${H - 16}" rx="${totalW * 0.44}" ry="22" fill="#000" opacity=".16"/>
  ${parts.join('\n  ')}
</svg>
`;
}

/* Dark advertising composition -------------------------------------------- */
function darkHero() {
  const inner250 = bottleSVG(250).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const inner500 = bottleSVG(500).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const inner1000 = bottleSVG(1000).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const W = 1080;
  const H = 760;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="KRYOFALCON bottles on a dark luxury backdrop">
  <defs>
    <linearGradient id="dhbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#08192c"/><stop offset=".5" stop-color="#050f1d"/><stop offset="1" stop-color="#020910"/>
    </linearGradient>
    <radialGradient id="dhice" cx=".74" cy=".18" r=".6">
      <stop offset="0" stop-color="${C.ice}" stop-opacity=".22"/><stop offset="1" stop-color="${C.ice}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dhgold" cx=".22" cy=".9" r=".55">
      <stop offset="0" stop-color="${C.gold}" stop-opacity=".20"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="dhfloor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b2237" stop-opacity=".9"/><stop offset="1" stop-color="#030a13" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#dhbg)"/>
  <rect width="${W}" height="${H}" fill="url(#dhice)"/>
  <rect width="${W}" height="${H}" fill="url(#dhgold)"/>
  <rect x="0" y="${H - 210}" width="${W}" height="210" fill="url(#dhfloor)"/>
  <g opacity=".92">
    <g transform="translate(268 268) scale(.82)">${inner250}</g>
    <g transform="translate(452 168) scale(.9)">${inner500}</g>
    <g transform="translate(648 96) scale(1)">${inner1000}</g>
  </g>
  <ellipse cx="560" cy="${H - 78}" rx="330" ry="26" fill="#000" opacity=".45"/>
</svg>
`;
}

/* Label close-up ---------------------------------------------------------- */
function labelDetail() {
  const W = 720;
  const H = 420;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="KRYOFALCON label detail">
  <defs>
    <linearGradient id="ldbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d2743"/><stop offset="1" stop-color="#04101d"/></linearGradient>
    <linearGradient id="ldgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".5" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>
    <linearGradient id="ldglass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".4" stop-color="#fff" stop-opacity=".02"/><stop offset=".75" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#ldbg)"/>
  <rect width="${W}" height="${H}" fill="url(#ldglass)"/>
  <rect x="60" y="60" width="${W - 120}" height="${H - 120}" rx="6" fill="none" stroke="${C.gold}" stroke-opacity=".55" stroke-width="1.4"/>
  <g transform="translate(${W / 2} 150) scale(0.82)">
    ${falconGroup({ id: 'ld', gold: C.gold, goldLight: C.goldLight, goldDeep: C.goldDeep, navy: C.navy950, accent: C.ice })}
  </g>
  <text x="${W / 2}" y="272" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="44" letter-spacing="7" fill="url(#ldgold)" textLength="560" lengthAdjust="spacingAndGlyphs">KRYOFALCON</text>
  <text x="${W / 2}" y="300" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="7" fill="#e8f4fb" textLength="470" lengthAdjust="spacingAndGlyphs">PACKAGED DRINKING WATER</text>
  <text x="${W / 2}" y="344" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="17" fill="${C.ice}">Pure by Nature. Safe for You.</text>
</svg>
`;
}

/* ---------------------------------------------------------------------------
 * Write everything
 * ------------------------------------------------------------------------- */
function write(dir, name, svg) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), svg);
  return { name, bytes: Buffer.byteLength(svg) };
}

const written = [];
written.push(write(BRAND_DIR, 'logo-primary.svg', lockup('gold')));
written.push(write(BRAND_DIR, 'logo-white.svg', lockup('white')));
written.push(write(BRAND_DIR, 'logo-dark.svg', lockup('dark')));
written.push(write(BRAND_DIR, 'logo-gold-lockup.svg', lockup('gold')));
written.push(write(BRAND_DIR, 'emblem.svg', emblem('gold')));
written.push(write(BRAND_DIR, 'emblem-solid.svg', emblem('gold', true)));
written.push(write(BRAND_DIR, 'emblem-solid-white.svg', emblem('white', true)));
written.push(write(BRAND_DIR, 'emblem-white.svg', emblem('white')));
written.push(write(BRAND_DIR, 'emblem-dark.svg', emblem('dark')));
written.push(write(BRAND_DIR, 'social-card.svg', socialCard()));
written.push(write(ROOT + '/public/img', 'favicon.svg', favicon()));

written.push(write(PRODUCT_DIR, 'bottle-250ml.svg', bottleSVG(250)));
written.push(write(PRODUCT_DIR, 'bottle-500ml.svg', bottleSVG(500)));
written.push(write(PRODUCT_DIR, 'bottle-1litre.svg', bottleSVG(1000)));
written.push(write(PRODUCT_DIR, 'bottle-family.svg', family()));
written.push(write(PRODUCT_DIR, 'bottle-hero-dark.svg', darkHero()));
written.push(write(PRODUCT_DIR, 'label-detail.svg', labelDetail()));

// Bottle shells (no artwork) + label geometry so the Design Studio can render
// the same physical bottle with the customer's own label on it.
function bottleGeometry(key) {
  const s = SIZES[key];
  const cx = s.W / 2;
  const neckBot = s.capH + s.neckH;
  const sh = neckBot + 44;
  const footY = s.base - 20;
  const bodyH = footY - sh;
  const labW = s.bw * 0.62;
  const labH = labW * (860 / 600);
  const labY = sh + (bodyH - labH) / 2;
  return {
    width: s.W, height: s.H, cx, shoulderY: sh, footY, base: s.base,
    labelX: +(cx - labW / 2).toFixed(2), labelY: +labY.toFixed(2),
    labelWidth: +labW.toFixed(2), labelHeight: +labH.toFixed(2),
    labelRadius: 2.5,
    capX: +(cx - s.capW / 2).toFixed(2), capY: 10, capWidth: s.capW, capHeight: s.capH,
    bodyX: +(cx - s.bw / 2).toFixed(2), bodyWidth: s.bw, bodyTop: s.bodyTop,
  };
}
const GEOM = { '250': bottleGeometry(250), '500': bottleGeometry(500), '1000': bottleGeometry(1000) };
written.push(write(PRODUCT_DIR, 'bottle-geometry.json', JSON.stringify(GEOM, null, 2) + '\n'));
written.push(write(PRODUCT_DIR, 'bottle-250ml-shell.svg', bottleSVG(250, { shell: true })));
written.push(write(PRODUCT_DIR, 'bottle-500ml-shell.svg', bottleSVG(500, { shell: true })));
written.push(write(PRODUCT_DIR, 'bottle-1litre-shell.svg', bottleSVG(1000, { shell: true })));

// Keep the legacy paths working for any template or CMS content that still
// points at the old identifiers.
written.push(write(ROOT + '/public/img', 'logo.svg', lockup('gold')));
written.push(write(ROOT + '/public/img/bottles', 'bottle-250.svg', bottleSVG(250)));
written.push(write(ROOT + '/public/img/bottles', 'bottle-500.svg', bottleSVG(500)));
written.push(write(ROOT + '/public/img/bottles', 'bottle-1000.svg', bottleSVG(1000)));

for (const w of written) {
  process.stdout.write(`  ✓ ${w.name.padEnd(24)} ${(w.bytes / 1024).toFixed(1)} KB\n`);
}
process.stdout.write(`Wrote ${written.length} SVG assets.\n`);
