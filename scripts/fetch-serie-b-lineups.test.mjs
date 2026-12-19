import test from 'node:test';
import assert from 'node:assert/strict';
import { extractNumberedXV, mergeLineupRecord } from './fetch-serie-b-lineups.mjs';

test('extractNumberedXV parses a complete 1..15 senior lineup and rejects partial lists', () => {
  const full = Array.from({ length: 15 }, (_, i) => (i + 1) + '. Giocatore ' + String.fromCharCode(65 + i)).join('\n');
  const xv = extractNumberedXV(full);
  assert.equal(xv.length, 15);
  assert.equal(xv[0].number, 1);
  assert.equal(xv[14].number, 15);
  assert.equal(extractNumberedXV('1. Rossi\n2. Bianchi'), null);
});

test('mergeLineupRecord never overwrites a verified lineup with an empty result', () => {
  const verified = { teamId: 'trepuzzi', status: 'verified', source: 'https://example.test', sourceType: 'website', xv: Array(15).fill({ number: 1, name: 'Test' }) };
  const merged = mergeLineupRecord(verified, { teamId: 'trepuzzi', source: 'https://example.test', sourceType: 'website', xv: [] });
  assert.equal(merged.status, 'verified');
  assert.equal(merged.xv.length, 15);
});
