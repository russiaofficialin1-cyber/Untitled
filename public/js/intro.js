/**
 * KRYOFALCON homepage intro controller.
 *
 * Runs synchronously right after the overlay markup so a returning visitor
 * never sees a flash: if the intro was already watched this session, the
 * overlay is removed before first paint. Everything else is CSS animation;
 * this script only applies the admin speed setting, decides whether to play,
 * how to skip and when to remove the overlay.
 *
 * Query parameters:
 *   ?intro_preview=1  — play the intro even if it was already seen this session
 *                       (used by Admin → Settings → Brand), without recording it.
 */
(function () {
  'use strict';

  var el = document.getElementById('kfy-intro');
  if (!el) return;

  var KEY = 'kfy_intro_seen';
  var forced = false;
  try {
    forced = new URLSearchParams(window.location.search).get('intro_preview') === '1';
  } catch (e) { forced = false; }

  var duration = parseFloat(el.getAttribute('data-duration'));
  if (!(duration > 0)) duration = 6.6;
  var speed = parseFloat(el.getAttribute('data-speed'));
  if (!(speed > 0)) speed = 1;
  // Speed <-> CSS time scale are inverse: 1.5x speed plays in two thirds of
  // the time. The sequence is 6.4s long at 1x, so the scale is also clamped to
  // the admin duration: the film always finishes inside its own window instead
  // of being cut off when a short duration meets a slow speed.
  var BASE_SEQUENCE = 6.4;
  var t = Math.min(1 / speed, duration / BASE_SEQUENCE);
  if (t !== 1) el.style.setProperty('--kfy-t', String(t));

  function seen() {
    try { return window.sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function markSeen() {
    try { window.sessionStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
  }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function finish() {
    if (!el || !el.parentNode) return;
    if (!forced) markSeen();
    document.documentElement.classList.remove('kfy-intro-lock');
    el.classList.add('kfy-intro-out');
    window.setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 700);
  }

  // Already watched (or the visitor prefers less motion): skip instantly.
  if ((!forced && seen()) || reducedMotion()) {
    el.parentNode.removeChild(el);
    if (!forced) markSeen();
    return;
  }

  document.documentElement.classList.add('kfy-intro-lock');

  var skip = el.querySelector('[data-intro-skip]');
  if (skip) skip.addEventListener('click', finish);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.key === 'Esc') finish();
  });

  // The admin controls how long the overlay stays on screen. The CSS timeline
  // (falcon 0.15-3.75s, water 2.4-5.1s, bottle 3.3-5.65s, reveal 4.7-5.9s at 1x)
  // scales with the same setting through --kfy-t, so duration and speed both
  // change what the visitor actually sees.
  window.setTimeout(finish, Math.round(duration * 1000));
})();
