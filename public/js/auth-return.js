/**
 * Shared auth helpers:
 *  - Password show/hide eye buttons (each works independently, value kept).
 *  - Save / restore page form state across login or registration so a guest
 *    does not lose a selected product, quantity, quotation input or address.
 * CSP-safe: no inline handlers.
 */
(function () {
  'use strict';

  /* --------------------------- Password eye buttons --------------------------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-toggle-password]') : null;
    if (!btn) return;
    var input = document.getElementById(btn.getAttribute('data-toggle-password'));
    if (!input) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show
      ? btn.getAttribute('aria-label').replace(/^Show/i, 'Hide')
      : btn.getAttribute('aria-label').replace(/^Hide/i, 'Show'));
    var label = btn.querySelector('.eye-text');
    if (label) label.textContent = show ? 'Hide' : 'Show';
    btn.classList.toggle('is-visible', show);
    // The entered value stays untouched; only the input type changes.
  });

  /* ----------------------- Save / restore form progress ----------------------- */
  function storageKey() {
    return 'kfy_auth_return:' + location.pathname + location.search;
  }

  function isAuthPage() {
    return /^\/(login|register|verify-email|forgot-password|reset-password)(\/|$)/.test(location.pathname);
  }

  function saveCurrentState() {
    if (isAuthPage()) return;
    try {
      var data = {};
      Array.prototype.forEach.call(document.querySelectorAll('input, select, textarea'), function (el) {
        if (!el.id && !el.name) return;
        if (el.disabled || el.hidden) return;
        var type = (el.getAttribute('type') || '').toLowerCase();
        if (['password', 'file', 'hidden', 'submit', 'button', 'reset'].indexOf(type) >= 0) return;
        if (el.closest('[data-no-preserve]')) return;
        var key = el.id ? 'i:' + el.id : 'n:' + el.name;
        if (type === 'checkbox') data[key] = { v: el.checked, t: 'checkbox' };
        else if (type === 'radio') {
          if (el.checked) data['r:' + el.name] = el.value;
        } else if (el.id || el.name) {
          data[key] = { v: el.value, t: el.tagName.toLowerCase() };
        }
      });
      var hasValue = Object.keys(data).some(function (k) {
        if (k.indexOf('r:') === 0) return true;
        return data[k] && String(data[k].v || '').length > 0;
      });
      if (hasValue) sessionStorage.setItem(storageKey(), JSON.stringify(data));
    } catch (_) { /* storage may be blocked; browsing still works */ }
  }
  window.KFYAuthReturn = { saveCurrentState: saveCurrentState };

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^\/(login|register)(\?|$)/.test(href) && !isAuthPage()) saveCurrentState();
  }, true);

  function restoreCurrentState() {
    if (isAuthPage()) return;
    var raw = null;
    try { raw = sessionStorage.getItem(storageKey()); } catch (_) { return; }
    if (!raw) return;
    var data;
    try { data = JSON.parse(raw); } catch (_) { return; }
    Object.keys(data).forEach(function (key) {
      var entry = data[key];
      if (key.indexOf('r:') === 0) {
        var radio = document.querySelector('input[type="radio"][name="' + key.slice(2) + '"][value="' + entry + '"]');
        if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
        return;
      }
      var el = key.indexOf('i:') === 0
        ? document.getElementById(key.slice(2))
        : document.querySelector('[name="' + key.slice(2) + '"]');
      if (!el || el.type === 'file' || el.type === 'password') return;
      if (entry.t === 'checkbox') el.checked = !!entry.v;
      else if (el.tagName === 'SELECT') {
        var exists = Array.prototype.some.call(el.options, function (o) { return o.value === entry.v; });
        if (exists) el.value = entry.v;
      } else el.value = entry.v == null ? '' : entry.v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    try { sessionStorage.removeItem(storageKey()); } catch (_) { /* ignore */ }

    // On the quotation page, show the restored estimate automatically.
    var estimate = document.getElementById('q-estimate');
    var result = document.getElementById('q-result');
    if (estimate && result && !result.querySelector('.kv')) estimate.click();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', restoreCurrentState, { once: true });
  else restoreCurrentState();
})();
