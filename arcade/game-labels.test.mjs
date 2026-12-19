import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { labels, keys } = createRequire(import.meta.url)('../assets/game-labels.js');

test('each marked game action has a nonempty label for every supported language', () => {
  const locales = 'it en es de fr pt zh ja ko ru ar hi nl pl tr sv da fi no el cs ro hu uk vi th id ms he bg hr sk sr lt sl lv et ca tl fa'.split(' ');
  assert.deepEqual(Object.keys(labels).sort(), locales.sort());
  assert.equal(new Set(keys).size, keys.length);
  for (const [locale, row] of Object.entries(labels)) {
    const values = row.split('|');
    assert.equal(values.length, keys.length, locale);
    assert.ok(values.every(value => value.trim()), locale);
  }
  for (const file of ['../academy/index.html', 'turbo/index.html', 'fantasy/index.html', '../treputium/index.html']) {
    const html = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(html, /assets\/game-labels\.js/);
    for (const match of html.matchAll(/data-i18n="([^"]+)"/g)) assert.ok(keys.includes(match[1]), match[1]);
  }
});
