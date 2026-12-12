'use strict';
/**
 * Print-label sheet controls.
 *
 * The Content-Security-Policy allows scripts only from this site
 * (script-src 'self'), so this page has no inline code. The label model is
 * written by the server into a JSON block and read here.
 *
 * - guides toggle: show or hide the trim and safe-area overlay
 * - PNG export: draw the same layout at 300 dpi and download it
 * - print button: open the browser print dialog
 */
(function () {
  var modelNode = document.getElementById('label-model');
  var model = null;
  try { model = modelNode ? JSON.parse(modelNode.textContent) : null; } catch (e) { model = null; }

  var toggle = document.getElementById('toggle-guides');
  if (toggle) {
    toggle.addEventListener('change', function () {
      document.body.classList.toggle('no-guides', !toggle.checked);
    });
  }

  var printBtn = document.getElementById('print-button');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

  var pngBtn = document.getElementById('png-export');
  if (!pngBtn || !model) return;

  var DPI = Number(pngBtn.getAttribute('data-dpi')) || 300;
  var designId = pngBtn.getAttribute('data-design') || '0';
  var versionNo = pngBtn.getAttribute('data-version') || '0';

  function px(mm) { return (mm / 25.4) * DPI; }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function wrap(ctx, text, maxWidth) {
    var out = [];
    String(text).split(/\n+/).forEach(function (paragraph) {
      var words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      var line = words[0];
      for (var i = 1; i < words.length; i += 1) {
        var test = line + ' ' + words[i];
        if (ctx.measureText(test).width <= maxWidth) line = test;
        else { out.push(line); line = words[i]; }
      }
      out.push(line);
    });
    return out;
  }

  function fontFamily(t) {
    return t.family === 'times' ? 'Georgia, "Times New Roman", serif' : 'Arial, Helvetica, sans-serif';
  }

  function drawText(ctx, t) {
    var size = px(t.sizePt / 72 * 25.4); // points → mm → px
    ctx.font = (t.italic ? 'italic ' : '') + (t.bold ? '700 ' : '400 ') + size + 'px ' + fontFamily(t);
    ctx.fillStyle = t.colour;
    ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = px(t.letterSpacing * 0.02) + 'px'; } catch (e) { /* older browser */ }
    var maxW = px(t.maxWidthMm);
    var lines = wrap(ctx, t.text, maxW);
    var lineH = size * (t.lineHeight || 1.2);
    var x = px(t.xMm + model.bleedMm);
    var y = px(t.yMm + model.bleedMm) - (lines.length * lineH) / 2 + lineH / 2;
    ctx.textAlign = t.align === 'left' ? 'left' : t.align === 'right' ? 'right' : 'center';
    var anchorX = t.align === 'left' ? x - maxW / 2 : t.align === 'right' ? x + maxW / 2 : x;
    lines.forEach(function (line, i) { ctx.fillText(line, anchorX, y + i * lineH, maxW); });
  }

  function drawBorder(ctx, m) {
    if (!m.style || m.style === 'none') return;
    ctx.strokeStyle = m.colour;
    ctx.lineWidth = Math.max(1, px(Math.max(0.3, m.width)));
    var inset = m.inset + m.bleedMm;
    ctx.strokeRect(px(inset), px(inset), px(m.trimWidthMm - m.inset * 2), px(m.trimHeightMm - m.inset * 2));
  }

  function drawBrandBand(ctx, m) {
    var x = px(m.bleedMm);
    var w = px(m.trimWidthMm);
    var y = px(m.brand.topMm + m.bleedMm);
    var h = px(m.brand.heightMm);
    ctx.fillStyle = '#08172b';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#d6ad55';
    ctx.lineWidth = Math.max(1, px(0.2));
    ctx.beginPath();
    ctx.moveTo(x + w * 0.05, y + px(0.4));
    ctx.lineTo(x + w * 0.95, y + px(0.4));
    ctx.stroke();

    // Falcon shield mark, drawn as vectors so the PNG needs no extra file.
    var size = Math.min(h * 0.3, w * 0.09);
    var cx = x + w * 0.1;
    var cy = y + h * 0.3;
    ctx.fillStyle = '#d6ad55';
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.45);
    ctx.lineTo(cx + size * 0.5, cy - size * 0.1);
    ctx.lineTo(cx + size * 0.28, cy + size * 0.45);
    ctx.lineTo(cx, cy + size * 0.26);
    ctx.lineTo(cx - size * 0.28, cy + size * 0.45);
    ctx.lineTo(cx - size * 0.5, cy - size * 0.1);
    ctx.closePath();
    ctx.fill();

    var left = x + w * 0.17;
    var textW = w * 0.78;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2dca0';
    ctx.font = '700 ' + Math.max(px(1.6), h * 0.12) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText(m.brand.presentedBy, left, y + h * 0.27, textW);
    ctx.fillStyle = '#cfdae6';
    ctx.font = Math.max(px(1.2), h * 0.075) + 'px Arial, Helvetica, sans-serif';
    if (m.brand.contact) ctx.fillText(m.brand.contact, left, y + h * 0.54, textW);
    ctx.fillStyle = '#aab8c8';
    ctx.font = Math.max(px(1.05), h * 0.065) + 'px Arial, Helvetica, sans-serif';
    if (m.brand.legal) {
      wrap(ctx, m.brand.legal, w * 0.9).slice(0, 3).forEach(function (line, i) {
        ctx.fillText(line, x + w * 0.05, y + h * 0.76 + i * Math.max(px(1), h * 0.062), w * 0.9);
      });
    }
  }

  async function exportPng() {
    var old = pngBtn.textContent;
    pngBtn.disabled = true;
    pngBtn.textContent = 'Rendering…';
    try {
      var m = model;
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(px(m.pageWidthMm));
      canvas.height = Math.round(px(m.pageHeightMm));
      var ctx = canvas.getContext('2d');

      if (m.background.colors.length > 1) {
        var g = m.background.direction === 'horizontal'
          ? ctx.createLinearGradient(0, 0, canvas.width, 0)
          : m.background.direction === 'diagonal'
            ? ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
            : ctx.createLinearGradient(0, 0, 0, canvas.height);
        g.addColorStop(0, m.background.colors[0]);
        g.addColorStop(1, m.background.colors[m.background.colors.length - 1]);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = m.background.colors[0] || '#0a1b33';
      }
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      drawBorder(ctx, m);

      for (var i = 0; i < m.images.length; i += 1) {
        var im = m.images[i];
        var img = await loadImage(im.src);
        if (!img) continue;
        var x = px(im.xMm + m.bleedMm) - px(im.wMm) / 2;
        var y = px(im.yMm + m.bleedMm) - px(im.hMm) / 2;
        var w = px(im.wMm);
        var hh = px(im.hMm);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, hh);
        ctx.clip();
        var ratio = im.fit === 'contain'
          ? Math.min(w / img.width, hh / img.height)
          : Math.max(w / img.width, hh / img.height);
        var dw = img.width * ratio;
        var dh = img.height * ratio;
        ctx.drawImage(img, x + (w - dw) / 2, y + (hh - dh) / 2, dw, dh);
        ctx.restore();
      }

      m.texts.forEach(function (t) { drawText(ctx, t); });
      drawBrandBand(ctx, m);

      await new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (blob) {
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'kryofalcon-label-' + designId + '-v' + versionNo + '-' + DPI + 'dpi.png';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          }
          resolve();
        }, 'image/png');
      });
    } finally {
      pngBtn.disabled = false;
      pngBtn.textContent = old;
    }
  }

  pngBtn.addEventListener('click', exportPng);
})();
