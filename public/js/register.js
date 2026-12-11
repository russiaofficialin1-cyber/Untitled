/**
 * Registration helpers: searchable country calling-code selector and
 * full-name assembly. No inline scripts (CSP: script-src 'self').
 */
(function () {
  'use strict';

  var form = document.getElementById('register-form');
  if (!form) return;

  var search = document.getElementById('country-search');
  var select = document.getElementById('country-code');
  if (search && select) {
    var options = Array.prototype.slice.call(select.options);
    search.addEventListener('input', function () {
      var needle = search.value.trim().toLowerCase();
      options.forEach(function (opt) {
        var hay = (opt.textContent + ' ' + opt.value).toLowerCase();
        opt.hidden = needle.length > 0 && hay.indexOf(needle) === -1;
      });
      var firstVisible = options.filter(function (o) { return !o.hidden; })[0];
      if (firstVisible) select.value = firstVisible.value;
    });
  }

  var first = form.querySelector('[name="first_name"]');
  var last = form.querySelector('[name="last_name"]');
  var full = form.querySelector('[name="full_name"]');
  function buildFullName() {
    if (!full || full.dataset.touched === '1') return;
    var value = [first && first.value.trim(), last && last.value.trim()].filter(Boolean).join(' ');
    if (value) full.value = value;
  }
  if (first) first.addEventListener('input', buildFullName);
  if (last) last.addEventListener('input', buildFullName);
  if (full) full.addEventListener('input', function () { full.dataset.touched = '1'; });
})();
