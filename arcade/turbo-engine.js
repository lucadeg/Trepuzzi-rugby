/* Turbo Arcade: duello tattico a carte contro la CPU. Motore puro (nessun DOM), testabile in Node. */
(function (root) {
  'use strict';
  var ATT = { P: 'Pick & Go', A: 'Ampiezza', C: 'Calcio tattico' };
  var DEF = { M: 'Muro', R: 'Pressione', V: 'Copertura' };
  // avanzamento (in punti di campo) dell'attacco contro la difesa scelta
  var BASE = {
    P: { M: -5, R: 15, V: 12 },
    A: { M: 15, R: -5, V: 5 },
    C: { M: 8, R: 8, V: -5 }
  };
  var MAX_TURNS = 18, PHASES = 3;
  var LEVEL = { facile: 0.3, normale: 0.55, difficile: 0.8 };

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function card(r, k) { return { kind: k, power: Math.round((0.9 + r() * 0.5) * 100) / 100 }; }
  function hand(r) { var a = [], d = []; for (var i = 0; i < 3; i++) { a.push(card(r, ['P', 'A', 'C'][i])); d.push(card(r, ['M', 'R', 'V'][i])); } return { atk: a, def: d }; }

  function newMatch(seed, difficulty) {
    var r = rng(seed);
    var st = { r: r, seedUsed: seed, level: LEVEL[difficulty] ? difficulty : 'normale', turn: 0, maxTurns: MAX_TURNS, possession: 'you', pos: 50, phase: 0,
      score: { you: 0, cpu: 0 }, hands: { you: hand(r), cpu: hand(r) }, boost: { you: 2, cpu: 0 }, seen: { atk: { P: 1, A: 1, C: 1 }, def: { M: 1, R: 1, V: 1 } }, log: [], over: false };
    return st;
  }
  function gain(a, d, boosted) {
    var b = BASE[a.kind][d.kind], g = b >= 0 ? b * a.power / d.power : b * d.power / a.power;
    if (boosted) g = b >= 0 ? g * 1.5 : g / 1.5;
    return Math.round(g * 10) / 10;
  }
  // scelta della CPU: con probabilità p (livello) sceglie la mossa migliore contro le abitudini del giocatore
  function cpuPick(st, role) {
    var r = st.r, p = LEVEL[st.level], h = st.hands.cpu[role];
    if (r() > p) return Math.floor(r() * h.length);
    var seen = st.seen[role === 'atk' ? 'def' : 'atk'], tot = 0, k; for (k in seen) tot += seen[k];
    var best = 0, bestV = -1e9;
    h.forEach(function (c, i) {
      var v = 0; for (k in seen) v += (seen[k] / tot) * (role === 'atk' ? gain(c, { kind: k, power: 1 }) : -gain({ kind: k, power: 1 }, c));
      v += r() * 0.01; if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  }
  function refill(st, side, role, idx) { st.hands[side][role][idx] = card(st.r, st.hands[side][role][idx].kind); } // stessa tattica, nuova forma
  function other(s) { return s === 'you' ? 'cpu' : 'you'; }

  /** Gioca un turno: il giocatore sceglie la carta (indice) e se usare il potenziamento. */
  function play(st, idx, useBoost) {
    if (st.over) throw new Error('partita conclusa');
    var att = st.possession, def = other(att), youAtt = att === 'you';
    var roleYou = youAtt ? 'atk' : 'def', roleCpu = youAtt ? 'def' : 'atk';
    if (!Number.isInteger(idx) || idx < 0 || idx >= 3) throw new Error('carta non valida');
    var iCpu = cpuPick(st, roleCpu), cY = st.hands.you[roleYou][idx], cC = st.hands.cpu[roleCpu][iCpu];
    var boostYou = !!useBoost && st.boost.you > 0; if (boostYou) st.boost.you--;
    var boostCpu = st.boost.cpu > 0 && st.r() < 0.25; if (boostCpu) st.boost.cpu--;
    var a = youAtt ? cY : cC, d = youAtt ? cC : cY;
    var g = gain(a, d, youAtt ? boostYou : boostCpu);
    if (!youAtt && boostYou) g = BASE[a.kind][d.kind] >= 0 ? Math.round(g / 1.5 * 10) / 10 : Math.round(g * 1.5 * 10) / 10; // difesa potenziata
    st.seen[youAtt ? 'atk' : 'def'][cY.kind]++; // abitudini del giocatore, usate dalla CPU
    var ev = { turn: st.turn + 1, attacker: att, atk: a.kind, def: d.kind, gain: g, cardYou: cY.kind, cardCpu: cC.kind, boostYou: boostYou, boostCpu: boostCpu, text: '', points: 0, kind: 'gain' };
    refill(st, 'you', roleYou, idx); refill(st, 'cpu', roleCpu, iCpu);
    st.turn++; st.phase++; st.pos += g;
    if (st.pos >= 100) {
      var conv = st.r() < 0.7; st.score[att] += 5 + (conv ? 2 : 0); ev.points = 5 + (conv ? 2 : 0); ev.kind = 'try'; ev.converted = conv;
      ev.text = 'Meta! ' + (conv ? '+7 con trasformazione' : '+5, trasformazione sbagliata'); st.possession = def; st.pos = 50; st.phase = 0;
    } else if (g < 0) {
      ev.kind = 'turnover';
      ev.text = 'Palla persa: ' + DEF[d.kind] + ' ferma ' + ATT[a.kind]; st.possession = def; st.pos = Math.min(70, 50 + Math.round(-g)); st.phase = 0;
    } else if (st.phase >= PHASES) {
      if (st.pos >= 70 && st.r() < 0.6) { st.score[att] += 3; ev.points = 3; ev.kind = 'penalty'; ev.text = 'Calcio piazzato dalla linea dei 22: +3'; }
      else { ev.kind = 'kick'; ev.text = 'Calcio di liberazione: possesso agli avversari'; }
      st.possession = def; st.pos = ev.points ? 50 : 40; st.phase = 0;
    } else ev.text = ATT[a.kind] + ' contro ' + DEF[d.kind] + ': +' + g + ' metri di campo';
    if (st.turn >= st.maxTurns) { st.over = true; ev.text += ' · Fischio finale'; }
    st.log.push(ev); return ev;
  }
  function stats(st) {
    var s = { tries: 0, conversions: 0, penalties: 0, cpuTries: 0, cpuPenalties: 0, turnoversWon: 0, turnoversLost: 0, boostsUsed: 0, attackTurns: 0, defenseTurns: 0, bestGain: 0 };
    (st.log || []).forEach(function (ev) {
      if (ev.boostYou) s.boostsUsed++;
      if (ev.attacker === 'you') {
        s.attackTurns++;
        if (ev.gain > s.bestGain) s.bestGain = ev.gain;
        if (ev.kind === 'try') { s.tries++; if (ev.converted) s.conversions++; }
        else if (ev.kind === 'penalty') s.penalties++;
        else if (ev.kind === 'turnover') s.turnoversLost++;
      } else {
        s.defenseTurns++;
        if (ev.kind === 'try') s.cpuTries++;
        else if (ev.kind === 'penalty') s.cpuPenalties++;
        else if (ev.kind === 'turnover') s.turnoversWon++;
      }
    });
    return s;
  }
  function winner(st) { return st.score.you > st.score.cpu ? 'you' : st.score.you < st.score.cpu ? 'cpu' : 'draw'; }
  // Rebuild the RNG, deck and score from decisions, never from a saved scoreboard.
  function replay(seed, difficulty, moves) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
        !Object.hasOwn(LEVEL, difficulty) || typeof moves !== 'string' ||
        moves.length > MAX_TURNS || /[^0-5]/.test(moves)) return null;
    const match = newMatch(seed, difficulty);
    for (const move of moves) {
      const boosted = Number(move) >= 3;
      if (boosted && !match.boost.you) return null;
      play(match, Number(move) % 3, boosted);
    }
    return match;
  }
  var api = { replay, stats, newMatch: newMatch, play: play, winner: winner, gain: gain, ATT: ATT, DEF: DEF, BASE: BASE, LEVELS: Object.keys(LEVEL), rng: rng };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.TurboEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
