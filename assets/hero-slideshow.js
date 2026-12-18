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

  // Sfondo sfocato dietro ogni foto: la foto resta intera (mai ritagliata né
  // ingrandita oltre la sua risoluzione) e i lati vuoti sono riempiti dalla stessa immagine.
  var bgs = slides.map(function () {
    var d = document.createElement('div');
    d.className = 'slide-bg';
    d.setAttribute('aria-hidden', 'true');
    box.insertBefore(d, box.firstChild);
    return d;
  });

  var DELAY = 5500;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var current = 0;
  var timer = null;

  function show(n) {
    current = (n + total) % total;
    slides.forEach(function (s, idx) {
      var on = idx === current;
      s.classList.toggle('is-active', on);
      bgs[idx].classList.toggle('is-active', on);
      if (on) { var u = s.currentSrc || s.src; if (u && bgs[idx].dataset.u !== u) { bgs[idx].dataset.u = u; bgs[idx].style.backgroundImage = 'url("' + u + '")'; } }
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
