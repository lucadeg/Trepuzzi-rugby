/* Slideshow della hero: dissolvenza automatica con pausa, precedente/successivo e contatore.
   Accessibile: pausa visibile, avanzamento fermo con prefers-reduced-motion, annunci solo quando in pausa. */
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
  var canHover = window.matchMedia('(hover: hover)');
  var current = 0;
  var timer = null;
  var userPaused = reduce.matches;
  var holdFocus = false;
  var holdHover = false;

  function mk(tag, cls, attrs) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  var controls = mk('div', 'hero-controls', { role: 'group', 'aria-label': 'Controlli slideshow' });
  var pause = mk('button', 'hero-btn hero-pause', { type: 'button' });
  var prev = mk('button', 'hero-btn', { type: 'button', 'aria-label': 'Foto precedente' });
  var next = mk('button', 'hero-btn', { type: 'button', 'aria-label': 'Foto successiva' });
  var count = mk('span', 'hero-count', { 'aria-hidden': 'true' });
  prev.innerHTML = '<span aria-hidden="true">&#8249;</span>';
  next.innerHTML = '<span aria-hidden="true">&#8250;</span>';
  controls.appendChild(pause);
  controls.appendChild(prev);
  controls.appendChild(next);
  controls.appendChild(count);
  art.appendChild(controls);

  function show(n) {
    current = (n + total) % total;
    slides.forEach(function (s, idx) {
      var on = idx === current;
      s.classList.toggle('is-active', on);
      if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
    });
    count.textContent = (current + 1 < 10 ? '0' : '') + (current + 1) + ' / ' + (total < 10 ? '0' : '') + total;
  }

  function playing() {
    return !userPaused && !holdFocus && !holdHover && !document.hidden;
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (playing()) timer = setTimeout(function () { show(current + 1); schedule(); }, DELAY);
  }

  function sync() {
    var userPlays = !userPaused;
    pause.innerHTML = '<span aria-hidden="true">' + (userPlays ? '&#10074;&#10074;' : '&#9654;') + '</span>';
    pause.setAttribute('aria-label', userPlays ? 'Metti in pausa lo slideshow' : 'Riprendi lo slideshow');
    box.setAttribute('aria-live', userPlays ? 'off' : 'polite');
    schedule();
  }

  pause.addEventListener('click', function () { userPaused = !userPaused; sync(); });
  prev.addEventListener('click', function () { show(current - 1); schedule(); });
  next.addEventListener('click', function () { show(current + 1); schedule(); });
  controls.addEventListener('focusin', function (e) { holdFocus = !!(e.target.matches && e.target.matches(':focus-visible')); schedule(); });
  controls.addEventListener('focusout', function () { holdFocus = false; schedule(); });
  if (canHover.matches) {
    art.addEventListener('mouseenter', function () { holdHover = true; schedule(); });
    art.addEventListener('mouseleave', function () { holdHover = false; schedule(); });
  }
  document.addEventListener('visibilitychange', schedule);
  reduce.addEventListener && reduce.addEventListener('change', function (e) { if (e.matches) { userPaused = true; sync(); } });

  window.addEventListener('load', function () {
    slides.forEach(function (s) { s.loading = 'eager'; });
  });

  show(0);
  sync();
})();
