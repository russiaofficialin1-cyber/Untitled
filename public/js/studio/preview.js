/**
 * Static design_spec preview renderer.
 * Any element with data-spec-preview="<escaped JSON>" gets a rendered canvas inside it.
 * Used by the Admin design review page and anywhere a label needs rendering.
 */
(function () {
  'use strict';
  if (!window.KFYEngine) return;
  document.querySelectorAll('[data-spec-preview]').forEach(function (host) {
    var spec;
    try { spec = JSON.parse(host.getAttribute('data-spec-preview')); } catch (e) { return; }
    if (!spec) return;
    var values = {};
    try {
      var v = host.getAttribute('data-values');
      if (v) values = JSON.parse(v);
    } catch (e) { /* defaults */ }
    var out = window.KFYEngine.render(spec, { values: values, dpr: Math.min(2, window.devicePixelRatio || 1) });
    out.canvas.style.maxWidth = '100%';
    out.canvas.style.height = 'auto';
    out.canvas.style.borderRadius = '6px';
    out.canvas.style.boxShadow = '0 14px 30px rgba(10,27,51,.25)';
    host.appendChild(out.canvas);
  });
})();
