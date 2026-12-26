(function () {
  'use strict';
  var F = window.FantasyEngine, app = document.getElementById('app'), KEY = 'trepuzzi.fantasy.v1';
  const friendly = window.ArcadeFriendly;
  const emptyDraft = () => ({ ids: [], captain: '', name: 'La tua squadra' });
  const S = { draft: emptyDraft(), league: null, view: 'giornata', filter: 'ALL', swap: null, roundView: null };
  function notice(message) {
    const note = document.getElementById('storage-note');
    note.textContent = message;
    note.hidden = false;
  }
  try {
    const saved = friendly.read(KEY);
    const draft = saved?.draft;
    if (draft && F.canComplete(draft.ids)) {
      S.draft.ids = draft.ids;
      if (draft.ids.includes(draft.captain)) S.draft.captain = draft.captain;
      if (typeof draft.name === 'string' && draft.name.trim()) S.draft.name = draft.name.slice(0, 30);
    }
    if (F.validLeague(saved?.league) && (!friendly.invite ||
        (saved.league.seed === friendly.invite.seed &&
         saved.league.teams[5].captain === friendly.invite.team.captain &&
         saved.league.teams[5].ids.join() === friendly.invite.team.ids.join()))) S.league = saved.league;
    else if (saved?.league) notice('Stagione non leggibile. Puoi ripartire dalla rosa disponibile.');
  } catch {
    notice('Salvataggio non disponibile. Puoi comunque giocare in questa pagina.');
  }
  function save() {
    try { friendly.write(KEY, { draft: S.draft, league: S.league }); }
    catch { notice('Salvataggio non disponibile. Tieni aperta la pagina per continuare la partita.'); }
  }
  function el(t, a, kids) { var n = document.createElement(t); for (var k in a || {}) { if (k === 'text') n.textContent = a[k]; else if (k === 'class') n.className = a[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), a[k]); else n.setAttribute(k, a[k]); } (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return n; }
  const labels = { 'Partita rapida': 'fantasy.quickStart', 'Completa automaticamente': 'fantasy.autoFill', 'Inizia la stagione': 'fantasy.start', 'Nuova stagione': 'fantasy.restart' };
  function btn(text, cls, fn, dis, label) { var b = el('button', { type: 'button', 'class': 'btn ' + (cls || ''), text: text }); if (Object.hasOwn(labels, text)) b.dataset.i18n = labels[text]; if (dis) b.disabled = true; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function say(t) { var s = document.getElementById('fmsg'); if (s) s.textContent = t; }
  function draw(focusId) { app.replaceChildren(); (S.league ? season : build)(); if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); } }
  function playerLi(p, extra, sel, last, tot) {
    var stat = (last != null ? ' · ultima ' + last + ' pt' : '') + (tot ? ' · media ' + tot.avg.toFixed(1).replace('.', ',') + ' (' + tot.total + ' tot)' : '');
    var li = el('li', { 'class': sel ? 'sel' : '' }, [el('strong', { text: p.name }), el('div', { 'class': 'note', text: F.POS[p.pos] + ' · valore ' + p.rating + ' · ' + p.price + ' cr' + stat })]);
    var row = el('div', { 'class': 'row' }, extra); li.appendChild(row); return li;
  }

  function completeDraft() {
    const draft = S.draft;
    draft.ids = F.autoFill(draft.ids);
    if (!draft.ids.includes(draft.captain)) {
      draft.captain = draft.ids.reduce((a, b) => F.byId(a).rating >= F.byId(b).rating ? a : b);
    }
  }
  function begin(quick) {
    try {
      if (quick) completeDraft();
      const { ids, captain, name } = S.draft;
      S.league = F.newLeague(friendly.invite?.seed || 'L' + Date.now(), ids, captain, name);
      if (friendly.invite) S.league.teams[5] = friendly.invite.team;
    } catch (error) {
      say(error.message);
      return;
    }
    S.view = 'giornata';
    S.roundView = null;
    save();
    draw('vt');
  }
  function tableRegion(table, name) {
    return el('div', { role: 'region', 'aria-label': name, tabindex: '0', 'class': 'table-scroll' }, [table]);
  }

  function build() {
    const d = S.draft, ids = d.ids, used = F.cost(ids), left = F.BUDGET - used;
    app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'bt' }, [
      el('h2', { id: 'bt', tabindex: '-1', text: 'Costruisci la rosa' }),
      el('p', { id: 'fmsg', role: 'status', 'aria-live': 'polite', text: ids.length + '/15 giocatori · ' + left + ' crediti rimasti' }),
      el('div', { 'class': 'row' }, [el('label', { 'for': 'tname', text: 'Nome squadra' }), (function () { var i = el('input', { id: 'tname', maxlength: '30', value: d.name, style: 'font:inherit;color:#fff;background:#120c0e;border:1.5px solid #5b3a3e;border-radius:.5rem;padding:.55rem .7rem;min-height:44px' }); i.addEventListener('input', function () { d.name = (i.value.trim() || 'La tua squadra').slice(0, 30); save(); }); return i; })(),
      ]),
      el('div', { 'class': 'row' }, [
        !ids.length && btn('Partita rapida', 'go', () => begin(true)),
        btn('Completa automaticamente', 'alt', function () {
          try { completeDraft(); } catch (error) { say(error.message); return; }
          save(); draw('cap');
        }, ids.length === 15),
        ids.length > 0 && btn('Svuota', 'alt', function () { d.ids = []; d.captain = ''; save(); draw('bt'); })
      ]),
      !ids.length && el('p', { 'class': 'note', text: 'Partita rapida sceglie rosa e capitano. Preferisci scegliere tu? Parti dal mercato.' })
    ]));
    if (ids.length === 15) {
      const cap = el('select', { id: 'cap' }, [el('option', { value: '', text: 'Scegli il capitano' })].concat(
        ids.map(id => el('option', { value: id, text: F.byId(id).name }))));
      cap.value = d.captain;
      cap.addEventListener('change', function () { d.captain = cap.value; save(); draw('cap'); });
      app.firstChild.appendChild(el('div', { 'class': 'row' }, [
        el('label', { 'for': 'cap', text: 'Capitano (punti doppi)' }), cap,
        btn('Inizia la stagione', 'go', () => begin(false), !!F.check(ids) || !d.captain)
      ]));
    } else {
      app.firstChild.appendChild(btn('Vai al mercato', 'alt', () => document.getElementById('mk').focus()));
    }
    var grid = el('div', { 'class': 'pitchgrid' });
    const rosterByRole = new Map();
    for (const id of ids) {
      const player = F.byId(id);
      if (!rosterByRole.has(player.pos)) rosterByRole.set(player.pos, []);
      rosterByRole.get(player.pos).push(player);
    }
    Object.keys(F.SLOTS).forEach(function (k) {
      for (var i = 0; i < F.SLOTS[k]; i++) {
        const p = rosterByRole.get(k)?.[i], s = el('div', { 'class': 'slot' + (p ? ' full' : '') });
        if (p) { s.appendChild(el('strong', { text: p.name })); s.appendChild(el('div', { 'class': 'note', text: F.POS[k] + ' · ' + p.rating + ' · ' + p.price + ' cr' })); s.appendChild(btn('Rimuovi', 'alt', function () { d.ids = d.ids.filter(function (x) { return x !== p.id; }); if (d.captain === p.id) d.captain = ''; save(); draw('bt'); }, false, 'Rimuovi ' + p.name)); }
        else s.appendChild(el('span', { 'class': 'note', text: F.POS[k] + ': libero' }));
        grid.appendChild(s);
      }
    });
    app.appendChild(el('section', { 'class': 'panel', 'aria-label': 'La tua rosa' }, [el('h3', { text: 'Rosa' }), grid]));
    if (ids.length === 15) return;
    var sel = el('select', { id: 'pf' }, [el('option', { value: 'ALL', text: 'Tutti i ruoli' })].concat(Object.keys(F.POS).map(function (k) { return el('option', { value: k, text: F.POS[k] }); })));
    sel.value = S.filter; sel.addEventListener('change', function () { S.filter = sel.value; draw('pf'); });
    var ul = el('ul', { 'class': 'pl', role: 'list' });
    F.pool().filter(function (p) { return (S.filter === 'ALL' || p.pos === S.filter) && ids.indexOf(p.id) < 0; }).sort(function (a, b) { return b.rating - a.rating; }).forEach(function (p) {
      const can = F.canComplete([...ids, p.id]);
      ul.appendChild(playerLi(p, [btn('Aggiungi', 'go', function () { d.ids.push(p.id); save(); draw(d.ids.length === 15 ? 'cap' : 'pf'); }, !can, 'Aggiungi ' + p.name)]));
    });
    app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'mk' }, [
      el('div', { 'class': 'row', style: 'justify-content:space-between' }, [
        el('h3', { id: 'mk', tabindex: '-1', text: 'Mercato' }),
        el('span', { 'class': 'tag', text: ids.length + '/15 · ' + left + ' cr rimasti' })
      ]),
      el('p', { 'class': 'note', text: 'Puoi scegliere solo chi lascia abbastanza crediti per completare tutti i ruoli.' }),
      el('div', { 'class': 'row' }, [el('label', { 'for': 'pf', text: 'Ruolo' }), sel]),
      ul
    ]));
  }

  function fixtureSummary(lg) {
    const me = lg.teams[0].name;
    if (friendly.invite) {
      const duel = F.headToHead(lg, 5);
      const label = duel.outcome || 'total';
      const text = { won:'Challenge won', draw:'Challenge drawn', lost:'Challenge lost', total:'Aggregate' };
      const score = el('div', { id:'friendly-result', 'class':'duel', role:'status', 'data-outcome':label }, [
        el('strong', { 'data-i18n':'games.' + label, text:text[label] }),
        el('span', { 'class':'tag', text:duel.played + ' / 2' }),
        el('div', { 'class':'duel-score' }, [
          el('span',{text:me}), el('b',{text:duel.scored + ' – ' + duel.conceded}), el('span',{text:lg.teams[5].name})
        ])
      ]);
      app.firstChild.appendChild(score);
    }
    const grid = el('ol', { 'class':'fixture-list', role:'list' });
    for (const match of F.seasonSchedule(lg)) {
      const opponent = lg.teams[match.opponent].name;
      const home = match.home ? me : opponent;
      const away = match.home ? opponent : me;
      const score = match.scored === null ? 'vs' : match.home
        ? match.scored + ' – ' + match.conceded : match.conceded + ' – ' + match.scored;
      const row = el('li', {}, [
        el('span', { text:String(match.round) }), el('span', { text:home }),
        el('b', { text:score }), el('span', { text:away })
      ]);
      if (match.round === lg.round + 1) row.setAttribute('aria-current','step');
      grid.appendChild(row);
    }
    const details = el('details', { id:'season-schedule', 'class':'game-detail' }, [
      el('summary', { 'data-i18n':'fantasy.schedule', text:'Season schedule' }), grid
    ]);
    if (S.scheduleOpen) details.open = true;
    details.addEventListener('toggle', () => { if (details.isConnected) S.scheduleOpen = details.open; });
    app.firstChild.appendChild(details);
  }

  function season() {
    var lg = S.league, me = lg.teams[0], over = lg.round >= F.ROUNDS, st = F.standings(lg), pos = st.findIndex(function (x) { return x.you; }) + 1;
    var tabs = el('nav', { 'class': 'row', 'aria-label': 'Sezioni' }, ['rosa', 'giornata', 'classifica'].map(function (v) { var b = btn({ rosa: 'Rosa e trasferimenti', giornata: 'Giornata', classifica: 'Classifica' }[v], S.view === v ? 'go' : '', function () { S.view = v; S.swap = null; draw('vt'); }); b.setAttribute('aria-pressed', String(S.view === v)); return b; }));
    app.appendChild(el('section', { 'class': 'panel' }, [el('h2', { id: 'vt', tabindex: '-1', text: me.name }), el('p', { role: 'status', text: over ? 'Stagione conclusa: ' + pos + '° posto su 6.' : 'Giornata ' + (lg.round + 1) + ' di ' + F.ROUNDS + ' · trasferimenti rimasti ' + lg.transfers + ' · attuale posizione ' + pos + '°' }), tabs]));
    fixtureSummary(lg);
    const roster = me.ids.map(id => id.slice(1)).join('-');
    const code = ['f1', lg.seed, roster, me.captain.slice(1)].join('.');
    app.firstChild.appendChild(friendly.share(code, 'Chi apre il link affronta la tua formazione attuale nelle giornate 1 e 6. Il link include la rosa e il capitano, senza il nome della squadra.'));
    app.firstChild.appendChild(el('p', { 'class': 'note' }, [
      'Vuoi simulare una partita reale di Serie B, Serie A Elite o Sei Nazioni? ',
      el('a', { href: '../live/', text: 'Apri il Match Center Live' }),
      '.'
    ]));
    if (S.view === 'classifica') return table(st);
    if (S.view === 'giornata') return round(lg, over, st, pos);
    squad(lg);
  }
  function lastPoints(lg) {
    const last = lg.history[lg.history.length - 1];
    return last?.playerPoints || {};
  }
  function squad(lg) {
    var me = lg.teams[0], scored = lastPoints(lg), totals = F.seasonTotals(lg), ul = el('ul', { 'class': 'pl', role: 'list' });
    me.ids.map(F.byId).sort(function (a, b) { return Object.keys(F.POS).indexOf(a.pos) - Object.keys(F.POS).indexOf(b.pos); }).forEach(function (p) {
      var isCap = me.captain === p.id, row = [];
      if (!isCap && lg.round < F.ROUNDS) row.push(btn('Nomina capitano', 'alt', function () { me.captain = p.id; save(); draw('vt'); }, false, 'Nomina capitano ' + p.name));
      row.push(btn(S.swap === p.id ? 'Annulla' : 'Sostituisci', 'alt', function () { S.swap = S.swap === p.id ? null : p.id; draw(S.swap ? 'sw' : 'vt'); }, lg.round >= F.ROUNDS || lg.transfers <= 0, (S.swap === p.id ? 'Annulla sostituzione di ' : 'Sostituisci ') + p.name));
      var li = playerLi(p, row, S.swap === p.id, scored[p.id], totals[p.id]); if (isCap) li.firstChild.appendChild(el('span', { 'class': 'tag', text: ' CAPITANO' })); ul.appendChild(li);
    });
    app.appendChild(el('section', { 'class': 'panel', 'aria-label': 'Rosa' }, [el('p', { 'class': 'note', text: 'Crediti spesi ' + F.cost(me.ids) + '/' + F.BUDGET + '. Max ' + 2 + ' trasferimenti a giornata, solo allo stesso ruolo.' }), el('p', { id: 'fmsg', role: 'status', 'aria-live': 'polite' }), ul]));
    if (S.swap) {
      var out = F.byId(S.swap), l2 = el('ul', { 'class': 'pl', role: 'list' });
      F.pool().filter(function (p) { return p.pos === out.pos && me.ids.indexOf(p.id) < 0; }).sort(function (a, b) { return b.rating - a.rating; }).forEach(function (p) {
        var ok = F.cost(me.ids) - out.price + p.price <= F.BUDGET;
        l2.appendChild(playerLi(p, [btn('Acquista', 'go', function () { try { F.transfer(lg, out.id, p.id); S.swap = null; save(); draw('vt'); } catch (e) { say(e.message); } }, !ok, 'Acquista ' + p.name + ' al posto di ' + out.name)]));
      });
      app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'sw' }, [el('h3', { id: 'sw', tabindex: '-1', text: 'Chi prende il posto di ' + out.name + '?' }), l2]));
    }
  }
  function round(lg, over, st, pos) {
    var box = el('section', { 'class': 'panel', 'aria-label': 'Giornata' });
    if (!over) {
      var nextFix = F.upcomingFixtures(lg).find(function (m) { return m[0] === 0 || m[1] === 0; });
      if (nextFix) {
        var opp = nextFix[0] === 0 ? lg.teams[nextFix[1]].name : lg.teams[nextFix[0]].name;
        var home = nextFix[0] === 0 ? 'in casa' : 'in trasferta';
        box.appendChild(el('p', { 'class': 'note', text: 'Prossima sfida (giornata ' + (lg.round + 1) + '): vs ' + opp + ' (' + home + ').' }));
      }
      box.appendChild(el('div', { 'class': 'row' }, [btn('Gioca la giornata ' + (lg.round + 1), 'go', function () { F.playRound(lg); S.roundView = lg.history.length - 1; save(); S.view = 'giornata'; draw('vt'); })]));
    } else {
      box.appendChild(el('p', { text: pos === 1 ? 'Campione! Hai vinto la stagione.' : 'Stagione conclusa al ' + pos + '° posto. Riprova con una rosa diversa.' }));
      var totals = F.seasonTotals(lg);
      var mvp = Object.entries(totals).map(function (pair) { return { p: F.byId(pair[0]), s: pair[1] }; })
        .filter(function (x) { return x.p; }).sort(function (a, b) { return b.s.total - a.s.total; })[0];
      if (mvp) box.appendChild(el('p', { 'class': 'note', text: 'MVP della stagione: ' + mvp.p.name + ' (' + mvp.s.total + ' pt in ' + mvp.s.games + ' giornate).' }));
      box.appendChild(el('div', { 'class': 'row' }, [btn('Nuova stagione', 'go', function () { if (!confirm('Iniziare una nuova stagione? La stagione attuale verrà cancellata.')) return; S.league = null; S.scheduleOpen = false; S.draft = { ids: [], captain: '', name: S.draft.name }; S.filter = 'ALL'; S.roundView = null; save(); draw('bt'); })]));
    }
    var idx = (S.roundView != null && S.roundView >= 0 && S.roundView < lg.history.length) ? S.roundView : lg.history.length - 1;
    var h = lg.history[idx];
    if (h) {
      if (lg.history.length > 1) {
        var rsel = el('select', { id: 'rpick', 'aria-label': 'Scegli giornata' }, lg.history.map(function (item, i) {
          return el('option', { value: String(i), text: 'Giornata ' + item.round });
        }));
        rsel.value = String(idx);
        rsel.addEventListener('change', function () { S.roundView = Number(rsel.value); draw('rpick'); });
        box.appendChild(el('div', { 'class': 'row' }, [el('label', { 'for': 'rpick', text: 'Storico' }), rsel]));
      }
      var tb = el('table', {}, [el('caption', { 'class': 'note', text: 'Risultati della giornata ' + h.round + ' (punti fantasy)' }), el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', text: 'Casa' }), el('th', { scope: 'col', text: 'Punti' }), el('th', { scope: 'col', text: 'Ospite' }), el('th', { scope: 'col', text: 'Punti' })])])]);
      var body = el('tbody'); h.results.forEach(function (m) { body.appendChild(el('tr', { 'class': (m.a === 0 || m.b === 0) ? 'me' : '' }, [el('td', { text: lg.teams[m.a].name }), el('td', { text: String(m.sa) }), el('td', { text: lg.teams[m.b].name }), el('td', { text: String(m.sb) })])); });
      tb.appendChild(body); box.appendChild(tableRegion(tb, 'Risultati'));
      const pts = h.playerPoints || {};
      const top = Object.entries(pts).map(([id, v]) => ({ p: F.byId(id), v }))
        .filter(item => item.p && Number.isSafeInteger(item.v)).sort((a, b) => b.v - a.v).slice(0, 3);
      if (top.length) box.appendChild(el('p', { text: 'I tuoi migliori: ' + top.map(t => t.p.name + ' (' + t.v + ')').join(', ') + '.' }));
    } else box.appendChild(el('p', { 'class': 'note', text: 'Nessuna giornata ancora giocata. Prima di partire puoi fare fino a 2 trasferimenti dalla scheda Rosa.' }));
    app.appendChild(box);
  }
  function table(st) {
    var tb = el('table', {}, [el('caption', { 'class': 'note', text: 'Classifica: 3 punti per vittoria, 1 per pareggio' }), el('thead', {}, [el('tr', {}, ['#', 'Squadra', 'G', 'V', 'N', 'P', 'PF', 'PS', 'Pt'].map(function (h) { return el('th', { scope: 'col', text: h }); }))])]), body = el('tbody');
    st.forEach(function (r, i) { var s = r.s; body.appendChild(el('tr', { 'class': r.you ? 'me' : '' }, [i + 1, r.name, s.p, s.w, s.d, s.l, s.pf, s.pa, s.pts].map(function (v) { return v === r.name ? el('th', { scope: 'row', text: v }) : el('td', { text: String(v) }); }))); });
    tb.appendChild(body); app.appendChild(el('section', { 'class': 'panel' }, [tableRegion(tb, 'Classifica')]));
  }
  draw();
})();
