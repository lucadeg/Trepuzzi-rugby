/* Fantasy Arcade: stagione contro 5 squadre CPU. Giocatori FITTIZI, crediti virtuali. Motore puro, testabile in Node. */
(function (root) {
  'use strict';
  var BUDGET = 200, ROUNDS = 10, TRANSFERS = 2, POOL_SEED = 20261218;
  var POS = { PIL: 'Pilone', TAL: 'Tallonatore', SEC: 'Seconda linea', FLA: 'Flanker', N8: 'Numero 8', MED: 'Mediano di mischia', APE: 'Apertura', CEN: 'Centro', ALA: 'Ala', EST: 'Estremo' };
  var SLOTS = { PIL: 2, TAL: 1, SEC: 2, FLA: 2, N8: 1, MED: 1, APE: 1, CEN: 2, ALA: 2, EST: 1 };
  var COUNT = { PIL: 6, TAL: 4, SEC: 6, FLA: 6, N8: 4, MED: 4, APE: 4, CEN: 6, ALA: 6, EST: 4 };
  var TRYBONUS = { PIL: .3, TAL: .5, SEC: .3, FLA: .8, N8: 1, MED: .7, APE: .5, CEN: 1.1, ALA: 1.6, EST: 1.2 };
  var FIRST = ['Luca', 'Marco', 'Andrea', 'Paolo', 'Davide', 'Matteo', 'Simone', 'Fabio', 'Nicola', 'Stefano', 'Riccardo', 'Giorgio', 'Tommaso', 'Enrico', 'Daniele', 'Claudio', 'Emilio', 'Vito', 'Pietro', 'Lorenzo'];
  var LAST = ['Valenti', 'Morelli', 'Serra', 'Conti', 'Ferraro', 'Greco', 'Marini', 'Caputo', 'Rinaldi', 'Basile', 'Colonna', 'Donati', 'Fabbri', 'Gentile', 'Lombardi', 'Monti', 'Neri', 'Orlando', 'Pellegrini', 'Riva', 'Sartori', 'Testa', 'Vitale', 'Zanetti', 'Amato', 'Bruno', 'Carbone', 'D’Angelo', 'Esposito', 'Fiore'];

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  var _pool = null;
  function pool() {
    if (_pool) return _pool;
    var r = rng(POOL_SEED), out = [], used = {}, n = 0;
    Object.keys(COUNT).forEach(function (pos) {
      for (var i = 0; i < COUNT[pos]; i++) {
        var name; do { name = FIRST[Math.floor(r() * FIRST.length)] + ' ' + LAST[Math.floor(r() * LAST.length)]; } while (used[name]);
        used[name] = 1; var rating = 56 + Math.floor(r() * 34);
        out.push({ id: 'p' + (++n), name: name, pos: pos, rating: rating, price: Math.round(5 + (rating - 55) * 0.62) });
      }
    });
    return (_pool = out);
  }
  function byId(id) { return pool().filter(function (p) { return p.id === id; })[0]; }
  function cost(ids) { return ids.reduce(function (s, id) { return s + byId(id).price; }, 0); }
  function check(ids) { // restituisce null se valida, altrimenti il motivo
    if (!Array.isArray(ids) || ids.length !== 15 || new Set(ids).size !== 15) return 'Servono 15 giocatori diversi';
    var c = {}; for (var i = 0; i < ids.length; i++) { var p = byId(ids[i]); if (!p) return 'Giocatore sconosciuto'; c[p.pos] = (c[p.pos] || 0) + 1; }
    for (var k in SLOTS) if (c[k] !== SLOTS[k]) return 'Ruolo ' + POS[k] + ': ' + (c[k] || 0) + ' su ' + SLOTS[k];
    if (cost(ids) > BUDGET) return 'Budget superato (' + cost(ids) + '/' + BUDGET + ')';
    return null;
  }
  /** Punti di un giocatore in una giornata: deterministici (seed lega, giornata, id). */
  function points(seed, round, p) {
    var r = rng(hash(seed + '|' + round + '|' + p.id)), base = (p.rating - 50) / 5;
    var noise = (r() + r() + r() - 1.5) * 5, tries = 0, tp = p.rating / 220 * TRYBONUS[p.pos];
    while (r() < tp && tries < 3) { tries++; tp *= 0.4; }
    return Math.max(-2, Math.round(base + noise + tries * 5));
  }
  function squadPoints(seed, round, ids, captain) {
    return ids.reduce(function (s, id) { var v = points(seed, round, byId(id)); return s + (id === captain ? v * 2 : v); }, 0);
  }
  function cpuSquad(strategy, seed) {
    var r = rng(hash('cpu' + strategy + seed)), ids = [], left = BUDGET, P = pool();
    var order = Object.keys(SLOTS).reduce(function (a, k) { for (var i = 0; i < SLOTS[k]; i++) a.push(k); return a; }, []);
    order.forEach(function (k, i) {
      var rem = {}; order.slice(i + 1).forEach(function (q) { rem[q] = (rem[q] || 0) + 1; });
      var reserve = 0; // costo minimo per completare i ruoli rimanenti con giocatori ancora liberi
      for (var q in rem) { var cheap = P.filter(function (p) { return p.pos === q && ids.indexOf(p.id) < 0; }).map(function (p) { return p.price; }).sort(function (x, y) { return x - y; }); for (var m = 0; m < rem[q]; m++) reserve += cheap[m]; }
      var cand = P.filter(function (p) { return p.pos === k && ids.indexOf(p.id) < 0 && p.price <= left - reserve; });
      cand.sort(function (a, b) { return b.rating - a.rating; });
      var pickIdx = Math.min(cand.length - 1, Math.floor(r() * strategy * cand.length)); // strategy alto = scelte più casuali
      var pick = cand[Math.max(0, pickIdx)]; ids.push(pick.id); left -= pick.price;
    });
    return ids;
  }
  /** Completa una rosa parziale con i migliori giocatori ancora acquistabili, rispettando budget e ruoli. */
  function autoFill(have) {
    var ids = have.slice(), P = pool(), cnt = {};
    ids.forEach(function (id) { var p = byId(id); cnt[p.pos] = (cnt[p.pos] || 0) + 1; });
    var missing = []; Object.keys(SLOTS).forEach(function (k) { for (var i = (cnt[k] || 0); i < SLOTS[k]; i++) missing.push(k); });
    missing.forEach(function (k, i) {
      var left = BUDGET - cost(ids), rem = {}; missing.slice(i + 1).forEach(function (q) { rem[q] = (rem[q] || 0) + 1; });
      var reserve = 0; for (var q in rem) { var ch = P.filter(function (p) { return p.pos === q && ids.indexOf(p.id) < 0; }).map(function (p) { return p.price; }).sort(function (x, y) { return x - y; }); for (var m = 0; m < rem[q]; m++) reserve += ch[m]; }
      var c = P.filter(function (p) { return p.pos === k && ids.indexOf(p.id) < 0 && p.price <= left - reserve; }).sort(function (a, b) { return b.rating - a.rating; })[0];
      if (!c) throw new Error('Budget insufficiente per completare la rosa');
      ids.push(c.id);
    });
    return ids;
  }
  var TEAMS = [['Salento Warriors', 0.35], ['Torre Rossa', 0.5], ['Lupi del Tavoliere', 0.65], ['Ulivi Rugby', 0.8], ['Murgia XV', 0.95]];
  function fixtures(round) { // girone all'italiana a 6 squadre: 5 turni, poi ritorno
    var n = 6, arr = [0, 1, 2, 3, 4, 5], rr = round % 5, out = [];
    var rot = [arr[0]].concat(arr.slice(1).map(function (_, i) { return arr[1 + (i + rr) % 5]; }));
    for (var i = 0; i < 3; i++) out.push([rot[i], rot[n - 1 - i]]);
    return out;
  }
  function newLeague(seed, squad, captain, teamName) {
    var err = check(squad); if (err) throw new Error(err);
    if (squad.indexOf(captain) < 0) throw new Error('Il capitano deve essere in rosa');
    var teams = [{ name: teamName || 'La tua squadra', ids: squad.slice(), captain: captain, you: true }];
    TEAMS.forEach(function (t) { var ids = cpuSquad(t[1], seed + t[0]); teams.push({ name: t[0], ids: ids, captain: ids.slice().sort(function (a, b) { return byId(b).rating - byId(a).rating; })[0] }); });
    return { seed: seed, round: 0, teams: teams, table: teams.map(function () { return { p: 0, w: 0, d: 0, l: 0, pf: 0, pa: 0, pts: 0 }; }), history: [], transfers: TRANSFERS };
  }
  function playRound(lg) {
    if (lg.round >= ROUNDS) throw new Error('Stagione conclusa');
    var sc = lg.teams.map(function (t) { return squadPoints(lg.seed, lg.round, t.ids, t.captain); }), res = [];
    fixtures(lg.round).forEach(function (m) {
      var a = m[0], b = m[1], ta = lg.table[a], tb = lg.table[b];
      ta.p++; tb.p++; ta.pf += sc[a]; ta.pa += sc[b]; tb.pf += sc[b]; tb.pa += sc[a];
      if (sc[a] > sc[b]) { ta.w++; tb.l++; ta.pts += 3; } else if (sc[a] < sc[b]) { tb.w++; ta.l++; tb.pts += 3; } else { ta.d++; tb.d++; ta.pts++; tb.pts++; }
      res.push({ a: a, b: b, sa: sc[a], sb: sc[b] });
    });
    lg.history.push({ round: lg.round + 1, scores: sc, results: res }); lg.round++; lg.transfers = TRANSFERS; return res;
  }
  function transfer(lg, outId, inId) {
    var me = lg.teams[0]; if (lg.transfers <= 0) throw new Error('Nessun trasferimento rimasto in questa giornata');
    var o = byId(outId), i = byId(inId); if (!o || !i || me.ids.indexOf(outId) < 0 || me.ids.indexOf(inId) >= 0) throw new Error('Trasferimento non valido');
    if (o.pos !== i.pos) throw new Error('Devi sostituire un giocatore con uno dello stesso ruolo');
    var ids = me.ids.map(function (x) { return x === outId ? inId : x; }), err = check(ids); if (err) throw new Error(err);
    me.ids = ids; if (me.captain === outId) me.captain = inId; lg.transfers--; return lg;
  }
  function standings(lg) {
    return lg.teams.map(function (t, i) { return { i: i, name: t.name, you: !!t.you, s: lg.table[i] }; })
      .sort(function (x, y) { return y.s.pts - x.s.pts || (y.s.pf - y.s.pa) - (x.s.pf - x.s.pa) || y.s.pf - x.s.pf; });
  }
  var api = { BUDGET: BUDGET, ROUNDS: ROUNDS, POS: POS, SLOTS: SLOTS, TEAMS: TEAMS, pool: pool, byId: byId, cost: cost, check: check, points: points, squadPoints: squadPoints, cpuSquad: cpuSquad, autoFill: autoFill, fixtures: fixtures, newLeague: newLeague, playRound: playRound, transfer: transfer, standings: standings, rng: rng };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FantasyEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
