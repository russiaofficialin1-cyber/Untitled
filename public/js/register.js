/**
 * Create Account helpers: full-name preview, personal/business company field,
 * search-inside dropdowns for Country, Calling code and State/Province,
 * country ↔ calling-code synchronisation, dependent state loading, postal-code
 * rules and manual state fallback. No inline scripts (CSP: script-src 'self').
 * Password eye buttons live in auth-return.js so Login uses the same control.
 */
(function () {
  'use strict';

  var form = document.getElementById('register-form');
  if (!form) return;

  function $(id) { return document.getElementById(id); }

  function fold(text) {
    var s = String(text || '').toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (_) { /* older browser */ }
    return s;
  }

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

  /* ========================= Searchable dropdowns ========================= */
  /*
   * Each dropdown has:
   *   .kfy-combo              wrapper
   *   .kfy-combo-toggle       button that shows the current value
   *   .kfy-combo-menu[hidden] panel that holds the search box and option list
   *   .kfy-combo-search       input inside the panel
   *   .kfy-combo-options      role="listbox" list
   *   input[type=hidden]      submitted form value
   * The panel only opens when the toggle is pressed; the search field inside
   * receives focus immediately so the visitor can type straight away.
   */
  function Combo(root, opts) {
    this.root = root;
    this.opts = opts || {};
    this.toggle = root.querySelector('.kfy-combo-toggle');
    this.valueEl = root.querySelector('[data-combo-value]');
    this.menu = root.querySelector('.kfy-combo-menu');
    this.search = root.querySelector('.kfy-combo-search');
    this.list = root.querySelector('.kfy-combo-options');
    this.empty = root.querySelector('.kfy-combo-empty');
    this.hidden = root.querySelector('input[type="hidden"]');
    this.options = Array.prototype.slice.call(this.list.querySelectorAll('.kfy-combo-option'));
    this.activeIndex = -1;
    this.visible = this.options.slice();
    this.bind();
    this.syncFromSelected();
  }

  Combo.prototype.labelFor = function (option) {
    if (this.opts.label) return this.opts.label(option);
    return option.getAttribute('data-label') || option.getAttribute('data-value') || option.textContent.trim();
  };

  Combo.prototype.syncFromSelected = function () {
    var selected = this.options.find(function (o) { return o.getAttribute('aria-selected') === 'true'; });
    if (!selected) return;
    if (this.hidden) this.hidden.value = selected.getAttribute('data-value') || '';
    if (this.valueEl) this.valueEl.textContent = this.labelFor(selected);
  };

  Combo.prototype.selectedOption = function () {
    var val = this.hidden ? this.hidden.value : '';
    var code = this.root.getAttribute('data-selected-code') || '';
    return this.options.find(function (o) {
      if (val && o.getAttribute('data-value') === val) {
        return code ? (o.getAttribute('data-code') === code || !o.getAttribute('data-code')) : true;
      }
      return false;
    }) || this.options.find(function (o) { return o.getAttribute('aria-selected') === 'true'; }) || null;
  };

  Combo.prototype.bind = function () {
    var self = this;
    if (!this.toggle || !this.menu) return;

    this.toggle.addEventListener('click', function (e) {
      e.preventDefault();
      if (self.root.classList.contains('open')) self.close(true);
      else self.open();
    });
    this.toggle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        self.open();
      }
    });

    if (this.search) {
      this.search.addEventListener('input', function () { self.filter(self.search.value); });
      this.search.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); self.move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); self.move(-1); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          var opt = self.visible[self.activeIndex];
          if (opt) self.select(opt);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          self.close(true);
        } else if (e.key === 'Tab') {
          self.close(false);
        }
      });
    }

    this.options.forEach(function (option) {
      option.addEventListener('mousedown', function (e) { e.preventDefault(); });
      option.addEventListener('click', function (e) {
        e.preventDefault();
        self.select(option);
      });
    });
  };

  Combo.prototype.open = function () {
    if (this.root.hidden || (this.toggle && this.toggle.disabled)) return;
    closeAllCombos(this);
    this.root.classList.add('open');
    this.menu.hidden = false;
    this.toggle.setAttribute('aria-expanded', 'true');
    if (this.search) {
      this.search.value = '';
      this.filter('');
      try { this.search.focus(); } catch (_) { /* ignore */ }
    }
    var selected = this.selectedOption();
    if (selected && this.visible.indexOf(selected) >= 0) {
      this.setActive(this.visible.indexOf(selected), false);
      if (this.search) this.search.setAttribute('aria-activedescendant', selected.id || '');
    } else {
      this.setActive(0, false);
    }
  };

  Combo.prototype.close = function (focusToggle) {
    this.root.classList.remove('open');
    this.menu.hidden = true;
    this.toggle.setAttribute('aria-expanded', 'false');
    this.activeIndex = -1;
    this.options.forEach(function (o) { o.classList.remove('is-active'); });
    if (this.search) this.search.removeAttribute('aria-activedescendant');
    if (focusToggle) { try { this.toggle.focus(); } catch (_) { /* ignore */ } }
  };

  Combo.prototype.filter = function (query) {
    var q = fold(query).trim();
    var matches = 0;
    this.options.forEach(function (option) {
      var hay = fold(option.getAttribute('data-value') + ' ' + option.textContent + ' ' + (option.getAttribute('data-label') || '') + ' ' + (option.getAttribute('data-code') || ''));
      var show = !q || hay.indexOf(q) >= 0;
      option.hidden = !show;
      if (show) matches += 1;
    });
    this.visible = this.options.filter(function (o) { return !o.hidden; });
    if (this.empty) this.empty.hidden = matches > 0;
    if (this.list) this.list.hidden = matches === 0;
    this.setActive(matches ? 0 : -1, false);
    if (this.search) this.search.setAttribute('aria-activedescendant', (this.visible[this.activeIndex] && this.visible[this.activeIndex].id) || '');
  };

  Combo.prototype.setActive = function (index, scroll) {
    this.options.forEach(function (o) { o.classList.remove('is-active'); });
    this.activeIndex = index;
    var option = this.visible[index];
    if (!option) return;
    option.classList.add('is-active');
    if (this.search) this.search.setAttribute('aria-activedescendant', option.id || '');
    if (scroll !== false && option.scrollIntoView) {
      try { option.scrollIntoView({ block: 'nearest' }); } catch (_) { /* ignore */ }
    }
  };

  Combo.prototype.move = function (delta) {
    if (!this.visible.length) return;
    var next = this.activeIndex + delta;
    if (next < 0) next = this.visible.length - 1;
    if (next >= this.visible.length) next = 0;
    this.setActive(next, true);
  };

  Combo.prototype.select = function (option, silent) {
    if (!option) return;
    this.options.forEach(function (o) {
      o.setAttribute('aria-selected', o === option ? 'true' : 'false');
      o.classList.remove('is-active');
    });
    var value = option.getAttribute('data-value') || '';
    if (this.hidden) this.hidden.value = value;
    if (option.getAttribute('data-code')) this.root.setAttribute('data-selected-code', option.getAttribute('data-code'));
    if (this.valueEl) this.valueEl.textContent = this.labelFor(option);
    // A visitor choice returns focus to the control; a silent sync from the
    // paired dropdown leaves focus where the visitor is typing.
    this.close(!silent);
    if (!silent && this.opts.onSelect) this.opts.onSelect(option);
  };

  var combos = [];
  Array.prototype.forEach.call(document.querySelectorAll('.kfy-combo[data-combo]'), function (root) {
    var kind = root.getAttribute('data-combo');
    var opts = {};
    if (kind === 'calling-code') {
      opts.label = function (option) {
        return (option.getAttribute('data-value') || '') + ' · ' + option.querySelector('span').textContent;
      };
    }
    var combo = new Combo(root, opts);
    combo.kind = kind;
    combos.push(combo);
  });

  function closeAllCombos(except) {
    combos.forEach(function (c) { if (c !== except && c.root.classList.contains('open')) c.close(false); });
  }

  document.addEventListener('pointerdown', function (e) {
    combos.forEach(function (c) {
      if (c.root.classList.contains('open') && !c.root.contains(e.target)) c.close(false);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    combos.forEach(function (c) {
      if (c.root.classList.contains('open')) c.close(true);
    });
  });

  var countryCombo = combos.find(function (c) { return c.kind === 'country'; });
  var codeCombo = combos.find(function (c) { return c.kind === 'calling-code'; });
  var stateCombo = combos.find(function (c) { return c.kind === 'state'; });
  if (!countryCombo || !codeCombo) return;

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
    if (stateCombo) {
      stateCombo.close(false);
      stateCombo.root.hidden = true;
      if (stateCombo.toggle) stateCombo.toggle.disabled = true;
    }
    if (stateSelect) { stateSelect.value = ''; stateSelect.disabled = true; }
    if (stateManual) {
      stateManual.hidden = false;
      stateManual.disabled = false;
      stateManual.value = value || '';
    }
    if (stateHelp) stateHelp.textContent = message || 'No state list is available for this country. Enter the state, province or region manually.';
  }

  function showStateList(states, selectedValue) {
    if (!stateCombo) {
      showManualState(selectedValue, 'Enter the state, province or region manually.');
      return;
    }
    var wanted = String(selectedValue || '').trim().toLowerCase();
    var list = stateCombo.list;
    list.innerHTML = '';
    var match = '';
    states.forEach(function (name, i) {
      var li = document.createElement('li');
      li.className = 'kfy-combo-option';
      li.id = 'state-opt-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('data-value', name);
      if (wanted && name.toLowerCase() === wanted) { li.setAttribute('aria-selected', 'true'); match = name; }
      else li.setAttribute('aria-selected', 'false');
      var span = document.createElement('span');
      span.textContent = name;
      li.appendChild(span);
      li.addEventListener('mousedown', function (e) { e.preventDefault(); });
      li.addEventListener('click', function (e) { e.preventDefault(); stateCombo.select(li); });
      list.appendChild(li);
    });
    stateCombo.options = Array.prototype.slice.call(list.querySelectorAll('.kfy-combo-option'));
    stateCombo.visible = stateCombo.options.slice();
    stateCombo.activeIndex = -1;
    if (stateCombo.hidden) {
      stateCombo.hidden.disabled = false;
      stateCombo.hidden.value = match;
    }
    if (stateCombo.valueEl) stateCombo.valueEl.textContent = match || 'Select state / province';
    if (stateCombo.search) stateCombo.search.value = '';
    if (stateCombo.empty) stateCombo.empty.hidden = true;
    if (list) list.hidden = false;
    stateCombo.root.hidden = false;
    if (stateCombo.toggle) stateCombo.toggle.disabled = false;
    if (stateManual) {
      stateManual.hidden = true;
      stateManual.disabled = true;
      stateManual.value = '';
    }
    if (stateHelp) stateHelp.textContent = 'States and union territories loaded for the selected country.';
  }

  if (stateCombo) {
    stateCombo.opts.onSelect = function (option) {
      if (stateSelect) stateSelect.value = option.getAttribute('data-value') || '';
    };
  }

  var requestNumber = 0;
  function loadStatesForCountry(codeOverride, nameOverride) {
    if (!countryCombo) return;
    var code = codeOverride || countryCombo.root.getAttribute('data-selected-code') || '';
    var name = nameOverride || (countryCombo.valueEl && countryCombo.valueEl.textContent) || '';
    var seq = ++requestNumber;

    // Changing country always clears the previous state: it belongs to the
    // old country and is invalid for the new one.
    if (stateSelect) { stateSelect.value = ''; stateSelect.disabled = true; }
    if (stateCombo) {
      stateCombo.close(false);
      if (stateCombo.hidden) { stateCombo.hidden.value = ''; stateCombo.hidden.disabled = true; }
      if (stateCombo.valueEl) stateCombo.valueEl.textContent = 'Select state / province';
      // Clear the previous country's options at once so they can never be
      // picked while the new list is loading.
      stateCombo.options = [];
      stateCombo.visible = [];
      stateCombo.list.innerHTML = '';
      if (stateCombo.empty) stateCombo.empty.hidden = true;
    }
    if (stateManual) stateManual.value = '';
    if (stateHelp) stateHelp.textContent = 'Loading states and provinces…';
    if (stateSelect) stateSelect.disabled = true;
    if (stateManual) stateManual.disabled = true;

    fetch('/api/geo/states?country=' + encodeURIComponent(code), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }).then(function (r) {
      if (!r.ok) throw new Error('State lookup failed');
      return r.json();
    }).then(function (data) {
      if (seq !== requestNumber) return;
      applyPostal(data.postal, name);
      if (data.states && data.states.length) showStateList(data.states, '');
      else showManualState('', 'No state list is available for ' + name + '. Enter the state, province or region manually.');
    }).catch(function () {
      if (seq !== requestNumber) return;
      applyPostal(code === 'IN' ? INDIA_POSTAL : GENERIC_POSTAL, name);
      showManualState('', 'The state list could not be loaded. Enter the state, province or region manually.');
    });
  }

  /* ---------------- Country ↔ Calling code synchronisation ---------------- */
  countryCombo.opts.onSelect = function (option) {
    var code = option.getAttribute('data-code') || '';
    var name = option.getAttribute('data-value') || '';
    var dialOption = codeCombo.options.find(function (o) { return o.getAttribute('data-code') === code; });
    if (dialOption) codeCombo.select(dialOption, true);
    loadStatesForCountry(code, name);
  };

  codeCombo.opts.onSelect = function (option) {
    var code = option.getAttribute('data-code') || '';
    var countryOption = countryCombo.options.find(function (o) { return o.getAttribute('data-code') === code; });
    if (countryOption) {
      countryCombo.select(countryOption, true);
      loadStatesForCountry(code, countryOption.getAttribute('data-value') || '');
    }
  };

  // Set the initial calling code from the rendered country so the two agree
  // even when the browser restores a previous form value.
  (function syncInitial() {
    var code = countryCombo.root.getAttribute('data-selected-code') || '';
    var dialOption = codeCombo.options.find(function (o) { return o.getAttribute('data-code') === code; });
    if (dialOption) codeCombo.select(dialOption, true);
  })();
  if (stateCombo && stateCombo.hidden && stateManual) {
    // Keep the manual input and the dropdown from both submitting a state.
    stateManual.disabled = stateManual.hidden;
  }
})();
