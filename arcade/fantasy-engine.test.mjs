import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('./fantasy-engine.js');

test('fixture summaries include both legs and leave upcoming games unscored', () => {
  const ids = F.autoFill([]);
  const league = F.newLeague('L523', ids, ids[0]);
  assert.equal(F.seasonSchedule(league).length, 10);
  assert.equal(F.seasonSchedule(league)[0].opponent, 5);
  assert.equal(F.seasonSchedule(league)[0].scored, null);
  assert.equal(F.headToHead(league, 5).outcome, null);
  for (let i=0; i<10; i++) {
    F.playRound(league);
    const legs = F.headToHead(league, 5);
    const first = league.history[0].scores;
    const second = league.history[5]?.scores;
    assert.equal(legs.scored, first[0]+(second?.[0] ?? 0));
    assert.equal(legs.conceded, first[5]+(second?.[5] ?? 0));
    assert.equal(legs.outcome, i<5 ? null : legs.scored === legs.conceded ? 'draw' : legs.scored > legs.conceded ? 'won' : 'lost');
    assert.ok(F.validLeague(JSON.parse(JSON.stringify(league))));
  }
});

test('inconsistent fixtures and rankings are rejected without discarding compatible earlier saves', () => {
  const ids = F.autoFill([]);
  const league = F.newLeague('L2026', ids, ids[0]);
  F.playRound(league);
  delete league.history[0].playerPoints;
  assert.ok(F.validLeague(league));
  for (const change of [
    l=>l.table[0].pts++,
    l=>l.history[0].results[0].a=5,
    l=>l.history[0].results[0].sa++,
    l=>l.history[0].playerPoints={p999:20},
    l=>l.teams[3].you=true
  ]) {
    const copy = structuredClone(league);
    change(copy);
    assert.equal(F.validLeague(copy), false);
  }
});

test('every enabled purchase leaves a valid path to a full roster', () => {
  const ids = [];
  for (let i = 0; i < 15; i++) {
    const choices = F.pool().filter(p => F.canComplete([...ids, p.id]));
    assert.ok(choices.length);
    for (const p of choices) assert.equal(F.check(F.autoFill([...ids, p.id])), null);
    ids.push(choices.sort((a, b) => b.price - a.price)[0].id);
  }
  assert.equal(F.check(ids), null);
  assert.equal(F.canComplete([ids[0], ids[0]]), false);
  assert.equal(F.canComplete(['no-player']), false);
  assert.equal(F.canComplete(F.pool().filter(p => p.pos === 'PIL').map(p => p.id)), false);
});

test('saved seasons keep the original points after changing captain and transferring a player', () => {
  const ids = F.autoFill([]);
  const league = F.newLeague('season', ids, ids[0]);
  F.playRound(league);
  const first = league.history[0];
  assert.equal(Object.values(first.playerPoints).reduce((a,b) => a+b, 0), first.scores[0]);
  assert.equal(first.playerPoints[ids[0]], 2 * F.points(league.seed, 0, F.byId(ids[0])));
  const replacement = F.pool().find(p => p.pos === F.byId(ids[0]).pos && !ids.includes(p.id) && p.price <= F.byId(ids[0]).price);
  const snapshot = JSON.stringify(first);
  F.transfer(league, ids[0], replacement.id);
  assert.equal(league.teams[0].captain, replacement.id);
  assert.equal(JSON.stringify(first), snapshot);
  assert.equal(F.validLeague(JSON.parse(JSON.stringify(league))), true);
  assert.equal(F.validLeague({...league, history: [{results: [null]}]}), false);
  assert.equal(F.validLeague({...league, teams: []}), false);
  while (league.round < F.ROUNDS) F.playRound(league);
  assert.throws(() => F.transfer(league, replacement.id, ids[0]), /conclusa/);
});

test('each league pair has exactly one home and one away match', () => {
  const games = Array.from({length: F.ROUNDS}, (_, r) => F.fixtures(r)).flat();
  assert.equal(new Set(games.map(pair => pair.join('-'))).size, 30);
});

const autoSquad = () => {
  const ids = []; let left = F.BUDGET;
  const order = Object.entries(F.SLOTS).flatMap(([k, n]) => Array(n).fill(k));
  for (const k of order) { const c = F.pool().filter(p => p.pos === k && !ids.includes(p.id)).sort((a, b) => a.price - b.price)[0]; ids.push(c.id); left -= c.price; }
  return ids;
};
test('pool: 50 giocatori fittizi, nomi unici, ruoli e prezzi coerenti', () => {
  const P = F.pool(); assert.equal(P.length, 50); assert.equal(new Set(P.map(p => p.name)).size, 50);
  assert.ok(P.every(p => p.price >= 5 && p.rating >= 56 && p.rating <= 89 && F.POS[p.pos]));
});
test('check: rosa valida, ruoli, budget, duplicati', () => {
  const s = autoSquad(); assert.equal(F.check(s), null);
  assert.match(F.check(s.slice(1)), /15/); assert.match(F.check([...s.slice(0, 14), s[0]]), /diversi/);
  const exp = F.pool().filter(p => p.pos === F.byId(s[0]).pos).sort((a, b) => b.price - a.price)[0];
  const rich = s.map((x, i) => i === 0 ? exp.id : x); const costly = F.pool().filter(p => F.cost(rich) <= F.BUDGET);
  assert.ok(F.check(rich) === null || /Budget/.test(F.check(rich)));
});
test('le squadre CPU sono sempre valide per tutte le strategie e stagioni', () => {
  for (const [name, st] of F.TEAMS) for (let k = 0; k < 20; k++) assert.equal(F.check(F.cpuSquad(st, 's' + k + name)), null, name);
});
test('punti deterministici e capitano doppio', () => {
  const s = autoSquad(), p = F.byId(s[3]);
  assert.equal(F.points('x', 2, p), F.points('x', 2, p));
  const a = F.squadPoints('x', 1, s, s[0]), b = F.squadPoints('x', 1, s, s[1]);
  assert.equal(a - b, F.points('x', 1, F.byId(s[0])) - F.points('x', 1, F.byId(s[1])));
});
test('calendario: ogni squadra gioca una volta per giornata, 5 avversari diversi nel girone', () => {
  const met = {}; for (let r = 0; r < 5; r++) { const seen = new Set(); for (const [a, b] of F.fixtures(r)) { seen.add(a); seen.add(b); (met[a] = met[a] || new Set()).add(b); (met[b] = met[b] || new Set()).add(a); } assert.equal(seen.size, 6); }
  for (let t = 0; t < 6; t++) assert.equal(met[t].size, 5);
});
test('stagione completa, trasferimenti e classifica', () => {
  const s = autoSquad(), lg = F.newLeague('lega1', s, s[0], 'Test');
  for (let r = 0; r < F.ROUNDS; r++) F.playRound(lg);
  assert.throws(() => F.playRound(lg)); const st = F.standings(lg);
  assert.equal(st.length, 6); assert.ok(lg.table.every(t => t.p === 10 && t.w + t.d + t.l === 10 && t.pts === t.w * 3 + t.d));
  assert.ok(st[0].s.pts >= st[5].s.pts);
  const lg2 = F.newLeague('lega2', s, s[0]), out = s[1], pos = F.byId(out).pos;
  const inn = F.pool().find(p => p.pos === pos && !s.includes(p.id) && F.cost(s) - F.byId(out).price + p.price <= F.BUDGET);
  F.transfer(lg2, out, inn.id); assert.ok(lg2.teams[0].ids.includes(inn.id) && lg2.transfers === 1);
  const other = F.pool().find(p => p.pos !== pos && !s.includes(p.id)); assert.throws(() => F.transfer(lg2, inn.id, other.id), /stesso ruolo/);
  F.transfer(lg2, inn.id, out); assert.throws(() => F.transfer(lg2, out, inn.id), /rimasto/);
});

test('autoFill completa rose parziali, anche costose, restando nel budget', () => {
  assert.equal(F.check(F.autoFill([])), null);
  const star = F.pool().filter(p => p.pos === 'ALA').sort((a, b) => b.rating - a.rating).slice(0, 2).map(p => p.id);
  const full = F.autoFill(star); assert.equal(F.check(full), null); assert.ok(star.every(id => full.includes(id)));
  const keep = F.autoFill([]).slice(0, 5); assert.equal(F.check(F.autoFill(keep)), null);
});

test('seasonTotals aggregates player scores and upcomingFixtures stops after round 10', () => {
  const s = F.autoFill([]);
  const lg = F.newLeague('stats-test', s, s[0], 'Stats XV');
  assert.equal(F.upcomingFixtures(lg).length, 3);
  F.playRound(lg);
  F.playRound(lg);
  const totals = F.seasonTotals(lg);
  assert.equal(Object.keys(totals).length, 15);
  const sum = Object.values(totals).reduce((acc, item) => acc + item.total, 0);
  assert.equal(sum, lg.history[0].scores[0] + lg.history[1].scores[0]);
  assert.ok(Object.values(totals).every(item => item.games === 2 && item.avg === Math.round((item.total / 2) * 10) / 10));
  while (lg.round < F.ROUNDS) F.playRound(lg);
  assert.deepEqual(F.upcomingFixtures(lg), []);
  // Legacy round entries without playerPoints do not crash aggregation
  lg.history.push({ round: 11, scores: [0, 0, 0, 0, 0, 0], results: [] });
  assert.equal(Object.values(F.seasonTotals(lg)).reduce((acc, item) => acc + item.total, 0),
    lg.history.slice(0, F.ROUNDS).reduce((acc, h) => acc + h.scores[0], 0));
});
