/* Slideshow della hero: dissolvenza automatica in loop, senza controlli.
   Resta fermo con prefers-reduced-motion e quando la scheda non è visibile. */
(function () {
  'use strict';
  var art = document.getElementById('heroart');
  var box = art && art.querySelector('.hero-slides');
  if (!box) return;
  var slides = Array.prototype.slice.call(box.querySelectorAll('.slide'));
  var total = slides.length;
  if (total < 2) return;

  var DELAY = 5500;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var current = 0;
  var timer = null;

  function show(n) {
    current = (n + total) % total;
    slides.forEach(function (s, idx) {
      var on = idx === current;
      s.classList.toggle('is-active', on);
      if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
    });
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (reduce.matches || document.hidden) return;
    timer = setTimeout(function () { show(current + 1); schedule(); }, DELAY);
  }

  document.addEventListener('visibilitychange', schedule);
  if (reduce.addEventListener) reduce.addEventListener('change', schedule);
  window.addEventListener('load', function () {
    slides.forEach(function (s) { s.loading = 'eager'; });
  });

  show(0);
  schedule();
})();
