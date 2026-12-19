import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const E = createRequire(import.meta.url)('./turbo-engine.js');

test('replay restores both hands, possession, AI choices and score at each turn', () => {
  for (const level of E.LEVELS) {
    const original = E.newMatch(123, level);
    let moves = '';
    while (!original.over) {
      const card = (original.turn + 1) % 3;
      const boost = [1, 7].includes(original.turn);
      moves += String(card + (boost ? 3 : 0));
      E.play(original, card, boost);
      const replay = E.replay(123, level, moves);
      assert.deepEqual(JSON.parse(JSON.stringify(replay)), JSON.parse(JSON.stringify(original)));
    }
  }
});

test('replay rejects invalid turns, seeds, difficulty and boost use', () => {
  for (const moves of ['6', '12345', '0'.repeat(19), {}, [3], '00354']) {
    assert.equal(E.replay(1, 'normale', moves), null);
  }
  assert.equal(E.replay(-1, 'facile', ''), null);
  assert.equal(E.replay(1, 'unknown', ''), null);
  assert.throws(() => E.play(E.newMatch(1, 'normale'), 1.5, false));
});

test('ogni attacco ha una difesa che lo ferma e una che lo batte', () => {
  for (const a of Object.keys(E.ATT)) {
    const v = Object.values(E.BASE[a]);
    assert.ok(Math.min(...v) < 0 && Math.max(...v) >= 8, a);
  }
  const best = Object.keys(E.ATT).map(a => Object.entries(E.BASE[a]).sort((x, y) => x[1] - y[1])[0][0]);
  assert.equal(new Set(best).size, 3); // tre difese diverse
});
test('partita completa: termina a 18 turni, punteggi coerenti, deterministica', () => {
  const run = seed => { const s = E.newMatch(seed, 'normale'); while (!s.over) E.play(s, s.turn % 3, s.turn === 4); return s; };
  const a = run(42), b = run(42);
  assert.equal(a.turn, 18); assert.deepEqual(a.score, b.score);
  assert.ok(a.score.you % 1 === 0 && a.score.cpu >= 0);
  assert.ok(['you', 'cpu', 'draw'].includes(E.winner(a)));
  assert.throws(() => E.play(a, 0));
});
test('la CPU difficile sfrutta le abitudini del giocatore meglio della facile', () => {
  const score = lvl => { let tot = 0; for (let i = 0; i < 300; i++) { const s = E.newMatch(1000 + i, lvl); while (!s.over) E.play(s, 0, false); tot += s.score.cpu - s.score.you; } return tot; };
  const f = score('facile'), d = score('difficile'); assert.ok(d > f + 300, f + ' vs ' + d);
});
test('carte e mani sempre valide, potenziamento limitato a 2 usi', () => {
  const s = E.newMatch(5, 'facile'); let used = 0;
  while (!s.over) { const before = s.boost.you; E.play(s, 0, true); used += before - s.boost.you; assert.ok(s.hands.you.atk.every(c => c.power >= 0.9 && c.power <= 1.4)); }
  assert.equal(used, 2);
});

test('stats summarizes tries, penalties, turnovers and boosts consistently', () => {
  const s = E.newMatch(99, 'normale');
  while (!s.over) E.play(s, s.turn % 3, s.turn === 0 || s.turn === 3);
  const st = E.stats(s);
  assert.equal(st.attackTurns + st.defenseTurns, 18);
  assert.equal(st.boostsUsed, 2);
  assert.equal(st.tries * 5 + st.conversions * 2 + st.penalties * 3, s.score.you);
  assert.ok(st.cpuTries * 5 + st.cpuPenalties * 3 <= s.score.cpu);
  assert.ok(st.bestGain >= 0);
});
