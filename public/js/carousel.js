/**
 * KRYOFALCON homepage photo carousel.
 * DB-driven images; responsive visible count; auto-rotation every 2 s (owner
 * requirement), previous/next controls, pause on hover/focus/touch, pause when
 * the section is offscreen and native swipe.
 */
(function () {
  'use strict';

  var root = document.querySelector('[data-carousel]');
  if (!root) return;
  var track = root.querySelector('[data-carousel-track]');
  if (!track) return;

  var autoplay = root.getAttribute('data-autoplay') === '1';
  var interval = Math.max(2000, parseInt(root.getAttribute('data-interval'), 10) || 2000);
  var desktop = Math.max(1, parseInt(root.getAttribute('data-visible-desktop'), 10) || 5);
  var tablet = Math.max(1, parseInt(root.getAttribute('data-visible-tablet'), 10) || 3);
  var timer = null;
  var paused = false;

  function perView() {
    var w = window.innerWidth;
    if (w < 640) return 1;
    if (w < 1024) return tablet;
    return desktop;
  }

  function applyWidth() {
    root.style.setProperty('--per-view', String(perView()));
  }

  function step() {
    var first = track.querySelector('.carousel-item');
    if (!first) return track.clientWidth;
    var styles = window.getComputedStyle(track);
    var gap = parseFloat(styles.columnGap || styles.gap) || 0;
    return first.getBoundingClientRect().width + gap;
  }

  function advance() {
    if (paused) return;
    var max = track.scrollWidth - track.clientWidth - 2;
    if (track.scrollLeft >= max) {
      track.scrollTo({ left: 0, behavior: 'smooth' });
    } else {
      track.scrollBy({ left: step(), behavior: 'smooth' });
    }
  }

  function start() { stop(); if (autoplay) timer = setInterval(advance, interval); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  var prev = root.querySelector('[data-carousel-prev]');
  var next = root.querySelector('[data-carousel-next]');
  if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
  if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });

  ['mouseenter', 'focusin', 'touchstart'].forEach(function (evt) {
    root.addEventListener(evt, function () { paused = true; }, { passive: true });
  });
  ['mouseleave', 'focusout'].forEach(function (evt) {
    root.addEventListener(evt, function () { paused = false; }, { passive: true });
  });
  root.addEventListener('touchend', function () {
    setTimeout(function () { paused = false; }, 4000);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) paused = true; else paused = false;
  });

  // Pause while the carousel is offscreen; resume when it comes back.
  if ('IntersectionObserver' in window) {
    var onscreen = true;
    new IntersectionObserver(function (entries) {
      onscreen = entries[0].isIntersecting;
      if (onscreen) paused = false;
    }, { threshold: 0.05 }).observe(root);
    var baseAdvance = advance;
    advance = function () { if (onscreen) baseAdvance(); };
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyWidth, 150);
  });

  applyWidth();
  if (autoplay) start();
})();
