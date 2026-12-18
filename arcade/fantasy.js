(function () {
  'use strict';
  var F = window.FantasyEngine, app = document.getElementById('app'), KEY = 'trepuzzi.fantasy.v1';
  var S = { draft: { ids: [], captain: '', name: 'La tua squadra' }, league: null, view: 'rosa', filter: 'ALL', swap: null };
  try { var r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (r && r.draft) { S.draft = r.draft; S.league = r.league || null; } } catch (e) { /* ignora */ }
  if (!Array.isArray(S.draft.ids) || S.draft.ids.some(function (id) { return !F.byId(id); })) S.draft = { ids: [], captain: '', name: 'La tua squadra' };
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ draft: S.draft, league: S.league })); } catch (e) { /* ignora */ } }
  function el(t, a, kids) { var n = document.createElement(t); for (var k in a || {}) { if (k === 'text') n.textContent = a[k]; else if (k === 'class') n.className = a[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), a[k]); else n.setAttribute(k, a[k]); } (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return n; }
  function btn(text, cls, fn, dis, label) { var b = el('button', { type: 'button', 'class': 'btn ' + (cls || ''), text: text }); if (dis) b.disabled = true; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function say(t) { var s = document.getElementById('fmsg'); if (s) s.textContent = t; }
  function draw(focusId) { app.replaceChildren(); (S.league ? season : build)(); if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); } }
  function playerLi(p, extra, sel, last) {
    var li = el('li', { 'class': sel ? 'sel' : '' }, [el('strong', { text: p.name }), el('div', { 'class': 'note', text: F.POS[p.pos] + ' · valore ' + p.rating + ' · ' + p.price + ' cr' + (last != null ? ' · ultima giornata ' + last + ' pt' : '') })]);
    var row = el('div', { 'class': 'row' }, extra); li.appendChild(row); return li;
  }

  /* ---------- costruzione rosa ---------- */
  function build() {
    var d = S.draft, ids = d.ids, used = F.cost(ids), left = F.BUDGET - used, err = ids.length === 15 ? F.check(ids) : 'Servono 15 giocatori';
    var cnt = {}; ids.forEach(function (id) { var p = F.byId(id); cnt[p.pos] = (cnt[p.pos] || 0) + 1; });
    app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'bt' }, [
      el('h2', { id: 'bt', text: 'Costruisci la rosa' }),
      el('p', { id: 'fmsg', role: 'status', 'aria-live': 'polite', text: 'Giocatori ' + ids.length + '/15 · crediti spesi ' + used + '/' + F.BUDGET + ' · rimasti ' + left }),
      el('div', { 'class': 'row' }, [el('label', { 'for': 'tname', text: 'Nome squadra' }), (function () { var i = el('input', { id: 'tname', maxlength: '30', value: d.name, style: 'font:inherit;color:#fff;background:#120c0e;border:1.5px solid #5b3a3e;border-radius:.5rem;padding:.55rem .7rem;min-height:44px' }); i.addEventListener('change', function () { d.name = (i.value.trim() || 'La tua squadra').slice(0, 30); save(); }); return i; })(),
        btn('Completa automaticamente', 'alt', function () { try { d.ids = F.autoFill(d.ids); if (d.ids.indexOf(d.captain) < 0) d.captain = ''; save(); draw('bt'); } catch (e) { say(e.message); } }, ids.length === 15), btn('Svuota', 'alt', function () { d.ids = []; d.captain = ''; save(); draw('bt'); }, !ids.length)])]));
    // rosa per ruolo
    var grid = el('div', { 'class': 'pitchgrid' });
    Object.keys(F.SLOTS).forEach(function (k) {
      for (var i = 0; i < F.SLOTS[k]; i++) {
        var p = ids.map(F.byId).filter(function (x) { return x.pos === k; })[i], s = el('div', { 'class': 'slot' + (p ? ' full' : '') });
        if (p) { s.appendChild(el('strong', { text: p.name })); s.appendChild(el('div', { 'class': 'note', text: F.POS[k] + ' · ' + p.rating + ' · ' + p.price + ' cr' })); s.appendChild(btn('Rimuovi', 'alt', function () { d.ids = d.ids.filter(function (x) { return x !== p.id; }); if (d.captain === p.id) d.captain = ''; save(); draw(); }, false, 'Rimuovi ' + p.name)); }
        else s.appendChild(el('span', { 'class': 'note', text: F.POS[k] + ': libero' }));
        grid.appendChild(s);
      }
    });
    app.appendChild(el('section', { 'class': 'panel', 'aria-label': 'La tua rosa' }, [el('h3', { text: 'Rosa' }), grid]));
    // mercato
    var sel = el('select', { id: 'pf' }, [el('option', { value: 'ALL', text: 'Tutti i ruoli' })].concat(Object.keys(F.POS).map(function (k) { return el('option', { value: k, text: F.POS[k] }); })));
    sel.value = S.filter; sel.addEventListener('change', function () { S.filter = sel.value; draw('pf'); });
    var ul = el('ul', { 'class': 'pl', role: 'list' });
    F.pool().filter(function (p) { return (S.filter === 'ALL' || p.pos === S.filter) && ids.indexOf(p.id) < 0; }).sort(function (a, b) { return b.rating - a.rating; }).forEach(function (p) {
      var can = (cnt[p.pos] || 0) < F.SLOTS[p.pos] && p.price <= left;
      ul.appendChild(playerLi(p, [btn('Aggiungi', 'go', function () { d.ids.push(p.id); save(); draw('pf'); }, !can, 'Aggiungi ' + p.name)]));
    });
    app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'mk' }, [el('h3', { id: 'mk', text: 'Mercato' }), el('div', { 'class': 'row' }, [el('label', { 'for': 'pf', text: 'Ruolo' }), sel]), ul]));
    // capitano e avvio
    var cap = el('select', { id: 'cap' }, [el('option', { value: '', text: 'Scegli il capitano' })].concat(ids.map(function (id) { return el('option', { value: id, text: F.byId(id).name }); })));
    cap.value = d.captain; cap.addEventListener('change', function () { d.captain = cap.value; save(); draw('cap'); });
    var ready = !err && !!d.captain;
    app.appendChild(el('section', { 'class': 'panel', 'aria-labelledby': 'go' }, [el('h3', { id: 'go', text: 'Capitano e via' }), el('div', { 'class': 'row' }, [el('label', { 'for': 'cap', text: 'Capitano (punti doppi)' }), cap]),
      el('p', { 'class': 'note', text: ready ? 'Rosa valida. Pronti per la stagione!' : (err || 'Scegli il capitano') }),
      btn('Inizia la stagione', 'go', function () { try { S.league = F.newLeague('L' + Date.now(), d.ids, d.captain, d.name); S.view = 'rosa'; save(); draw('main'); window.scrollTo(0, 0); } catch (e) { say(e.message); } }, !ready)]));
  }

  /* ---------- stagione ---------- */
  function season() {
    var lg = S.league, me = lg.teams[0], over = lg.round >= F.ROUNDS, st = F.standings(lg), pos = st.findIndex(function (x) { return x.you; }) + 1;
    var tabs = el('nav', { 'class': 'row', 'aria-label': 'Sezioni' }, ['rosa', 'giornata', 'classifica'].map(function (v) { var b = btn({ rosa: 'Rosa e trasferimenti', giornata: 'Giornata', classifica: 'Classifica' }[v], S.view === v ? 'go' : '', function () { S.view = v; S.swap = null; draw('vt'); }); b.setAttribute('aria-pressed', String(S.view === v)); return b; }));
    app.appendChild(el('section', { 'class': 'panel' }, [el('h2', { id: 'vt', tabindex: '-1', text: me.name }), el('p', { role: 'status', text: over ? 'Stagione conclusa: ' + pos + '° posto su 6.' : 'Giornata ' + (lg.round + 1) + ' di ' + F.ROUNDS + ' · trasferimenti rimasti ' + lg.transfers + ' · attuale posizione ' + pos + '°' }), tabs]));
    if (S.view === 'classifica') return table(st);
    if (S.view === 'giornata') return round(lg, over, st, pos);
    squad(lg);
  }
  function lastPts(lg, id) { return lg.round ? F.points(lg.seed, lg.round - 1, F.byId(id)) * (lg.teams[0].captain === id ? 2 : 1) : null; }
  function squad(lg) {
    var me = lg.teams[0], ul = el('ul', { 'class': 'pl', role: 'list' });
    me.ids.map(F.byId).sort(function (a, b) { return Object.keys(F.POS).indexOf(a.pos) - Object.keys(F.POS).indexOf(b.pos); }).forEach(function (p) {
      var isCap = me.captain === p.id, row = [];
      if (!isCap) row.push(btn('Nomina capitano', 'alt', function () { me.captain = p.id; save(); draw('vt'); }, false, 'Nomina capitano ' + p.name));
      row.push(btn(S.swap === p.id ? 'Annulla' : 'Sostituisci', 'alt', function () { S.swap = S.swap === p.id ? null : p.id; draw('sw'); }, lg.round >= F.ROUNDS || lg.transfers <= 0, 'Sostituisci ' + p.name));
      var li = playerLi(p, row, S.swap === p.id, lastPts(lg, p.id)); if (isCap) li.firstChild.appendChild(el('span', { 'class': 'tag', text: ' CAPITANO' })); ul.appendChild(li);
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
    if (!over) box.appendChild(el('div', { 'class': 'row' }, [btn('Gioca la giornata ' + (lg.round + 1), 'go', function () { F.playRound(lg); save(); S.view = 'giornata'; draw('vt'); })]));
    else { box.appendChild(el('p', { text: pos === 1 ? 'Campione! Hai vinto la stagione.' : 'Stagione conclusa al ' + pos + '° posto. Riprova con una rosa diversa.' })); box.appendChild(el('div', { 'class': 'row' }, [btn('Nuova stagione', 'go', function () { if (!confirm('Iniziare una nuova stagione? La stagione attuale verrà cancellata.')) return; S.league = null; S.draft = { ids: [], captain: '', name: S.draft.name }; save(); draw('main'); })])); }
    var h = lg.history[lg.history.length - 1];
    if (h) {
      var tb = el('table', {}, [el('caption', { 'class': 'note', text: 'Risultati della giornata ' + h.round + ' (punti fantasy)' }), el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', text: 'Casa' }), el('th', { scope: 'col', text: 'Punti' }), el('th', { scope: 'col', text: 'Ospite' }), el('th', { scope: 'col', text: 'Punti' })])])]);
      var body = el('tbody'); h.results.forEach(function (m) { body.appendChild(el('tr', { 'class': (m.a === 0 || m.b === 0) ? 'me' : '' }, [el('td', { text: lg.teams[m.a].name }), el('td', { text: String(m.sa) }), el('td', { text: lg.teams[m.b].name }), el('td', { text: String(m.sb) })])); });
      tb.appendChild(body); box.appendChild(tb);
      var top = lg.teams[0].ids.map(function (id) { return { p: F.byId(id), v: F.points(lg.seed, lg.round - 1, F.byId(id)) * (lg.teams[0].captain === id ? 2 : 1) }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3);
      box.appendChild(el('p', { text: 'I tuoi migliori: ' + top.map(function (t) { return t.p.name + ' (' + t.v + ')'; }).join(', ') + '.' }));
    } else box.appendChild(el('p', { 'class': 'note', text: 'Nessuna giornata ancora giocata. Prima di partire puoi fare fino a 2 trasferimenti dalla scheda Rosa.' }));
    app.appendChild(box);
  }
  function table(st) {
    var tb = el('table', {}, [el('caption', { 'class': 'note', text: 'Classifica: 3 punti per vittoria, 1 per pareggio' }), el('thead', {}, [el('tr', {}, ['#', 'Squadra', 'G', 'V', 'N', 'P', 'PF', 'PS', 'Pt'].map(function (h) { return el('th', { scope: 'col', text: h }); }))])]), body = el('tbody');
    st.forEach(function (r, i) { var s = r.s; body.appendChild(el('tr', { 'class': r.you ? 'me' : '' }, [i + 1, r.name, s.p, s.w, s.d, s.l, s.pf, s.pa, s.pts].map(function (v) { return el('td', { text: String(v) }); }))); });
    tb.appendChild(body); app.appendChild(el('section', { 'class': 'panel' }, [tb]));
  }
  draw();
})();
