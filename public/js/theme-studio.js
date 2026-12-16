'use strict';
/**
 * Theme Studio live preview.
 * Reads the draft tokens from the form, applies them as CSS custom properties
 * to the preview panel only, and keeps the colour picker and the HEX field in
 * sync. No stylesheet on the server is touched until the form is published.
 */
(function () {
  var form = document.getElementById('theme-form');
  var preview = document.getElementById('theme-preview');
  if (!form || !preview) return;

  function shadow(level) {
    var values = {
      0: '0 2px 6px rgba(6,20,38,.06)', 1: '0 2px 6px rgba(6,20,38,.06)',
      2: '0 6px 18px rgba(6,20,38,.08)', 3: '0 10px 26px rgba(6,20,38,.10)',
      4: '0 14px 32px rgba(6,20,38,.13)', 5: '0 18px 40px rgba(6,20,38,.16)',
      6: '0 22px 46px rgba(6,20,38,.20)', 7: '0 26px 54px rgba(6,20,38,.24)',
      8: '0 30px 62px rgba(6,20,38,.28)', 9: '0 34px 70px rgba(6,20,38,.32)',
      10: '0 38px 80px rgba(6,20,38,.36)'
    };
    return values[level] || values[3];
  }

  function field(name) { return form.querySelector('[name="' + name + '"]'); }

  function apply() {
    var map = {
      primary: '--navy-900', secondary: '--navy-950', accent: '--gold', accentSoft: '--gold-light',
      accentDeep: '--gold-deep', background: '--crystal', surface: '--kfy-theme-surface',
      text: '--text', mutedText: '--text-muted', heading: '--kfy-theme-heading', border: '--line',
      headerBg: '--kfy-theme-header-bg', navText: '--kfy-theme-nav-text',
      footerBg: '--kfy-theme-footer-bg', footerText: '--kfy-theme-footer-text',
      buttonBg: '--kfy-theme-btn-bg', buttonText: '--kfy-theme-btn-text',
      buttonHoverBg: '--kfy-theme-btn-hover-bg', sectionAlt: '--kfy-theme-section-alt'
    };
    Object.keys(map).forEach(function (key) {
      var input = field(key);
      if (input && /^#[0-9a-f]{6}$/i.test(input.value.trim())) {
        preview.style.setProperty(map[key], input.value.trim());
      }
    });
    var radius = field('radius');
    if (radius) preview.style.setProperty('--radius', Math.max(0, Math.min(24, Number(radius.value) || 0)) + 'px');
    var shadowField = field('shadow');
    if (shadowField) preview.style.setProperty('--shadow', shadow(Number(shadowField.value)));
  }

  form.addEventListener('input', function (event) {
    var target = event.target;
    if (target.getAttribute('data-colour-for')) {
      var hex = form.querySelector('[data-hex-for="' + target.getAttribute('data-colour-for') + '"]');
      if (hex) hex.value = target.value.toUpperCase();
    } else if (target.getAttribute('data-hex-for')) {
      var picker = form.querySelector('[data-colour-for="' + target.getAttribute('data-hex-for') + '"]');
      if (picker && /^#[0-9a-f]{6}$/i.test(target.value.trim())) picker.value = target.value.trim();
    }
    apply();
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-preview-width]'), function (button) {
    button.addEventListener('click', function () {
      preview.style.maxWidth = button.getAttribute('data-preview-width');
      Array.prototype.forEach.call(document.querySelectorAll('[data-preview-width]'), function (other) {
        other.classList.toggle('btn-navy', other === button);
        other.classList.toggle('btn-outline', other !== button);
      });
    });
  });

  apply();
})();
