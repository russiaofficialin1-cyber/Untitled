/**
 * Design Studio design-tools bar.
 *
 * Horizontal tools: Content | Text | Logo | Colors | Background | Position |
 * Preview. Each button opens the real side panel and focuses the matching
 * control, so no button is decorative. Preview toggles a focused stage view.
 * Kept in an external file because the site Content-Security-Policy allows
 * only same-origin scripts ('self') and blocks inline scripts.
 */
(function () {
  'use strict';
  var bar = document.querySelector('.studio-tool-tabs');
  if (!bar) return;
  var tools = Array.prototype.slice.call(bar.querySelectorAll('.studio-tool'));
  if (!tools.length) return;
  var layout = document.querySelector('.studio-layout');
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function setActive(key) {
    tools.forEach(function (x) {
      var on = x.getAttribute('data-studio-tool') === key;
      x.classList.toggle('active', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function selectTab(name) {
    var tab = document.querySelector('.studio-side [data-tab="' + name + '"]');
    if (!tab) return;
    if (!tab.classList.contains('active')) tab.click();
  }

  function focusControl(selector) {
    var el = document.querySelector(selector);
    if (!el) return;
    try { el.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { /* older browsers */ }
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    el.classList.add('kfy-tool-focus');
    window.setTimeout(function () { el.classList.remove('kfy-tool-focus'); }, 1400);
  }

  function selectedPanelVisible() {
    var sel = document.getElementById('sel-controls');
    return !!(sel && !sel.hidden);
  }

  function togglePreview() {
    if (!layout) return;
    var on = !layout.classList.contains('studio-preview-mode');
    layout.classList.toggle('studio-preview-mode', on);
    var previewBtn = bar.querySelector('[data-studio-tool="preview"]');
    if (previewBtn) previewBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) {
      var stage = document.querySelector('.studio-stage');
      if (stage) {
        try { stage.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
      }
    } else {
      setActive('content');
    }
  }

  var actions = {
    content: function () { selectTab('content'); focusControl('#val-business_name'); },
    text: function () { selectTab('elements'); focusControl('#add-text'); },
    logo: function () { selectTab('elements'); focusControl('#logo-upload'); },
    colors: function () {
      selectTab('design');
      focusControl(selectedPanelVisible() ? '#sel-color' : '#accent-color');
    },
    background: function () { selectTab('design'); focusControl('#bg-color-1'); },
    position: function () {
      if (selectedPanelVisible()) { selectTab('design'); focusControl('#sel-align'); }
      else { selectTab('elements'); focusControl('#add-text'); }
    },
    preview: togglePreview,
  };

  tools.forEach(function (btn) {
    btn.setAttribute('aria-pressed', btn.classList.contains('active') ? 'true' : 'false');
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-studio-tool');
      setActive(key);
      if (actions[key]) actions[key]();
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (layout && layout.classList.contains('studio-preview-mode')) {
      layout.classList.remove('studio-preview-mode');
      setActive('content');
    }
  });
})();
