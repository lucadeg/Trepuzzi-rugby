import test from 'node:test';
import assert from 'node:assert/strict';
import { packageValue, yearCost, CATEGORIES, render } from './build-tesseramento.mjs';

test('valore del pacchetto: imponibile, IVA 22% e totale', () => {
  assert.deepEqual(packageValue(), { net: 266800, vat: 58696, gross: 325496 });
});
test('costo primo anno under 18 e over 18', () => {
  const u = yearCost(CATEGORIES[0]), o = yearCost(CATEGORIES[1]);
  assert.deepEqual([u.net, u.vat, u.gross], [26988, 5937, 32925]);
  assert.deepEqual([o.net, o.vat, o.gross], [32988, 7257, 40245]);
  assert.equal(u.enrolGross, 18300);
});
test('la pagina riporta gli importi calcolati', () => {
  const h = render().replace(/\u00a0/g, ' ');
  for (const s of ['3.254,96 €', '329,25 €', '402,45 €', '2.668,00 €', '586,96 €']) assert.ok(h.includes(s), s);
  assert.ok(!h.includes('305'));
});
