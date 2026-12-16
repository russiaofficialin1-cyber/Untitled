/**
 * KRYOFALCON homepage photo carousel.
 *
 * One complete campaign photograph is visible at a time. The first photograph
 * is shown for the full interval (2 s by default) before a smooth cross-fade to
 * the next one; the last photograph loops back to the first. No image strip, no
 * duplicated slides, no cropping — every photo keeps its own aspect ratio inside
 * an "object-fit: contain" stage that has a fixed shape, so the page never
 * jumps when the photo changes.
 *
 * Rotation is automatic. It does NOT pause on hover: resting the pointer over
 * the gallery must never freeze it. It pauses only while the visitor is
 * dragging / swiping, while the section is off-screen, while the tab is hidden,
 * or when the visitor presses the Pause button (WCAG 2.2.2). Arrow buttons,
 * keyboard arrows and swipe still work.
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
  var userPaused = false;
  var interacting = false;
  var offscreen = false;
  var counter = root.querySelector('[data-carousel-counter]');
  var toggle = root.querySelector('[data-carousel-toggle]');

  function show(n) {
    index = (n + items.length) % items.length;
    items.forEach(function (item, i) {
      var active = i === index;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    if (counter) counter.textContent = (index + 1) + ' / ' + items.length;
  }

  function stop() {
    if (timer) { clearTimeout(timer); timer = null; }
  }

  function schedule() {
    stop();
    if (!autoplay || userPaused || interacting || offscreen || document.hidden) return;
    // The visible photo stays for a full interval before the next transition.
    timer = setTimeout(function () { show(index + 1); schedule(); }, interval);
  }

  function go(n) { show(n); schedule(); }

  function updateToggle() {
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', String(userPaused));
    toggle.textContent = userPaused ? 'Play rotation' : 'Pause rotation';
    toggle.setAttribute('aria-label', userPaused ? 'Start automatic photo rotation' : 'Pause automatic photo rotation');
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      userPaused = !userPaused;
      updateToggle();
      schedule();
    });
  }

  var prev = root.querySelector('[data-carousel-prev]');
  var next = root.querySelector('[data-carousel-next]');
  if (prev) prev.addEventListener('click', function () { go(index - 1); });
  if (next) next.addEventListener('click', function () { go(index + 1); });

  // Keyboard arrows while the carousel has focus.
  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
  });

  // Pointer / touch swipe. Pause only while the finger or pointer is down,
  // then resume after it lifts, so a resting mouse never stops rotation.
  var startX = null;
  var startY = null;
  track.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    interacting = true;
    stop();
  }, { passive: true });
  function endPointer(swipe) {
    if (startX === null) return;
    if (swipe) {
      var dx = swipe.dx;
      var dy = swipe.dy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(dx < 0 ? index + 1 : index - 1);
    }
    startX = null;
    startY = null;
    interacting = false;
    schedule();
  }
  track.addEventListener('pointerup', function (e) {
    if (startX === null) return;
    endPointer({ dx: e.clientX - startX, dy: e.clientY - startY });
  }, { passive: true });
  track.addEventListener('pointercancel', function () { endPointer(null); }, { passive: true });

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

  window.addEventListener('resize', schedule);

  updateToggle();
  show(0);
  schedule();
})();
