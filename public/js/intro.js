/**
 * KRYOFALCON homepage intro controller.
 *
 * Runs synchronously right after the overlay markup so a returning visitor
 * never sees a flash: if the intro was already watched this session, the
 * overlay is removed before first paint. Everything else is CSS animation;
 * this script only decides whether to play, how to skip and when to remove.
 */
(function () {
  'use strict';

  var el = document.getElementById('kfy-intro');
  if (!el) return;

  var KEY = 'kfy_intro_seen';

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
    markSeen();
    document.documentElement.classList.remove('kfy-intro-lock');
    el.classList.add('kfy-intro-out');
    window.setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 700);
  }

  // Already watched (or the visitor prefers less motion): skip instantly.
  if (seen() || reducedMotion()) {
    el.parentNode.removeChild(el);
    markSeen();
    return;
  }

  document.documentElement.classList.add('kfy-intro-lock');

  var skip = el.querySelector('[data-intro-skip]');
  if (skip) skip.addEventListener('click', finish);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.key === 'Esc') finish();
  });

  // Total timeline: falcon 0-3.2s, splash 2.6-4.6s, bottle 3.6-5.6s,
  // reveal 4.8-6.4s, then a short hold before the hand-off to the page.
  window.setTimeout(finish, 6600);
})();
