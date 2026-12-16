/**
 * KRYOFALCON homepage photo carousel.
 *
 * One complete campaign photograph is visible at a time. The first photograph
 * is shown for the full interval (2 s by default) before a smooth cross-fade to
 * the next one; the last photograph loops back to the first. No image strip, no
 * duplicated slides, no cropping — every photo keeps its own aspect ratio inside
 * an "object-fit: contain" stage that takes its shape from the active photo.
 *
 * Controls: previous/next buttons, keyboard arrows, touch/pointer swipe.
 * Rotation pauses while the section is offscreen, the tab is hidden, or the
 * visitor is interacting with the carousel, and resumes afterwards.
 */
(function () {
  'use strict';

  var root = document.querySelector('[data-carousel]');
  if (!root) return;
  var track = root.querySelector('[data-carousel-track]');
  if (!track) return;

  var items = Array.prototype.slice.call(track.querySelectorAll('.carousel-item'));
  if (!items.length) return;

  var autoplay = root.getAttribute('data-autoplay') === '1';
  var interval = Math.max(1000, parseInt(root.getAttribute('data-interval'), 10) || 2000);
  var index = 0;
  var timer = null;
  var paused = false;
  var offscreen = false;
  var counter = root.querySelector('[data-carousel-counter]');

  /* The stage takes the shape of the photo it shows, so a portrait photo is
     never forced into a landscape frame. Ratios stay inside sane limits. */
  function ratioOf(item) {
    var img = item.querySelector('img');
    var w = Number(item.getAttribute('data-width')) || (img && img.naturalWidth) || 0;
    var h = Number(item.getAttribute('data-height')) || (img && img.naturalHeight) || 0;
    if (!w || !h) return 16 / 9;
    return Math.min(2.4, Math.max(0.55, w / h));
  }

  function applyRatio(item) {
    track.style.setProperty('--stage-ratio', String(ratioOf(item)));
  }

  function show(n) {
    index = (n + items.length) % items.length;
    items.forEach(function (item, i) {
      var active = i === index;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    applyRatio(items[index]);
    if (counter) counter.textContent = (index + 1) + ' / ' + items.length;
  }

  function stop() {
    if (timer) { clearTimeout(timer); timer = null; }
  }

  function schedule() {
    stop();
    if (!autoplay || paused || offscreen || document.hidden) return;
    // The visible photo stays for a full interval before the next transition.
    timer = setTimeout(function () { show(index + 1); schedule(); }, interval);
  }

  function go(n) { show(n); schedule(); }

  var prev = root.querySelector('[data-carousel-prev]');
  var next = root.querySelector('[data-carousel-next]');
  if (prev) prev.addEventListener('click', function () { go(index - 1); });
  if (next) next.addEventListener('click', function () { go(index + 1); });

  // Keyboard arrows while the carousel has focus.
  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
  });

  // Pointer / touch swipe.
  var startX = null;
  var startY = null;
  track.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
  }, { passive: true });
  track.addEventListener('pointerup', function (e) {
    if (startX === null) return;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    startX = null;
    startY = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? index + 1 : index - 1);
  }, { passive: true });
  track.addEventListener('pointercancel', function () { startX = null; startY = null; }, { passive: true });

  // Pause while the visitor is interacting; resume when they leave.
  ['mouseenter', 'focusin'].forEach(function (evt) {
    root.addEventListener(evt, function () { paused = true; stop(); }, { passive: true });
  });
  ['mouseleave', 'focusout'].forEach(function (evt) {
    root.addEventListener(evt, function () { paused = false; schedule(); }, { passive: true });
  });
  root.addEventListener('touchstart', function () { paused = true; stop(); }, { passive: true });
  root.addEventListener('touchend', function () {
    // Give a thumb-swipe time to settle before rotation resumes.
    setTimeout(function () { paused = false; schedule(); }, 3000);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(); } else { schedule(); }
  });

  // Pause while the carousel is offscreen and resume when it scrolls back.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      offscreen = !entries[0].isIntersecting;
      if (offscreen) { stop(); } else { schedule(); }
    }, { threshold: 0.05 }).observe(root);
  }

  // Correct the stage shape when a photo finishes loading.
  items.forEach(function (item) {
    var img = item.querySelector('img');
    if (!img) return;
    if (img.complete) { if (item === items[index]) applyRatio(item); }
    else img.addEventListener('load', function () { if (item === items[index]) applyRatio(item); });
  });

  window.addEventListener('resize', function () { applyRatio(items[index]); });

  show(0);
  schedule();
})();
