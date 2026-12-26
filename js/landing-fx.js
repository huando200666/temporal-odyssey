/* Temporal Odyssey — Landing Parallax, Golden Particles & Portal Transition */
(function () {
  'use strict';

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var _warping = false;

  function initParticles() {
    var host = document.getElementById('landing-particles');
    if (!host || host.dataset.ready === '1' || prefersReduced) return;
    host.dataset.ready = '1';

    var count = window.innerWidth < 640 ? 10 : 18;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var dot = document.createElement('span');
      dot.className = 'landing-spark';
      var size = 4 + Math.round(Math.random() * 6);
      dot.style.width = size + 'px';
      dot.style.height = size + 'px';
      dot.style.left = (12 + Math.random() * 76).toFixed(1) + '%';
      dot.style.top = (16 + Math.random() * 72).toFixed(1) + '%';
      dot.style.setProperty('--dur', (6 + Math.random() * 7).toFixed(1) + 's');
      dot.style.setProperty('--delay', (Math.random() * 6).toFixed(1) + 's');
      dot.style.setProperty('--dx', ((Math.random() - 0.5) * 34).toFixed(0) + 'px');
      frag.appendChild(dot);
    }
    host.appendChild(frag);
  }

  function initParallax() {
    if (prefersReduced) return;
    if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    var landing = document.getElementById('s-landing');
    var bg = landing ? landing.querySelector('.landing-bg-layer') : null;
    var portal = landing ? landing.querySelector('.time-portal') : null;
    if (!landing || !bg) return;

    var targetX = 0, targetY = 0;
    var curX = 0, curY = 0;
    var rafId = null;

    function tick() {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      bg.style.setProperty('--px', curX.toFixed(2) + 'px');
      bg.style.setProperty('--py', curY.toFixed(2) + 'px');
      if (portal) {
        portal.style.setProperty('--px', (curX * 0.7).toFixed(2) + 'px');
        portal.style.setProperty('--py', (curY * 0.7).toFixed(2) + 'px');
      }
      if (Math.abs(targetX - curX) > 0.05 || Math.abs(targetY - curY) > 0.05) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    landing.addEventListener('pointermove', function (e) {
      if (!landing.classList.contains('active')) return;
      var nx = (e.clientX / window.innerWidth) - 0.5;
      var ny = (e.clientY / window.innerHeight) - 0.5;
      targetX = -nx * 18;
      targetY = -ny * 12;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }, { passive: true });
  }

  function ensureWarpOverlay() {
    var el = document.getElementById('portal-warp');
    if (!el) {
      el = document.createElement('div');
      el.id = 'portal-warp';
      el.className = 'portal-warp';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
    }
    return el;
  }

  window.startJourneyWithPortal = function () {
    if (_warping) return;
    if (typeof window.go !== 'function') return;

    if (prefersReduced) {
      window.go('catselect', '');
      return;
    }

    var landing = document.getElementById('s-landing');
    ensureWarpOverlay();
    _warping = true;

    if (landing) landing.classList.add('is-portal-opening');
    document.body.classList.add('portal-warping');

    setTimeout(function () {
      window.go('catselect', '');
      setTimeout(function () {
        document.body.classList.remove('portal-warping');
        if (landing) landing.classList.remove('is-portal-opening');
        _warping = false;
      }, 280);
    }, 460);
  };

  function initIntroToggle() {
    var btn = document.querySelector('#s-landing .intro-trigger');
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (typeof window.toggleIntro === 'function') window.toggleIntro();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initParticles();
    initParallax();
    initIntroToggle();
  });
})();
