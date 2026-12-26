(function () {
  'use strict';
  var E = window.TurboEngine, $ = function (id) { return document.getElementById(id); };
  var KEY = 'trepuzzi.turbo.v1', R = { played: 0, won: 0, drawn: 0, best: 0, streak: 0, bestStreak: 0 }, st = null, busy = false;
  var HINTS = {
    atk: { P: 'Batte Pressione e Copertura · teme Muro', A: 'Batte Muro · teme Pressione', C: 'Batte Muro e Pressione · teme Copertura' },
    def: { M: 'Ferma Pick & Go · teme Ampiezza', R: 'Ferma Ampiezza · teme Pick & Go', V: 'Ferma Calcio tattico · teme Pick & Go' }
  };
  const friendly = window.ArcadeFriendly;
  const invite = friendly.invite;
  const qp = new URLSearchParams(location.search);
  const safeText = v => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) : '';
  function context(source) {
    const home = safeText(source?.home), away = safeText(source?.away);
    return !invite && home && away ? { home, away, comp:safeText(source.comp) } : null;
  }
  const initialContext = context(Object.fromEntries(['home','away','comp'].map(k => [k, qp.get(k)])));
  let matchCtx = initialContext;
  if (invite) {
    $('lvl').value = invite.level;
    $('lvl').disabled = true;
  } else if (matchCtx) {
    const reqLvl = qp.get('lvl');
    if (E.LEVELS.includes(reqLvl)) $('lvl').value = reqLvl;
    const banner = el('p', { 'class': 'note', id: 'match-ctx' },
      (matchCtx.comp ? matchCtx.comp + ' · ' : '') + matchCtx.home + ' vs ' + matchCtx.away);
    $('setup').prepend(banner);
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
    const previous = record?.replay;
    if (previous && E.replay(previous.seed, previous.level, previous.moves)?.over &&
        (!invite || (previous.seed === invite.seed && previous.level === invite.level))) {
      R.replay = previous;
      showReplay($('setup'), previous);
    }
  } catch { warn(); }
  try {
    const last = friendly.read(matchKey);
    if (last && E.replay(last.seed, last.level, last.moves)?.over === false &&
        (!invite || (last.seed === invite.seed && last.level === invite.level))) {
      saved = last;
      $('resume-panel').hidden = false;
      const teams = context(last.context);
      $('resume-info').textContent = (teams ? teams.home + ' vs ' + teams.away + ' · ' : '') +
        'Turno ' + (last.moves.length + 1) + '/18 · ' + last.level;
    }
  } catch { warn(); }
  function persist() {
    try {
      const snapshot = { seed:st.seedUsed, level:st.level, moves, context:matchCtx };
      if (st.over) {
        R.replay = snapshot;
        friendly.write(KEY, R);
        friendly.clear(matchKey);
      } else {
        friendly.write(matchKey, snapshot);
      }
    } catch { warn(); }
  }
  function rec() {
    if (!R.played) { $('rec').textContent = 'Ancora nessuna partita giocata.'; return; }
    $('rec').textContent = 'Le tue partite: ' + R.played + ' · vittorie ' + R.won + ' · pareggi ' + R.drawn +
      ' · miglior margine +' + R.best + (R.bestStreak > 1 ? ' · striscia record ' + R.bestStreak : '') + '.';
  }
  function el(t, a, txt) { var n = document.createElement(t); for (var k in a || {}) n.setAttribute(k, a[k]); if (txt) n.textContent = txt; return n; }
  rec();

  function render() {
    $('sy').textContent = (matchCtx ? matchCtx.home : 'Tu') + ' ' + st.score.you;
    $('sc').textContent = (matchCtx ? matchCtx.away : 'CPU') + ' ' + st.score.cpu;
    $('turn').textContent = 'Turno ' + Math.min(st.turn + 1, st.maxTurns) + '/' + st.maxTurns;
    var youAtt = st.possession === 'you', pos = Math.max(0, Math.min(100, st.pos));
    // la barra è sempre dal punto di vista di chi attacca verso la meta avversaria
    $('mfill').style.width = pos + '%'; $('mball').style.left = Math.max(3, Math.min(97, pos)) + '%';
    $('meter').setAttribute('aria-label', (youAtt ? 'Attacchi: ' : 'La CPU attacca: ') + Math.round(pos) + ' su 100 verso la meta');
    $('mfill').style.background = youAtt ? '#2f8a46' : '#8a2f2f';
    $('role').textContent = youAtt ? 'Attacchi (fase ' + (st.phase + 1) + ' di 3): scegli la tattica.' : 'Difendi: scegli come fermare la CPU (fase ' + (st.phase + 1) + ' di 3).';
    var role = youAtt ? 'atk' : 'def', names = youAtt ? E.ATT : E.DEF, h = $('hand'); h.replaceChildren();
    var boosted = $('boost').checked && st.boost.you > 0;
    st.hands.you[role].forEach(function (c, i) {
      var li = el('li'), b = el('button', { type: 'button', 'class': boosted ? 'boosted' : '' }, names[c.kind]);
      var pTxt = 'Forza ' + c.power.toFixed(2).replace('.', ',') + (boosted ? ' → ' + (c.power * 1.5).toFixed(2).replace('.', ',') : '');
      b.appendChild(el('small', {}, pTxt));
      b.appendChild(el('small', { 'class': 'hint' }, HINTS[role][c.kind]));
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
    const tag = ev.boostYou ? ' [Turbo]' : '';
    $('last').textContent = 'Tu: ' + (attacking ? E.ATT : E.DEF)[ev.cardYou] + tag + ' · CPU: ' +
      (attacking ? E.DEF : E.ATT)[ev.cardCpu] + ' → ' + ev.text + '.';
    const li = el('li');
    li.append(el('strong', {}, 'T' + ev.turn + ' '), (attacking ? 'Tu attacchi' : 'CPU attacca') + tag + ': ' + ev.text);
    $('log').prepend(li);
  }
  function persistTurn() {
    if (st.over) { finish(); return; }
    persist();
    render();
    $('hand').querySelector('button').focus();
  }
  // Rebuild each frame from the decisions, leaving the live game and record untouched.
  function showReplay(parent, snapshot) {
    const match = E.replay(snapshot.seed, snapshot.level, snapshot.moves);
    if (!match?.over) return;
    const teams = context(snapshot.context);
    const details = el('details', { 'class':'turn-replay game-detail' });
    const slider = el('input', { type:'range', min:'0', max:String(match.turn), value:String(match.turn),
      step:'1', id:'replay-step', 'aria-labelledby':'replay-title' });
    const index = el('span', { id:'replay-index', 'class':'tag' });
    const board = el('div', { 'class':'duel-score' });
    const score = el('b', { id:'replay-score' });
    board.append(el('span',{},teams?.home || 'Tu'), score, el('span',{},teams?.away || 'CPU'));
    const caption = el('p', { 'class':'note', role:'status' });
    const markers = el('div', { 'class':'replay-track', 'aria-hidden':'true' });
    const frames = [[0,0]];
    for (const event of match.log) {
      const row = frames[frames.length - 1].slice();
      row[event.attacker === 'you' ? 0 : 1] += event.points;
      frames.push(row);
      markers.appendChild(el('i', { 'class':event.attacker + (event.points ? ' scored' : '') }));
    }
    function seek() {
      const n = Number(slider.value);
      const event = match.log[n-1];
      index.textContent = n + ' / ' + match.turn;
      score.textContent = frames[n].join(' – ');
      slider.setAttribute('aria-valuetext', index.textContent + ' · ' + score.textContent);
      Array.from(markers.children).forEach((mark,i) => mark.classList.toggle('current', i === n-1));
      caption.textContent = event ? (event.attacker === 'you' ? (teams?.home || 'Tu') : (teams?.away || 'CPU')) +
        ' · ' + E.ATT[event.atk] + ' / ' + E.DEF[event.def] + (event.boostYou ? ' [Turbo]' : '') +
        ' · ' + event.text : $('go').textContent;
    }
    slider.addEventListener('input', seek);
    details.append(el('summary', { id:'replay-title', 'data-i18n':'games.replay' }, 'Replay'),
      board, index, markers, slider, caption);
    parent.appendChild(details);
    seek();
  }

  function finish() {
    var w = E.winner(st), m = st.score.you - st.score.cpu;
    R.played++;
    if (w === 'you') {
      R.won++; R.streak++;
      if (m > R.best) R.best = m;
      if (R.streak > R.bestStreak) R.bestStreak = R.streak;
    } else {
      if (w === 'draw') R.drawn++;
      R.streak = 0;
    }
    persist(); rec();
    $('game').hidden = true; var e = $('end'); e.hidden = false; e.replaceChildren();
    e.appendChild(el('h2', {}, w === 'you' ? 'Hai vinto!' : w === 'cpu' ? 'Ha vinto la CPU' : 'Pareggio'));
    e.appendChild(el('div', { 'class': 'big' }, st.score.you + ' – ' + st.score.cpu));
    var ms = E.stats(st), grid = el('dl', { 'class': 'stats-grid', 'aria-label': 'Riepilogo partita' });
    [
      ['Meta', ms.tries + (ms.conversions ? ' (' + ms.conversions + ' trasf.)' : '')],
      ['Calci +3', String(ms.penalties)],
      ['Palle recuperate', String(ms.turnoversWon)],
      ['Palle perse', String(ms.turnoversLost)],
      ['Turbo usati', ms.boostsUsed + '/2'],
      ['Miglior avanzamento', ms.bestGain > 0 ? '+' + ms.bestGain + ' m' : '0 m']
    ].forEach(function (pair) {
      var item = el('div', {});
      item.append(el('dt', {}, pair[0]), el('dd', {}, pair[1]));
      grid.appendChild(item);
    });
    e.appendChild(grid);
    showReplay(e, { seed:st.seedUsed, level:st.level, moves, context:matchCtx });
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
      const replay = e.querySelector('.turn-replay');
      if (replay) { replay.open = false; $('setup').appendChild(replay); }
      matchCtx = initialContext;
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
    $('setup').querySelector('.turn-replay')?.remove();
    $('end').replaceChildren();
    if (previous) matchCtx = Object.hasOwn(previous, 'context') ? context(previous.context) : initialContext;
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
  $('boost').addEventListener('change', () => { if (st && !st.over) render(); });
  $('resume').addEventListener('click', () => { if (saved) start(saved); });
})();
