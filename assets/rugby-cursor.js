(function () {
  'use strict';
  if (window.__rugbyBallCursorInit) return;
  if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
  window.__rugbyBallCursorInit = true;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ball = document.createElement('div');
  ball.className = 'rugby-spin-cursor';
  ball.setAttribute('aria-hidden', 'true');

  // Authentic white Gilbert-style rugby ball (no NFL laces, rounded ovoid),
  // themed in Trepuzzi Rugby Salento XV colors (navy #101c30, red #bd232e, gold #ffda35).
  // True torpedo / bullet spiral spin: stripes & seams cycle around its own longitudinal axis.
  ball.innerHTML =
    '<svg viewBox="0 0 40 40" width="34" height="34" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<clipPath id="trb-clip"><ellipse cx="20" cy="20" rx="14.5" ry="10.2"/></clipPath>' +
        '<radialGradient id="trb-shade" cx="45%" cy="28%" r="72%">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.65"/>' +
          '<stop offset="55%" stop-color="#ffffff" stop-opacity="0"/>' +
          '<stop offset="100%" stop-color="#091324" stop-opacity="0.48"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<g transform="rotate(-32 20 20)">' +
        '<ellipse cx="20" cy="20" rx="14.5" ry="10.2" fill="#f7f9fc"/>' +
        '<g clip-path="url(#trb-clip)">' +
          '<g class="rb-spiral">' +
            // Period = 20.4 vertically so translating -20.4..0 loops seamlessly around the longitudinal axis
            '<rect x="4" y="-12" width="32" height="5.2" fill="#bd232e"/>' +
            '<rect x="4" y="-6.8" width="32" height="2.4" fill="#ffda35"/>' +
            '<rect x="4" y="-4.4" width="32" height="4.8" fill="#101c30"/>' +
            '<line x1="4" y1="0.4" x2="36" y2="0.4" stroke="#cbd5e1" stroke-width="0.7"/>' +

            '<rect x="4" y="8.4" width="32" height="5.2" fill="#bd232e"/>' +
            '<rect x="4" y="13.6" width="32" height="2.4" fill="#ffda35"/>' +
            '<rect x="4" y="16.0" width="32" height="4.8" fill="#101c30"/>' +
            '<line x1="4" y1="20.8" x2="36" y2="20.8" stroke="#cbd5e1" stroke-width="0.7"/>' +

            '<rect x="4" y="28.8" width="32" height="5.2" fill="#bd232e"/>' +
            '<rect x="4" y="34.0" width="32" height="2.4" fill="#ffda35"/>' +
            '<rect x="4" y="36.4" width="32" height="4.8" fill="#101c30"/>' +
          '</g>' +
          // End tip caps (Trepuzzi navy/gold tips stay fixed along the axis while the body spirals)
          '<ellipse cx="5.2" cy="20" rx="3.4" ry="5.5" fill="#101c30"/>' +
          '<ellipse cx="34.8" cy="20" rx="3.4" ry="5.5" fill="#bd232e"/>' +
          // Specular highlight & underside shadow for genuine 3D bullet spin illusion
          '<ellipse cx="20" cy="20" rx="14.5" ry="10.2" fill="url(#trb-shade)"/>' +
          // Fixed top-to-bottom subtle curve seam hint
          '<path d="M7.5 14.5 Q20 12.2 32.5 14.5" fill="none" stroke="#ffffff" stroke-width="0.9" opacity="0.5"/>' +
        '</g>' +
        '<ellipse cx="20" cy="20" rx="14.5" ry="10.2" fill="none" stroke="#101c30" stroke-width="1.35" class="rb-outline"/>' +
      '</g>' +
    '</svg>';

  document.documentElement.classList.add('has-rugby-cursor');
  document.body.appendChild(ball);

  var spiral = ball.querySelector('.rb-spiral');
  var x = -100, y = -100, tx = -100, ty = -100, spinPhase = 0, boost = 0, hovering = false, visible = false, lastT = performance.now();

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    var dx = e.clientX - tx, dy = e.clientY - ty;
    if (visible) boost = Math.min(2.6, boost + Math.hypot(dx, dy) * 0.015);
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
    boost = Math.min(3.5, boost + 1.8);
    ball.classList.add('is-down');
  }, { passive: true });

  document.addEventListener('pointerup', function () {
    ball.classList.remove('is-down');
  }, { passive: true });

  function frame(now) {
    var dt = Math.min(48, now - lastT) / 16.67;
    lastT = now;
    x += (tx - x) * 0.38;
    y += (ty - y) * 0.38;
    if (!reduced && spiral) {
      var baseRate = hovering ? 0.85 : 0.34;
      spinPhase = (spinPhase + (baseRate + boost) * dt) % 20.4;
      boost *= 0.91;
      spiral.setAttribute('transform', 'translate(0,' + (-spinPhase).toFixed(2) + ')');
    }
    var scale = ball.classList.contains('is-down') ? 0.88 : (hovering ? 1.14 : 1);
    ball.style.transform = 'translate3d(' + (x - 10) + 'px,' + (y - 10) + 'px,0) scale(' + scale + ')';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
