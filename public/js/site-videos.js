'use strict';
/*
 * Website films.
 * - Start muted when the section scrolls into view (browser autoplay policy
 *   allows muted playback; sound needs a user action).
 * - Only one film plays at a time.
 * - Pause a film when it leaves the viewport so it does not waste bandwidth.
 * - The sound button unmutes or mutes the film the visitor is watching.
 */
(function () {
  var films = Array.prototype.slice.call(document.querySelectorAll('video[data-site-film]'));
  if (!films.length) return;

  // Respect reduced-motion and data-saving preferences: films stay available
  // with their controls, but they do not start on their own.
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var saveData = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));

  var entries = [];

  function pauseOthers(except) {
    films.forEach(function (other) {
      if (other !== except && !other.paused) other.pause();
    });
  }

  function pauseAll() {
    films.forEach(function (v) { if (!v.paused) v.pause(); });
  }

  films.forEach(function (video) {
    // Film cards use .film-frame; full-bleed cinematic sections use the
    // section wrapper. The sound button lives inside the same wrapper.
    var frame = video.closest('.film-frame') || video.closest('[data-film-section]');
    var sound = frame ? frame.querySelector('[data-film-sound]') : null;
    var wantsAutoplay = video.getAttribute('data-autoplay') === '1';
    var entry = { video: video, inView: false, wantsAutoplay: wantsAutoplay, sound: sound };
    entries.push(entry);

    if (video.getAttribute('data-loop') === '1') video.loop = true;
    // Do not hint the decoder to stay warm when the film is far off-screen.
    try { if (wantsAutoplay) { video.disablePictureInPicture = true; video.preload = 'none'; } } catch (_) { /* ignore */ }

    video.addEventListener('play', function () {
      pauseOthers(video);
      if (sound) sound.setAttribute('aria-pressed', String(!video.muted));
      if (document.hidden) video.pause();
    });

    video.addEventListener('error', function () {
      if (frame && frame.classList.contains('film-frame')) frame.classList.add('film-frame--error');
      if (frame) frame.classList.add('film-error');
    });

    if (sound) {
      sound.addEventListener('click', function () {
        video.muted = !video.muted;
        sound.setAttribute('aria-pressed', String(!video.muted));
        sound.textContent = video.muted ? 'Sound on' : 'Mute';
        if (!video.paused) return;
        video.play().catch(function () { /* the visitor can press play */ });
      });
    }

    if (!wantsAutoplay) return;
    if (reduceMotion || saveData) return;

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (observed) {
        observed.forEach(function (item) {
          if (item.target !== video) return;
          entry.inView = item.isIntersecting && item.intersectionRatio >= 0.4;
          if (entry.inView) {
            if (document.hidden || reduceMotion || saveData) return;
            video.muted = true;
            if (sound) {
              sound.setAttribute('aria-pressed', 'false');
              sound.textContent = 'Sound on';
            }
            var attempt = video.play();
            if (attempt && attempt.catch) attempt.catch(function () { /* blocked: controls remain */ });
          } else if (!video.paused) {
            video.pause();
          }
        });
      }, { threshold: [0, 0.4, 0.75] });
      observer.observe(video);
    }
  });

  // Never decode a film in a hidden tab or after the page is left.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      pauseAll();
      return;
    }
    entries.forEach(function (entry) {
      if (!entry.inView || !entry.wantsAutoplay || reduceMotion || saveData) return;
      var attempt = entry.video.play();
      if (attempt && attempt.catch) attempt.catch(function () { /* blocked */ });
    });
  });
  window.addEventListener('pagehide', pauseAll);
  window.addEventListener('beforeunload', pauseAll);
})();
