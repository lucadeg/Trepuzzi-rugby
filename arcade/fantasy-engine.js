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
  // Use one index for draft affordability checks, transfers and scoring.
  const players = new Map(pool().map(player => [player.id, player]));
  function byId(id) { return players.get(id); }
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
  // Reserve the cheapest valid players *after* each proposed purchase.
  function canComplete(ids) {
    if (!Array.isArray(ids) || ids.length > 15 || new Set(ids).size !== ids.length) return false;
    var need = Object.assign({}, SLOTS), left = BUDGET;
    for (const id of ids) {
      const player = byId(id);
      if (!player || --need[player.pos] < 0) return false;
      left -= player.price;
    }
    for (const player of cheapest) {
      if (need[player.pos] && !ids.includes(player.id)) {
        need[player.pos]--;
        left -= player.price;
      }
    }
    return left >= 0 && Object.values(need).every(n => n === 0);
  }
  const cheapest = pool().slice().sort((a, b) => a.price - b.price);
  function fillSquad(have, choose) {
    if (!canComplete(have)) throw new Error('Rosa non completabile con i crediti rimasti');
    const ids = have.slice();
    for (const [role, count] of Object.entries(SLOTS)) {
      const selected = ids.filter(id => byId(id).pos === role).length;
      for (let slot = selected; slot < count; slot++) {
        const choices = pool().filter(p => p.pos === role && !ids.includes(p.id) && canComplete([...ids, p.id]))
          .sort((a, b) => b.rating - a.rating);
        ids.push(choose(choices).id);
      }
    }
    return ids;
  }
  function cpuSquad(strategy, seed) {
    const random = rng(hash('cpu' + strategy + seed));
    return fillSquad([], choices => choices[Math.min(choices.length - 1, Math.floor(random() * strategy * choices.length))]);
  }
  function autoFill(have) { return fillSquad(have, choices => choices[0]); }
  var TEAMS = [['Salento Warriors', 0.35], ['Torre Rossa', 0.5], ['Lupi del Tavoliere', 0.65], ['Ulivi Rugby', 0.8], ['Murgia XV', 0.95]];
  function fixtures(round) { // girone all'italiana a 6 squadre: 5 turni, poi ritorno
    var n = 6, arr = [0, 1, 2, 3, 4, 5], rr = round % 5, out = [];
    var rot = [arr[0]].concat(arr.slice(1).map(function (_, i) { return arr[1 + (i + rr) % 5]; }));
    for (var i = 0; i < 3; i++) out.push(round < 5 ? [rot[i], rot[n - 1 - i]] : [rot[n - 1 - i], rot[i]]);
    return out;
  }
  function newLeague(seed, squad, captain, teamName) {
    var err = check(squad); if (err) throw new Error(err);
    if (squad.indexOf(captain) < 0) throw new Error('Il capitano deve essere in rosa');
    var teams = [{ name: teamName || 'La tua squadra', ids: squad.slice(), captain: captain, you: true }];
    TEAMS.forEach(function (t) { var ids = cpuSquad(t[1], seed + t[0]); teams.push({ name: t[0], ids: ids, captain: ids.slice().sort(function (a, b) { return byId(b).rating - byId(a).rating; })[0] }); });
    return { seed: seed, round: 0, teams: teams, table: teams.map(function () { return { p: 0, w: 0, d: 0, l: 0, pf: 0, pa: 0, pts: 0 }; }), history: [], transfers: TRANSFERS };
  }
  function updateTable(table, { a, b, sa, sb }) {
    const home = table[a], away = table[b];
    home.p++; away.p++;
    home.pf += sa; home.pa += sb;
    away.pf += sb; away.pa += sa;
    if (sa === sb) {
      home.d++; away.d++; home.pts++; away.pts++;
    } else {
      const winner = sa > sb ? home : away;
      winner.w++; winner.pts += 3;
      (winner === home ? away : home).l++;
    }
  }
  function playRound(lg) {
    if (lg.round >= ROUNDS) throw new Error('Stagione conclusa');
    var sc = lg.teams.map(function (t) { return squadPoints(lg.seed, lg.round, t.ids, t.captain); }), res = [];
    fixtures(lg.round).forEach(function (m) {
      const [a, b] = m;
      const game = { a, b, sa: sc[a], sb: sc[b] };
      updateTable(lg.table, game);
      res.push(game);
    });
    const lineup = lg.teams[0];
    const playerPoints = Object.fromEntries(lineup.ids.map(id => [id, points(lg.seed, lg.round, byId(id)) * (id === lineup.captain ? 2 : 1)]));
    lg.history.push({ round: lg.round + 1, scores: sc, results: res, playerPoints }); lg.round++; lg.transfers = TRANSFERS; return res;
  }
  function transfer(lg, outId, inId) {
    if (lg.round >= ROUNDS) throw new Error('Stagione conclusa');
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
  function seasonSchedule(lg) {
    return Array.from({ length: ROUNDS }, (_, round) => {
      const games = fixtures(round);
      const index = games.findIndex(pair => pair.includes(0));
      const [a,b] = games[index];
      const result = lg.history[round]?.results[index];
      return {
        round: round + 1, opponent: a === 0 ? b : a, home: a === 0,
        scored: result ? (a === 0 ? result.sa : result.sb) : null,
        conceded: result ? (a === 0 ? result.sb : result.sa) : null
      };
    });
  }
  function headToHead(lg, opponent) {
    const legs = seasonSchedule(lg).filter(m => m.opponent === opponent && m.scored !== null);
    const scored = legs.reduce((total, match) => total + match.scored, 0);
    const conceded = legs.reduce((total, match) => total + match.conceded, 0);
    const outcome = legs.length < 2 ? null : scored === conceded ? 'draw' : scored > conceded ? 'won' : 'lost';
    return { played: legs.length, scored, conceded, outcome };
  }

  // Old saves may omit player details. Rebuild the table from the original
  // results, since the current roster can differ after a transfer.
  function validLeague(lg) {
    const uint = n => Number.isSafeInteger(n) && n >= 0;
    const validTeam = (team, index) => team && typeof team.name === 'string' &&
      team.name.length <= 60 && !check(team.ids) && team.ids.includes(team.captain) &&
      (index === 0 ? team.you === true : !team.you);
    if (!lg || typeof lg.seed !== 'string' || !lg.seed || lg.seed.length > 100 ||
        !uint(lg.round) || lg.round > ROUNDS || !uint(lg.transfers) || lg.transfers > TRANSFERS ||
        !Array.isArray(lg.teams) || lg.teams.length !== 6 || !lg.teams.every(validTeam) ||
        !Array.isArray(lg.table) || lg.table.length !== 6 ||
        !Array.isArray(lg.history) || lg.history.length !== lg.round) return false;
    const table = lg.teams.map(() => ({ p:0, w:0, d:0, l:0, pf:0, pa:0, pts:0 }));
    for (const [index, round] of lg.history.entries()) {
      if (round?.round !== index + 1 || !Array.isArray(round.results) || round.results.length !== 3) return false;
      const scores = [];
      for (const [i, [a, b]] of fixtures(index).entries()) {
        const match = round.results[i];
        if (!match || match.a !== a || match.b !== b ||
            ![match.sa, match.sb].every(n => Number.isSafeInteger(n) && n >= -32 && n <= 480)) return false;
        scores[a] = match.sa;
        scores[b] = match.sb;
        updateTable(table, match);
      }
      if (round.scores !== undefined && (!Array.isArray(round.scores) || round.scores.length !== 6 ||
          scores.some((n, i) => n !== round.scores[i]))) return false;
      if (round.playerPoints !== undefined) {
        const points = round.playerPoints;
        if (!points || typeof points !== 'object' || Array.isArray(points) || check(Object.keys(points)) ||
            !Object.values(points).every(Number.isSafeInteger) ||
            Object.values(points).reduce((sum, n) => sum + n, 0) !== scores[0]) return false;
      }
    }
    return table.every((row, i) => Object.keys(row).every(key => row[key] === lg.table[i]?.[key]));
  }
  function seasonTotals(lg) {
    var map = {};
    (lg && lg.history || []).forEach(function (h) {
      if (!h || !h.playerPoints || typeof h.playerPoints !== 'object') return;
      Object.keys(h.playerPoints).forEach(function (id) {
        var val = h.playerPoints[id];
        if (!players.has(id) || !Number.isSafeInteger(val)) return;
        if (!map[id]) map[id] = { total: 0, games: 0, avg: 0 };
        map[id].total += val;
        map[id].games++;
        map[id].avg = Math.round((map[id].total / map[id].games) * 10) / 10;
      });
    });
    return map;
  }
  function upcomingFixtures(lg) {
    if (!lg || lg.round >= ROUNDS) return [];
    return fixtures(lg.round);
  }
  var api = { seasonSchedule, headToHead, canComplete, validLeague, seasonTotals, upcomingFixtures, BUDGET: BUDGET, ROUNDS: ROUNDS, POS: POS, SLOTS: SLOTS, TEAMS: TEAMS, pool: pool, byId: byId, cost: cost, check: check, points: points, squadPoints: squadPoints, cpuSquad: cpuSquad, autoFill: autoFill, fixtures: fixtures, newLeague: newLeague, playRound: playRound, transfer: transfer, standings: standings, rng: rng };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FantasyEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
