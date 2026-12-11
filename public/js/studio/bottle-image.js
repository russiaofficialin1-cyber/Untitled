/**
 * Show the real bottle photograph for the selected size.
 * If the owner has not uploaded a photograph yet, show an honest pending
 * message instead of inventing a bottle.
 */
(function () {
  'use strict';
  var mapEl = document.getElementById('bottle-image-map');
  var box = document.getElementById('bottle-image-ref');
  var img = document.getElementById('bottle-image-ref-img');
  var status = document.getElementById('bottle-image-ref-status');
  var select = document.getElementById('size-select');
  if (!mapEl || !box || !img || !select) return;

  var map = {};
  try { map = JSON.parse(mapEl.getAttribute('data-map') || '{}'); } catch (_) { map = {}; }

  function render() {
    var entry = map[select.value];
    if (!entry) { box.hidden = true; return; }
    box.hidden = false;
    if (entry.path) {
      img.src = entry.path;
      img.alt = 'KRYOFALCON ' + entry.name + ' bottle photograph';
      img.hidden = false;
      var label = entry.status === 'verified' ? 'Verified product photograph'
        : entry.status === 'uploaded' ? 'Product photograph uploaded — owner verification pending'
        : 'Product photograph disabled';
      status.textContent = entry.name + ' · ' + label;
    } else {
      img.hidden = true;
      img.removeAttribute('src');
      status.textContent = entry.name + ' — real bottle photograph and print dimensions are pending. The bottle drawing below is a preview only.';
    }
  }

  select.addEventListener('change', render);
  // The studio app fills the size list after this script loads and may set the
  // value without firing a change event, so watch the value as well.
  var lastValue = null;
  setInterval(function () {
    if (select.value !== lastValue) {
      lastValue = select.value;
      render();
    }
  }, 400);
  render();
})();
