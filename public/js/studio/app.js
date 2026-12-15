/**
 * KRYOFALCON Design Studio — application controller.
 * Manages spec state, undo/redo, template library, bottle mockup,
 * uploads, versions and the submit/approve lifecycle.
 */
(function () {
  'use strict';

  var S = JSON.parse(document.getElementById('studio-bootstrap').getAttribute('data-bootstrap'));
  var Engine = window.KFYEngine;

  var state = {
    spec: null,
    designId: S.initialDesignId || null,
    title: 'My KRYOFALCON bottle',
    bottleSizeId: (S.sizes[0] && S.sizes[0].id) || null,
    shapeKey: '',
    capColor: '',
    labelFormat: '',
    templateId: null,
    values: {
      // A new design starts with the brand's own lockup so the bottle never
      // shows an empty label; every field is replaced as the customer types.
      business_name: 'KRYOFALCON', name: '', event_details: '', event_date: '',
      contact_details: '', tagline: 'Pure by Nature. Safe for You.',
    },
    side: 'front',
    view: 'bottle',
    zoom: 1,
    rotation: 0,
    selected: null,
    history: [],
    future: [],
    qrDataUrl: null,
    dirty: false,
    loggedIn: !!S.loggedIn,
    lastSaved: null,
  };

  /* ------------------------------- helpers ------------------------------- */

  function $(id) { return document.getElementById(id); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function csrf() {
    var m = document.cookie.match(/(?:^|;\s*)kfy_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  function api(method, url, body, isForm) {
    var opts = { method: method, headers: { 'x-csrf-token': csrf() } };
    if (body) {
      if (isForm) opts.body = body;
      else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    }
    return fetch(url, opts).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok || j.ok === false) {
          if (r.status === 401 && j.requiresAuth && !state.loggedIn) {
            saveGuestDraft();
            location.href = j.loginUrl || ('/login?next=' + encodeURIComponent('/studio') + '&protected=1');
          }
          var e = new Error(j.error || 'Request failed (' + r.status + ')');
          e.data = j; e.status = r.status;
          throw e;
        }
        return j;
      });
    });
  }
  function status(text, kind) {
    var el = $('studio-status');
    if (!el) return;
    el.textContent = text;
    el.className = 'studio-status-pill ' + (kind || 'muted');
  }
  function toast(text, kind) {
    var t = $('studio-toast');
    t.textContent = text;
    t.className = 'studio-toast show ' + (kind || 'info');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = 'studio-toast'; }, 2800);
  }
  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

  var DRAFT_KEY = 'kfy_studio_draft';
  function saveGuestDraft() {
    if (state.loggedIn || !state.spec) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        spec: state.spec, title: state.title, bottleSizeId: state.bottleSizeId,
        shapeKey: state.shapeKey, capColor: state.capColor, labelFormat: state.labelFormat,
        templateId: state.templateId, values: state.values,
      }));
    } catch (_) { /* storage blocked: guest can still design and download */ }
  }
  function readGuestDraft() {
    try {
      var raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  function goToLogin(message) {
    saveGuestDraft();
    if (message) toast(message, 'info');
    location.href = '/login?next=' + encodeURIComponent('/studio') + '&protected=1';
  }

  /* --------------------------- history (undo/redo) ------------------------ */

  function pushHistory() {
    if (!state.spec) return;
    state.history.push(JSON.stringify(state.spec));
    if (state.history.length > 60) state.history.shift();
    state.future.length = 0;
    state.dirty = true;
  }
  function undo() {
    if (!state.history.length) return;
    state.future.push(JSON.stringify(state.spec));
    state.spec = JSON.parse(state.history.pop());
    renderAll(true);
  }
  function redo() {
    if (!state.future.length) return;
    state.history.push(JSON.stringify(state.spec));
    state.spec = JSON.parse(state.future.pop());
    renderAll(true);
  }

  /* ------------------------------ rendering ------------------------------ */

  var lastHits = [];

  function qrRefresh() {
    var qr = state.spec.qr || {};
    if (!qr.enabled || !qr.text || qr.dataUrl) return Promise.resolve();
    return api('GET', '/api/studio/qr?text=' + encodeURIComponent(qr.text) + '&size=300')
      .then(function (j) {
        if (state.spec.qr) state.spec.qr.dataUrl = j.dataUrl;
      })
      .catch(function () { /* offline/QR failure — placeholder box is drawn */ });
  }

  function renderLabel() {
    var canvas = $('label-canvas');
    if (!canvas || !state.spec) return;
    return qrRefresh().then(function () {
      var out = Engine.render(state.spec, {
        canvas: canvas,
        values: state.values,
        dpr: Math.min(2, window.devicePixelRatio || 1),
      });
      lastHits = out.hits;
      // bottle mockup label image
      var dataUrl = canvas.toDataURL('image/png');
      var img = $('bottle-label-img');
      if (img) img.setAttribute('href', dataUrl);
      var backImg = $('bottle-label-img-back');
      if (backImg) backImg.setAttribute('href', dataUrl);
    });
  }

  function renderAll(skipHistory) {
    if (!skipHistory) { /* mutation already pushed */ }
    renderLabel();
    syncPanels();
  }

  /* --------------------------- bottle mockup ----------------------------- */

  var BOTTLE_SHAPES = {
    classic: { facets: 0, taper: 1 },
    faceted: { facets: 6, taper: 0.96 },
    sport: { facets: 0, taper: 0.86 },
  };

  // Physical bottle geometry (generated by scripts/generate-brand-assets.js and
  // served as JSON, with this copy as the offline fallback). Both the product
  // photography and this mockup use the same numbers, so a label that fits here
  // is the label that fits the printed bottle.
  var GEO = {
    '250': {
        'width': 210,
        'height': 372,
        'cx': 105,
        'shoulderY': 122,
        'footY': 332,
        'base': 352,
        'labelX': 64.08,
        'labelY': 168.35,
        'labelWidth': 81.84,
        'labelHeight': 117.3,
        'labelRadius': 2.5,
        'capX': 74,
        'capY': 10,
        'capWidth': 62,
        'capHeight': 44,
        'bodyX': 39,
        'bodyWidth': 132,
        'bodyTop': 92
    },
    '500': {
        'width': 216,
        'height': 470,
        'cx': 108,
        'shoulderY': 128,
        'footY': 428,
        'base': 448,
        'labelX': 65.22,
        'labelY': 216.68,
        'labelWidth': 85.56,
        'labelHeight': 122.64,
        'labelRadius': 2.5,
        'capX': 76,
        'capY': 10,
        'capWidth': 64,
        'capHeight': 46,
        'bodyX': 39,
        'bodyWidth': 138,
        'bodyTop': 104
    },
    '1000': {
        'width': 224,
        'height': 596,
        'cx': 112,
        'shoulderY': 134,
        'footY': 550,
        'base': 570,
        'labelX': 66.74,
        'labelY': 277.13,
        'labelWidth': 90.52,
        'labelHeight': 129.75,
        'labelRadius': 2.5,
        'capX': 79,
        'capY': 10,
        'capWidth': 66,
        'capHeight': 48,
        'bodyX': 39,
        'bodyWidth': 146,
        'bodyTop': 118
    }
};

  function loadGeometry() {
    return fetch('/img/products/bottle-geometry.json', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j['500'] && j['500'].labelWidth) GEO = j; })
      .catch(function () { /* built-in geometry stays in use */ });
  }

  /* A size uses its own published drawing when one exists. The 200 ml and
     750 ml bottles fall back to the nearest shell until the owner supplies
     their print dimensions; the panel says so on screen rather than pretending
     the proportions are exact. */
  function ownKey(ml) { return GEO[String(ml)] ? String(ml) : null; }
  function sizeKey(ml) {
    return ownKey(ml) || (ml <= 250 ? '250' : (ml < 1000 ? '500' : '1000'));
  }

  // Asset filenames and the geometry keys are not identical: 1000 -> "1litre".
  function shellFile(key) {
    return key === '1000' ? '/img/products/bottle-1litre-shell.svg'
      : key === '250' ? '/img/products/bottle-250ml-shell.svg'
      : '/img/products/bottle-500ml-shell.svg';
  }

  function bottleDims() {
    var size = S.sizes.find(function (x) { return x.id === state.bottleSizeId; }) || S.sizes[0] || {};
    var ml = size.volume_ml || 500;
    var key = sizeKey(ml);
    return { size: size, ml: ml, key: key, geo: GEO[key] || GEO['500'], exact: !!ownKey(ml) };
  }

  function backLabelSvg(g) {
    var x = g.labelX, y = g.labelY, w = g.labelWidth, h = g.labelHeight;
    var cx = x + w / 2;
    var d = bottleDims();
    var net = d.size.badge_text || (d.ml >= 1000 ? '1 L' : d.ml + ' ml');
    var line = function (t, yy, size, fill, extra) {
      return '<text x="' + cx + '" y="' + yy + '" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="' +
        (w * size).toFixed(2) + '" fill="' + fill + '"' + (extra || '') + '>' + t + '</text>';
    };
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#071426"/>' +
      '<rect x="' + (x + 3) + '" y="' + (y + 3) + '" width="' + (w - 6) + '" height="' + (h - 6) + '" fill="none" stroke="#d6ad55" stroke-opacity=".45" stroke-width="0.8"/>' +
      '<text x="' + cx + '" y="' + (y + h * 0.12) + '" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="' + (w * 0.135).toFixed(2) + '" fill="#d6ad55" textLength="' + (w * 0.74).toFixed(2) + '" lengthAdjust="spacingAndGlyphs">KRYOFALCON</text>' +
      line('PACKAGED DRINKING WATER', y + h * 0.19, 0.055, '#eaf5fb', ' letter-spacing="1"') +
      '<line x1="' + (cx - w * 0.22) + '" y1="' + (y + h * 0.235) + '" x2="' + (cx + w * 0.22) + '" y2="' + (y + h * 0.235) + '" stroke="#d6ad55" stroke-opacity=".7" stroke-width="0.8"/>' +
      line('Net Quantity: ' + net, y + h * 0.34, 0.075, '#f7fbff', ' font-weight="bold"') +
      line('Batch No. ________', y + h * 0.46, 0.062, '#cfdbe6') +
      line('Mfg. Date ________', y + h * 0.555, 0.062, '#cfdbe6') +
      line('Best Before 12 months', y + h * 0.65, 0.055, '#cfdbe6') +
      line('from packaging', y + h * 0.705, 0.055, '#cfdbe6') +
      line('Marketed by KRYOFALCON', y + h * 0.82, 0.05, '#aab8c8') +
      line('Aligarh, Uttar Pradesh', y + h * 0.875, 0.05, '#aab8c8') +
      '<text x="' + cx + '" y="' + (y + h * 0.95) + '" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="' + (w * 0.04).toFixed(2) + '" fill="#8edcf2" opacity=".8">BACK PANEL PREVIEW</text>';
  }

  function buildBottle() {
    var d = bottleDims();
    var g = d.geo;
    var shape = BOTTLE_SHAPES[state.shapeKey] || BOTTLE_SHAPES.classic;
    var taper = shape.taper || 1;
    var back = state.side === 'back';
    var cap = state.capColor || '';
    var W = g.width, H = g.height;

    var facets = '';
    if (shape.facets) {
      for (var i = 1; i < shape.facets; i++) {
        var fx = (g.bodyX + g.bodyWidth * (i / shape.facets)).toFixed(1);
        facets += '<line x1="' + fx + '" y1="' + (g.bodyTop + 26) + '" x2="' + fx + '" y2="' + (g.footY - 10) + '" stroke="#ffffff" stroke-opacity=".2" stroke-width="1.1"/>';
      }
    }

    // Bottle cap colour is a tint applied to the photographed cap, not a repaint.
    var capOverlay = cap
      ? '<rect x="' + g.capX + '" y="' + g.capY + '" width="' + g.capWidth + '" height="' + g.capHeight + '" rx="5" fill="' + cap + '" opacity=".55" style="mix-blend-mode:multiply"/>'
      : '';

    var labelGroup = back
      ? '<g id="bottle-label-group">' + backLabelSvg(g) + '</g>'
      : '<g id="bottle-label-group">' +
        '<image id="bottle-label-img" x="' + g.labelX + '" y="' + g.labelY + '" width="' + g.labelWidth + '" height="' + g.labelHeight + '" preserveAspectRatio="none"/>' +
        '<rect x="' + g.labelX + '" y="' + g.labelY + '" width="' + g.labelWidth + '" height="' + g.labelHeight + '" fill="url(#labShade)"/>' +
        '<rect x="' + g.labelX + '" y="' + g.labelY + '" width="' + g.labelWidth + '" height="' + g.labelHeight + '" fill="none" stroke="#d6ad55" stroke-opacity=".5" stroke-width=".8"/>' +
        '</g>';

    var svg =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" xmlns="http://www.w3.org/2000/svg" class="bottle-svg">' +
      '<defs><linearGradient id="labShade" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".13" stop-color="#000" stop-opacity="0"/>' +
      '<stop offset=".5" stop-color="#fff" stop-opacity=".1"/><stop offset=".88" stop-color="#000" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>' +
      '<g transform="translate(' + g.cx + ' 0) scale(' + taper + ' 1) translate(-' + g.cx + ' 0)">' +
      '<image href="' + shellFile(d.key) + '" width="' + W + '" height="' + H + '"/>' +
      capOverlay + facets + labelGroup +
      '</g>' +
      '</svg>';

    var stage = $('bottle-svg-wrap');
    if (stage) stage.innerHTML = svg;
  }

  function paintBackPanel() {
    var el = $('bottle-back');
    if (!el) return;
    var d = bottleDims();
    el.innerHTML =
      '<div class="back-panel">' +
      '<strong>KRYOFALCON™</strong>' +
      '<div>PACKAGED DRINKING WATER</div>' +
      '<div class="back-net">Net Quantity: ' + (d.size.badge_text || (d.ml >= 1000 ? '1 L' : d.ml + ' ml')) + '</div>' +
      '<div class="back-lines">Batch No. : ______<br>Mfg. Date : ______<br>Best Before: 12 months from Mfg. Date</div>' +
      '<div class="back-note">Back face carries statutory details. Label design is on the front face.</div>' +
      '</div>';
  }

  function applyTransform() {
    var stage = $('studio-stage-inner');
    if (!stage) return;
    stage.style.transform = 'scale(' + state.zoom + ') rotateY(' + state.rotation + 'deg)';
  }

  function updateStage() {
    var bottleView = $('bottle-view');
    var labelView = $('label-view');
    if (bottleView) bottleView.hidden = state.view !== 'bottle';
    if (labelView) labelView.hidden = state.view !== 'label';
    var front = $('bottle-front');
    var back = $('bottle-back');
    if (front) front.hidden = false;
    if (back) back.hidden = true;
    var q = document.querySelectorAll('[data-size-switch]');
    Array.prototype.forEach.call(q, function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-size-switch')) === state.bottleSizeId);
    });
    applyTransform();
  }

  /* ------------------------------ templates ------------------------------ */

  function loadTemplates(category, q) {
    var url = '/api/studio/templates?limit=48' + (category ? '&category=' + encodeURIComponent(category) : '') + (q ? '&q=' + encodeURIComponent(q) : '');
    var grid = $('template-grid');
    grid.innerHTML = '<p class="muted">Loading templates…</p>';
    api('GET', url).then(function (j) {
      grid.innerHTML = '';
      if (!j.items.length) { grid.innerHTML = '<p class="muted">No templates match.</p>'; return; }
      j.items.forEach(function (t) {
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'tmpl-card' + (state.templateId === t.id ? ' active' : '');
        card.innerHTML =
          '<span class="tmpl-thumb">' + (t.thumbnail_svg || '') + '</span>' +
          '<span class="tmpl-meta"><span class="tmpl-cat">' + (t.category_name || '') + '</span>' +
          '<span class="tmpl-name">' + (t.name.split(' — ')[1] || t.name) + '</span></span>';
        card.title = t.name;
        card.addEventListener('click', function () { applyTemplate(t.id); });
        grid.appendChild(card);
      });
    }).catch(function (e) { grid.innerHTML = '<div class="alert alert-danger">' + e.message + '</div>'; });
  }

  function applyTemplate(id) {
    pushHistory();
    api('GET', '/api/studio/templates/' + id).then(function (j) {
      var keep = state.spec.images ? state.spec.images.filter(function (im) { return im.src; }) : [];
      state.spec = j.template.design_spec;
      state.templateId = j.template.id;
      // preserve uploaded logo/photo across template switches
      (state.spec.images || []).forEach(function (im) {
        if (im.role === 'logo' && !im.src) {
          var old = keep.find(function (k) { return k.role === 'logo'; });
          if (old) im.src = old.src;
        }
      });
      if (!(state.spec.images || []).some(function (im) { return im.role === 'logo' && im.src; })) {
        var oldLogo = keep.find(function (k) { return k.role === 'logo'; });
        if (oldLogo) (state.spec.images = state.spec.images || []).push(oldLogo);
      }
      renderAll(true);
      toast('Template applied — edit every element.', 'ok');
      selectTab('content');
    }).catch(function (e) { toast(e.message, 'err'); });
  }

  /* --------------------------- element editing --------------------------- */

  function hitAt(x, y) {
    for (var i = lastHits.length - 1; i >= 0; i--) {
      var h = lastHits[i];
      if (x >= h.x - 6 && x <= h.x + h.w + 6 && y >= h.y - 6 && y <= h.y + h.h + 6) return h;
    }
    return null;
  }

  function findEl(id, kind) {
    if (kind === 'text') return (state.spec.texts || []).find(function (t) { return t.id === id; });
    if (kind === 'image') return (state.spec.images || []).find(function (t) { return t.id === id; });
    if (kind === 'motif') return (state.spec.motifs || []).find(function (t) { return (t.id || t.type) === id; });
    if (kind === 'qr') return state.spec.qr;
    if (kind === 'barcode') return state.spec.barcode;
    return null;
  }

  function select(kind, id) {
    state.selected = kind ? { kind: kind, id: id } : null;
    var panel = $('sel-controls');
    if (!panel) return;
    if (!kind) { panel.hidden = true; return; }
    panel.hidden = false;
    var el = findEl(id, kind);
    $('sel-title').textContent = kind.toUpperCase() + (el && (el.text || el.role) ? ' — ' + (el.text || el.role) : '');
    var isText = kind === 'text';
    $('sel-text-ctl').hidden = !isText;
    $('sel-image-ctl').hidden = kind !== 'image';
    if (isText && el) {
      $('sel-font').value = el.font || 'Georgia';
      $('sel-size').value = el.size || 24;
      $('sel-color').value = normalizeHex(el.color || '#ffffff');
      $('sel-align').value = el.align || 'center';
      $('sel-weight').value = String(el.weight || 'normal');
      $('sel-italic').checked = !!el.italic;
      $('sel-input').value = el.text || '';
    }
    if (kind === 'image' && el) {
      $('sel-img-w').value = Math.round((el.w || 0.3) * 100);
      $('sel-img-h').value = Math.round((el.h || 0.16) * 100);
    }
    document.querySelectorAll('.sel-actions').forEach(function (b) { b.hidden = false; });
    highlightSelection();
  }

  function normalizeHex(c) {
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return '#ffffff';
  }

  function highlightSelection() {
    var box = $('sel-box');
    if (!box) return;
    if (!state.selected) { box.hidden = true; return; }
    var h = lastHits.find(function (x) { return x.id === state.selected.id && x.kind === state.selected.kind; });
    if (!h) { box.hidden = true; return; }
    box.hidden = false;
    box.style.left = h.x + 'px';
    box.style.top = h.y + 'px';
    box.style.width = h.w + 'px';
    box.style.height = h.h + 'px';
  }

  /* ------------------------------ uploads -------------------------------- */

  function uploadFile(file, kind) {
    if (!state.loggedIn) { goToLogin('Please login or register to upload artwork. Your design is kept for this browser.'); return; }
    var fd = new FormData();
    if (state.designId) {
      fd.append('file', file);
      fd.append('designId', String(state.designId));
      api('POST', '/api/studio/artwork', fd, true).then(function (j) {
        setUploadedImage(kind, j.file);
      }).catch(function (e) { toast(e.message, 'err'); });
      return;
    }
    // No design yet: create one first, then upload.
    ensureDesign().then(function () {
      uploadFile(file, kind);
    }).catch(function (e) { toast(e.message, 'err'); });
  }

  function setUploadedImage(kind, relPath) {
    pushHistory();
    var src = '/' + relPath.replace(/^\/+/, '');
    var images = state.spec.images = state.spec.images || [];
    var target = images.find(function (im) { return im.role === kind; });
    if (!target) {
      target = kind === 'logo'
        ? { id: 'logo', role: 'logo', x: 0.5, y: 0.14, w: 0.3, h: 0.16, fit: 'contain', radius: 0, src: null }
        : { id: 'photo', role: 'photo', x: 0.5, y: 0.6, w: 0.34, h: 0.2, fit: 'cover', radius: 8, src: null };
      images.push(target);
    }
    target.src = src;
    renderAll();
    toast((kind === 'logo' ? 'Logo' : 'Photograph') + ' placed on the label.', 'ok');
  }

  /* ------------------------------ persistence ---------------------------- */

  function ensureDesign() {
    if (state.designId) return Promise.resolve(state.designId);
    if (!state.loggedIn) {
      return Promise.reject(new Error('Please login or register to save designs.'));
    }
    return api('POST', '/api/studio/designs', {
      title: state.title,
      bottleSizeId: state.bottleSizeId,
      templateId: state.templateId,
      shapeKey: state.shapeKey,
      capColor: state.capColor,
      labelFormat: state.labelFormat,
      spec: state.spec,
    }).then(function (j) {
      state.designId = j.id;
      history.replaceState(null, '', '/studio?designId=' + j.id);
      return j.id;
    });
  }

  var saveTimer = null;
  function scheduleSave() {
    if (!state.loggedIn || !state.designId) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 1500);
  }
  function saveNow() {
    if (!state.loggedIn || !state.designId) return Promise.resolve();
    status('Saving…', 'warn');
    return api('PUT', '/api/studio/designs/' + state.designId, {
      title: state.title,
      spec: state.spec,
      shapeKey: state.shapeKey,
      capColor: state.capColor,
      labelFormat: state.labelFormat,
    }).then(function () {
      state.dirty = false;
      state.lastSaved = new Date();
      try { sessionStorage.removeItem(DRAFT_KEY); } catch (_) { /* ignore */ }
      status('Saved ' + state.lastSaved.toLocaleTimeString(), 'ok');
    }).catch(function (e) { status('Save failed: ' + e.message, 'err'); });
  }

  function capturePreview() {
    var c = $('label-canvas');
    return c ? c.toDataURL('image/png') : null;
  }

  function loadDesign(id) {
    api('GET', '/api/studio/designs/' + id).then(function (j) {
      state.designId = j.design.id;
      state.title = j.design.title;
      state.spec = typeof j.design.design_spec === 'object' ? j.design.design_spec : JSON.parse(j.design.design_spec);
      state.templateId = j.design.template_id;
      state.bottleSizeId = j.design.bottle_size_id;
      state.shapeKey = j.design.shape_key || '';
      state.capColor = j.design.cap_color || '';
      state.labelFormat = j.design.label_format || '';
      buildBottle();
      renderAll(true);
      renderVersions(j.versions, j.approvals);
      setStatusForDesign(j.design.status);
      toast('Design loaded: ' + j.design.title, 'ok');
    }).catch(function (e) { toast(e.message, 'err'); });
  }

  function setStatusForDesign(st) {
    var labels = {
      draft: ['Draft — not submitted', 'muted'],
      submitted: ['Submitted — awaiting review', 'warn'],
      in_review: ['Under review by our team', 'warn'],
      changes_requested: ['Changes requested — please edit and resubmit', 'err'],
      ready_for_approval: ['Ready — give your final approval', 'ok'],
      approved: ['APPROVED & LOCKED', 'ok'],
    };
    var L = labels[st] || [st, 'muted'];
    status(L[0], L[1]);
    var locked = st === 'approved';
    document.querySelectorAll('[data-lock-when-locked]').forEach(function (el) { el.disabled = locked; });
    $('design-status-badge').textContent = st.replace(/_/g, ' ').toUpperCase();
    $('design-status-badge').className = 'status-badge ' + st;
  }

  function renderVersions(versions, approvals) {
    var list = $('version-list');
    if (!list) return;
    list.innerHTML = '';
    (versions || []).forEach(function (v) {
      var li = document.createElement('li');
      li.innerHTML =
        '<span><strong>v' + v.version_no + '</strong>' + (v.is_approved ? ' ✓ approved' : '') +
        (v.note ? ' — ' + v.note : '') + '</span>' +
        '<span class="muted">' + new Date(v.created_at).toLocaleString() + '</span>' +
        (v.preview_file ? '<a href="/' + v.preview_file + '" target="_blank" rel="noopener">preview</a>' : '');
      list.appendChild(li);
    });
    var al = $('approval-log');
    if (al) {
      al.innerHTML = '';
      (approvals || []).forEach(function (a) {
        var li = document.createElement('li');
        li.innerHTML = '<span><strong>' + a.action + '</strong> (' + a.actor_type + ')' +
          (a.comments ? ' — ' + a.comments : '') + '</span><span class="muted">' + new Date(a.created_at).toLocaleString() + '</span>';
        al.appendChild(li);
      });
    }
  }

  /* -------------------------------- tabs --------------------------------- */

  function selectTab(name) {
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('[data-panel]').forEach(function (p) {
      p.hidden = p.getAttribute('data-panel') !== name;
    });
  }

  function syncPanels() {
    var d = bottleDims();
    var size = d.size;
    var info = $('size-info');
    if (info && size && size.name) {
      info.innerHTML = '<strong>' + size.name + '</strong>' +
        (size.label_width_mm && size.label_height_mm
          ? ' — label ' + size.label_width_mm + ' × ' + size.label_height_mm + ' mm (manufacturer supplied)'
          : ' — label dimensions pending from manufacturer') +
        (!d.exact
          ? '<br><span class="muted">Bottle mockup uses the nearest published drawing until the ' +
            size.name + ' print dimensions are supplied.</span>'
          : '');
    }
    var bg = state.spec.background || {};
    var bgc1 = $('bg-color-1'), bgc2 = $('bg-color-2');
    if (bgc1 && bg.colors && bg.colors[0]) bgc1.value = normalizeHex(bg.colors[0]);
    if (bgc2 && bg.colors && bg.colors[1]) bgc2.value = normalizeHex(bg.colors[1]);
    var accent = $('accent-color');
    if (accent && state.spec.border && state.spec.border.color) accent.value = normalizeHex(state.spec.border.color);
    var qrOn = $('qr-enabled');
    if (qrOn) qrOn.checked = !!(state.spec.qr && state.spec.qr.enabled);
    var qrText = $('qr-text');
    if (qrText && state.spec.qr && qrText !== document.activeElement) qrText.value = state.spec.qr.text || '';
    var bcOn = $('barcode-enabled');
    if (bcOn) bcOn.checked = !!(state.spec.barcode && state.spec.barcode.enabled);
    var bcVal = $('barcode-value');
    if (bcVal && state.spec.barcode && bcVal !== document.activeElement) bcVal.value = state.spec.barcode.value || '';
    if (state.selected) select(state.selected.kind, state.selected.id); else highlightSelection();
  }

  /* ------------------------------ wiring --------------------------------- */

  function mutate(fn) {
    pushHistory();
    fn();
    renderAll();
    scheduleSave();
  }

  function bind() {
    // tabs
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      on(b, 'click', function () { selectTab(b.getAttribute('data-tab')); });
    });

    // toolbar
    on($('btn-undo'), 'click', undo);
    on($('btn-redo'), 'click', redo);
    on($('btn-reset'), 'click', function () {
      if (!confirm('Reset the design to the last saved state?')) return;
      if (state.designId) loadDesign(state.designId);
    });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      on(b, 'click', function () { state.view = b.getAttribute('data-view'); updateStage(); });
    });
    document.querySelectorAll('[data-side]').forEach(function (b) {
      on(b, 'click', function () { state.side = b.getAttribute('data-side'); document.querySelectorAll('[data-side]').forEach(function (x) { x.classList.toggle('active', x === b); }); buildBottle(); updateStage(); });
    });
    document.querySelectorAll('[data-size-switch]').forEach(function (b) {
      on(b, 'click', function () {
        state.bottleSizeId = Number(b.getAttribute('data-size-switch'));
        buildBottle(); renderLabel(); updateStage(); syncPanels(); scheduleSave();
      });
    });
    on($('zoom-in'), 'click', function () { state.zoom = Math.min(2.2, state.zoom + 0.15); applyTransform(); });
    on($('zoom-out'), 'click', function () { state.zoom = Math.max(0.5, state.zoom - 0.15); applyTransform(); });
    on($('zoom-reset'), 'click', function () { state.zoom = 1; state.rotation = 0; applyTransform(); });
    on($('rotate-left'), 'click', function () { state.rotation -= 15; applyTransform(); });
    on($('rotate-right'), 'click', function () { state.rotation += 15; applyTransform(); });
    on($('btn-download'), 'click', function () {
      renderLabel().then(function () {
        var a = document.createElement('a');
        a.href = $('label-canvas').toDataURL('image/png');
        a.download = 'kryofalcon-label-preview.png';
        a.click();
      });
    });

    // bottle panel
    on($('size-select'), 'change', function (e) {
      state.bottleSizeId = Number(e.target.value);
      var sel = e.target;
      buildBottle(); renderLabel(); updateStage(); syncPanels(); scheduleSave();
      // The bottle photograph script reads the select directly, so keep the
      // label and the photograph on the same size.
      if (sel && sel.value) sel.setAttribute('data-current-size', sel.value);
    });
    on($('shape-select'), 'change', function (e) {
      state.shapeKey = e.target.value; buildBottle(); scheduleSave();
    });
    on($('cap-select'), 'change', function (e) {
      state.capColor = e.target.value; buildBottle(); scheduleSave();
    });
    on($('label-format-select'), 'change', function (e) {
      state.labelFormat = e.target.value; scheduleSave();
    });
    on($('design-title'), 'change', function (e) {
      state.title = e.target.value.slice(0, 190) || state.title; scheduleSave();
    });

    // content values
    ['business_name', 'name', 'event_details', 'event_date', 'contact_details', 'tagline'].forEach(function (key) {
      var input = $('val-' + key);
      if (!input) return;
      on(input, 'input', function () {
        state.values[key] = input.value;
        renderLabel();
        scheduleSave();
      });
    });

    // templates
    on($('tmpl-search'), 'input', debounce(function () {
      loadTemplates($('tmpl-cat') && $('tmpl-cat').value, $('tmpl-search').value);
    }, 350));
    on($('tmpl-cat'), 'change', function () {
      loadTemplates($('tmpl-cat').value, $('tmpl-search').value);
    });

    // design panel
    on($('bg-color-1'), 'input', function (e) {
      mutate(function () {
        state.spec.background = state.spec.background || { type: 'gradient', colors: ['#0a1b33', '#12314f'] };
        state.spec.background.type = 'gradient';
        state.spec.background.colors = [e.target.value, (state.spec.background.colors || [])[1] || '#12314f'];
      });
    });
    on($('bg-color-2'), 'input', function (e) {
      mutate(function () {
        state.spec.background = state.spec.background || { type: 'gradient', colors: ['#0a1b33', '#12314f'] };
        state.spec.background.type = 'gradient';
        state.spec.background.colors = [(state.spec.background.colors || [])[0] || '#0a1b33', e.target.value];
      });
    });
    on($('accent-color'), 'input', function (e) {
      mutate(function () {
        var c = e.target.value;
        if (state.spec.border) state.spec.border.color = c;
        (state.spec.motifs || []).forEach(function (m) { m.color = c; });
        (state.spec.decorativeLines || []).forEach(function (l) { l.color = c; });
        (state.spec.texts || []).forEach(function (t) {
          if (t.role === 'brand' || t.role === 'sub' || t.role === 'event') t.color = c;
        });
      });
    });
    document.querySelectorAll('[data-bg-preset]').forEach(function (b) {
      on(b, 'click', function () {
        var colors = b.getAttribute('data-bg-preset').split(',');
        mutate(function () {
          state.spec.background = { type: 'gradient', colors: colors, direction: 'vertical' };
        });
      });
    });

    // selection controls
    on($('sel-font'), 'change', function (e) { mutate(function () { var el = currentEl(); if (el) el.font = e.target.value; }); });
    on($('sel-size'), 'input', function (e) { mutate(function () { var el = currentEl(); if (el) el.size = Number(e.target.value); }); });
    on($('sel-color'), 'input', function (e) { mutate(function () { var el = currentEl(); if (el) el.color = e.target.value; }); });
    on($('sel-align'), 'change', function (e) { mutate(function () { var el = currentEl(); if (el) el.align = e.target.value; }); });
    on($('sel-weight'), 'change', function (e) { mutate(function () { var el = currentEl(); if (el) el.weight = e.target.value; }); });
    on($('sel-italic'), 'change', function (e) { mutate(function () { var el = currentEl(); if (el) el.italic = e.target.checked; }); });
    on($('sel-input'), 'input', function (e) { mutate(function () { var el = currentEl(); if (el) el.text = e.target.value; }); });
    on($('sel-img-w'), 'input', function (e) { mutate(function () { var el = currentEl(); if (el) el.w = Number(e.target.value) / 100; }); });
    on($('sel-img-h'), 'input', function (e) { mutate(function () { var el = currentEl(); if (el) el.h = Number(e.target.value) / 100; }); });
    on($('sel-delete'), 'click', function () {
      if (!state.selected) return;
      var sel = state.selected;
      mutate(function () {
        var key = sel.kind === 'text' ? 'texts' : sel.kind === 'image' ? 'images' : sel.kind === 'motif' ? 'motifs' : null;
        if (key) state.spec[key] = (state.spec[key] || []).filter(function (x) { return (x.id || x.type) !== sel.id; });
        else if (sel.kind === 'qr') state.spec.qr = Object.assign({}, state.spec.qr, { enabled: false });
        else if (sel.kind === 'barcode') state.spec.barcode = Object.assign({}, state.spec.barcode, { enabled: false });
      });
      select(null);
    });

    // canvas interaction: click select, drag move
    var canvas = $('label-canvas');
    var dragging = null;
    on(canvas, 'mousedown', startDrag);
    on(canvas, 'touchstart', function (e) {
      var t = e.touches[0];
      startDrag({ clientX: t.clientX, clientY: t.clientY, preventDefault: function () {} });
    }, { passive: true });
    function startDrag(e) {
      var rect = canvas.getBoundingClientRect();
      var scale = (state.spec.canvas.width / rect.width);
      var x = (e.clientX - rect.left) * scale;
      var y = (e.clientY - rect.top) * scale;
      var h = hitAt(x, y);
      if (!h) { select(null); return; }
      select(h.kind, h.id);
      var el = findEl(h.id, h.kind);
      if (!el || h.kind === 'qr' || h.kind === 'barcode') return;
      dragging = { el: el, kind: h.kind, dx: x - pxOf(el.x, state.spec.canvas.width), dy: y - pxOf(el.y, state.spec.canvas.height), moved: false };
      e.preventDefault();
    }
    function pxOf(v, total) { return (v == null ? 0.5 : v) * total; }
    function moveDrag(clientX, clientY) {
      if (!dragging) return;
      var rect = canvas.getBoundingClientRect();
      var scale = (state.spec.canvas.width / rect.width);
      var x = (clientX - rect.left) * scale;
      var y = (clientY - rect.top) * scale;
      if (!dragging.moved) { pushHistory(); dragging.moved = true; }
      dragging.el.x = Math.min(1, Math.max(0, (x - dragging.dx) / state.spec.canvas.width));
      dragging.el.y = Math.min(1, Math.max(0, (y - dragging.dy) / state.spec.canvas.height));
      renderLabel().then(highlightSelection);
    }
    on(document, 'mousemove', function (e) { moveDrag(e.clientX, e.clientY); });
    on(document, 'touchmove', function (e) {
      if (dragging) { var t = e.touches[0]; moveDrag(t.clientX, t.clientY); e.preventDefault(); }
    }, { passive: false });
    function endDrag() {
      if (dragging && dragging.moved) scheduleSave();
      dragging = null;
    }
    on(document, 'mouseup', endDrag);
    on(document, 'touchend', endDrag);

    // elements panel
    on($('logo-upload'), 'change', function (e) { if (e.target.files[0]) uploadFile(e.target.files[0], 'logo'); });
    on($('photo-upload'), 'change', function (e) { if (e.target.files[0]) uploadFile(e.target.files[0], 'photo'); });
    on($('add-text'), 'click', function () {
      mutate(function () {
        state.spec.texts = state.spec.texts || [];
        state.spec.texts.push({
          id: 'text' + Date.now(), role: 'custom', text: 'Your text here',
          x: 0.5, y: 0.8, size: 24, font: 'Georgia', weight: 'bold',
          color: '#f6f1e3', align: 'center', maxWidth: 0.8,
        });
      });
      toast('Text added — select it on the label to edit.', 'ok');
    });
    on($('add-motif'), 'change', function (e) {
      if (!e.target.value) return;
      mutate(function () {
        state.spec.motifs = state.spec.motifs || [];
        state.spec.motifs.push({
          id: 'motif' + Date.now(), type: e.target.value,
          x: 0.5, y: 0.5, color: (state.spec.border && state.spec.border.color) || '#c9a227', scale: 0.4, opacity: 0.9,
        });
      });
      e.target.value = '';
    });
    on($('qr-enabled'), 'change', function (e) {
      mutate(function () {
        state.spec.qr = state.spec.qr || {};
        state.spec.qr.enabled = e.target.checked;
        if (e.target.checked && !state.spec.qr.text) state.spec.qr.text = 'https://kryofalcon.com';
        if (!e.target.checked) state.spec.qr.dataUrl = null;
      });
    });
    on($('qr-text'), 'input', debounce(function (e) {
      mutate(function () {
        state.spec.qr = state.spec.qr || { enabled: true };
        state.spec.qr.text = e.target.value;
        state.spec.qr.dataUrl = null;
        state.spec.qr.enabled = true;
      });
      var cb = $('qr-enabled'); if (cb) cb.checked = true;
    }, 500));
    on($('barcode-enabled'), 'change', function (e) {
      mutate(function () {
        state.spec.barcode = state.spec.barcode || {};
        state.spec.barcode.enabled = e.target.checked;
        if (e.target.checked && !state.spec.barcode.value) state.spec.barcode.value = 'KFY' + Date.now().toString().slice(-8);
      });
    });
    on($('barcode-value'), 'input', debounce(function (e) {
      mutate(function () {
        state.spec.barcode = state.spec.barcode || { enabled: true };
        state.spec.barcode.value = e.target.value.slice(0, 40);
        state.spec.barcode.enabled = true;
      });
    }, 400));

    // actions
    on($('btn-save'), 'click', function () {
      if (!state.loggedIn) { goToLogin('Please login or register to save your design. Your work is kept for this browser.'); return; }
      ensureDesign().then(function () { return saveNow(); }).then(function () {
        toast('Design saved.', 'ok');
        loadMyDesigns();
      }).catch(function (e) { toast(e.message, 'err'); });
    });
    on($('btn-new-version'), 'click', function () {
      var note = prompt('Version note (optional):') || '';
      api('POST', '/api/studio/designs/' + state.designId + '/versions', {
        spec: state.spec, note: note, preview: capturePreview(),
      }).then(function (j) {
        toast('Version v' + j.versionNo + ' saved.', 'ok');
        loadDesign(state.designId);
      }).catch(function (e) { toast(e.message, 'err'); });
    });
    on($('btn-submit'), 'click', function () {
      if (!state.loggedIn) { goToLogin('Please login or register to submit your design. Your work is kept for this browser.'); return; }
      var comments = prompt('Note for our design team (optional):') || '';
      ensureDesign().then(function () { return saveNow(); })
        .then(function () { return api('POST', '/api/studio/designs/' + state.designId + '/submit', { comments: comments }); })
        .then(function () { toast('Submitted for review.', 'ok'); setStatusForDesign('submitted'); })
        .catch(function (e) { toast(e.message, 'err'); });
    });
    on($('btn-approve'), 'click', function () {
      if (!confirm('Final approval locks this artwork for production. Continue?')) return;
      api('POST', '/api/studio/designs/' + state.designId + '/approve', {})
        .then(function () { toast('Artwork approved and locked.', 'ok'); setStatusForDesign('approved'); })
        .catch(function (e) { toast(e.message, 'err'); });
    });
    on($('btn-duplicate'), 'click', function () {
      api('POST', '/api/studio/designs/' + state.designId + '/duplicate', {})
        .then(function (j) { toast('Copy created.', 'ok'); location.href = '/studio?designId=' + j.id; })
        .catch(function (e) { toast(e.message, 'err'); });
    });

    // my designs list
    on($('my-designs-select'), 'change', function (e) {
      if (e.target.value) location.href = '/studio?designId=' + e.target.value;
    });

    // keyboard shortcuts
    on(document, 'keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); $('btn-save').click(); }
    });

    // leaving with unsaved changes
    window.addEventListener('beforeunload', function (e) {
      if (!state.loggedIn && state.spec) saveGuestDraft();
      if (state.dirty && state.loggedIn && state.designId) { e.preventDefault(); e.returnValue = ''; }
    });
    Array.prototype.forEach.call(document.querySelectorAll('#guest-hint a'), function (a) {
      a.addEventListener('click', saveGuestDraft);
    });
  }

  function currentEl() {
    if (!state.selected) return null;
    return findEl(state.selected.id, state.selected.kind);
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function loadMyDesigns() {
    if (!state.loggedIn) return;
    api('GET', '/api/studio/designs').then(function (j) {
      var sel = $('my-designs-select');
      if (!sel) return;
      sel.innerHTML = '<option value="">Open a saved design…</option>';
      j.items.forEach(function (d) {
        var o = document.createElement('option');
        o.value = d.id;
        o.textContent = d.title + ' · ' + (d.size_name || '') + ' · ' + d.status;
        if (d.id === state.designId) o.selected = true;
        sel.appendChild(o);
      });
    }).catch(function () { /* ignore */ });
  }

  /* -------------------------------- init --------------------------------- */

  function defaultSpec() {
    return {
      version: 1,
      canvas: { width: 600, height: 860 },
      background: { type: 'gradient', colors: ['#0a1b33', '#12314f'], direction: 'vertical' },
      border: { style: 'single', color: '#c9a227', width: 4, inset: 18 },
      motifs: [],
      decorativeLines: [{ x1: 0.24, x2: 0.76, y1: 0.46, y2: 0.46, color: '#c9a227', width: 1.5 }],
      texts: [
        { id: 'brand', role: 'brand', text: '{{business_name}}', x: 0.5, y: 0.34, size: 54, font: 'Georgia', weight: 'bold', color: '#c9a227', align: 'center', maxWidth: 0.86, letterSpacing: 2 },
        { id: 'sub', role: 'sub', text: 'PACKAGED DRINKING WATER', x: 0.5, y: 0.425, size: 20, font: 'Arial', weight: '600', color: '#e6c65c', align: 'center', maxWidth: 0.8, letterSpacing: 3 },
        { id: 'tagline', role: 'tagline', text: '{{tagline}}', x: 0.5, y: 0.5, size: 26, font: 'Palatino Linotype', italic: true, color: '#f6f1e3', align: 'center', maxWidth: 0.82, lineHeight: 1.25 },
        { id: 'name', role: 'name', text: '{{name}}', x: 0.5, y: 0.6, size: 30, font: 'Georgia', weight: 'bold', color: '#f6f1e3', align: 'center', maxWidth: 0.8 },
        { id: 'event', role: 'event', text: '{{event_details}}', x: 0.5, y: 0.665, size: 22, font: 'Arial', color: '#e6c65c', align: 'center', maxWidth: 0.8 },
        { id: 'date', role: 'date', text: '{{event_date}}', x: 0.5, y: 0.725, size: 20, font: 'Arial', color: '#f6f1e3', align: 'center', maxWidth: 0.7 },
        { id: 'contact', role: 'contact', text: '{{contact_details}}', x: 0.5, y: 0.845, size: 16, font: 'Arial', color: '#e6c65c', align: 'center', maxWidth: 0.8 },
      ],
      images: [
        { id: 'logo', role: 'logo', x: 0.5, y: 0.14, w: 0.3, h: 0.16, fit: 'contain', radius: 0, src: null },
        { id: 'photo', role: 'photo', x: 0.5, y: 0.6, w: 0.34, h: 0.2, fit: 'cover', radius: 8, src: null },
      ],
      qr: { enabled: false, text: '', x: 0.78, y: 0.9, size: 0.1, color: '#0a1b33', bg: '#ffffff' },
      barcode: { enabled: false, value: '', x: 0.5, y: 0.955, w: 0.42, h: 0.05, color: '#0a1b33' },
      palette: { bg: ['#0a1b33', '#12314f'], sub: '#e6c65c', text: '#f6f1e3', motif: '#c9a227', accent: '#c9a227' },
    };
  }

  function init() {
    // populate selects
    var sizeSel = $('size-select');
    if (sizeSel) {
      S.sizes.forEach(function (sz) {
        var o = document.createElement('option');
        o.value = sz.id; o.textContent = sz.name;
        sizeSel.appendChild(o);
      });
      // bind the quick size-switch buttons to the first three active sizes
      var sizeBtns = document.querySelectorAll('[data-size-switch]');
      S.sizes.slice(0, 3).forEach(function (sz, i) {
        if (!sizeBtns[i]) return;
        sizeBtns[i].setAttribute('data-size-switch', String(sz.id));
        sizeBtns[i].textContent = sz.badge_text || sz.name;
      });
    }
    var shapeSel = $('shape-select');
    var capSel = $('cap-select');
    var fmtSel = $('label-format-select');
    (S.variants || []).forEach(function (v) {
      var target = (v.variant_kind === 'shape' || v.variant_kind === 'bottle_shape') ? shapeSel
        : v.variant_kind === 'cap_color' ? capSel
        : v.variant_kind === 'label_format' ? fmtSel : null;
      if (!target) return;
      var o = document.createElement('option');
      o.value = v.value || v.name; o.textContent = v.name;
      target.appendChild(o);
    });
    var catSel = $('tmpl-cat');
    if (catSel) {
      (S.categories || []).forEach(function (c) {
        var o = document.createElement('option');
        o.value = c.slug; o.textContent = c.name;
        catSel.appendChild(o);
      });
    }
    var motifSel = $('add-motif');
    if (motifSel) {
      ['mountains', 'droplet', 'wave', 'star', 'snowflake', 'diamond', 'circle'].forEach(function (m) {
        var o = document.createElement('option');
        o.value = m; o.textContent = m.charAt(0).toUpperCase() + m.slice(1);
        motifSel.appendChild(o);
      });
    }

    bind();
    loadTemplates();
    loadMyDesigns();

    if (state.designId) {
      loadDesign(state.designId);
    } else {
      state.spec = defaultSpec();
      var draft = readGuestDraft();
      if (draft && draft.spec) {
        state.spec = draft.spec;
        state.title = draft.title || state.title;
        if (draft.bottleSizeId && S.sizes.some(function (s) { return s.id === draft.bottleSizeId; })) state.bottleSizeId = draft.bottleSizeId;
        state.shapeKey = draft.shapeKey || '';
        state.capColor = draft.capColor || '';
        state.labelFormat = draft.labelFormat || '';
        state.templateId = draft.templateId || null;
        if (draft.values) Object.keys(draft.values).forEach(function (k) { state.values[k] = draft.values[k]; });
        state.dirty = true;
        if ($('design-title')) $('design-title').value = state.title;
        if (sizeSel) sizeSel.value = String(state.bottleSizeId);
        if (shapeSel) shapeSel.value = state.shapeKey;
        if (capSel) capSel.value = state.capColor;
        if (fmtSel) fmtSel.value = state.labelFormat;
        Object.keys(state.values).forEach(function (k) { var input = $('val-' + k); if (input) input.value = state.values[k]; });
        toast('Your unsaved design was restored for this browser.', 'ok');
      }
      buildBottle();
      renderAll(true);
      updateStage();
      status('Draft — unsaved', 'muted');
    }
    if (!state.loggedIn) {
      var hint = $('guest-hint');
      if (hint) hint.hidden = false;
    }
    selectTab('bottle');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { loadGeometry().then(init); });
  else loadGeometry().then(init);
})();
