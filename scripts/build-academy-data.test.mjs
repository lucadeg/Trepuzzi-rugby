import test from 'node:test';
import assert from 'node:assert/strict';
import { build, UPDATE_2026, LAWS } from './build-academy-data.mjs';

test('dati Academy pubblica coerenti', () => {
  const d = build();
  assert.equal(d.questions.length, 500);
  assert.equal(d.laws.length, 21);
  assert.equal(Object.keys(LAWS).length, 21);
  for (const q of d.questions) {
    assert.equal(q.o.length, 4, q.id);
    assert.equal(new Set(q.o).size, 4, q.id);
    assert.ok(q.c >= 0 && q.c < 4, q.id);
    assert.ok(q.q && q.e && /^https:\/\/passport\.world\.rugby\//.test(q.s), q.id);
    assert.ok(q.law >= 1 && q.law <= 21, q.id);
  }
  assert.equal(d.questions.filter(q => q.u).length, UPDATE_2026.length);
  assert.ok(d.scenarios.every(s => d.lessons.some(l => l.id === s.lesson)));
});
