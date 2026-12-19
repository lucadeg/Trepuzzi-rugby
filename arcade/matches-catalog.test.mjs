import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('./matches-catalog.js');

test('catalog exposes all 4 competitions and all 10 Serie B Girone 6 teams', () => {
  assert.deepEqual(C.COMPETITIONS.map(c => c.id), ['serie-b', 'serie-a-elite', 'six-nations', 'major']);
  const serieB = C.teamsByCompetition('serie-b');
  assert.equal(serieB.length, 10);
  assert.ok(serieB.some(t => t.id === 'trepuzzi'));
  assert.ok(serieB.some(t => t.id === 'partenope'));
  assert.ok(serieB.some(t => t.id === 'tigri-bari'));
  for (const comp of C.COMPETITIONS) {
    assert.ok(C.teamsByCompetition(comp.id).length >= 6, comp.id);
    assert.ok(C.matchesByCompetition(comp.id).length >= 4, comp.id);
    for (const m of C.matchesByCompetition(comp.id)) {
      assert.ok(C.teamById(m.home), m.home);
      assert.ok(C.teamById(m.away), m.away);
      assert.notEqual(m.home, m.away);
    }
  }
});

test('simulateMatch is deterministic, strictly ordered, and obeys rugby scoring rules', () => {
  const home = C.teamById('italia');
  const away = C.teamById('francia');
  const a = C.simulateMatch(home, away, 2027);
  const b = C.simulateMatch(home, away, 2027);
  assert.deepEqual(a, b);
  assert.throws(() => C.simulateMatch(home, home, 1));

  for (let i = 1; i < a.timeline.length; i++) {
    assert.ok(a.timeline[i].minute >= a.timeline[i - 1].minute);
  }
  assert.equal(
    a.stats.home.tries * 5 + a.stats.home.conversions * 2 + a.stats.home.penalties * 3 + a.stats.home.drops * 3,
    a.score.home
  );
  assert.equal(
    a.stats.away.tries * 5 + a.stats.away.conversions * 2 + a.stats.away.penalties * 3 + a.stats.away.drops * 3,
    a.score.away
  );
  assert.equal(a.stats.home.possession + a.stats.away.possession, 100);
  assert.equal(a.stats.home.territory + a.stats.away.territory, 100);
  assert.ok(a.stats.home.conversions <= a.stats.home.tries);
  assert.ok(a.stats.away.conversions <= a.stats.away.tries);
  const last = a.timeline[a.timeline.length - 1];
  assert.deepEqual(last.score, a.score);
  assert.ok(['home', 'away', 'draw'].includes(a.winner));
});

test('stronger teams win significantly more often and suggestedDifficulty scales with strength gap', () => {
  const top = C.teamById('springboks');
  const local = C.teamById('trepuzzi');
  assert.equal(C.suggestedDifficulty(local, top), 'difficile');
  assert.equal(C.suggestedDifficulty(top, local), 'facile');
  let topWins = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const sim = C.simulateMatch(local, top, seed);
    if (sim.winner === 'away') topWins++;
  }
  assert.ok(topWins > 80, 'Expected top team to win >80/120, got ' + topWins);
});

test('mergeOfficialFixtures maps real fixtures-2026-27.json entries and swaps away scores', () => {
  const sample = {
    fixtures: [
      { round: 1, date: '2026-10-18', opponent: 'IV Circolo Benevento', home: true, score: [5, 60] },
      { round: 4, date: '2026-11-15', opponent: 'Partenope Napoli', home: false, score: [0, 157] },
      { round: 9, date: '2027-01-24', opponent: 'Messina Rugby', home: true, score: null, kickoff: '11:00' }
    ]
  };
  const out = C.mergeOfficialFixtures(sample);
  assert.equal(out.length, 3);
  assert.deepEqual(out[0].officialScore, [5, 60]);
  assert.equal(out[0].home, 'trepuzzi');
  assert.equal(out[0].away, 'iv-circolo');
  assert.deepEqual(out[1].officialScore, [157, 0]);
  assert.equal(out[1].home, 'partenope');
  assert.equal(out[1].away, 'trepuzzi');
  assert.equal(out[2].officialScore, null);
  assert.ok(out[2].label.includes('11:00'));
});
