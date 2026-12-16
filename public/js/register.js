/**
 * Create Account helpers: full-name preview, personal/business company field,
 * dependent country → state/province loading, postal-code rules and manual
 * state fallback. No inline scripts (CSP: script-src 'self').
 * Password eye buttons live in auth-return.js so Login uses the same control.
 */
(function () {
  'use strict';

  var form = document.getElementById('register-form');
  if (!form) return;

  function $(id) { return document.getElementById(id); }

  /* ------------------------- Full name preview ------------------------- */
  var first = $('reg-first-name');
  var last = $('reg-last-name');
  var preview = $('full-name-preview');
  function updateFullName() {
    if (!preview) return;
    var full = [first && first.value.trim(), last && last.value.trim()].filter(Boolean).join(' ');
    preview.innerHTML = '<span>Full name:</span> <strong>' +
      (full || 'Built from your first and last name').replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      }) + '</strong>';
  }
  if (first) first.addEventListener('input', updateFullName);
  if (last) last.addEventListener('input', updateFullName);

  /* ---------------------- Personal / Business toggle ---------------------- */
  var businessWrap = $('business-fields');
  var companyInput = $('reg-company');
  function applyAccountType() {
    var checked = form.querySelector('input[name="account_type"]:checked');
    var business = checked && checked.value === 'business';
    if (businessWrap) businessWrap.hidden = !business;
    if (companyInput) {
      companyInput.disabled = !business;
      if (!business) companyInput.value = '';
    }
  }
  Array.prototype.forEach.call(form.querySelectorAll('input[name="account_type"]'), function (radio) {
    radio.addEventListener('change', applyAccountType);
  });
  applyAccountType();

  /* -------------------- Country, state and postal code -------------------- */
  var countrySelect = $('reg-country');
  var stateSelect = $('reg-state-select');
  var stateManual = $('reg-state-manual');
  var stateHelp = $('state-help');
  var pinLabel = $('reg-pincode-label');
  var pinInput = $('reg-pincode');
  var pinHelp = $('pincode-help');

  var INDIA_POSTAL = {
    label: 'PIN Code', pattern: '[1-9][0-9]{5}', maxLength: 6, inputMode: 'numeric',
    example: '202001',
  };
  var GENERIC_POSTAL = {
    label: 'Postal Code', pattern: '[A-Za-z0-9][A-Za-z0-9 -]{1,11}', maxLength: 12,
    inputMode: 'text', example: '',
  };

  function applyPostal(rule, countryName) {
    var r = rule || GENERIC_POSTAL;
    if (pinLabel) pinLabel.textContent = r.label;
    if (pinInput) {
      pinInput.setAttribute('maxlength', String(r.maxLength || 20));
      if (r.pattern) pinInput.setAttribute('pattern', r.pattern); else pinInput.removeAttribute('pattern');
      if (r.inputMode) pinInput.setAttribute('inputmode', r.inputMode); else pinInput.removeAttribute('inputmode');
      pinInput.setAttribute('placeholder', r.example || '');
      pinInput.setAttribute('title', r.label + ' for the selected country');
    }
    if (pinHelp) {
      pinHelp.textContent = r.label === 'PIN Code'
        ? 'Enter the 6-digit Indian PIN Code for your delivery post office or locality. It is not one common code for a city or state.'
        : 'Enter the postal code used for your delivery area in ' + (countryName || 'the selected country') + '.';
    }
  }

  function showManualState(value, message) {
    if (stateSelect) {
      stateSelect.innerHTML = '<option value="">Select state / province</option>';
      stateSelect.hidden = true;
      stateSelect.disabled = true;
    }
    if (stateManual) {
      stateManual.hidden = false;
      stateManual.disabled = false;
      stateManual.value = value || '';
    }
    if (stateHelp) stateHelp.textContent = message || 'No state list is available for this country. Enter the state, province or region manually.';
  }

  function showStateList(states, selectedValue) {
    if (!stateSelect) {
      showManualState(selectedValue, 'Enter the state, province or region manually.');
      return;
    }
    var wanted = String(selectedValue || '').trim().toLowerCase();
    var match = '';
    stateSelect.innerHTML = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select state / province';
    stateSelect.appendChild(placeholder);
    states.forEach(function (name) {
      var o = document.createElement('option');
      o.value = name;
      o.textContent = name;
      if (wanted && name.toLowerCase() === wanted) match = name;
      stateSelect.appendChild(o);
    });
    stateSelect.value = match;
    stateSelect.hidden = false;
    stateSelect.disabled = false;
    if (stateManual) {
      stateManual.hidden = true;
      stateManual.disabled = true;
      stateManual.value = '';
    }
    if (stateHelp) stateHelp.textContent = 'States and union territories loaded for the selected country.';
  }

  var requestNumber = 0;
  function loadStatesForCountry() {
    if (!countrySelect || !stateSelect) return;
    var option = countrySelect.options[countrySelect.selectedIndex];
    if (!option) return;
    var code = option.getAttribute('data-code') || '';
    var countryName = option.textContent || '';
    var seq = ++requestNumber;

    // Changing country always clears the previous state: it belongs to the
    // old country and is invalid for the new one.
    stateSelect.value = '';
    if (stateManual) stateManual.value = '';
    if (stateHelp) stateHelp.textContent = 'Loading states and provinces…';
    stateSelect.disabled = true;
    if (stateManual) stateManual.disabled = true;

    fetch('/api/geo/states?country=' + encodeURIComponent(code), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }).then(function (r) {
      if (!r.ok) throw new Error('State lookup failed');
      return r.json();
    }).then(function (data) {
      if (seq !== requestNumber) return;
      applyPostal(data.postal, countryName);
      if (data.states && data.states.length) showStateList(data.states, '');
      else showManualState('', 'No state list is available for ' + countryName + '. Enter the state, province or region manually.');
    }).catch(function () {
      if (seq !== requestNumber) return;
      applyPostal(code === 'IN' ? INDIA_POSTAL : GENERIC_POSTAL, countryName);
      showManualState('', 'The state list could not be loaded. Enter the state, province or region manually.');
    });
  }
  if (countrySelect && stateSelect) {
    countrySelect.addEventListener('change', loadStatesForCountry);
  }

  // Searchable selectors: filter options by typed text.
  function filterSelect(inputId, selectId) {
    var input = document.getElementById(inputId);
    var select = document.getElementById(selectId);
    if (!input || !select) return;
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase();
      Array.prototype.forEach.call(select.options, function (opt) {
        if (opt.value === '') { opt.hidden = false; return; }
        opt.hidden = q && opt.textContent.toLowerCase().indexOf(q) < 0;
      });
    });
  }
  filterSelect('country-search', 'reg-country');
  filterSelect('state-search', 'reg-state-select');
  filterSelect('calling-code-search', 'reg-phone-code');
})();
