'use strict';
/*
 * Website films: one at a time, never an accidental second soundtrack.
 * Native controls handle play/pause; this only pauses the other films and
 * shows a short message when a file cannot be loaded.
 */
(function () {
  var films = Array.prototype.slice.call(document.querySelectorAll('video[data-site-film]'));
  if (!films.length) return;

  films.forEach(function (video) {
    video.addEventListener('play', function () {
      films.forEach(function (other) {
        if (other !== video && !other.paused) other.pause();
      });
    });
    video.addEventListener('error', function () {
      var frame = video.closest('.film-frame');
      if (frame) frame.classList.add('film-frame--error');
    });
  });
})();
