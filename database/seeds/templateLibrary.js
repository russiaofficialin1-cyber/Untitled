'use strict';
/**
 * KRYOFALCON template library generator.
 *
 * Produces ~168 ORIGINAL editable label design specifications across the
 * 24 required categories. Variation is structural — layout style, motif
 * family, ornament density, typography pairing and palette — not merely
 * recoloured copies. Specs use the studio design-engine JSON format
 * (public/js/studio/engine.js renders them in the browser).
 *
 * Every template is editable: customers replace name/logo/text/event details.
 */

const CATEGORIES = [
  { slug: 'premium-luxury', name: 'Premium Luxury', palette: 'gold-noir', audience: 'Luxury retail & premium gifting' },
  { slug: 'corporate', name: 'Corporate', palette: 'navy-steel', audience: 'Corporate offices & conferences' },
  { slug: 'hotel', name: 'Hotel', palette: 'royal-ivory', audience: 'Hotels & hospitality' },
  { slug: 'restaurant', name: 'Restaurant', palette: 'charcoal-amber', audience: 'Restaurants & cafés' },
  { slug: 'hospital', name: 'Hospital', palette: 'clinical-teal', audience: 'Hospitals & clinics' },
  { slug: 'school', name: 'School', palette: 'scholar-blue', audience: 'Schools' },
  { slug: 'college', name: 'College', palette: 'campus-maroon', audience: 'Colleges & universities' },
  { slug: 'automobile-showroom', name: 'Automobile Showroom', palette: 'showroom-graphite', audience: 'Car dealerships & service centres' },
  { slug: 'wedding', name: 'Wedding', palette: 'wedding-rose-gold', audience: 'Weddings & receptions' },
  { slug: 'birthday', name: 'Birthday', palette: 'birthday-confetti', audience: 'Birthday celebrations' },
  { slug: 'anniversary', name: 'Anniversary', palette: 'anniversary-pearl', audience: 'Anniversary celebrations' },
  { slug: 'conference', name: 'Conference', palette: 'conference-slate', audience: 'Conferences & summits' },
  { slug: 'exhibition', name: 'Exhibition', palette: 'exhibition-volt', audience: 'Exhibitions & trade fairs' },
  { slug: 'religious-event', name: 'Religious Event', palette: 'religious-saffron', audience: 'Religious functions' },
  { slug: 'memorial', name: 'Memorial', palette: 'memorial-quiet', audience: 'Memorial services' },
  { slug: 'tribute', name: 'Tribute / Shraddhanjali', palette: 'tribute-serene', audience: 'Shraddhanjali & remembrance' },
  { slug: 'resort', name: 'Resort', palette: 'resort-lagoon', audience: 'Resorts & pools' },
  { slug: 'gym', name: 'Gym', palette: 'gym-volt', audience: 'Gyms & fitness studios' },
  { slug: 'club', name: 'Club', palette: 'club-heritage', audience: ' clubs & associations' },
  { slug: 'personalised-gift', name: 'Personalised Gift', palette: 'gift-blush', audience: 'Personalised gifting' },
  { slug: 'minimal', name: 'Minimal', palette: 'minimal-mono', audience: 'Minimal brand identity' },
  { slug: 'modern', name: 'Modern', palette: 'modern-fresh', audience: 'Modern startups & brands' },
  { slug: 'classic', name: 'Classic', palette: 'classic-heritage', audience: 'Classic heritage look' },
  { slug: 'special-events', name: 'Special Events', palette: 'special-gala', audience: 'Special events & gala evenings' },
];

// Structural layout styles — each renders differently in the engine.
const LAYOUTS = [
  'classic_center', 'vertical_band', 'minimal_line', 'corner_emblem',
  'split_panel', 'frame_ornate', 'badge_bottom',
];

const PALETTES = {
  'gold-noir':         { bg: ['#0b0b0f', '#16161d'], accent: '#d4af37', text: '#f6f1e3', sub: '#cfa144', motif: '#d4af37' },
  'navy-steel':        { bg: ['#0a1b33', '#12314f'], accent: '#8fb8de', text: '#ffffff', sub: '#bcd3ea', motif: '#7fa8cd' },
  'royal-ivory':       { bg: ['#f7f2e7', '#efe6d3'], accent: '#8a6d2f', text: '#241d10', sub: '#6d5522', motif: '#a9853c' },
  'charcoal-amber':    { bg: ['#191919', '#26221c'], accent: '#e0a53e', text: '#f8f3ea', sub: '#d8b36b', motif: '#c98f2f' },
  'clinical-teal':     { bg: ['#f2fafb', '#dcefef'], accent: '#0e7c86', text: '#08343a', sub: '#33777e', motif: '#12909b' },
  'scholar-blue':      { bg: ['#0f2c5c', '#1b4a8f'], accent: '#f2c14e', text: '#ffffff', sub: '#cfe0f7', motif: '#e8b93f' },
  'campus-maroon':     { bg: ['#4a0f1e', '#6d1a2e'], accent: '#e8d5a3', text: '#fff8ec', sub: '#e3c98f', motif: '#d8bc78' },
  'showroom-graphite': { bg: ['#15181c', '#22282f'], accent: '#c8ccd2', text: '#f4f6f8', sub: '#a7b0ba', motif: '#dfe3e8' },
  'wedding-rose-gold': { bg: ['#fdf6f1', '#f7e6dd'], accent: '#b76e79', text: '#43222a', sub: '#8c4a56', motif: '#c98a92' },
  'birthday-confetti': { bg: ['#fff7fb', '#fdeaf5'], accent: '#e84393', text: '#3d1a2b', sub: '#a13d74', motif: '#f06fa8' },
  'anniversary-pearl': { bg: ['#f8f7f4', '#ecebe5'], accent: '#7d8a99', text: '#232a33', sub: '#5c6875', motif: '#9aa7b5' },
  'conference-slate':  { bg: ['#1d2733', '#2c3a4d'], accent: '#4aa3df', text: '#eef4fa', sub: '#9fc4e4', motif: '#54aee8' },
  'exhibition-volt':   { bg: ['#101418', '#182028'], accent: '#25d0b5', text: '#eafffb', sub: '#8fe8d9', motif: '#2fddbf' },
  'religious-saffron': { bg: ['#fff6e6', '#fbe8c4'], accent: '#c0631a', text: '#3d2408', sub: '#8a4a12', motif: '#d97b26' },
  'memorial-quiet':    { bg: ['#f4f2ee', '#e7e3db'], accent: '#6f7d6a', text: '#2b2f28', sub: '#59624f', motif: '#7d8a76' },
  'tribute-serene':    { bg: ['#eef2f6', '#dfe7ef'], accent: '#5f7d9c', text: '#24303d', sub: '#4c6symbolic'.replace('symbolic', '582'), motif: '#6e8caa' },
  'resort-lagoon':     { bg: ['#e9fafa', '#cdeff1'], accent: '#0f9aa8', text: '#06383e', sub: '#2b7a83', motif: '#16aab8' },
  'gym-volt':          { bg: ['#0c0e12', '#141922'], accent: '#c6f24e', text: '#f2ffe0', sub: '#a8ce4d', motif: '#b9e83f' },
  'club-heritage':     { bg: ['#12291f', '#1c3d2e'], accent: '#d9c27a', text: '#f4efdd', sub: '#cbb470', motif: '#c9b26a' },
  'gift-blush':        { bg: ['#fff2f4', '#ffe3e8'], accent: '#d46a82', text: '#48222c', sub: '#a85266', motif: '#e07f95' },
  'minimal-mono':      { bg: ['#ffffff', '#f4f4f2'], accent: '#111111', text: '#111111', sub: '#555555', motif: '#1a1a1a' },
  'modern-fresh':      { bg: ['#0f2027', '#2c5364'], accent: '#41e0d0', text: '#eefcff', sub: '#9adfe0', motif: '#3fd0c4' },
  'classic-heritage':  { bg: ['#f3ecdc', '#e6d9bd'], accent: '#7a5c1e', text: '#2e2210', sub: '#5f4716', motif: '#8a6a25' },
  'special-gala':      { bg: ['#120b1e', '#241539'], accent: '#b78bff', text: '#f4edff', sub: '#c3a7f0', motif: '#a87dff' },
};

// Motif families the engine can draw vector-only (no image files needed).
const MOTIFS = {
  'gold-noir': ['mountains', 'laurel', 'diamond'],
  'navy-steel': ['mountains', 'wave', 'lines'],
  'royal-ivory': ['laurel', 'rosette', 'frame'],
  'charcoal-amber': ['wave', 'lines', 'rosette'],
  'clinical-teal': ['droplet', 'lines', 'shield'],
  'scholar-blue': ['book', 'lines', 'banner'],
  'campus-maroon': ['laurel', 'banner', 'frame'],
  'showroom-graphite': ['speed', 'lines', 'shield'],
  'wedding-rose-gold': ['rings', 'laurel', 'petals'],
  'birthday-confetti': ['confetti', 'balloon', 'stars'],
  'anniversary-pearl': ['rings', 'petals', 'frame'],
  'conference-slate': ['lines', 'grid', 'banner'],
  'exhibition-volt': ['grid', 'speed', 'stars'],
  'religious-saffron': ['lotus', 'arch', 'petals'],
  'memorial-quiet': ['candle', 'petals', 'arch'],
  'tribute-serene': ['candle', 'laurel', 'arch'],
  'resort-lagoon': ['wave', 'palm', 'sun'],
  'gym-volt': ['dumbbell', 'speed', 'grid'],
  'club-heritage': ['shield', 'laurel', 'banner'],
  'gift-blush': ['petals', 'ribbon', 'rosette'],
  'minimal-mono': ['lines', 'frame', 'droplet'],
  'modern-fresh': ['grid', 'wave', 'droplet'],
  'classic-heritage': ['frame', 'laurel', 'rosette'],
  'special-gala': ['stars', 'ribbon', 'rosette'],
};

const FONTS = {
  serif: ['Georgia', 'Palatino Linotype', 'Times New Roman'],
  display: ['Georgia', 'Trebuchet MS', 'Verdana'],
  script: ['Palatino Linotype', 'Georgia'],
  sans: ['Arial', 'Trebuchet MS', 'Verdana'],
};

function pick(arr, i) { return arr[i % arr.length]; }

/**
 * Build one design spec. `variant` controls the structural layout.
 * Placeholder tokens ({{business_name}} etc.) are filled by the studio engine.
 */
function buildSpec(category, layoutIndex, sizeKey) {
  const layout = LAYOUTS[layoutIndex % LAYOUTS.length];
  const pal = PALETTES[category.palette];
  const motif = pick(MOTIFS[category.palette] || ['lines'], layoutIndex);
  const isLight = pal.text.startsWith('#2') || pal.text.startsWith('#3') || pal.text.startsWith('#4');
  const brandFont = pick(FONTS.serif, layoutIndex);
  const tagFont = layoutIndex % 3 === 0 ? pick(FONTS.script, layoutIndex) : pick(FONTS.sans, layoutIndex);
  const dense = ['frame_ornate', 'badge_bottom'].includes(layout);

  const W = 600;
  const H = sizeKey === '250ml' ? 780 : sizeKey === '500ml' ? 860 : 940;

  const texts = [];
  const motifs = [];

  // Motif anchor
  motifs.push({ type: motif, x: 0.5, y: layout === 'corner_emblem' ? 0.12 : 0.16, scale: dense ? 1.15 : 0.95, color: pal.motif, opacity: 0.95 });

  const centerX = layout === 'split_panel' ? 0.32 : 0.5;

  // Brand line
  texts.push({
    id: 'brand', role: 'brand', text: '{{business_name}}',
    x: centerX, y: layout === 'vertical_band' ? 0.30 : 0.34,
    size: layout === 'minimal_line' ? 46 : 54, font: brandFont, weight: 'bold',
    color: isLight ? pal.accent : pal.accent, align: 'center', letterSpacing: 3, lineHeight: 1.05, maxWidth: 0.86,
  });

  // Sub-title (category-tailored)
  texts.push({
    id: 'sub', role: 'sub', text: subFor(category.slug),
    x: centerX, y: 0.425, size: 22, font: pick(FONTS.sans, layoutIndex), weight: '600',
    color: pal.sub, align: 'center', letterSpacing: 4, maxWidth: 0.8,
  });

  // Tagline / message slot
  texts.push({
    id: 'tagline', role: 'tagline', text: taglineFor(category.slug),
    x: centerX, y: 0.50, size: 26, font: tagFont, weight: 'normal', italic: tagFont === pick(FONTS.script, layoutIndex),
    color: pal.text, align: 'center', maxWidth: 0.82, lineHeight: 1.25,
  });

  // Personalisation slots the customer edits
  texts.push({
    id: 'name', role: 'name', text: '{{name}}',
    x: centerX, y: 0.60, size: 30, font: brandFont, weight: 'bold', color: pal.text, align: 'center', maxWidth: 0.8,
  });
  texts.push({
    id: 'event', role: 'event', text: '{{event_details}}',
    x: centerX, y: 0.665, size: 22, font: pick(FONTS.sans, layoutIndex), color: pal.sub, align: 'center', maxWidth: 0.8, lineHeight: 1.25,
  });
  texts.push({
    id: 'date', role: 'date', text: '{{event_date}}',
    x: centerX, y: 0.725, size: 20, font: pick(FONTS.sans, layoutIndex), color: pal.text, align: 'center', maxWidth: 0.7,
  });
  texts.push({
    id: 'contact', role: 'contact', text: '{{contact_details}}',
    x: centerX, y: 0.845, size: 16, font: pick(FONTS.sans, layoutIndex), color: pal.sub, align: 'center', maxWidth: 0.8, lineHeight: 1.25,
  });

  if (layout === 'vertical_band') {
    texts.push({
      id: 'brand_vertical', role: 'brand', text: '{{business_name}}',
      x: 0.86, y: 0.5, size: 40, font: brandFont, weight: 'bold', color: pal.accent,
      align: 'center', rotate: -90, maxWidth: 0.7,
    });
  }

  if (['frame_ornate', 'badge_bottom', 'corner_emblem'].includes(layout)) {
    motifs.push({ type: 'rosette', x: 0.5, y: 0.945, scale: 0.5, color: pal.accent, opacity: 0.9 });
  }
  if (layout === 'corner_emblem') {
    motifs.push({ type: 'corner', x: 0.08, y: 0.06, scale: 0.7, color: pal.accent, opacity: 0.8 });
    motifs.push({ type: 'corner', x: 0.92, y: 0.06, scale: 0.7, color: pal.accent, opacity: 0.8, flip: true });
  }

  const spec = {
    version: 1,
    canvas: { width: W, height: H },
    background: {
      type: layout === 'split_panel' ? 'split' : 'gradient',
      colors: pal.bg,
      direction: layout === 'split_panel' ? 'left' : 'vertical',
      accent: pal.accent,
    },
    border: {
      style: layout === 'frame_ornate' ? 'ornate' : layout === 'minimal_line' ? 'thin' : dense ? 'double' : 'single',
      color: pal.accent,
      width: layout === 'minimal_line' ? 2 : 4,
      inset: layout === 'frame_ornate' ? 26 : 18,
    },
    motifs,
    decorativeLines: layout === 'minimal_line' || layout === 'modern' ? [] : [
      { x1: 0.22, y1: 0.455, x2: 0.78, y2: 0.455, color: pal.accent, width: 1.5 },
      { x1: 0.3, y1: 0.565, x2: 0.7, y2: 0.565, color: pal.accent, width: 1 },
    ],
    texts,
    images: [
      { id: 'logo', role: 'logo', src: null, x: 0.5, y: 0.14, w: 0.3, h: 0.16, fit: 'contain', radius: 0 },
      { id: 'photo', role: 'photo', src: null, x: 0.5, y: 0.6, w: 0.34, h: 0.2, fit: 'cover', radius: 8 },
    ],
    qr: { enabled: false, x: 0.78, y: 0.9, size: 0.1, data: '', color: pal.text, bg: pal.bg[0] },
    barcode: { enabled: false, x: 0.5, y: 0.955, w: 0.42, h: 0.05, value: '', color: pal.text },
    palette: pal,
  };

  if (category.slug === 'memorial' || category.slug === 'tribute') {
    // Respectful defaults: remembrance slot instead of celebration text.
    spec.texts.find((t) => t.id === 'event').text = '{{event_details}}';
    spec.texts.find((t) => t.id === 'tagline').text = taglineFor(category.slug);
  }
  return spec;
}

function subFor(slug) {
  const map = {
    'premium-luxury': 'PREMIUM PACKAGED DRINKING WATER',
    corporate: 'CORPORATE EDITION • PACKAGED DRINKING WATER',
    hotel: 'HOSPITALITY EDITION • PACKAGED DRINKING WATER',
    restaurant: 'DINING EDITION • PACKAGED DRINKING WATER',
    hospital: 'HEALTHCARE EDITION • PACKAGED DRINKING WATER',
    school: 'INSTITUTIONAL EDITION • PACKAGED DRINKING WATER',
    college: 'CAMPUS EDITION • PACKAGED DRINKING WATER',
    'automobile-showroom': 'SHOWROOM EDITION • PACKAGED DRINKING WATER',
    wedding: 'WEDDING EDITION • PACKAGED DRINKING WATER',
    birthday: 'CELEBRATION EDITION • PACKAGED DRINKING WATER',
    anniversary: 'ANNIVERSARY EDITION • PACKAGED DRINKING WATER',
    conference: 'CONFERENCE EDITION • PACKAGED DRINKING WATER',
    exhibition: 'EXHIBITION EDITION • PACKAGED DRINKING WATER',
    'religious-event': 'EVENT EDITION • PACKAGED DRINKING WATER',
    memorial: 'IN MEMORIAM • PACKAGED DRINKING WATER',
    tribute: 'SHRADDHANJALI • PACKAGED DRINKING WATER',
    resort: 'RESORT EDITION • PACKAGED DRINKING WATER',
    gym: 'FITNESS EDITION • PACKAGED DRINKING WATER',
    club: 'CLUB EDITION • PACKAGED DRINKING WATER',
    'personalised-gift': 'PERSONALISED GIFT • PACKAGED DRINKING WATER',
    minimal: 'PACKAGED DRINKING WATER',
    modern: 'PACKAGED DRINKING WATER',
    classic: 'PACKAGED DRINKING WATER',
    'special-events': 'SPECIAL EVENT • PACKAGED DRINKING WATER',
  };
  return map[slug] || 'PACKAGED DRINKING WATER';
}

function taglineFor(slug) {
  const map = {
    'premium-luxury': 'Purity, refined for those who expect the finest.',
    corporate: 'Refresh your meetings. Elevate your brand.',
    hotel: 'A welcome as pure as your hospitality.',
    restaurant: 'The perfect companion to every meal.',
    hospital: 'Trusted purity for care and recovery.',
    school: 'Clean hydration for bright young minds.',
    college: 'Fuel for campus life and big ideas.',
    'automobile-showroom': 'Test drives deserve better hydration.',
    wedding: 'Two hearts, one pure beginning.',
    birthday: 'Another year, another reason to celebrate.',
    anniversary: 'Love that only grows purer with time.',
    conference: 'Clear thinking starts with clear water.',
    exhibition: 'Stand out. Refresh your visitors.',
    'religious-event': 'A pure offering for a blessed occasion.',
    memorial: 'Forever in our hearts, forever remembered.',
    tribute: 'In loving memory — a tribute of respect.',
    resort: 'Where relaxation meets refreshment.',
    gym: 'Hydrate. Perform. Recover.',
    club: 'A tradition of trust, poured fresh.',
    'personalised-gift': 'A gift as personal as it is pure.',
    minimal: 'Pure by nature. Safe for you.',
    modern: 'Refreshingly modern. Naturally pure.',
    classic: 'The timeless taste of purity.',
    'special-events': 'Make every moment shine.',
  };
  return map[slug] || 'Pure by nature. Safe for you.';
}

/** Generate the full library: 24 categories × 7 layouts = 168 templates. */
function generateLibrary() {
  const templates = [];
  for (const category of CATEGORIES) {
    for (let i = 0; i < LAYOUTS.length; i++) {
      const layout = LAYOUTS[i % LAYOUTS.length];
      const name = `${category.name} — ${titleFor(layout)}`;
      templates.push({
        categorySlug: category.slug,
        categoryName: category.name,
        name,
        slug: `${category.slug}-${layout.replace(/_/g, '-')}`,
        description: `${titleFor(layout)} layout for ${category.audience}. Replace the name, logo, photo, text and event details with your own.`,
        layout,
        isFeatured: i === 0,
        spec: buildSpec(category, i, '500ml'),
      });
    }
  }
  return { categories: CATEGORIES, templates };
}

function titleFor(layout) {
  const map = {
    classic_center: 'Classic Centred',
    vertical_band: 'Vertical Signature',
    minimal_line: 'Minimal Line',
    corner_emblem: 'Corner Emblem',
    split_panel: 'Split Panel',
    frame_ornate: 'Ornate Frame',
    badge_bottom: 'Badge Crest',
  };
  return map[layout] || layout;
}

/** Tiny inline SVG thumbnail so the template library loads without image files. */
function thumbnailFor(spec) {
  const pal = spec.palette;
  const w = spec.canvas.width;
  const h = spec.canvas.height;
  const t = spec.texts.find((x) => x.id === 'brand');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.bg[0]}"/><stop offset="1" stop-color="${pal.bg[1]}"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect x="${spec.border.inset}" y="${spec.border.inset}" width="${w - spec.border.inset * 2}" height="${h - spec.border.inset * 2}" fill="none" stroke="${pal.accent}" stroke-width="${spec.border.width}"/>
  <circle cx="${w / 2}" cy="${h * 0.18}" r="${w * 0.09}" fill="none" stroke="${pal.motif}" stroke-width="3"/>
  <text x="${w / 2}" y="${h * 0.36}" text-anchor="middle" font-family="Georgia, serif" font-size="${t ? t.size : 40}" font-weight="bold" fill="${pal.accent}">KRYOFALCON</text>
  <text x="${w / 2}" y="${h * 0.43}" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" letter-spacing="3" fill="${pal.sub}">PACKAGED DRINKING WATER</text>
  <line x1="${w * 0.22}" y1="${h * 0.47}" x2="${w * 0.78}" y2="${h * 0.47}" stroke="${pal.accent}" stroke-width="1.5"/>
  <text x="${w / 2}" y="${h * 0.55}" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="21" fill="${pal.text}">Pure by Nature...</text>
  <text x="${w / 2}" y="${h * 0.60}" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="21" fill="${pal.text}">Safe for You</text>
  <rect x="${w * 0.35}" y="${h * 0.88}" width="${w * 0.3}" height="${h * 0.055}" rx="${h * 0.027}" fill="${pal.accent}"/>
  <text x="${w / 2}" y="${h * 0.918}" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="${pal.bg[0]}">KRYOFALCON</text>
</svg>`;
}

module.exports = { generateLibrary, CATEGORIES, LAYOUTS, buildSpec, thumbnailFor };
