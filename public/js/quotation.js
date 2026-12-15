'use strict';
/* Instant quotation UI. All numbers come from the server engine. */
(function () {
  var size = document.getElementById('q-size');
  if (!size) return;
  var cartons = document.getElementById('q-cartons');
  var pin = document.getElementById('q-pin');
  var label = document.getElementById('q-label');
  var notes = document.getElementById('q-notes');
  var resultBox = document.getElementById('q-result');
  var errorBox = document.getElementById('q-error');
  var requestBtn = document.getElementById('q-request');
  var requestNote = document.getElementById('q-request-note');
  var last = null;

  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  function money(v) { return v == null ? '—' : '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function payload() {
    return {
      sizeId: Number(size.value),
      cartons: Number(cartons.value),
      pincode: pin.value.trim() || undefined,
      customLabel: label.value === 'custom',
      notes: notes.value.trim() || undefined,
    };
  }

  function post(url, body) {
    return fetch(url, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf(), Accept: 'application/json' },
      body: JSON.stringify(body),
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'The server did not answer.' }; })
        .then(function (j) { if (!r.ok || !j.ok) throw Object.assign(new Error(j.error || j.message || 'Request failed.'), { data: j, status: r.status }); return j; });
    });
  }

  function render(d) {
    last = d;
    errorBox.hidden = true;
    requestBtn.hidden = true;
    requestNote.hidden = true;
    var rows = [];
    rows.push(['Bottle size', esc(d.size.name)]);
    rows.push(['Cartons', d.cartons]);
    rows.push(['Bottles per carton', d.bottlesPerCarton == null ? 'Pending Admin configuration' : d.bottlesPerCarton]);
    rows.push(['Total bottles', d.bottles == null ? '—' : d.bottles]);
    rows.push(['Unit price', money(d.unitPrice)]);
    if (d.customLabel) rows.push(['Custom label cost / bottle', money(d.customCost)]);
    rows.push(['Goods', money(d.goods)]);
    if (d.discount) rows.push(['Discount', '− ' + money(d.discount)]);
    rows.push(['Freight', d.freight == null ? 'To be confirmed' : money(d.freight)]);
    rows.push(['Tax (' + d.taxRate + '%)', money(d.tax)]);
    rows.push(['<strong>Total</strong>', '<strong>' + money(d.total) + '</strong>']);
    var html = '<dl class="kv">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>';
    if (d.missing && d.missing.length) {
      html += '<div class="alert alert-info"><strong>Admin configuration needed</strong><ul>' + d.missing.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul></div>';
    }
    if (d.belowMinimum) html += '<div class="alert alert-info">Minimum order is ' + d.minCartons + ' cartons.</div>';
    if (d.pincodeMessage) html += '<p class="form-note">' + esc(d.pincodeMessage) + '</p>';
    html += '<p class="form-note">' + esc(d.message) + '</p>';
    resultBox.innerHTML = html;
    if (d.ready) {
      requestBtn.hidden = false;
      requestNote.hidden = false;
      requestNote.textContent = 'Requesting saves this price and configuration as your quotation. Our team reviews it before production.';
    }
  }

  document.getElementById('q-estimate').addEventListener('click', function () {
    errorBox.hidden = true;
    post('/api/quotation/estimate', payload()).then(render).catch(function (e) {
      resultBox.innerHTML = '<p class="muted">No estimate yet.</p>';
      errorBox.textContent = e.message;
      errorBox.hidden = false;
      last = null;
      requestBtn.hidden = true;
    });
  });

  requestBtn.addEventListener('click', function () {
    if (!last) return;
    errorBox.hidden = true;
    post('/api/quotation/request', payload()).then(function (r) {
      requestBtn.hidden = true;
      requestNote.hidden = false;
      requestNote.textContent = 'Saved as ' + r.quoteNumber + ' — view it in My Dashboard → Quotations.';
    }).catch(function (e) {
      if ((e.data && e.data.requiresAuth) || /sign in|log in|login/i.test(e.message)) {
        if (window.KFYAuthReturn) window.KFYAuthReturn.saveCurrentState();
        window.location.href = (e.data && e.data.loginUrl) || '/login?next=' + encodeURIComponent('/quotation') + '&protected=1';
        return;
      }
      errorBox.textContent = e.message;
      errorBox.hidden = false;
    });
  });
})();
