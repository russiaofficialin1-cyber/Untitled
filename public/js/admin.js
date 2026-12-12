/**
 * KRYOFALCON Admin Panel behaviour.
 * - Injects the CSRF token into every classic form post (double-submit cookie).
 * - Confirmation dialogs for destructive actions.
 * - Flash dismissal, sidebar burger, simple tab groups.
 */
(function () {
  'use strict';

  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  /* ------------------------------ CSRF injection ------------------------- */
  function injectCsrf(root) {
    (root || document).querySelectorAll('form').forEach(function (form) {
      if (form.hasAttribute('data-no-csrf')) return;
      if ((form.method || 'get').toLowerCase() === 'get') return;
      if (form.querySelector('input[name="_csrf"]')) return;
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = '_csrf';
      input.value = csrf();
      form.appendChild(input);
    });
  }
  injectCsrf(document);

  // Re-inject when new forms appear (e.g. after partial DOM updates).
  if (window.MutationObserver) {
    new MutationObserver(function (muts) {
      var added = false;
      muts.forEach(function (m) { if (m.addedNodes && m.addedNodes.length) added = true; });
      if (added) injectCsrf(document);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------------------- confirm dialogs -------------------------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    var msg = form.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) {
      e.preventDefault();
      return;
    }
    var btn = form.querySelector('button[type="submit"]:not([disabled])');
    if (btn && form.hasAttribute('data-busy')) {
      btn.disabled = true;
      var original = btn.textContent;
      btn.textContent = 'Working…';
      setTimeout(function () { btn.disabled = false; btn.textContent = original; }, 6000);
    }
  });

  /* --------------------------------- UI --------------------------------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'admin-burger') {
      var side = document.getElementById('admin-sidebar');
      if (side) side.classList.toggle('open');
      return;
    }
    if (action === 'dismiss-flash') {
      var flash = el.closest('.admin-flash');
      if (flash) flash.remove();
      return;
    }
    if (action === 'atab') {
      var name = el.getAttribute('data-atab');
      document.querySelectorAll('[data-atab]').forEach(function (b) {
        b.classList.toggle('active', b === el);
      });
      document.querySelectorAll('[data-apanel]').forEach(function (p) {
        p.hidden = p.getAttribute('data-apanel') !== name;
      });
      return;
    }
    if (action === 'qitem-add') {
      var qtbody = document.getElementById('qitem-rows');
      if (!qtbody) return;
      var qrow = document.createElement('tr');
      qrow.innerHTML =
        '<td><input name="item_desc[]" required placeholder="line item"></td>' +
        '<td><select name="item_size[]"><option value="">—</option></select></td>' +
        '<td><input type="number" name="item_qty[]" min="1" value="100"></td>' +
        '<td><input type="number" step="0.01" name="item_price[]" value="0"></td>' +
        '<td><input name="item_label[]"></td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-action="qitem-remove">✕</button></td>';
      // clone size options from the first existing row
      var firstSizes = qtbody.querySelector('select[name="item_size[]"]');
      if (firstSizes) qrow.querySelector('select').innerHTML = firstSizes.innerHTML;
      qtbody.appendChild(qrow);
      return;
    }
    if (action === 'qitem-remove') {
      var qr = el.closest('tr');
      var tb2 = document.getElementById('qitem-rows');
      if (qr && tb2 && tb2.querySelectorAll('tr').length > 1) qr.remove();
      else if (qr) qr.querySelectorAll('input').forEach(function (i) { i.value = ''; });
      return;
    }
    if (action === 'verify-payment') {
      var pid = el.getAttribute('data-id');
      var decision = el.getAttribute('data-decision');
      var note = decision === 'rejected' ? (prompt('Rejection note:') || '') : '';
      if (decision === 'rejected' && !note) return;
      if (decision === 'verified' && !confirm('Verify this payment against your records? This can unlock production.')) return;
      el.disabled = true;
      fetch('/admin/payments/' + pid + '/verify', {
        method: 'POST',
        headers: { 'x-csrf-token': csrf(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: decision, note: note }),
      })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, b: j }; }); })
        .then(function (res) {
          if (res.s >= 400 || res.b.ok === false) throw new Error(res.b.error || 'Failed');
          location.reload();
        })
        .catch(function (err) { el.disabled = false; alert(err.message); });
      return;
    }

    if (action === 'tc-edit') {
      var tmap = { 'tc-id': 'id', 'tc-name': 'name', 'tc-slug': 'slug', 'tc-desc': 'desc', 'tc-sort': 'sort' };
      Object.keys(tmap).forEach(function (id) {
        var input = document.getElementById(id);
        if (input) input.value = el.getAttribute('data-' + tmap[id]);
      });
      var tc = document.getElementById('tc-id');
      if (tc && tc.form) tc.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'tc-reset') {
      var tf = document.getElementById('tc-id') && document.getElementById('tc-id').form;
      if (tf) tf.reset();
      var tcid = document.getElementById('tc-id');
      if (tcid) tcid.value = '';
      return;
    }

    if (action === 'coupon-edit') {
      var cmap = { 'c-id': 'id', 'c-code': 'code', 'c-desc': 'desc', 'c-type': 'type', 'c-value': 'value', 'c-min': 'min', 'c-max': 'max', 'c-from': 'from', 'c-until': 'until', 'c-active': 'active' };
      Object.keys(cmap).forEach(function (id) {
        var input = document.getElementById(id);
        if (input) input.value = el.getAttribute('data-' + cmap[id]);
      });
      var cform = document.getElementById('coupon-form');
      var ctitle = document.getElementById('coupon-form-title');
      if (ctitle) ctitle.textContent = 'Edit coupon ' + el.getAttribute('data-code');
      if (cform) cform.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'coupon-reset') {
      var cf = document.getElementById('coupon-form');
      if (cf) cf.reset();
      var cid = document.getElementById('c-id');
      if (cid) cid.value = '';
      var ct = document.getElementById('coupon-form-title');
      if (ct) ct.textContent = 'Create coupon';
      return;
    }

    if (action === 'size-edit') {
      var map = { 'size-id': 'id', 'f-name': 'name', 'f-slug': 'slug', 'f-volume': 'volume', 'f-badge': 'badge', 'f-lw': 'lw', 'f-lh': 'lh', 'f-bleed': 'bleed', 'f-safe': 'safe', 'f-spec': 'spec', 'f-specnote': 'specnote', 'f-carton': 'carton', 'f-sort': 'sort', 'f-active': 'active' };
      Object.keys(map).forEach(function (id) {
        var input = document.getElementById(id);
        if (input) input.value = el.getAttribute('data-' + map[id]);
      });
      var form = document.getElementById('size-id') && document.getElementById('size-id').form;
      if (form) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'size-reset') {
      var frm = document.getElementById('size-id') && document.getElementById('size-id').form;
      if (frm) { frm.reset(); document.getElementById('size-id').value = ''; }
      return;
    }

    if (action === 'slab-add') {
      var tbody = document.getElementById('slab-rows');
      if (!tbody) return;
      var idx = tbody.querySelectorAll('tr').length;
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><input type="number" name="slabs[' + idx + '][min_qty]" required></td>' +
        '<td><input type="number" name="slabs[' + idx + '][max_qty]"></td>' +
        '<td><input type="number" step="0.01" name="slabs[' + idx + '][unit_price]"></td>' +
        '<td><input type="number" step="0.01" name="slabs[' + idx + '][carton_price]"></td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-action="slab-remove">✕</button></td>';
      tbody.appendChild(tr);
      return;
    }
    if (action === 'slab-remove') {
      var row = el.closest('tr');
      if (row) row.remove();
      var tb = document.getElementById('slab-rows');
      if (tb) {
        Array.prototype.forEach.call(tb.querySelectorAll('tr'), function (r, i) {
          r.querySelectorAll('input').forEach(function (inp) {
            inp.name = inp.name.replace(/slabs\[\d+\]/, 'slabs[' + i + ']');
          });
        });
      }
      return;
    }

    /* -------------------- delivery zones & cities -------------------- */
    if (action === 'z-edit') {
      setVal('z-id', el.getAttribute('data-id'));
      setVal('z-name', el.getAttribute('data-name'));
      setVal('z-slug', el.getAttribute('data-slug'));
      setVal('z-desc', el.getAttribute('data-desc'));
      setVal('z-min', el.getAttribute('data-min'));
      setVal('z-max', el.getAttribute('data-max'));
      setVal('z-sort', el.getAttribute('data-sort'));
      setVal('z-active', el.getAttribute('data-active'));
      var zf = document.getElementById('z-name'); if (zf) zf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'z-reset') {
      ['z-id', 'z-name', 'z-slug', 'z-desc', 'z-min', 'z-max', 'z-sort'].forEach(function (i) { setVal(i, ''); });
      setVal('z-active', '1');
      return;
    }
    if (action === 'c-edit') {
      setVal('c-id', el.getAttribute('data-id'));
      setVal('c-name', el.getAttribute('data-name'));
      setVal('c-slug', el.getAttribute('data-slug'));
      setVal('c-state', el.getAttribute('data-state'));
      setVal('c-zone', el.getAttribute('data-zone'));
      var cf = document.getElementById('c-name'); if (cf) cf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'c-reset') {
      ['c-id', 'c-name', 'c-slug', 'c-state', 'c-zone'].forEach(function (i) { setVal(i, ''); });
      setVal('c-state', 'Uttar Pradesh');
      return;
    }

    /* -------------------- distributors -------------------- */
    if (action === 'd-edit') {
      var dmap = { 'd-id': 'id', 'd-business': 'business', 'd-owner': 'owner', 'd-email': 'email',
        'd-phone': 'phone', 'd-city': 'city', 'd-state': 'state', 'd-pincode': 'pincode',
        'd-gstin': 'gstin', 'd-credit': 'credit', 'd-status': 'status', 'd-address': 'address', 'd-notes': 'notes' };
      Object.keys(dmap).forEach(function (id) { setVal(id, el.getAttribute('data-' + dmap[id]) || ''); });
      var df = document.getElementById('d-business'); if (df) df.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'd-reset') {
      ['d-id', 'd-business', 'd-owner', 'd-email', 'd-phone', 'd-city', 'd-pincode', 'd-gstin', 'd-credit', 'd-address', 'd-notes'].forEach(function (i) { setVal(i, ''); });
      setVal('d-state', 'Uttar Pradesh'); setVal('d-status', 'enquiry');
      return;
    }

    /* -------------------- customers / CRM / documents -------------------- */
    if (action === 'customer-status') {
      var cid = el.getAttribute('data-id');
      postJSON('/admin/customers/' + cid + '/status', { status: el.getAttribute('data-status') }, el);
      return;
    }
    if (action === 'lead-update') {
      var lid = el.getAttribute('data-id');
      var stageSel = document.querySelector('[data-lead-stage="' + lid + '"]');
      var assignSel = document.querySelector('[data-lead-assignee="' + lid + '"]');
      var fu = document.querySelector('[data-lead-followup="' + lid + '"]');
      postJSON('/admin/crm/leads/' + lid, {
        stage: stageSel ? stageSel.value : '',
        assignedTo: assignSel ? assignSel.value : '',
        nextFollowup: fu ? fu.value : '',
      }, el);
      return;
    }
    if (action === 'doc-verify') {
      var did = el.getAttribute('data-id');
      var dsel = document.querySelector('[data-doc-id="' + did + '"]');
      postJSON('/admin/dealers/documents/' + did + '/verify', { status: dsel ? dsel.value : 'pending' }, el);
      return;
    }

    /* -------------------- CMS: pages & menus -------------------- */
    if (action === 'page-status') {
      postJSON('/admin/cms/' + el.getAttribute('data-id') + '/status',
        { status: el.getAttribute('data-status') }, el);
      return;
    }
    if (action === 'm-edit') {
      setVal('m-id', el.getAttribute('data-id'));
      setVal('m-location', el.getAttribute('data-location'));
      setVal('m-label', el.getAttribute('data-label'));
      setVal('m-url', el.getAttribute('data-url'));
      setVal('m-sort', el.getAttribute('data-sort'));
      var mf = document.getElementById('m-label'); if (mf) mf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'm-reset') {
      ['m-id', 'm-label', 'm-url', 'm-sort'].forEach(function (i) { setVal(i, ''); });
      setVal('m-location', 'header'); setVal('m-sort', '0');
      return;
    }

    /* -------------------- CMS: media (banners / posters) -------------------- */
    if (action === 'b-edit') {
      setVal('b-id', el.getAttribute('data-id'));
      setVal('b-title', el.getAttribute('data-title'));
      setVal('b-subtitle', el.getAttribute('data-subtitle'));
      setVal('b-link', el.getAttribute('data-link'));
      setVal('b-cta', el.getAttribute('data-cta'));
      setVal('b-location', el.getAttribute('data-location'));
      setVal('b-status', el.getAttribute('data-status'));
      setVal('b-sort', el.getAttribute('data-sort'));
      var bf = document.getElementById('b-title'); if (bf) bf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'b-reset') {
      ['b-id', 'b-title', 'b-subtitle', 'b-link', 'b-cta', 'b-publish', 'b-expire'].forEach(function (i) { setVal(i, ''); });
      setVal('b-location', 'home_hero'); setVal('b-status', 'draft'); setVal('b-sort', '0');
      return;
    }
    if (action === 'p-edit') {
      setVal('p-id', el.getAttribute('data-id'));
      setVal('p-title', el.getAttribute('data-title'));
      setVal('p-desc', el.getAttribute('data-desc'));
      setVal('p-link', el.getAttribute('data-link'));
      setVal('p-placement', el.getAttribute('data-placement'));
      setVal('p-status', el.getAttribute('data-status'));
      setVal('p-sort', el.getAttribute('data-sort'));
      var pf = document.getElementById('p-title'); if (pf) pf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'p-reset') {
      ['p-id', 'p-title', 'p-desc', 'p-link', 'p-publish', 'p-expire'].forEach(function (i) { setVal(i, ''); });
      setVal('p-placement', 'gallery'); setVal('p-status', 'draft'); setVal('p-sort', '0');
      return;
    }

    /* -------------------- CMS: founders / FAQ / socials / contacts -------------------- */
    if (action === 'f-edit') {
      setVal('f-id', el.getAttribute('data-id'));
      setVal('f-name', el.getAttribute('data-name'));
      setVal('f-designation', el.getAttribute('data-designation'));
      setVal('f-description', el.getAttribute('data-description'));
      setVal('f-sort', el.getAttribute('data-sort'));
      setVal('f-status', el.getAttribute('data-status'));
      var ff = document.getElementById('f-name'); if (ff) ff.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'f-reset') {
      ['f-id', 'f-name', 'f-designation', 'f-description'].forEach(function (i) { setVal(i, ''); });
      setVal('f-sort', '0'); setVal('f-status', 'published');
      return;
    }
    if (action === 'q-edit') {
      setVal('q-id', el.getAttribute('data-id'));
      setVal('q-category', el.getAttribute('data-category'));
      setVal('q-question', el.getAttribute('data-question'));
      setVal('q-answer', el.getAttribute('data-answer'));
      setVal('q-sort', el.getAttribute('data-sort'));
      setVal('q-status', el.getAttribute('data-status'));
      var qf = document.getElementById('q-question'); if (qf) qf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'q-reset') {
      ['q-id', 'q-question', 'q-answer'].forEach(function (i) { setVal(i, ''); });
      setVal('q-category', 'General'); setVal('q-sort', '0'); setVal('q-status', 'published');
      return;
    }
    if (action === 's-edit') {
      setVal('s-id', el.getAttribute('data-id'));
      setVal('s-platform', el.getAttribute('data-platform'));
      setVal('s-icon', el.getAttribute('data-icon'));
      setVal('s-url', el.getAttribute('data-url'));
      setVal('s-sort', el.getAttribute('data-sort'));
      var sa = document.getElementById('s-active'); if (sa) sa.checked = el.getAttribute('data-active') === '1';
      var sf = document.getElementById('s-platform'); if (sf) sf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 's-reset') {
      ['s-id', 's-platform', 's-icon', 's-url'].forEach(function (i) { setVal(i, ''); });
      setVal('s-sort', '0');
      var sa2 = document.getElementById('s-active'); if (sa2) sa2.checked = true;
      return;
    }
    if (action === 'n-edit') {
      setVal('n-id', el.getAttribute('data-id'));
      setVal('n-label', el.getAttribute('data-label'));
      setVal('n-number', el.getAttribute('data-number'));
      setVal('n-whatsapp', el.getAttribute('data-whatsapp'));
      setVal('n-sort', el.getAttribute('data-sort'));
      var na = document.getElementById('n-active'); if (na) na.checked = el.getAttribute('data-active') === '1';
      var nf = document.getElementById('n-label'); if (nf) nf.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'n-reset') {
      ['n-id', 'n-label', 'n-number', 'n-whatsapp'].forEach(function (i) { setVal(i, ''); });
      setVal('n-sort', '0');
      var na2 = document.getElementById('n-active'); if (na2) na2.checked = true;
      return;
    }

    /* -------------------- compliance documents -------------------- */
    if (action === 'comp-status') {
      var csSel = document.querySelector('[data-comp-status="' + el.getAttribute('data-id') + '"]');
      postJSON('/admin/compliance/' + el.getAttribute('data-id') + '/status',
        { status: csSel ? csSel.value : 'draft' }, el);
      return;
    }
    if (action === 'comp-edit') {
      setVal('doc-id', el.getAttribute('data-id'));
      setVal('doc-category', el.getAttribute('data-category'));
      setVal('doc-title', el.getAttribute('data-title'));
      setVal('doc-licence', el.getAttribute('data-licence'));
      setVal('doc-authority', el.getAttribute('data-authority'));
      setVal('doc-issue', el.getAttribute('data-issue'));
      setVal('doc-expiry', el.getAttribute('data-expiry'));
      setVal('doc-status', el.getAttribute('data-status'));
      setVal('doc-vnote', el.getAttribute('data-vnote'));
      var dp = document.getElementById('doc-public'); if (dp) dp.checked = el.getAttribute('data-public') === '1';
      var dt = document.getElementById('doc-title'); if (dt) dt.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'doc-reset') {
      ['doc-id', 'doc-title', 'doc-licence', 'doc-authority', 'doc-issue', 'doc-expiry', 'doc-vnote', 'doc-notes'].forEach(function (i) { setVal(i, ''); });
      setVal('doc-status', 'draft');
      var dp2 = document.getElementById('doc-public'); if (dp2) dp2.checked = false;
      return;
    }

    /* -------------------- admin accounts & 2FA -------------------- */
    if (action === 'a-edit') {
      setVal('a-id', el.getAttribute('data-id'));
      setVal('a-email', el.getAttribute('data-email'));
      setVal('a-name', el.getAttribute('data-name'));
      setVal('a-status', el.getAttribute('data-status'));
      setVal('a-password', '');
      var af = document.getElementById('a-email'); if (af) af.scrollIntoView({ block: 'center' });
      return;
    }
    if (action === 'a-reset') {
      ['a-id', 'a-email', 'a-name', 'a-password'].forEach(function (i) { setVal(i, ''); });
      setVal('a-status', 'active');
      return;
    }
    if (action === 'assign-role') {
      var arSel = document.querySelector('[data-admin-role="' + el.getAttribute('data-id') + '"]');
      postJSON('/admin/users/' + el.getAttribute('data-id') + '/roles',
        { role_id: arSel ? arSel.value : '' }, el);
      return;
    }
    if (action === 'admin-status') {
      postJSON('/admin/users/' + el.getAttribute('data-id') + '/status',
        { status: el.getAttribute('data-status') }, el);
      return;
    }
    if (action === '2fa-setup') {
      el.disabled = true;
      fetch('/admin/users/' + el.getAttribute('data-id') + '/2fa/setup', {
        method: 'POST',
        headers: { 'x-csrf-token': csrf(), 'Content-Type': 'application/json' },
        body: '{}',
      })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.status >= 400 || res.body.ok === false) throw new Error(res.body.error || 'Setup failed');
          var panel = document.getElementById('twofa-panel');
          var secret = document.getElementById('twofa-secret');
          var qr = document.getElementById('twofa-qr');
          if (secret) secret.textContent = res.body.secret || '';
          if (qr && res.body.qr) qr.src = res.body.qr;
          if (panel) { panel.style.display = 'block'; panel.scrollIntoView({ block: 'center' }); }
          flash('Scan the QR code (or enter the secret), then confirm with your 6-digit code.');
        })
        .catch(function (err) { flash(err.message, true); })
        .then(function () { el.disabled = false; });
      return;
    }
    if (action === '2fa-confirm' || action === '2fa-disable') {
      var setupBtn = document.querySelector('[data-action="2fa-setup"]');
      var selfId = setupBtn ? setupBtn.getAttribute('data-id') : '';
      if (!selfId) return;
      if (action === '2fa-disable') {
        if (!confirm('Disable two-factor authentication on your account?')) return;
        postJSON('/admin/users/' + selfId + '/2fa/disable', {}, el);
        return;
      }
      var codeEl = document.getElementById('twofa-code');
      postJSON('/admin/users/' + selfId + '/2fa/confirm', { code: codeEl ? codeEl.value : '' }, el);
      return;
    }

    if (action === 'email-test') {
      el.disabled = true;
      var prev = el.textContent;
      el.textContent = 'Sending…';
      fetch('/admin/settings/email/test', {
        method: 'POST',
        headers: { 'x-csrf-token': csrf(), 'Content-Type': 'application/json' },
        body: '{}',
      })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.status >= 400 || res.body.ok === false) throw new Error(res.body.error || 'Test failed');
          flash(res.body.message || 'Test email sent.');
        })
        .catch(function (err) { flash(err.message, true); })
        .then(function () { el.disabled = false; el.textContent = prev; });
      return;
    }

    if (action === 'copy') {
      var text = el.getAttribute('data-copy') || '';
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      el.textContent = 'Copied!';
      setTimeout(function () { el.textContent = 'Copy'; }, 1400);
      return;
    }
  });

  // Native multipart posts: the body is not parsed when the CSRF check runs,
  // so append the token to the action URL (server accepts ?_csrf=).
  Array.prototype.forEach.call(document.querySelectorAll('form'), function (f) {
    if ((f.getAttribute('method') || '').toUpperCase() !== 'POST') return;
    if (f.getAttribute('enctype') !== 'multipart/form-data') return;
    if (f.hasAttribute('data-fetch')) return; // fetch sends the header instead
    f.action = f.action + (f.action.indexOf('?') > -1 ? '&' : '?') + '_csrf=' + encodeURIComponent(csrf());
  });

  /* -------------------- fetch-based forms (JSON responses) -------------------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.hasAttribute('data-fetch')) return;
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    var isMultipart = form.enctype === 'multipart/form-data';
    var opts = {
      method: (form.getAttribute('method') || 'POST').toUpperCase(),
      headers: { 'x-csrf-token': csrf() },
    };
    if (isMultipart) opts.body = new FormData(form);
    else {
      opts.headers['Content-Type'] = 'application/json';
      var obj = {};
      new FormData(form).forEach(function (v, k) { setPath(obj, k, v); });
      opts.body = JSON.stringify(obj);
    }
    fetch(form.action, opts)
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status >= 400 || res.body.ok === false) throw new Error(res.body.error || 'Request failed');
        var msg = res.body.message || res.body.ok && 'Saved';
        if (form.hasAttribute('data-stay')) { flash(msg); setTimeout(function () { location.reload(); }, 700); }
        else if (res.body.redirect) location.href = res.body.redirect;
        else location.reload();
      })
      .catch(function (err) { flash(err.message, true); })
      .then(function () { if (btn) btn.disabled = false; });
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-post]');
    if (!el) return;
    e.preventDefault();
    if (el.getAttribute('data-confirm') && !window.confirm(el.getAttribute('data-confirm'))) return;
    el.disabled = true;
    fetch(el.getAttribute('data-post'), {
      method: 'POST',
      headers: { 'x-csrf-token': csrf(), 'Content-Type': 'application/json' },
      body: el.getAttribute('data-body') || '{}',
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status >= 400 || res.body.ok === false) throw new Error(res.body.error || 'Request failed');
        if (res.body.redirect) location.href = res.body.redirect;
        else location.reload();
      })
      .catch(function (err) { el.disabled = false; flash(err.message, true); });
  });

  // Expands bracket form keys: slabs[0][min_qty] → obj.slabs[0].min_qty
  function setPath(obj, key, value) {
    if (key.indexOf('[') < 0) {
      if (obj[key] !== undefined) {
        if (!Array.isArray(obj[key])) obj[key] = [obj[key]];
        obj[key].push(value);
      } else obj[key] = value;
      return;
    }
    var tokens = key.replace(/\]/g, '').split(/\[/);
    var cur = obj;
    for (var i = 0; i < tokens.length - 1; i++) {
      var t = tokens[i];
      var nextIsIndex = /^\d+$/.test(tokens[i + 1]);
      if (t === '') { // array continuation
        if (!Array.isArray(cur)) return;
        cur = cur[nextIsIndex ? cur.length - 1 : cur.length - 1];
        continue;
      }
      if (cur[t] === undefined) cur[t] = nextIsIndex ? [] : {};
      cur = cur[t];
    }
    var last = tokens[tokens.length - 1];
    if (Array.isArray(cur)) {
      if (last === '') cur.push(value);
      else cur[parseInt(last, 10)] = value;
    } else {
      if (cur[last] !== undefined) {
        if (!Array.isArray(cur[last])) cur[last] = [cur[last]];
        cur[last].push(value);
      } else cur[last] = value;
    }
  }

  function setVal(id, v) {
    var el = document.getElementById(id);
    if (el) el.value = v == null ? '' : v;
  }

  function postJSON(url, body, btn) {
    if (btn) btn.disabled = true;
    fetch(url, {
      method: 'POST',
      headers: { 'x-csrf-token': csrf(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status >= 400 || res.body.ok === false) throw new Error(res.body.error || 'Request failed');
        flash(res.body.message || 'Saved');
        setTimeout(function () { location.reload(); }, 500);
      })
      .catch(function (err) { if (btn) btn.disabled = false; flash(err.message, true); });
  }

  function flash(text, isErr) {
    var d = document.createElement('div');
    d.className = 'admin-flash ' + (isErr ? 'admin-flash-error' : 'admin-flash-success');
    d.innerHTML = '<span></span><button data-action="dismiss-flash">×</button>';
    d.firstChild.textContent = text || 'Done';
    var main = document.querySelector('.admin-main');
    if (main) main.insertBefore(d, main.firstChild);
    setTimeout(function () { d.remove(); }, 4000);
  }
})();
