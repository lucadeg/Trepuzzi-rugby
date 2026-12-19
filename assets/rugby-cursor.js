(function () {
  'use strict';
  if (window.__rugbyBallCursorInit) return;
  if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
  window.__rugbyBallCursorInit = true;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ball = document.createElement('div');
  ball.className = 'rugby-spin-cursor';
  ball.setAttribute('aria-hidden', 'true');
  ball.innerHTML =
    '<svg viewBox="0 0 36 36" width="32" height="32" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="18" cy="18" rx="14" ry="8.4" fill="#8b4513" stroke="#ffffff" stroke-width="1.8" class="rb-body"/>' +
      '<path d="M5.5 18 Q18 13.6 30.5 18" fill="none" stroke="#ffda35" stroke-width="1.5" opacity="0.95"/>' +
      '<path d="M5.5 18 Q18 22.4 30.5 18" fill="none" stroke="#5a2a0a" stroke-width="1.1" opacity="0.55"/>' +
      '<line x1="13" y1="15.2" x2="23" y2="15.2" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round"/>' +
      '<line x1="15" y1="13.4" x2="15" y2="17" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>' +
      '<line x1="18" y1="13.1" x2="18" y2="17.3" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>' +
      '<line x1="21" y1="13.4" x2="21" y2="17" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>' +
    '</svg>';
  document.documentElement.classList.add('has-rugby-cursor');
  document.body.appendChild(ball);

  var x = -100, y = -100, tx = -100, ty = -100, angle = 0, speed = 0, hovering = false, visible = false, lastT = performance.now();

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    var dx = e.clientX - tx, dy = e.clientY - ty;
    if (visible) speed = Math.min(18, speed + Math.hypot(dx, dy) * 0.14);
    tx = e.clientX; ty = e.clientY;
    if (!visible) { x = tx; y = ty; visible = true; ball.classList.add('is-visible'); }
    var hit = e.target && e.target.closest ? e.target.closest('a,button,summary,select,label,[role="button"],input[type="checkbox"],input[type="radio"],input[type="submit"],input[type="file"]') : null;
    hovering = !!hit;
    ball.classList.toggle('is-hover', hovering);
    var isText = e.target && e.target.closest ? e.target.closest('input[type="text"],input[type="email"],input[type="password"],input[type="tel"],input[type="number"],input[type="url"],textarea') : null;
    ball.classList.toggle('is-text', !!isText);
  }, { passive: true });

  document.addEventListener('pointerleave', function () {
    visible = false;
    ball.classList.remove('is-visible');
  });

  document.addEventListener('pointerdown', function () {
    speed = Math.min(24, speed + 10);
    ball.classList.add('is-down');
  }, { passive: true });

  document.addEventListener('pointerup', function () {
    ball.classList.remove('is-down');
  }, { passive: true });

  function frame(now) {
    var dt = Math.min(48, now - lastT) / 16.67;
    lastT = now;
    x += (tx - x) * 0.35;
    y += (ty - y) * 0.35;
    if (!reduced) {
      var baseSpin = hovering ? 3.2 : 1.3;
      angle = (angle + (baseSpin + speed) * dt) % 360;
      speed *= 0.9;
    }
    var scale = ball.classList.contains('is-down') ? 0.88 : (hovering ? 1.12 : 1);
    ball.style.transform = 'translate3d(' + (x - 16) + 'px,' + (y - 16) + 'px,0) rotate(' + angle.toFixed(1) + 'deg) scale(' + scale + ')';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
