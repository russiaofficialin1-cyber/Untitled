/**
 * KRYOFALCON public site behaviour.
 * CSP-safe: no inline handlers — everything is delegated from data-* attributes.
 */
(function () {
  'use strict';

  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function post(url, data) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf() },
      body: JSON.stringify(data || {}),
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok || j.ok === false) throw new Error(j.error || 'Request failed (' + r.status + ')');
        return j;
      });
    });
  }
  window.kfyPost = post;

  function showResult(el, text, ok) {
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? '#1c7a44' : '#a12b2b';
    el.style.fontWeight = '700';
    el.style.fontSize = '0.88rem';
  }

  function formData(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) { out[k] = v; });
    return out;
  }

  /* --------------------------- delegated actions -------------------------- */

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'nav-toggle') {
      var nav = document.getElementById('kfy-nav');
      if (nav) {
        var opened = nav.classList.toggle('open');
        el.setAttribute('aria-expanded', String(opened));
      }
      return;
    }

    if (action === 'swap-image') {
      var main = document.querySelector('.card-media img');
      if (main) main.src = el.getAttribute('data-src');
      return;
    }

    if (action === 'add-to-cart') {
      e.preventDefault();
      var qtyInput = document.getElementById('qty');
      var qty = qtyInput ? Number(qtyInput.value) : 100;
      var pid = Number(el.getAttribute('data-product'));
      el.disabled = true;
      post('/api/cart/items', { productId: pid, quantity: qty })
        .then(function (j) { el.textContent = '✓ Added to cart'; el.disabled = false; alert(j.message || 'Added to your cart.'); })
        .catch(function (err) {
          el.disabled = false;
          if (/sign in|log in|401/i.test(err.message)) location.href = '/login?next=' + encodeURIComponent(location.pathname);
          else alert(err.message);
        });
      return;
    }

    if (action === 'favourite') {
      e.preventDefault();
      var fid = el.getAttribute('data-product');
      post('/api/favourites/' + fid, {})
        .then(function () { el.textContent = '♥ Saved'; })
        .catch(function (err) {
          if (/sign in|log in|401/i.test(err.message)) location.href = '/login?next=' + encodeURIComponent(location.pathname);
          else alert(err.message);
        });
      return;
    }

    if (action === 'logout') {
      e.preventDefault();
      var f = document.createElement('form');
      f.method = 'POST';
      f.action = el.getAttribute('data-href') || '/logout';
      document.body.appendChild(f);
      f.submit();
      return;
    }
  });

  /* ------------------------- select → hidden field sync ------------------------- */

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    var targetId = el.getAttribute('data-sync-target');
    if (!targetId) return;
    var target = document.getElementById(targetId);
    if (target) target.value = el.value;
  });

  /* -------------------------------- forms -------------------------------- */

  document.addEventListener('submit', function (e) {
    var form = e.target;

    if (form.id === 'enquiry-form') {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"], button:not([type])');
      if (btn) btn.disabled = true;
      var data = formData(form);
      data.type = data.type || 'general';
      post('/enquiry', data)
        .then(function (j) {
          showResult(document.getElementById('enquiry-result'),
            '✓ ' + j.message + (j.reference ? ' Ref: ' + j.reference : ''), true);
          form.reset();
        })
        .catch(function (err) {
          showResult(document.getElementById('enquiry-result'), '✗ ' + err.message, false);
        })
        .then(function () { if (btn) btn.disabled = false; });
      return;
    }

    if (form.id === 'contact-form') {
      e.preventDefault();
      var cbtn = form.querySelector('button[type="submit"], button:not([type])');
      if (cbtn) cbtn.disabled = true;
      post('/contact', formData(form))
        .then(function (j) {
          showResult(document.getElementById('contact-result'), '✓ ' + j.message, true);
          form.reset();
        })
        .catch(function (err) {
          showResult(document.getElementById('contact-result'), '✗ ' + err.message, false);
        })
        .then(function () { if (cbtn) cbtn.disabled = false; });
      return;
    }

    // Every regular form on the site posts normally (HTML) unless marked ajax.
    if (form.hasAttribute('data-ajax')) {
      e.preventDefault();
      var fbtn = form.querySelector('button[type="submit"]');
      if (fbtn) fbtn.disabled = true;
      post(form.getAttribute('action'), formData(form))
        .then(function (j) {
          if (j.redirect) location.href = j.redirect;
          else location.reload();
        })
        .catch(function (err) {
          var box = form.querySelector('[data-form-error]');
          if (box) { box.textContent = err.message; box.hidden = false; }
          else alert(err.message);
          if (fbtn) fbtn.disabled = false;
        });
    }
  });
})();
