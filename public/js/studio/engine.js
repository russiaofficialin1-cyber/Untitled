/**
 * KRYOFALCON Design Engine — browser-side label renderer.
 * Renders a design_spec JSON (background / border / motifs / decorative lines /
 * texts / images / QR / barcode) onto a <canvas>. No paid APIs, no AI services.
 *
 * Coordinate system (matches the seeded template library):
 *   - canvas: { width, height } in px (reference width 600)
 *   - texts.x/y, motifs.x/y, images.x/y, qr.x/y, barcode.x/y, decorativeLines.*:
 *     normalised 0..1 (images/qr/barcode anchored at their centre)
 *   - text size: px at reference width 600 (scaled with the canvas)
 *   - image w/h, qr size, barcode w/h: fractions of canvas width/height
 */
(function (global) {
  'use strict';

  var REF_W = 600;

  /* ------------------------------ utilities ------------------------------ */

  function px(v, total) { return v * total; }

  function fontString(t, k) {
    var size = (t.size || 24) * k;
    var parts = [];
    if (t.italic) parts.push('italic ');
    if (t.weight && t.weight !== 'normal') parts.push(String(t.weight) + ' ');
    parts.push(size + 'px ');
    parts.push(t.font || 'Arial');
    return parts.join('');
  }

  function substitute(text, values) {
    if (!text) return '';
    return String(text).replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, function (m, key) {
      var v = values && values[key];
      return v == null || v === '' ? '' : String(v);
    });
  }

  function hexA(hex, a) {
    if (!hex || hex[0] !== '#') return hex;
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* -------------------------------- motifs -------------------------------- */

  function drawFalcon(ctx, cx, cy, size, color, opacity) {
    // Stylised falcon with spread wings, facing right (brand emblem).
    ctx.save();
    ctx.globalAlpha = opacity == null ? 1 : opacity;
    ctx.fillStyle = color;
    ctx.translate(cx, cy);
    var s = size / 100;
    ctx.scale(s, s);
    ctx.beginPath();
    // body + wings silhouette
    ctx.moveTo(0, -8);          // head top
    ctx.quadraticCurveTo(9, -6, 11, 0);      // beak area
    ctx.quadraticCurveTo(16, -4, 30, -16);   // right upper wing
    ctx.quadraticCurveTo(44, -26, 52, -14);  // right wing tip
    ctx.quadraticCurveTo(38, -8, 34, 0);
    ctx.quadraticCurveTo(46, 2, 56, 10);     // right lower wing
    ctx.quadraticCurveTo(40, 10, 30, 8);
    ctx.quadraticCurveTo(18, 14, 8, 30);     // tail
    ctx.quadraticCurveTo(4, 20, 6, 10);
    ctx.quadraticCurveTo(-4, 8, -18, 14);    // left lower wing
    ctx.quadraticCurveTo(-12, 4, -16, -2);
    ctx.quadraticCurveTo(-30, -8, -44, -20); // left upper wing
    ctx.quadraticCurveTo(-30, -22, -18, -14);
    ctx.quadraticCurveTo(-8, -12, 0, -8);
    ctx.closePath();
    ctx.fill();
    // head accent
    ctx.beginPath();
    ctx.arc(4, -7, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMountains(ctx, cx, cy, size, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity == null ? 0.9 : opacity;
    ctx.translate(cx, cy);
    var w = size, h = size * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w * 0.18, -h / 2);
    ctx.lineTo(-w * 0.02, h * 0.08);
    ctx.lineTo(w * 0.12, -h * 0.42);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
    // snow caps
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -h / 2);
    ctx.lineTo(-w * 0.10, -h * 0.18);
    ctx.lineTo(-w * 0.18, -h * 0.05);
    ctx.lineTo(-w * 0.25, -h * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.12, -h * 0.42);
    ctx.lineTo(w * 0.20, -h * 0.16);
    ctx.lineTo(w * 0.12, -h * 0.05);
    ctx.lineTo(w * 0.05, -h * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDroplet(ctx, cx, cy, size, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity == null ? 0.9 : opacity;
    ctx.fillStyle = color;
    ctx.translate(cx, cy);
    var r = size / 2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.1, r * 0.72, r * 0.45);
    ctx.arc(0, r * 0.45, r * 0.72, 0, Math.PI, false);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWave(ctx, cx, cy, size, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity == null ? 0.85 : opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.06);
    ctx.lineCap = 'round';
    var w = size * 2.2;
    for (var row = 0; row < 2; row++) {
      ctx.beginPath();
      var y = cy + row * size * 0.32;
      ctx.moveTo(cx - w / 2, y);
      for (var x = -w / 2; x < w / 2; x += 2) {
        ctx.lineTo(cx + x, y + Math.sin((x / size) * Math.PI) * size * 0.16);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStar(ctx, cx, cy, size, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity == null ? 0.9 : opacity;
    ctx.fillStyle = color;
    ctx.translate(cx, cy);
    var r = size / 2;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4;
      var rad = i % 2 === 0 ? r : r * 0.36;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSnowflake(ctx, cx, cy, size, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity == null ? 0.85 : opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    ctx.lineCap = 'round';
    var r = size / 2;
    ctx.translate(cx, cy);
    for (var i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.18, -r * 0.78);
      ctx.moveTo(0, -r * 0.6); ctx.lineTo(-r * 0.18, -r * 0.78);
      ctx.stroke();
    }
    ctx.restore();
  }

  var MOTIFS = {
    falcon: drawFalcon, mountains: drawMountains, droplet: drawDroplet,
    wave: drawWave, star: drawStar, snowflake: drawSnowflake,
    diamond: function (ctx, cx, cy, size, color, opacity) {
      ctx.save();
      ctx.globalAlpha = opacity == null ? 0.9 : opacity;
      ctx.fillStyle = color;
      ctx.translate(cx, cy);
      var r = size / 2;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    },
    circle: function (ctx, cx, cy, size, color, opacity) {
      ctx.save();
      ctx.globalAlpha = opacity == null ? 0.3 : opacity;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath();
      ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
  };

  /* ------------------------------- text wrap ------------------------------ */

  function layoutText(ctx, t, W, H, k, values) {
    var text = substitute(t.text, values);
    if (!text) return null;
    var maxW = px(t.maxWidth || 0.86, W);
    var size = (t.size || 24) * k;
    var lh = size * (t.lineHeight || 1.15);
    var spacing = (t.letterSpacing || 0) * k;
    ctx.font = fontString(t, k);

    var rawLines = String(text).split('\n');
    var lines = [];
    rawLines.forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { lines.push(''); return; }
      var cur = '';
      words.forEach(function (w) {
        var test = cur ? cur + ' ' + w : w;
        if (ctx.measureText(test).width + spacing * test.length <= maxW) {
          cur = test;
        } else {
          if (cur) lines.push(cur);
          // hard-break very long single words
          if (ctx.measureText(w).width + spacing * w.length > maxW) {
            var chunk = '';
            for (var i = 0; i < w.length; i++) {
              if (ctx.measureText(chunk + w[i]).width + spacing * (chunk.length + 1) > maxW && chunk) {
                lines.push(chunk); chunk = w[i];
              } else chunk += w[i];
            }
            cur = chunk;
          } else cur = w;
        }
      });
      if (cur) lines.push(cur);
    });

    var blockH = lines.length * lh;
    var xNorm = t.x == null ? 0.5 : t.x;
    var yNorm = t.y == null ? 0.5 : t.y;
    var x0 = px(xNorm, W);
    var yTop = px(yNorm, H);
    return { text, lines, x0, yTop, lh, size, spacing, maxW, blockH, align: t.align || 'center', color: t.color || '#fff', font: t };
  }

  function paintText(ctx, L) {
    ctx.save();
    ctx.font = fontString(L.font, L.size / (L.font.size || 24));
    ctx.fillStyle = L.color;
    ctx.textBaseline = 'top';
    for (var i = 0; i < L.lines.length; i++) {
      var line = L.lines[i];
      var w = ctx.measureText(line).width + L.spacing * Math.max(0, line.length - 1);
      var sx = L.x0;
      if (L.align === 'center') sx = L.x0 - w / 2;
      else if (L.align === 'right') sx = L.x0 - w;
      var y = L.yTop + i * L.lh;
      if (L.spacing > 0) {
        for (var c = 0; c < line.length; c++) {
          ctx.fillText(line[c], sx, y);
          sx += ctx.measureText(line[c]).width + L.spacing;
        }
      } else {
        ctx.fillText(line, sx, y);
      }
    }
    ctx.restore();
  }

  /* -------------------------------- render -------------------------------- */

  function render(spec, options) {
    options = options || {};
    var W = spec.canvas && spec.canvas.width ? spec.canvas.width : 600;
    var H = spec.canvas && spec.canvas.height ? spec.canvas.height : 860;
    var k = W / REF_W;
    var values = options.values || {};
    var dpr = options.dpr || 1;

    var canvas = options.canvas || document.createElement('canvas');
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // 1. background
    var bg = spec.background || {};
    if (bg.type === 'solid' || (bg.colors && bg.colors.length === 1)) {
      ctx.fillStyle = (bg.colors && bg.colors[0]) || '#0a1b33';
      ctx.fillRect(0, 0, W, H);
    } else if (bg.colors && bg.colors.length > 1) {
      var g;
      if (bg.direction === 'horizontal') g = ctx.createLinearGradient(0, 0, W, 0);
      else if (bg.direction === 'diagonal') g = ctx.createLinearGradient(0, 0, W, H);
      else g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, bg.colors[0]);
      g.addColorStop(1, bg.colors[bg.colors.length - 1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#0a1b33';
      ctx.fillRect(0, 0, W, H);
    }

    var hits = [];

    // 2. border
    var b = spec.border || {};
    if (b.style && b.style !== 'none') {
      var inset = px(b.inset || 18, Math.min(W, H)) * (k || 1) / (W / REF_W) / REF_W; // inset is px at reference
      inset = (b.inset || 18) * k;
      var bw = (b.width || 4) * k;
      ctx.strokeStyle = b.color || '#c9a227';
      ctx.lineWidth = bw;
      ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
      if (b.style === 'double') {
        ctx.lineWidth = Math.max(1, bw * 0.4);
        ctx.strokeRect(inset + bw * 2.2, inset + bw * 2.2, W - (inset + bw * 2.2) * 2, H - (inset + bw * 2.2) * 2);
      }
    }

    // 3. motifs
    (spec.motifs || []).forEach(function (m) {
      var fn = MOTIFS[m.type];
      if (!fn) return;
      var size = (m.size || 0.42 * (m.scale == null ? 1 : m.scale)) * W;
      fn(ctx, px(m.x == null ? 0.5 : m.x, W), px(m.y == null ? 0.5 : m.y, H), size, m.color || '#c9a227', m.opacity);
      hits.push({ kind: 'motif', id: m.id || m.type, type: 'motif',
        x: px(m.x, W) - size / 2, y: px(m.y, H) - size / 2, w: size, h: size });
    });

    // 4. decorative lines
    (spec.decorativeLines || []).forEach(function (l) {
      ctx.save();
      ctx.strokeStyle = l.color || '#c9a227';
      ctx.lineWidth = (l.width || 1.5) * k;
      ctx.beginPath();
      ctx.moveTo(px(l.x1, W), px(l.y1, H));
      ctx.lineTo(px(l.x2, W), px(l.y2, H));
      ctx.stroke();
      ctx.restore();
    });

    // 5. texts (below images so uploaded logo/photo can sit on top)
    var layouts = [];
    (spec.texts || []).forEach(function (t) {
      var L = layoutText(ctx, t, W, H, k, values);
      if (!L) return;
      layouts.push(L);
      var tw = L.maxW;
      var tx = L.align === 'center' ? L.x0 - tw / 2 : L.align === 'right' ? L.x0 - tw : L.x0;
      hits.push({ kind: 'text', id: t.id || t.role || 'text', type: 'text',
        x: tx, y: L.yTop, w: tw, h: L.blockH, ref: t });
    });
    layouts.forEach(function (L) { paintText(ctx, L); });

    // 6. images
    var images = (spec.images || []).filter(function (im) { return !!im.src; });
    var pending = 0;
    images.forEach(function (im) {
      var iw = px(im.w || 0.3, W), ih = px(im.h || 0.16, H);
      var cx = px(im.x == null ? 0.5 : im.x, W), cy = px(im.y == null ? 0.5 : im.y, H);
      var rect = { x: cx - iw / 2, y: cy - ih / 2, w: iw, h: ih };
      hits.push({ kind: 'image', id: im.id || 'image', type: 'image', x: rect.x, y: rect.y, w: iw, h: ih, ref: im });
      var img = new Image();
      img.onload = function () {
        ctx.save();
        roundRect(ctx, rect.x, rect.y, rect.w, rect.h, (im.radius || 0) * k, im.circle);
        ctx.clip();
        if (im.fit === 'cover') {
          var scale = Math.max(rect.w / img.width, rect.h / img.height);
          var dw = img.width * scale, dh = img.height * scale;
          ctx.drawImage(img, rect.x + (rect.w - dw) / 2, rect.y + (rect.h - dh) / 2, dw, dh);
        } else {
          var s2 = Math.min(rect.w / img.width, rect.h / img.height);
          var w2 = img.width * s2, h2 = img.height * s2;
          ctx.drawImage(img, rect.x + (rect.w - w2) / 2, rect.y + (rect.h - h2) / 2, w2, h2);
        }
        ctx.restore();
        if (options.onImage) options.onImage(im);
      };
      img.onerror = function () { if (options.onImageError) options.onImageError(im); };
      pending++;
      img.src = im.src;
    });

    // 7. QR (data URL supplied by the caller; fetched from /api/studio/qr)
    var qr = spec.qr || {};
    if (qr.enabled) {
      var qsize = px(qr.size || 0.1, W);
      var qx = px(qr.x == null ? 0.78 : qr.x, W) - qsize / 2;
      var qy = px(qr.y == null ? 0.9 : qr.y, H) - qsize / 2;
      hits.push({ kind: 'qr', id: 'qr', type: 'qr', x: qx, y: qy, w: qsize, h: qsize });
      if (qr.dataUrl) {
        var qi = new Image();
        pending++;
        qi.onload = function () {
          ctx.fillStyle = qr.bg || '#ffffff';
          ctx.fillRect(qx - 4 * k, qy - 4 * k, qsize + 8 * k, qsize + 8 * k);
          ctx.drawImage(qi, qx, qy, qsize, qsize);
          if (options.onImage) options.onImage(qr);
        };
        qi.src = qr.dataUrl;
      } else {
        ctx.fillStyle = qr.bg || '#ffffff';
        ctx.fillRect(qx, qy, qsize, qsize);
        ctx.strokeStyle = '#0a1b33';
        ctx.lineWidth = 1;
        ctx.strokeRect(qx, qy, qsize, qsize);
        ctx.fillStyle = '#0a1b33';
        ctx.font = Math.max(8, qsize * 0.14) + 'px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('QR', qx + qsize / 2, qy + qsize / 2);
        ctx.textAlign = 'start';
      }
    }

    // 8. barcode (JsBarcode bundle when available)
    var bc = spec.barcode || {};
    if (bc.enabled && bc.value && global.JsBarcode) {
      var bw2 = px(bc.w || 0.42, W), bh = px(bc.h || 0.05, H);
      var bx = px(bc.x == null ? 0.5 : bc.x, W) - bw2 / 2;
      var by = px(bc.y == null ? 0.955 : bc.y, H) - bh / 2;
      hits.push({ kind: 'barcode', id: 'barcode', type: 'barcode', x: bx, y: by, w: bw2, h: bh });
      try {
        var bcv = document.createElement('canvas');
        global.JsBarcode(bcv, String(bc.value), {
          format: 'CODE128', width: 2, height: Math.max(20, bh * 0.7),
          displayValue: true, fontSize: 10, margin: 0,
          background: 'transparent', lineColor: bc.color || '#0a1b33',
        });
        ctx.drawImage(bcv, bx, by, bw2, bh);
      } catch (e) { /* invalid value — skip silently */ }
    }

    return { canvas: canvas, hits: hits, pending: pending, width: W, height: H };
  }

  function roundRect(ctx, x, y, w, h, r, circle) {
    ctx.beginPath();
    if (circle) {
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else {
      r = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  global.KFYEngine = {
    render: render,
    substitute: substitute,
    motifs: MOTIFS,
    roundRect: roundRect,
    hexA: hexA,
  };
})(window);
