(function () {
  'use strict';
  var E = window.TurboEngine, $ = function (id) { return document.getElementById(id); };
  var KEY = 'trepuzzi.turbo.v1', R = { played: 0, won: 0, drawn: 0, best: 0 }, st = null, busy = false;
  try { var x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x) for (var k in R) if (typeof x[k] === 'number') R[k] = x[k]; } catch (e) { /* ignora */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch (e) { /* ignora */ } }
  function rec() { $('rec').textContent = R.played ? 'Le tue partite: ' + R.played + ' · vittorie ' + R.won + ' · pareggi ' + R.drawn + ' · miglior margine +' + R.best + '.' : 'Ancora nessuna partita giocata.'; }
  function el(t, a, txt) { var n = document.createElement(t); for (var k in a || {}) n.setAttribute(k, a[k]); if (txt) n.textContent = txt; return n; }
  rec();

  function render() {
    $('sy').textContent = 'Tu ' + st.score.you; $('sc').textContent = 'CPU ' + st.score.cpu;
    $('turn').textContent = 'Turno ' + Math.min(st.turn + 1, st.maxTurns) + '/' + st.maxTurns;
    var youAtt = st.possession === 'you', pos = Math.max(0, Math.min(100, st.pos));
    // la barra è sempre dal punto di vista di chi attacca verso la meta avversaria
    $('mfill').style.width = pos + '%'; $('mball').style.left = Math.max(3, Math.min(97, pos)) + '%';
    $('meter').setAttribute('aria-label', (youAtt ? 'Attacchi: ' : 'La CPU attacca: ') + Math.round(pos) + ' su 100 verso la meta');
    $('mfill').style.background = youAtt ? '#2f8a46' : '#8a2f2f';
    $('role').textContent = youAtt ? 'Attacchi (fase ' + (st.phase + 1) + ' di 3): scegli la tattica.' : 'Difendi: scegli come fermare la CPU (fase ' + (st.phase + 1) + ' di 3).';
    var role = youAtt ? 'atk' : 'def', names = youAtt ? E.ATT : E.DEF, h = $('hand'); h.replaceChildren();
    st.hands.you[role].forEach(function (c, i) {
      var li = el('li'), b = el('button', { type: 'button' }, names[c.kind]);
      b.appendChild(el('small', {}, 'Forza ' + c.power.toFixed(2).replace('.', ',')));
      b.addEventListener('click', function () { turn(i); }); li.appendChild(b); h.appendChild(li);
    });
    $('bleft').textContent = st.boost.you + ' rimasti'; $('boost').disabled = st.boost.you <= 0;
    if (st.boost.you <= 0) $('boost').checked = false;
  }
  function turn(i) {
    if (busy || st.over) return; busy = true;
    var ev = E.play(st, i, $('boost').checked); $('boost').checked = false;
    var youAtt = ev.attacker === 'you';
    $('last').textContent = 'Tu: ' + (youAtt ? E.ATT : E.DEF)[ev.cardYou] + ' · CPU: ' + (youAtt ? E.DEF : E.ATT)[ev.cardCpu] + ' → ' + ev.text + '.';
    var li = el('li'); li.appendChild(el('strong', {}, 'T' + ev.turn + ' ')); li.appendChild(document.createTextNode((youAtt ? 'Tu attacchi' : 'CPU attacca') + ': ' + ev.text));
    $('log').insertBefore(li, $('log').firstChild);
    busy = false;
    if (st.over) finish(); else { render(); var f = $('hand').querySelector('button'); if (f) f.focus(); }
  }
  function finish() {
    var w = E.winner(st), m = st.score.you - st.score.cpu;
    R.played++; if (w === 'you') { R.won++; if (m > R.best) R.best = m; } else if (w === 'draw') R.drawn++; save(); rec();
    $('game').hidden = true; var e = $('end'); e.hidden = false; e.replaceChildren();
    e.appendChild(el('h2', {}, w === 'you' ? 'Hai vinto!' : w === 'cpu' ? 'Ha vinto la CPU' : 'Pareggio'));
    e.appendChild(el('div', { 'class': 'big' }, st.score.you + ' – ' + st.score.cpu));
    e.appendChild(el('p', {}, w === 'you' ? 'Ottima lettura del gioco. Prova un livello più alto.' : 'Varia le tue scelte: la CPU impara dalle tue abitudini.'));
    var row = el('div', { 'class': 'row', style: 'justify-content:center' }), b = el('button', { 'class': 'btn go', type: 'button' }, 'Rivincita');
    b.addEventListener('click', function () { e.hidden = true; $('setup').hidden = false; start(); }); row.appendChild(b); e.appendChild(row); b.focus();
  }
  function start() {
    st = E.newMatch((Date.now() ^ (Math.random() * 4294967296)) >>> 0, $('lvl').value);
    $('setup').hidden = true; $('end').hidden = true; $('game').hidden = false; $('log').replaceChildren(); $('last').textContent = 'Calcio d’inizio: la palla è tua.'; render();
    $('hand').querySelector('button').focus();
  }
  $('go').addEventListener('click', start);
})();
