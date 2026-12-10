'use strict';
/**
 * KRYOFALCON Theme Studio engine.
 *
 * A theme is a validated set of design tokens. It is persisted in
 * system_settings (`site_theme` published, `site_theme_draft` work in progress)
 * and rendered as CSS custom properties after the main stylesheet, so the whole
 * public site — header, hero, cards, buttons, footer, forms — follows it.
 *
 * Safety rules enforced here (never in the browser):
 *  - every colour must be a 6-digit hex value;
 *  - radius / shadow are clamped to small numeric ranges;
 *  - fonts are chosen from a fixed allow-list, so no arbitrary CSS or JS can be
 *    injected through the admin panel;
 *  - publish refuses a palette whose text/background pairs fail WCAG contrast.
 */

const DEFAULTS = {
  preset: 'premium-classic',
  primary: '#0A1F38',
  secondary: '#061426',
  accent: '#D6AD55',
  accentSoft: '#F2DCA0',
  accentDeep: '#9C7430',
  background: '#F7FBFF',
  surface: '#FFFFFF',
  text: '#16222E',
  mutedText: '#5A6B7C',
  heading: '#0A1F38',
  buttonBg: '#D6AD55',
  buttonText: '#061426',
  buttonHoverBg: '#F2DCA0',
  border: '#E2E9F1',
  headerBg: '#061426',
  navText: '#DFE8F2',
  footerBg: '#061426',
  footerText: '#BFCBD7',
  sectionAlt: '#FFFFFF',
  radius: 4,
  shadow: 3,
  headingFont: 'Cormorant Garamond',
  bodyFont: 'System UI',
};

const PRESETS = {
  'premium-classic': {
    label: 'Premium Classic',
    note: 'The approved KRYOFALCON identity: midnight navy, metallic gold, ice-blue accents.',
    tokens: { ...DEFAULTS },
  },
  'fresh-minimal': {
    label: 'Fresh Minimal',
    note: 'Light, airy and calm — white surfaces with a deep teal accent and generous spacing.',
    tokens: {
      primary: '#0F3B40', secondary: '#07272B', accent: '#2E8F86', accentSoft: '#BFE6E1', accentDeep: '#1D6A63',
      background: '#FBFDFD', surface: '#FFFFFF', text: '#1B2B2E', mutedText: '#5C6E72', heading: '#0F3B40',
      buttonBg: '#2E8F86', buttonText: '#FFFFFF', buttonHoverBg: '#1D6A63', border: '#E3EDEC',
      headerBg: '#FFFFFF', navText: '#0F3B40', footerBg: '#0F3B40', footerText: '#D6E8E6',
      sectionAlt: '#F4FAF9', radius: 10, shadow: 2, headingFont: 'Cormorant Garamond', bodyFont: 'System UI',
    },
  },
  'luxury-editorial': {
    label: 'Luxury Editorial',
    note: 'Warm ivory paper, oxblood accent, deep ink headings — a magazine-style premium feel.',
    tokens: {
      primary: '#2A1A17', secondary: '#171010', accent: '#8C3A2E', accentSoft: '#E8C9BC', accentDeep: '#6A2A21',
      background: '#FBF7F1', surface: '#FFFFFF', text: '#2B2320', mutedText: '#6E615B', heading: '#2A1A17',
      buttonBg: '#8C3A2E', buttonText: '#FFF8F3', buttonHoverBg: '#6A2A21', border: '#E7DCD1',
      headerBg: '#2A1A17', navText: '#F2E6DD', footerBg: '#1D1210', footerText: '#D9CCC4',
      sectionAlt: '#F5EEE6', radius: 2, shadow: 4, headingFont: 'Cormorant Garamond', bodyFont: 'System UI',
    },
  },
  'modern-aqua': {
    label: 'Modern Aqua',
    note: 'Bright aquatic blues inspired by water clarity, with crisp white cards.',
    tokens: {
      primary: '#0B3E63', secondary: '#062A45', accent: '#1D9BC4', accentSoft: '#B9E8F5', accentDeep: '#137391',
      background: '#F6FCFF', surface: '#FFFFFF', text: '#152C3A', mutedText: '#527080', heading: '#0B3E63',
      buttonBg: '#1D9BC4', buttonText: '#04202F', buttonHoverBg: '#137391', border: '#DCEBF3',
      headerBg: '#0B3E63', navText: '#E4F5FC', footerBg: '#062A45', footerText: '#C6DFEB',
      sectionAlt: '#EFF8FD', radius: 8, shadow: 3, headingFont: 'Cormorant Garamond', bodyFont: 'System UI',
    },
  },
  'corporate-premium': {
    label: 'Corporate Premium',
    note: 'Conservative charcoal and steel-blue — for proposals, tenders and institutional buyers.',
    tokens: {
      primary: '#1C2733', secondary: '#11181F', accent: '#3C6E9F', accentSoft: '#C9DCEC', accentDeep: '#2A5178',
      background: '#F7F9FB', surface: '#FFFFFF', text: '#1F2A33', mutedText: '#5B6875', heading: '#1C2733',
      buttonBg: '#3C6E9F', buttonText: '#FFFFFF', buttonHoverBg: '#2A5178', border: '#E1E8EE',
      headerBg: '#1C2733', navText: '#E6EDF3', footerBg: '#11181F', footerText: '#C4D0DA',
      sectionAlt: '#F1F5F8', radius: 3, shadow: 2, headingFont: 'System UI', bodyFont: 'System UI',
    },
  },
  'clean-white': {
    label: 'Clean White',
    note: 'Maximum clarity: white surfaces, dark text, a single restrained accent.',
    tokens: {
      primary: '#111827', secondary: '#0B1220', accent: '#2563A8', accentSoft: '#D6E6F5', accentDeep: '#1B4C82',
      background: '#FFFFFF', surface: '#FFFFFF', text: '#111827', mutedText: '#5D6673', heading: '#0B1220',
      buttonBg: '#111827', buttonText: '#FFFFFF', buttonHoverBg: '#2563A8', border: '#E5E9EF',
      headerBg: '#FFFFFF', navText: '#111827', footerBg: '#F4F6F9', footerText: '#48525F',
      sectionAlt: '#FAFBFC', radius: 6, shadow: 1, headingFont: 'System UI', bodyFont: 'System UI',
    },
  },
  'contemporary-dark': {
    label: 'Contemporary Dark',
    note: 'Dark surfaces throughout with an ice-blue accent. Headings remain high contrast.',
    tokens: {
      primary: '#0B1220', secondary: '#05080F', accent: '#6FC7E8', accentSoft: '#BFE9F7', accentDeep: '#3E9CBE',
      background: '#0B1220', surface: '#131C2B', text: '#E8EFF6', mutedText: '#A9B8C7', heading: '#FFFFFF',
      buttonBg: '#6FC7E8', buttonText: '#061018', buttonHoverBg: '#BFE9F7', border: '#28374A',
      headerBg: '#05080F', navText: '#DCE7F1', footerBg: '#05080F', footerText: '#A9B8C7',
      sectionAlt: '#111A28', radius: 6, shadow: 5, headingFont: 'Cormorant Garamond', bodyFont: 'System UI',
    },
  },
};

const FONTS = {
  'Cormorant Garamond': { display: "'Cormorant Garamond', Georgia, 'Liberation Serif', serif", body: null },
  'System UI': { display: null, body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
};

const COLOR_KEYS = [
  'primary', 'secondary', 'accent', 'accentSoft', 'accentDeep', 'background', 'surface',
  'text', 'mutedText', 'heading', 'buttonBg', 'buttonText', 'buttonHoverBg', 'border',
  'headerBg', 'navText', 'footerBg', 'footerText', 'sectionAlt',
];

const HEX = /^#([0-9a-f]{6})$/i;

function isHex(v) { return typeof v === 'string' && HEX.test(v.trim()); }

/** Validate and normalise an arbitrary admin submission into theme tokens. */
function normalize(input = {}) {
  const out = { ...DEFAULTS };
  for (const key of COLOR_KEYS) {
    if (isHex(input[key])) out[key] = input[key].trim().toUpperCase();
  }
  const radius = Number(input.radius);
  out.radius = Number.isFinite(radius) ? Math.min(24, Math.max(0, Math.round(radius))) : DEFAULTS.radius;
  const shadow = Number(input.shadow);
  out.shadow = Number.isFinite(shadow) ? Math.min(10, Math.max(0, Math.round(shadow))) : DEFAULTS.shadow;
  out.headingFont = FONTS[input.headingFont] ? input.headingFont : DEFAULTS.headingFont;
  out.bodyFont = FONTS[input.bodyFont] ? input.bodyFont : DEFAULTS.bodyFont;
  out.preset = typeof input.preset === 'string' && (PRESETS[input.preset] || input.preset === 'custom')
    ? input.preset
    : 'custom';
  return out;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours (1–21). */
function contrast(a, b) {
  if (!isHex(a) || !isHex(b)) return 21;
  const l1 = luminance(a); const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Pairs that must stay readable. Returns a list of failures. */
function contrastFailures(theme) {
  const checks = [
    ['Body text on background', theme.text, theme.background, 4.5],
    ['Body text on cards', theme.text, theme.surface, 4.5],
    ['Heading colour on background', theme.heading, theme.background, 3],
    ['Button label', theme.buttonText, theme.buttonBg, 3],
    ['Button hover label', theme.buttonText, theme.buttonHoverBg, 3],
    ['Navigation links', theme.navText, theme.headerBg, 3],
    ['Footer text', theme.footerText, theme.footerBg, 3],
  ];
  return checks
    .map(([label, fg, bg, min]) => ({ label, fg, bg, min, ratio: contrast(fg, bg) }))
    .filter((c) => c.ratio < c.min)
    .map((c) => `${c.label}: ${c.fg} on ${c.bg} is ${c.ratio.toFixed(2)}:1 (needs ${c.min}:1)`);
}

function shadowValue(level) {
  const map = [
    'none',
    '0 2px 6px rgba(6, 20, 38, 0.06)',
    '0 6px 18px rgba(6, 20, 38, 0.08)',
    '0 10px 26px rgba(6, 20, 38, 0.10)',
    '0 14px 32px rgba(6, 20, 38, 0.13)',
    '0 18px 40px rgba(6, 20, 38, 0.16)',
    '0 22px 46px rgba(6, 20, 38, 0.20)',
    '0 26px 54px rgba(6, 20, 38, 0.24)',
    '0 30px 62px rgba(6, 20, 38, 0.28)',
    '0 34px 70px rgba(6, 20, 38, 0.32)',
    '0 38px 80px rgba(6, 20, 38, 0.36)',
  ];
  return map[level] || map[3];
}

/** CSS custom properties. Rendered inside a <style> after kfy.css. */
function toCss(theme) {
  const t = normalize(theme);
  const display = FONTS[t.headingFont].display || FONTS[t.bodyFont].body;
  const body = FONTS[t.bodyFont].body || FONTS['System UI'].body;
  return `:root{`
    + `--navy-950:${t.secondary};--navy-900:${t.primary};--navy-800:${t.primary};`
    + `--gold:${t.accent};--gold-light:${t.accentSoft};--gold-deep:${t.accentDeep};`
    + `--ice:${t.accentSoft};--ice-deep:${t.accent};`
    + `--crystal:${t.background};--silver:${t.footerText};--muted-ink:${t.mutedText};`
    + `--text:${t.text};--text-muted:${t.mutedText};--line:${t.border};--line-strong:${t.border};`
    + `--radius:${t.radius}px;--radius-sm:${Math.max(0, t.radius - 1)}px;--radius-lg:${t.radius + 4}px;`
    + `--shadow:${shadowValue(t.shadow)};--shadow-sm:${shadowValue(Math.max(0, t.shadow - 2))};`
    + `--grad-gold:linear-gradient(120deg, ${t.accentSoft} 0%, ${t.accent} 48%, ${t.accentDeep} 100%);`
    + `--grad-navy:linear-gradient(160deg, ${t.primary} 0%, ${t.secondary} 100%);`
    + `--font-display:${display};--font-body:${body};`
    /* theme-scoped tokens consumed by the public stylesheet */
    + `--kfy-theme-surface:${t.surface};--kfy-theme-heading:${t.heading};`
    + `--kfy-theme-bg:${t.background};--kfy-theme-section-alt:${t.sectionAlt};`
    + `--kfy-theme-border:${t.border};--kfy-theme-header-bg:${t.headerBg};`
    + `--kfy-theme-footer-bg:${t.footerBg};--kfy-theme-footer-text:${t.footerText};`
    + `--kfy-theme-btn-bg:${t.buttonBg};--kfy-theme-btn-text:${t.buttonText};`
    + `--kfy-theme-btn-hover-bg:${t.buttonHoverBg};--kfy-theme-nav-text:${t.navText};`
    + `}`;
}

module.exports = {
  DEFAULTS, PRESETS, FONTS, COLOR_KEYS, isHex, normalize, contrast, contrastFailures, toCss, shadowValue,
};
