import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import games from '../assets/game-labels.js';
import { accountCopy } from './public-account.mjs';

test('all game locales cover the static and dynamic account form labels', async () => {
  const form = await readFile(new URL('./account.html', import.meta.url), 'utf8');
  const keys = [...form.matchAll(/data-i18n="account\.(\w+)"/g)].map(match => match[1]);
  keys.push('verify', 'unavailable', 'rejected', 'sent', 'loading');
  assert.equal(Object.keys(games.labels).length, 40);
  for (const locale of Object.keys(games.labels)) {
    const copy = accountCopy(locale + '-XX');
    assert.equal(copy.language, locale);
    assert.equal(copy.direction, ['ar', 'fa', 'he'].includes(locale) ? 'rtl' : 'ltr');
    for (const key of keys) assert.ok(copy[key]?.trim(), locale + '.' + key);
    assert.match(copy.minimum, /12/);
  }
  assert.equal(accountCopy('fil-PH').language, 'tl');
  assert.equal(accountCopy('nb-NO').language, 'no');
  assert.equal(accountCopy('unknown').language, 'en');
});
