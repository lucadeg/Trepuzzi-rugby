(function () {
  'use strict';
  var E = window.TurboEngine, $ = function (id) { return document.getElementById(id); };
  var KEY = 'trepuzzi.turbo.v1', R = { played: 0, won: 0, drawn: 0, best: 0 }, st = null, busy = false;
  const friendly = window.ArcadeFriendly;
  const invite = friendly.invite;
  if (invite) {
    $('lvl').value = invite.level;
    $('lvl').disabled = true;
  }
  const matchKey = 'trepuzzi.turbo.match.v1';
  let moves = '', saved = null;
  function warn() {
    $('storage-note').textContent = 'Salvataggio non disponibile. Tieni aperta la pagina per continuare la partita.';
    $('storage-note').hidden = false;
  }
  try {
    const record = friendly.read(KEY);
    for (const key of Object.keys(R)) {
      if (Number.isSafeInteger(record?.[key]) && record[key] >= 0) R[key] = record[key];
    }
  } catch { warn(); }
  try {
    const last = friendly.read(matchKey);
    if (last && last.moves && E.replay(last.seed, last.level, last.moves)?.over === false) {
      saved = last;
      $('resume-panel').hidden = false;
      $('resume-info').textContent = 'Turno ' + (last.moves.length + 1) + '/18 · ' + last.level;
    }
  } catch { warn(); }
  function persist() {
    try {
      if (st.over) {
        friendly.clear(matchKey);
        friendly.write(KEY, R);
      } else {
        friendly.write(matchKey, { seed: st.seedUsed, level: st.level, moves });
      }
    } catch { warn(); }
  }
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
    const boost = $('boost').checked && st.boost.you > 0;
    const ev = E.play(st, i, boost);
    moves += String(i + (boost ? 3 : 0));
    $('boost').checked = false;
    describe(ev);
    persistTurn();
    busy = false;
  }
  function describe(ev) {
    const attacking = ev.attacker === 'you';
    $('last').textContent = 'Tu: ' + (attacking ? E.ATT : E.DEF)[ev.cardYou] + ' · CPU: ' +
      (attacking ? E.DEF : E.ATT)[ev.cardCpu] + ' → ' + ev.text + '.';
    const li = el('li');
    li.append(el('strong', {}, 'T' + ev.turn + ' '), (attacking ? 'Tu attacchi' : 'CPU attacca') + ': ' + ev.text);
    $('log').prepend(li);
  }
  function persistTurn() {
    if (st.over) { finish(); return; }
    persist();
    render();
    $('hand').querySelector('button').focus();
  }
  function finish() {
    var w = E.winner(st), m = st.score.you - st.score.cpu;
    R.played++; if (w === 'you') { R.won++; if (m > R.best) R.best = m; } else if (w === 'draw') R.drawn++; persist(); rec();
    $('game').hidden = true; var e = $('end'); e.hidden = false; e.replaceChildren();
    e.appendChild(el('h2', {}, w === 'you' ? 'Hai vinto!' : w === 'cpu' ? 'Ha vinto la CPU' : 'Pareggio'));
    e.appendChild(el('div', { 'class': 'big' }, st.score.you + ' – ' + st.score.cpu));
    if (invite) {
      const outcome = m === invite.margin ? 'Sfida pareggiata' : m > invite.margin ? 'Sfida vinta' : 'Sfida persa';
      e.appendChild(el('p', { id: 'challenge-result' }, outcome + ' · Scarto tuo ' + m + ', avversario ' + invite.margin));
    }
    e.appendChild(el('p', {}, $('last').textContent));
    e.appendChild(el('p', {}, w === 'you' ? 'Ottima lettura del gioco. Prova un livello più alto.' : 'Varia le tue scelte: la CPU impara dalle tue abitudini.'));
    var row = el('div', { 'class': 'row', style: 'justify-content:center' }), b = el('button', { 'class': 'btn go', type: 'button' }, 'Rivincita');
    b.dataset.i18n = 'turbo.rematch';
    b.addEventListener('click', () => start());
    const settings = el('button', { 'class': 'btn alt', type: 'button', 'data-i18n': 'turbo.settings' }, 'Cambia difficoltà');
    settings.addEventListener('click', () => {
      e.hidden = true;
      $('setup').hidden = false;
      $('lvl').focus();
    });
    row.appendChild(b);
    if (!invite) row.appendChild(settings);
    e.appendChild(row);
    e.appendChild(friendly.share(['t1', st.seedUsed, st.level, moves].join('.'),
      'Chi apre il link gioca contro il computer con le stesse carte iniziali e la stessa difficoltà. Vince chi ottiene lo scarto migliore. Il link contiene le mosse della partita.'));
    b.focus();
  }
  function start(previous) {
    moves = previous?.moves || '';
    st = previous ? E.replay(previous.seed, previous.level, moves) :
      E.newMatch(invite?.seed ?? ((Date.now() ^ (Math.random() * 4294967296)) >>> 0), $('lvl').value);
    saved = null;
    $('lvl').value = st.level;
    $('resume-panel').hidden = true;
    $('setup').hidden = true;
    $('end').hidden = true;
    $('game').hidden = false;
    $('boost').checked = false;
    $('log').replaceChildren();
    $('last').textContent = 'Calcio d’inizio: la palla è tua.';
    st.log.forEach(describe);
    persistTurn();
  }
  $('go').addEventListener('click', () => {
    if (saved && !confirm('Iniziare una nuova partita e sostituire quella salvata?')) return;
    start();
  });
  $('resume').addEventListener('click', () => { if (saved) start(saved); });
})();
