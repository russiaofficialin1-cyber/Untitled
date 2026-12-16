/**
 * KRYOFALCON public animation utilities.
 *
 * No external animation library is loaded. These helpers use the native Web
 * Animations API, IntersectionObserver and transforms/opacity only. Content is
 * visible by default: classes are added by script and only when the visitor
 * has not asked for reduced motion. If script fails, nothing stays hidden.
 */
(function () {
  'use strict';

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var observers = [];
  var runningAnimations = [];
  var productCleanups = [];
  var navCleanups = [];
  var parallaxCleanups = [];
  var lastScrollFrame = null;

  function initHeroAnimations() {
    if (reduceMotion || !Element.prototype.animate) return [];
    var selectors = [
      '.hero .eyebrow', '.hero h1', '.hero .slogan', '.hero .lead',
      '.hero-cta', '.hero-stats', '.hero-figure',
      '.page-hero .container > *',
      '.auth-brand', '.auth-card h1', '.auth-card > .muted',
      '.auth-card .form-grid > *', '.auth-card > .form-note',
      '.dash-nav', '.dash-main', '.studio-side', '.studio-main'
    ];
    var nodes = [];
    selectors.forEach(function (sel) {
      Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) {
        if (nodes.indexOf(el) === -1) nodes.push(el);
      });
    });
    nodes.forEach(function (el, index) {
      var anim = el.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 22px, 0)' },
          { opacity: 1, transform: 'none' }
        ],
        {
          duration: index === 1 ? 900 : 650,
          delay: Math.min(index * 85, 420),
          easing: 'cubic-bezier(.22,.61,.36,1)',
          fill: 'backwards'
        }
      );
      runningAnimations.push(anim);
    });
    return runningAnimations;
  }

  function initScrollReveals() {
    if (reduceMotion || !('IntersectionObserver' in window)) return [];
    var selector = '[data-reveal], .section-head, .split > div, .product-card, .tile, .process-step, .stat, .stat-card, .quote-band blockquote, .film-section, .cinematic-content, .feature-list li, .steps li, .label-reference-grid, .cta-band, .bottle-strip';
    var seen = [];
    var nodes = [];
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (el) {
      if (seen.indexOf(el) !== -1) return;
      if (el.getAttribute('data-reveal') === 'mask') return;
      if (el.closest('.hero') || el.closest('.page-hero') || el.closest('.auth-card') || el.closest('.dash-main') || el.closest('.studio-main') || el.closest('.studio-side')) return;
      if (el.hasAttribute('data-reveal') && el.getAttribute('data-reveal') === 'none') return;
      seen.push(el);
      nodes.push(el);
      el.classList.add('kfy-reveal-pending');
    });

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var order = Number(el.getAttribute('data-reveal-order')) || 0;
        el.style.setProperty('--kfy-delay', (order * 75) + 'ms');
        el.classList.add('kfy-reveal-in');
        observer.unobserve(el);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });

    nodes.forEach(function (el, i) {
      // Stagger cards inside one grid so the row arrives one after another.
      if (el.classList.contains('product-card') || el.classList.contains('tile')) {
        el.setAttribute('data-reveal-order', String(i % 3));
      }
      observer.observe(el);
    });
    observers.push(observer);
    return nodes;
  }

  /* Campaign photographs open with a soft mask reveal (clip-path in CSS). */
  function initMaskReveals() {
    if (reduceMotion || !('IntersectionObserver' in window)) return [];
    var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-reveal="mask"]'));
    if (!nodes.length) return [];
    nodes.forEach(function (el, i) {
      el.classList.add('kfy-mask-pending');
      var img = el.querySelector('img');
      var delay = (i % 3) * 90;
      if (img) img.style.setProperty('--kfy-delay', delay + 'ms');
      el.style.setProperty('--kfy-delay', delay + 'ms');
    });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.remove('kfy-mask-pending');
        el.classList.add('kfy-mask-in');
        observer.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    nodes.forEach(function (el) { observer.observe(el); });
    observers.push(observer);
    return nodes;
  }

  /* Restrained parallax: a few pixels of drift on large campaign images. */
  function initParallax() {
    if (reduceMotion || saveData) return [];
    var nodes = Array.prototype.slice.call(document.querySelectorAll('img[data-parallax]'));
    if (!nodes.length || !window.requestAnimationFrame) return [];
    var query = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var frame = null;
    function allowed() {
      return window.innerWidth >= 768 && !document.hidden && !(query && query.matches);
    }
    function update() {
      frame = null;
      if (!allowed()) {
        nodes.forEach(function (img) { img.style.removeProperty('--kfy-parallax'); });
        return;
      }
      var vh = window.innerHeight || document.documentElement.clientHeight;
      nodes.forEach(function (img) {
        var host = img.parentElement || img;
        var rect = host.getBoundingClientRect();
        if (rect.bottom < -80 || rect.top > vh + 80) return;
        var speed = Number(img.getAttribute('data-parallax'));
        if (!isFinite(speed)) speed = 0.05;
        speed = Math.max(-0.12, Math.min(0.12, speed));
        var offset = ((rect.top + rect.height / 2) - vh / 2) * speed;
        offset = Math.max(-14, Math.min(14, offset));
        img.style.setProperty('--kfy-parallax', offset.toFixed(1) + 'px');
      });
    }
    function onScroll() { if (!frame) frame = window.requestAnimationFrame(update); }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    parallaxCleanups.push(function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      nodes.forEach(function (img) { img.style.removeProperty('--kfy-parallax'); });
    });
    return parallaxCleanups;
  }

  function initProductAnimations() {
    if (reduceMotion) return [];
    Array.prototype.forEach.call(document.querySelectorAll('.product-card, .tile'), function (card) {
      var media = card.querySelector('.card-media img');
      if (!media) return;
      var enter = function () { media.style.willChange = 'transform'; };
      var leave = function () { media.style.willChange = ''; };
      card.addEventListener('pointerenter', enter);
      card.addEventListener('pointerleave', leave);
      card.addEventListener('focusin', enter);
      card.addEventListener('focusout', leave);
      productCleanups.push(function () {
        card.removeEventListener('pointerenter', enter);
        card.removeEventListener('pointerleave', leave);
        card.removeEventListener('focusin', enter);
        card.removeEventListener('focusout', leave);
        media.style.willChange = '';
      });
    });
    return productCleanups;
  }

  function initWaterEffects() {
    // The drifting water light is drawn by CSS on .hero::after. This marks
    // the page as ready so the effect only runs when motion is allowed.
    if (reduceMotion) return false;
    document.documentElement.classList.add('kfy-water-ready');
    return true;
  }

  function initNavigationAnimations() {
    var header = document.getElementById('kfy-header');
    if (header) {
      var onScroll = function () {
        if (lastScrollFrame) return;
        lastScrollFrame = window.requestAnimationFrame(function () {
          lastScrollFrame = null;
          header.classList.toggle('is-scrolled', window.scrollY > 18);
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      navCleanups.push(function () {
        window.removeEventListener('scroll', onScroll);
        if (lastScrollFrame) window.cancelAnimationFrame(lastScrollFrame);
      });
    }
    var toggle = document.querySelector('[data-action="nav-toggle"]');
    var nav = document.getElementById('kfy-nav');
    if (toggle && nav) {
      var onKey = function (e) {
        if (e.key !== 'Escape' || !nav.classList.contains('open')) return;
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      };
      var onClick = function (e) {
        if (e.target.closest('a') && nav.classList.contains('open')) {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      };
      document.addEventListener('keydown', onKey);
      nav.addEventListener('click', onClick);
      navCleanups.push(function () {
        document.removeEventListener('keydown', onKey);
        nav.removeEventListener('click', onClick);
      });
    }
    return navCleanups;
  }

  function cleanupAnimations() {
    observers.forEach(function (o) { try { o.disconnect(); } catch (_) { /* ignore */ } });
    observers = [];
    runningAnimations.forEach(function (a) { try { a.cancel(); } catch (_) { /* ignore */ } });
    runningAnimations = [];
    productCleanups.forEach(function (fn) { try { fn(); } catch (_) { /* ignore */ } });
    productCleanups = [];
    navCleanups.forEach(function (fn) { try { fn(); } catch (_) { /* ignore */ } });
    navCleanups = [];
    parallaxCleanups.forEach(function (fn) { try { fn(); } catch (_) { /* ignore */ } });
    parallaxCleanups = [];
    document.documentElement.classList.remove('kfy-water-ready');
    document.body.classList.remove('kfy-page-enter');
    Array.prototype.forEach.call(document.querySelectorAll('.kfy-reveal-pending'), function (el) {
      el.classList.add('kfy-reveal-in');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.kfy-mask-pending'), function (el) {
      el.classList.remove('kfy-mask-pending');
      el.classList.add('kfy-mask-in');
    });
  }

  function initPageAnimations() {
    if (reduceMotion) {
      // Never leave reveal classes on content when motion is reduced.
      Array.prototype.forEach.call(document.querySelectorAll('.kfy-reveal-pending'), function (el) {
        el.classList.remove('kfy-reveal-pending');
        el.classList.add('kfy-reveal-in');
      });
      Array.prototype.forEach.call(document.querySelectorAll('.kfy-mask-pending'), function (el) {
        el.classList.remove('kfy-mask-pending');
      });
      return;
    }
    try {
      document.body.classList.add('kfy-page-enter');
      initHeroAnimations();
      initScrollReveals();
      initMaskReveals();
      initParallax();
      initProductAnimations();
      initWaterEffects();
      initNavigationAnimations();
    } catch (err) {
      // A failed animation must never hide content or block interaction.
      Array.prototype.forEach.call(document.querySelectorAll('.kfy-reveal-pending'), function (el) {
        el.classList.remove('kfy-reveal-pending');
        el.classList.add('kfy-reveal-in');
      });
      Array.prototype.forEach.call(document.querySelectorAll('.kfy-mask-pending'), function (el) {
        el.classList.remove('kfy-mask-pending');
        el.classList.add('kfy-mask-in');
      });
    }
  }

  window.KFYAnimations = {
    get reducedMotion() { return reduceMotion; },
    initPageAnimations: initPageAnimations,
    initHeroAnimations: initHeroAnimations,
    initScrollReveals: initScrollReveals,
    initMaskReveals: initMaskReveals,
    initParallax: initParallax,
    initProductAnimations: initProductAnimations,
    initWaterEffects: initWaterEffects,
    initNavigationAnimations: initNavigationAnimations,
    cleanupAnimations: cleanupAnimations
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPageAnimations, { once: true });
  } else {
    initPageAnimations();
  }
  window.addEventListener('pagehide', cleanupAnimations);
})();
