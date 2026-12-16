/**
 * KRYOFALCON customer dashboard behaviour.
 * Loads portal data from /api/account and handles the dashboard forms.
 */
(function () {
  'use strict';

  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function inr(v) {
    var n = Number(v || 0);
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmt(d) { return d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'; }

  function req(method, url, body, isForm) {
    var opts = { method: method, headers: { 'x-csrf-token': csrf() } };
    if (body && !isForm) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    if (body && isForm) opts.body = body;
    return fetch(url, opts).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok || j.ok === false) throw new Error(j.error || 'Request failed (' + r.status + ')');
        return j;
      });
    });
  }

  function badge(status) {
    var cls = {
      draft: 'grey', submitted: 'gold', in_review: 'gold', changes_requested: 'red',
      ready_for_approval: 'green', approved: 'green', sent: 'gold', viewed: 'gold',
      accepted: 'green', rejected: 'red', new: 'gold', in_progress: 'gold',
      advance_payment_pending: 'gold', advance_verified: 'green', production_started: 'ice',
      filling: 'ice', capping: 'ice', quality_check: 'ice', packaging: 'ice',
      dispatch_ready: 'gold', dispatched: 'green', delivered: 'green', cancelled: 'red',
      open: 'red', investigating: 'gold', resolved: 'green', closed: 'grey',
      proof_submitted: 'gold', verified: 'green', failed: 'red',
    }[status] || 'grey';
    return '<span class="pill pill-' + cls + '">' + esc(String(status || '').replace(/_/g, ' ')) + '</span>';
  }

  function empty(msg) { return '<p class="muted">' + esc(msg) + '</p>'; }

  /* --------------------------------- tabs -------------------------------- */

  function selectTab(name) {
    document.querySelectorAll('#dash-nav [data-tab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('[data-panel]').forEach(function (p) {
      p.hidden = p.getAttribute('data-panel') !== name;
    });
    if (location.hash.slice(1) !== name) history.replaceState(null, '', '#' + name);
    loaders[name] && loaders[name]();
  }

  document.querySelectorAll('#dash-nav [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { selectTab(b.getAttribute('data-tab')); });
  });

  /* ------------------------------- loaders ------------------------------- */

  var loaders = {};
  var ordersCache = null;

  loaders.overview = function () { /* server rendered */ };

  loaders.designs = function () {
    var box = $('list-designs');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/studio/designs').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No designs yet — open the Studio to create your first bottle.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Design</th><th>Size</th><th>Template</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>' +
        j.items.map(function (d) {
          return '<tr><td><strong>' + esc(d.title) + '</strong></td><td>' + esc(d.size_name || '—') + '</td><td>' + esc(d.template_name || '—') + '</td>' +
            '<td>' + badge(d.status) + '</td><td>' + fmt(d.updated_at) + '</td>' +
            '<td><a class="btn btn-navy btn-sm" href="/studio?designId=' + d.id + '">Open</a></td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  loaders.quotations = function () {
    var box = $('list-quotations');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/quotations').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No quotations yet. Submit an enquiry or design and our team will prepare one.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Quote</th><th>Status</th><th>Total</th><th>Valid until</th><th></th></tr></thead><tbody>' +
        j.items.map(function (q) {
          return '<tr><td><strong>' + esc(q.quote_number) + '</strong> <span class="muted">rev ' + q.revision + '</span></td>' +
            '<td>' + badge(q.status) + '</td><td>' + (q.total ? inr(q.total) : 'On request') + '</td><td>' + fmt(q.valid_until) + '</td>' +
            '<td><button class="btn btn-navy btn-sm" data-quote="' + q.id + '">View</button> ' +
            '<a class="btn btn-outline btn-sm" href="/api/account/quotations/' + q.id + '/pdf" target="_blank">PDF</a></td></tr>';
        }).join('') + '</tbody></table></div>';
      box.querySelectorAll('[data-quote]').forEach(function (b) {
        b.addEventListener('click', function () { loadQuotation(b.getAttribute('data-quote')); });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  function loadQuotation(id) {
    var box = $('quote-detail');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/quotations/' + id).then(function (j) {
      var q = j.quotation;
      var canRespond = ['sent', 'viewed'].indexOf(q.status) >= 0;
      box.innerHTML =
        '<div class="card" style="margin-top:1.2rem"><div class="card-body">' +
        '<div class="dash-panel-head"><h3>' + esc(q.quote_number) + ' ' + badge(q.status) + '</h3></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Amount</th></tr></thead><tbody>' +
        j.items.map(function (it) {
          return '<tr><td>' + esc(it.description) + '</td><td>' + it.quantity + '</td><td>' + inr(it.unit_price) + '</td><td>' + inr(it.amount) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<dl class="kv" style="margin-top:0.8rem">' +
        '<dt>Subtotal</dt><dd>' + inr(q.subtotal) + '</dd>' +
        (Number(q.discount_amount) ? '<dt>Discount</dt><dd>− ' + inr(q.discount_amount) + '</dd>' : '') +
        (Number(q.tax_amount) ? '<dt>Taxes</dt><dd>' + inr(q.tax_amount) + '</dd>' : '') +
        (Number(q.other_charges) ? '<dt>Other charges</dt><dd>' + inr(q.other_charges) + '</dd>' : '') +
        '<dt><strong>Grand total</strong></dt><dd><strong>' + inr(q.total) + ' ' + esc(q.currency || 'INR') + '</strong></dd>' +
        '<dt>Validity</dt><dd>' + fmt(q.valid_until) + '</dd>' +
        '</dl>' +
        (q.notes ? '<p class="form-note">Note: ' + esc(q.notes) + '</p>' : '') +
        (canRespond
          ? '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-top:0.8rem">' +
            '<button class="btn btn-gold" data-accept="' + q.id + '">Accept quotation</button>' +
            '<button class="btn btn-outline" data-reject="' + q.id + '">Reject</button></div>'
          : '<p class="form-note">This quotation is ' + esc(q.status) + ' — no response is pending.</p>') +
        '</div></div>';
      var acc = box.querySelector('[data-accept]');
      var rej = box.querySelector('[data-reject]');
      if (acc) acc.addEventListener('click', function () {
        if (!confirm('Accept this quotation? A 50% advance payment step will open.')) return;
        acc.disabled = true;
        req('POST', '/api/account/quotations/' + q.id + '/respond', { decision: 'accepted', comments: '' })
          .then(function (r) { alert(r.message); selectTab('orders'); })
          .catch(function (e) { alert(e.message); acc.disabled = false; });
      });
      if (rej) rej.addEventListener('click', function () {
        var c = prompt('Reason (optional):') || '';
        req('POST', '/api/account/quotations/' + q.id + '/respond', { decision: 'rejected', comments: c })
          .then(function (r) { alert(r.message); loaders.quotations(); })
          .catch(function (e) { alert(e.message); });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  }

  loaders.orders = function () {
    var box = $('list-orders');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/orders').then(function (j) {
      ordersCache = j.items;
      var sel = $('pay-order');
      if (sel) {
        sel.innerHTML = j.items.map(function (o) {
          return '<option value="' + o.id + '">' + esc(o.order_number) + ' — ' + esc(o.status.replace(/_/g, ' ')) + '</option>';
        }).join('') || '<option value="">No orders yet</option>';
      }
      if (!j.items.length) { box.innerHTML = empty('No orders yet. Accept a quotation to start one.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Order</th><th>Status</th><th>Total</th><th>Advance</th><th></th></tr></thead><tbody>' +
        j.items.map(function (o) {
          return '<tr><td><strong>' + esc(o.order_number) + '</strong><br><span class="muted">' + fmt(o.created_at) + '</span></td>' +
            '<td>' + badge(o.status) + '</td><td>' + inr(o.total) + '</td>' +
            '<td>' + (o.advance_verified_at ? '✓ verified' : inr(o.advance_amount) + ' pending') + '</td>' +
            '<td><button class="btn btn-navy btn-sm" data-order="' + o.id + '">Track</button></td></tr>';
        }).join('') + '</tbody></table></div>';
      box.querySelectorAll('[data-order]').forEach(function (b) {
        b.addEventListener('click', function () { loadOrder(b.getAttribute('data-order')); });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  var PROD_STATUSES = ['production_started', 'filling', 'capping', 'quality_check', 'packaging', 'dispatch_ready', 'dispatched', 'delivered'];

  function loadOrder(id) {
    var box = $('order-detail');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/orders/' + id).then(function (j) {
      var o = j.order;
      var canCancel = PROD_STATUSES.indexOf(o.status) < 0 && o.status !== 'cancelled';
      box.innerHTML =
        '<div class="card" style="margin-top:1.2rem"><div class="card-body">' +
        '<div class="dash-panel-head"><h3>' + esc(o.order_number) + ' ' + badge(o.status) + '</h3>' +
        '<span><a class="btn btn-outline btn-sm" href="/api/account/orders/' + o.id + '/invoice" target="_blank">Invoice PDF</a></span></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Amount</th></tr></thead><tbody>' +
        (j.items || []).map(function (it) {
          return '<tr><td>' + esc(it.description) + '</td><td>' + it.quantity + '</td><td>' + inr(it.unit_price) + '</td><td>' + inr(it.amount) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<dl class="kv">' +
        '<dt>Total</dt><dd>' + inr(o.total) + '</dd>' +
        '<dt>Advance (50%)</dt><dd>' + inr(o.advance_amount) + (o.advance_verified_at ? ' — verified ' + fmt(o.advance_verified_at) : ' — awaiting verification') + '</dd>' +
        '<dt>Balance</dt><dd>' + inr(o.balance_amount) + '</dd>' +
        (j.batch ? '<dt>Batch</dt><dd>' + esc(j.batch.batch_number) + ' · Mfg ' + fmt(j.batch.manufactured_on) + ' · Best before ' + fmt(j.batch.best_before) + '</dd>' : '') +
        '</dl>' +
        (j.shipments && j.shipments.length
          ? '<h4>Shipments</h4><ul class="studio-list">' + j.shipments.map(function (s) {
              return '<li><span>' + esc(s.tracking_no || 'Tracking pending') + ' — ' + esc(s.status) + '</span><span class="muted">' + esc(s.destination_city || '') + '</span></li>';
            }).join('') + '</ul>'
          : '') +
        '<h4>Status history</h4><ul class="studio-list">' +
        (j.history || []).map(function (h) {
          return '<li><span>' + badge(h.to_status) + (h.note ? ' <span class="muted">' + esc(h.note) + '</span>' : '') + '</span><span class="muted">' + fmt(h.created_at) + '</span></li>';
        }).join('') + '</ul>' +
        '<div style="display:flex;gap:0.6rem;flex-wrap:wrap">' +
        '<button class="btn btn-outline btn-sm" data-repeat="' + o.id + '">↻ Reorder</button>' +
        (canCancel ? '<button class="btn btn-danger btn-sm" data-cancel="' + o.id + '">Request cancellation</button>' : '<span class="form-note">Production started — normal cancellation is not available. <a href="#" data-tab-jump="complaints">Raise a complaint</a> instead.</span>') +
        '</div></div></div>';

      var rep = box.querySelector('[data-repeat]');
      if (rep) rep.addEventListener('click', function () {
        rep.disabled = true;
        req('POST', '/api/account/orders/' + o.id + '/repeat', {})
          .then(function (r) { alert(r.message); selectTab('enquiries'); })
          .catch(function (e) { alert(e.message); rep.disabled = false; });
      });
      var can = box.querySelector('[data-cancel]');
      if (can) can.addEventListener('click', function () {
        var reason = prompt('Cancellation reason (required):');
        if (!reason || reason.length < 5) return;
        can.disabled = true;
        req('POST', '/api/account/orders/' + o.id + '/cancellation', { reason: reason })
          .then(function (r) { alert(r.message); loaders.orders(); })
          .catch(function (e) { alert(e.message); can.disabled = false; });
      });
      var jump = box.querySelector('[data-tab-jump]');
      if (jump) jump.addEventListener('click', function (e) { e.preventDefault(); selectTab('complaints'); });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  }

  loaders.payments = function () {
    var box = $('list-payments');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/payments').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No payments recorded yet.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Order</th><th>Type</th><th>Amount</th><th>Method</th><th>Status</th><th>Verified</th></tr></thead><tbody>' +
        j.items.map(function (p) {
          return '<tr><td>' + esc(p.order_number || '—') + '</td><td>' + esc(p.type) + '</td><td>' + inr(p.amount) + '</td>' +
            '<td>' + esc((p.method || '').replace(/_/g, ' ')) + '</td><td>' + badge(p.status) + '</td><td>' + fmt(p.verified_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function (e) { box.innerHTML = empty(e.message); });
    if (!ordersCache) {
      req('GET', '/api/account/orders').then(function (j) {
        ordersCache = j.items;
        var sel = $('pay-order');
        if (sel) sel.innerHTML = j.items.map(function (o) {
          return '<option value="' + o.id + '">' + esc(o.order_number) + '</option>';
        }).join('') || '<option value="">No orders yet</option>';
      }).catch(function () {});
    }
  };

  loaders.enquiries = function () {
    var box = $('list-enquiries');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/enquiries').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No enquiries yet.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Ref</th><th>Subject</th><th>Type</th><th>Status</th><th></th></tr></thead><tbody>' +
        j.items.map(function (e) {
          return '<tr><td>KFY-ENQ-' + String(e.id).padStart(5, '0') + '</td><td>' + esc(e.subject) + '</td><td>' + esc(e.type) + '</td>' +
            '<td>' + badge(e.status) + '</td><td><button class="btn btn-navy btn-sm" data-enq="' + e.id + '">Open</button></td></tr>';
        }).join('') + '</tbody></table></div>';
      box.querySelectorAll('[data-enq]').forEach(function (b) {
        b.addEventListener('click', function () { loadEnquiry(b.getAttribute('data-enq')); });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  function loadEnquiry(id) {
    var box = $('enquiry-detail');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/enquiries/' + id).then(function (j) {
      box.innerHTML =
        '<div class="card" style="margin-top:1.2rem"><div class="card-body">' +
        '<h3>' + esc(j.enquiry.subject) + ' ' + badge(j.enquiry.status) + '</h3>' +
        '<ul class="studio-list">' + (j.messages || []).map(function (m) {
          return '<li><span><strong>' + esc(m.sender_type) + ':</strong> ' + esc(m.message).replace(/\n/g, '<br>') + '</span><span class="muted">' + fmt(m.created_at) + '</span></li>';
        }).join('') + '</ul>' +
        '<form id="enq-reply" class="form-grid"><div class="full"><label>Add a message</label>' +
        '<textarea name="message" required minlength="2" maxlength="4000"></textarea></div>' +
        '<div class="full"><button class="btn btn-gold btn-sm">Send</button></div></form>' +
        '</div></div>';
      box.querySelector('#enq-reply').addEventListener('submit', function (e) {
        e.preventDefault();
        var f = e.target;
        req('POST', '/api/account/enquiries/' + id + '/messages', { message: f.message.value })
          .then(function () { loadEnquiry(id); })
          .catch(function (err) { alert(err.message); });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  }

  loaders.addresses = function () {
    var box = $('list-addresses');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/addresses').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No saved addresses yet.'); return; }
      box.innerHTML = j.items.map(function (a) {
        return '<div class="card" style="margin-bottom:0.7rem"><div class="card-body" style="display:flex;justify-content:space-between;gap:0.7rem;flex-wrap:wrap">' +
          '<div><strong>' + esc(a.label) + (a.is_default ? ' · default' : '') + '</strong><br>' +
          '<span class="muted">' + esc(a.address_line1) + (a.address_line2 ? ', ' + esc(a.address_line2) : '') + ', ' + esc(a.city) + ', ' + esc(a.state) + (a.country ? ', ' + esc(a.country) : '') + ' — ' + esc(a.pincode) + '</span></div>' +
          '<span><button class="btn btn-outline btn-sm" data-del-addr="' + a.id + '">Delete</button></span></div></div>';
      }).join('');
      box.querySelectorAll('[data-del-addr]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!confirm('Delete this address?')) return;
          req('DELETE', '/api/account/addresses/' + b.getAttribute('data-del-addr'))
            .then(loaders.addresses).catch(function (e) { alert(e.message); });
        });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  loaders.logos = function () {
    var box = $('list-logos');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/logos').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No logos uploaded yet.'); return; }
      box.innerHTML = j.items.map(function (l) {
        return '<div class="logo-card"><img src="/' + esc(l.file_path) + '" alt="' + esc(l.original_name) + '">' +
          '<span class="muted">' + esc(l.original_name) + '</span>' +
          '<button class="btn btn-outline btn-sm" data-del-logo="' + l.id + '">Remove</button></div>';
      }).join('');
      box.querySelectorAll('[data-del-logo]').forEach(function (b) {
        b.addEventListener('click', function () {
          req('DELETE', '/api/account/logos/' + b.getAttribute('data-del-logo'))
            .then(loaders.logos).catch(function (e) { alert(e.message); });
        });
      });
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  loaders.complaints = function () {
    var box = $('list-complaints');
    box.innerHTML = empty('Loading…');
    req('GET', '/api/account/complaints').then(function (j) {
      if (!j.items.length) { box.innerHTML = empty('No complaints — we hope you never need this.'); return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Complaint</th><th>Category</th><th>Subject</th><th>Status</th></tr></thead><tbody>' +
        j.items.map(function (c) {
          return '<tr><td>' + esc(c.complaint_no) + '</td><td>' + esc(c.category) + '</td><td>' + esc(c.subject) + '</td><td>' + badge(c.status) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function (e) { box.innerHTML = empty(e.message); });
  };

  loaders.profile = function () {};
  loaders.support = function () {};

  /* -------------------------------- forms -------------------------------- */

  function bindForm(formId, resultId, build, okMsg, done) {
    var form = $(formId);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"], button:not([type])');
      if (btn) btn.disabled = true;
      var res = $(resultId);
      var method = (form.getAttribute('data-method') || form.method || 'POST').toUpperCase();
      req(method, form.getAttribute('action') || location.pathname, build(form))
        .then(function (j) {
          if (res) { res.textContent = '✓ ' + (j.message || okMsg || 'Saved'); res.style.color = '#1c7a43'; res.style.fontWeight = '700'; }
          form.reset();
          if (done) done(j);
        })
        .catch(function (err) {
          if (res) { res.textContent = '✗ ' + err.message; res.style.color = '#a12b2b'; res.style.fontWeight = '700'; }
        })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }

  bindForm('address-form', 'addr-result', function (f) {
    var d = {};
    new FormData(f).forEach(function (v, k) { d[k] = v; });
    return d;
  }, 'Address saved.', function () { loaders.addresses(); });
  bindForm('profile-form', 'prof-result', function (f) {
    var d = {};
    new FormData(f).forEach(function (v, k) { d[k] = v; });
    return d;
  }, 'Profile updated.');

  /* ------------------------- avatar & UID helpers ------------------------ */

  var avatarForm = $('avatar-form');
  if (avatarForm) {
    avatarForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = avatarForm.querySelector('button[type="submit"], button:not([type])');
      if (btn) btn.disabled = true;
      var res = $('avatar-result');
      req('POST', '/api/account/me/avatar', new FormData(avatarForm), true)
        .then(function () { if (res) res.textContent = 'Photo updated — reload to see it.'; location.reload(); })
        .catch(function (err) { if (res) res.textContent = err.message; if (btn) btn.disabled = false; });
    });
    var removeAvatar = $('avatar-remove');
    if (removeAvatar) {
      removeAvatar.addEventListener('click', function () {
        if (!confirm('Remove your profile photo?')) return;
        req('DELETE', '/api/account/me/avatar').then(function () { location.reload(); })
          .catch(function (err) { alert(err.message); });
      });
    }
  }

  var usernameInput = $('profile-username');
  var usernameHint = $('username-hint');
  if (usernameInput && usernameHint) {
    var timer = null;
    usernameInput.addEventListener('input', function () {
      clearTimeout(timer);
      var value = usernameInput.value.trim();
      if (!value) { usernameHint.textContent = 'Optional — leave blank to keep no username.'; return; }
      timer = setTimeout(function () {
        req('GET', '/api/account/username-available?u=' + encodeURIComponent(value))
          .then(function (j) {
            usernameHint.textContent = j.available ? '✓ Username is available.' : ('✗ ' + (j.reason || 'Username is not available.'));
          })
          .catch(function () { usernameHint.textContent = ''; });
      }, 400);
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    btn.addEventListener('click', function () {
      var value = btn.getAttribute('data-copy') || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () {
          var old = btn.textContent;
          btn.textContent = 'Copied';
          setTimeout(function () { btn.textContent = old; }, 1500);
        });
      }
    });
  });
  bindForm('support-form', 'sup-result', function (f) {
    var d = {};
    new FormData(f).forEach(function (v, k) { d[k] = v; });
    return d;
  }, 'Message sent.');

  // Complaint: map order reference → orderId
  var complaintForm = $('complaint-form');
  if (complaintForm) {
    complaintForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var ref = complaintForm.orderRef.value.trim();
      var payload = {
        category: complaintForm.category.value,
        subject: complaintForm.subject.value,
        description: complaintForm.description.value,
      };
      var proceed = function () {
        req('POST', '/api/account/complaints', payload).then(function (j) {
          $('cmp-result').textContent = '✓ Complaint ' + j.complaintNo + ' recorded.';
          $('cmp-result').style.color = '#1c7a43';
          complaintForm.reset();
          loaders.complaints();
        }).catch(function (err) {
          $('cmp-result').textContent = '✗ ' + err.message;
          $('cmp-result').style.color = '#a12b2b';
        });
      };
      if (!ref) return proceed();
      req('GET', '/api/account/orders').then(function (j) {
        var found = (j.items || []).find(function (o) { return o.order_number.toLowerCase() === ref.toLowerCase(); });
        if (!found) { $('cmp-result').textContent = '✗ Order ' + ref + ' not found — leave blank or check the number.'; return; }
        payload.orderId = found.id;
        proceed();
      }).catch(function (err) { alert(err.message); });
    });
  }

  // Multipart forms (payment proof, logo upload)
  function bindMultipart(formId, resultId, url, okMsg, done) {
    var form = $(formId);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"], button:not([type])');
      if (btn) btn.disabled = true;
      var fd = new FormData(form);
      var res = $(resultId);
      req('POST', url, fd, true).then(function (j) {
        if (res) { res.textContent = '✓ ' + (j.message || okMsg); res.style.color = '#1c7a43'; res.style.fontWeight = '700'; }
        form.reset();
        if (done) done(j);
      }).catch(function (err) {
        if (res) { res.textContent = '✗ ' + err.message; res.style.color = '#a12b2b'; res.style.fontWeight = '700'; }
      }).then(function () { if (btn) btn.disabled = false; });
    });
  }
  bindMultipart('payment-form', 'pay-result', '/api/account/payments', 'Payment proof submitted.', loaders.payments);
  bindMultipart('logo-form', 'logo-result', '/api/account/logos', 'Logo uploaded.', loaders.logos);

  /* --------------------------- profile postal label --------------------------- */
  (function () {
    var form = $('profile-form');
    var label = $('profile-pincode-label');
    if (!form || !label) return;
    var country = form.querySelector('[name="country"]');
    function syncPostalLabel() {
      var name = country ? String(country.value || '').trim().toLowerCase() : '';
      label.textContent = name === 'india' || name === 'in' ? 'PIN Code' : 'Postal Code';
    }
    if (country) {
      country.addEventListener('input', syncPostalLabel);
      country.addEventListener('change', syncPostalLabel);
    }
    syncPostalLabel();
  })();

  /* ------------------- dependent address country/state/postal ------------------- */
  (function () {
    var form = $('address-form');
    if (!form) return;
    var country = $('address-country');
    var stateSelect = $('address-state-select');
    var stateManual = $('address-state-manual');
    var stateHelp = $('address-state-help');
    var pinLabel = $('address-pincode-label');
    var pinInput = $('address-pincode');
    var pinHelp = $('address-pincode-help');
    if (!country || !stateSelect || !stateManual) return;

    function applyPostal(rule, countryName) {
      if (!rule) return;
      if (pinLabel) pinLabel.textContent = rule.label + ' *';
      if (pinInput) {
        pinInput.setAttribute('maxlength', String(rule.maxLength || 20));
        if (rule.pattern) pinInput.setAttribute('pattern', rule.pattern); else pinInput.removeAttribute('pattern');
        if (rule.inputMode) pinInput.setAttribute('inputmode', rule.inputMode); else pinInput.removeAttribute('inputmode');
        pinInput.setAttribute('placeholder', rule.example || '');
      }
      if (pinHelp) {
        pinHelp.textContent = rule.label === 'PIN Code'
          ? 'Enter the 6-digit Indian PIN Code for your delivery post office or locality.'
          : 'Enter the postal code used for your delivery area in ' + (countryName || 'the selected country') + '.';
      }
    }

    function showManual(message) {
      stateSelect.innerHTML = '<option value="">Select state / province</option>';
      stateSelect.hidden = true;
      stateSelect.disabled = true;
      stateSelect.required = false;
      stateManual.hidden = false;
      stateManual.disabled = false;
      stateManual.required = true;
      stateManual.value = '';
      if (stateHelp) stateHelp.textContent = message;
    }

    function showList(states) {
      stateSelect.innerHTML = '<option value="">Select state / province</option>';
      states.forEach(function (name) {
        var o = document.createElement('option');
        o.value = name;
        o.textContent = name;
        stateSelect.appendChild(o);
      });
      stateSelect.value = '';
      stateSelect.hidden = false;
      stateSelect.disabled = false;
      stateSelect.required = true;
      stateManual.hidden = true;
      stateManual.disabled = true;
      stateManual.required = false;
      stateManual.value = '';
      if (stateHelp) stateHelp.textContent = 'States and provinces loaded for the selected country.';
    }

    var seq = 0;
    function loadStates() {
      var option = country.options[country.selectedIndex];
      if (!option) return;
      var code = option.getAttribute('data-code') || '';
      var countryName = option.textContent || '';
      var mine = ++seq;
      // Changing country clears any previous state from the old country.
      stateSelect.value = '';
      stateManual.value = '';
      stateSelect.disabled = true;
      stateManual.disabled = true;
      if (stateHelp) stateHelp.textContent = 'Loading states and provinces…';
      fetch('/api/geo/states?country=' + encodeURIComponent(code), {
        credentials: 'same-origin', headers: { Accept: 'application/json' },
      }).then(function (r) {
        if (!r.ok) throw new Error('State lookup failed');
        return r.json();
      }).then(function (data) {
        if (mine !== seq) return;
        applyPostal(data.postal, countryName);
        if (data.states && data.states.length) showList(data.states);
        else showManual('No state list is available for ' + countryName + '. Enter the state, province or region manually.');
      }).catch(function () {
        if (mine !== seq) return;
        showManual('The state list could not be loaded. Enter the state, province or region manually.');
      });
    }

    country.addEventListener('change', loadStates);
    form.addEventListener('reset', function () { setTimeout(loadStates, 0); });
    loadStates();
  })();

  /* -------------------------------- start -------------------------------- */

  var start = (location.hash || '').slice(1) || ($('dash-boot') && $('dash-boot').value) || 'overview';
  selectTab(start);
})();
