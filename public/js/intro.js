/**
 * KRYOFALCON homepage intro controller.
 *
 * Runs synchronously right after the overlay markup so a returning visitor
 * never sees a flash: if the intro was already watched (per the admin's
 * playback setting) the overlay is removed before first paint.
 *
 * Two layers share this controller:
 *   video     — the approved cinematic film (Admin → Settings → Brand). It is
 *               the primary experience; when it is switched off, fails, or the
 *               browser refuses to autoplay, the CSS/SVG flight below takes
 *               over instead of leaving a black screen.
 *   animation — the CSS/SVG falcon flight, driven by --kfy-t (speed/duration).
 *
 * Query parameters:
 *   ?intro_preview=1  — play the intro even if it was already seen, and never
 *                       record the visit (used by Admin → Settings → Brand).
 */
(function () {
  'use strict';

  var el = document.getElementById('kfy-intro');
  if (!el) return;

  var KEY_SESSION = 'kfy_intro_seen';
  var KEY_BROWSER = 'kfy_intro_seen_browser';

  var mode = el.getAttribute('data-mode') === 'video' ? 'video' : 'animation';
  var playback = el.getAttribute('data-playback') || 'session';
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

  function scaleAnimation() {
    var t = Math.min(1 / speed, duration / BASE_SEQUENCE);
    if (t !== 1) el.style.setProperty('--kfy-t', String(t));
  }

  function readStore(kind) {
    try {
      return (kind === 'browser' ? window.localStorage : window.sessionStorage).getItem(kind === 'browser' ? KEY_BROWSER : KEY_SESSION) === '1';
    } catch (e) { return false; }
  }
  function writeStore(kind) {
    try {
      (kind === 'browser' ? window.localStorage : window.sessionStorage).setItem(kind === 'browser' ? KEY_BROWSER : KEY_SESSION, '1');
    } catch (e) { /* private mode */ }
  }
  function alreadySeen() {
    if (playback === 'always') return false;
    if (playback === 'browser') return readStore('browser');
    return readStore('session');
  }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  var video = el.querySelector('[data-intro-video]');
  var finished = false;
  var timer = null;

  function unlock() {
    document.documentElement.classList.remove('kfy-intro-lock');
  }

  function finish() {
    if (finished) return;
    finished = true;
    if (timer) window.clearTimeout(timer);
    if (video) { try { video.pause(); } catch (e) { /* ignore */ } }
    if (!forced && playback !== 'always') writeStore(playback === 'browser' ? 'browser' : 'session');
    unlock();
    el.classList.add('kfy-intro-out');
    window.setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 700);
  }

  // The video could not start: play the CSS/SVG flight in its place so the
  // visitor still gets a brand moment and, above all, is never stuck.
  function fallback() {
    if (finished || mode !== 'video') { finish(); return; }
    if (video) { try { video.pause(); } catch (e) { /* ignore */ } }
    if (timer) window.clearTimeout(timer);
    mode = 'animation';
    el.classList.add('kfy-intro--fallback');
    scaleAnimation();
    timer = window.setTimeout(finish, Math.round(duration * 1000));
  }

  // Already watched (or the visitor prefers less motion): skip instantly.
  if ((!forced && alreadySeen()) || reducedMotion()) {
    if (!forced && playback !== 'always') writeStore(playback === 'browser' ? 'browser' : 'session');
    if (el.parentNode) el.parentNode.removeChild(el);
    return;
  }

  document.documentElement.classList.add('kfy-intro-lock');

  // Phones take the lighter copy of the same film: the frames are identical,
  // but a 0.9 MB file starts far quicker on mobile data than the 2.2 MB master.
  if (video && video.getAttribute('data-mobile-src') && window.matchMedia
      && window.matchMedia('(max-width: 640px)').matches) {
    video.setAttribute('src', video.getAttribute('data-mobile-src'));
  }

  if (mode === 'video' && video) {
    video.addEventListener('ended', finish);
    video.addEventListener('error', fallback);
    // Autoplay may be refused even when muted; the CSS flight covers that case.
    var started = window.setTimeout(function () {
      if (!finished && (video.readyState < 2 || video.currentTime === 0)) fallback();
    }, 4500);
    video.addEventListener('playing', function () { window.clearTimeout(started); });
    video.addEventListener('loadeddata', function () { window.clearTimeout(started); });
    var attempt = video.play && video.play();
    if (attempt && typeof attempt.catch === 'function') attempt.catch(fallback);
    // Hard ceiling: the approved film is ~10s, but never trap a visitor if it
    // stalls mid-playback.
    timer = window.setTimeout(finish, 20000);
  } else {
    scaleAnimation();
    timer = window.setTimeout(finish, Math.round(duration * 1000));
  }
})();
