import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, PATTERNS, normalizeConfig, renderGarment, priceCents, contrastRatio, escapeXml, describe } from './garments.mjs';
import { PRODUCTS, CATEGORIES } from './catalog.mjs';

test('normalizeConfig rifiuta input ostili e mantiene valori sicuri', () => {
  const c = normalizeConfig({ type: '__proto__', pattern: 'x', base: 'red;}</style>', name: '<img onerror=1>Mario', number: '123abc', slogan: '"><script>', qty: 999, size: 'ZZ', view: 'back' });
  assert.equal(c.type, 'jersey');
  assert.equal(c.pattern, 'hoops');
  assert.match(c.base, /^#[0-9a-f]{6}$/);
  assert.ok(!/[<>"=]/.test(c.name + c.slogan));
  assert.equal(c.number, '12');
  assert.equal(c.qty, 20);
  assert.equal(c.size, 'M');
  assert.equal(c.view, 'back');
  assert.equal(normalizeConfig(null).type, 'jersey');
});

test('la vista retro esiste solo per i capi con retro', () => {
  assert.equal(normalizeConfig({ type: 'shorts', view: 'back' }).view, 'back');
  assert.equal(normalizeConfig({ type: 'shorts', view: 'altro' }).view, 'front');
  const st = normalizeConfig({ nfont: 'x', nfill: '<b>', ncolor: 'red' });
  assert.deepEqual([st.nfont, st.nfill, st.ncolor], ['compatto', 'pieno', '']);
  assert.equal(normalizeConfig({ nfont: 'corsivo', nfill: 'squame', ncolor: '#FFDA35' }).ncolor, '#ffda35');
  assert.equal(normalizeConfig({ type: 'hoodie', view: 'back' }).view, 'back');
});

test('il numero 007 diventa 7 e 00 resta 0', () => {
  assert.equal(normalizeConfig({ number: '007' }).number, '7');
  assert.equal(normalizeConfig({ number: '00' }).number, '0');
  assert.equal(normalizeConfig({ number: '' }).number, '');
});

test('prezzi: base più personalizzazioni', () => {
  assert.equal(priceCents({ type: 'jersey' }), 5900);
  assert.equal(priceCents({ type: 'jersey', name: 'Rossi', number: '9' }), 5900 + 500 + 300);
  assert.equal(priceCents({ type: 'socks', name: 'Rossi' }), 1200);
  assert.equal(priceCents({ type: 'tee', slogan: 'Forza' }), 2500 + 400);
});

test('ogni tipo, disegno e vista produce SVG ben formato con id univoci', () => {
  for (const type of ['jersey','tee','polo','hoodie','jacket','shorts','socks','scarf','beanie']) for (const pattern of Object.keys(PATTERNS)) for (const view of ['front', 'back']) {
    const svg = renderGarment({ type, pattern, view, name: 'Rossi', number: '9', slogan: 'Forza', sleeves: 'alt' }, { uid: 't' });
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${type}/${pattern}/${view}`);
    const open = (svg.match(/<(?!\/|!|\?)[a-zA-Z][^>]*[^/]>/g) || []).filter(t => !/^<(path|rect|circle|ellipse|line|polygon|image|stop|text|tspan)\b/.test(t)).length;
    const close = (svg.match(/<\/[a-zA-Z]+>/g) || []).length;
    assert.ok(open >= 1 && close >= 1);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, `id duplicati ${type}/${pattern}`);
  }
});

test('il testo dell\'utente viene sempre escapato', () => {
  const svg = renderGarment({ type: 'jersey', view: 'back', name: "D'ARCO" });
  assert.ok(svg.includes('D&#39;ARCO'));
  assert.equal(escapeXml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.ok(!renderGarment({ type: 'tee' }, { label: '"><script>' }).includes('<script>'));
});

test('catalogo: prodotti unici, completi e con foto', () => {
  assert.ok(PRODUCTS.length >= 16);
  assert.equal(new Set(PRODUCTS.map(p => p.id)).size, PRODUCTS.length);
  for (const p of PRODUCTS) {
    assert.ok(CATEGORIES[p.category] && p.category !== 'all', p.id);
    assert.ok(p.name && p.desc && p.priceCents > 0, p.id);
    assert.ok(p.photo.endsWith('.webp') && p.print && p.cfg.model === p.id, p.id);
  }
});

test('contrasto: nero su bianco ≈ 21', () => {
  assert.ok(contrastRatio('#000000', '#ffffff') > 20.9);
});

import { existsSync } from 'node:fs';
test('catalogo: ogni prodotto ha la foto (e il retro se stampabile)', () => {
  for (const p of PRODUCTS) {
    assert.ok(existsSync(new URL('../' + p.photo, import.meta.url)), p.id + ' foto mancante');
    if (p.photoBack) assert.ok(existsSync(new URL('../' + p.photoBack, import.meta.url)), p.id + ' retro mancante');
    assert.equal(p.cfg.model, p.id);
  }
});

import { unitPriceCents, KIT_ITEMS, KIT_GADGETS, KIT_SAVING_CENTS, findProduct } from './catalog.mjs';
test('kit 2027-28: prezzi richiesti e bundle', () => {
  const price = id => unitPriceCents({ model: id, type: findProduct(id).cfg.type });
  assert.equal(price('kit-giubbotto-2728'), 5999);
  assert.equal(price('kit-maglia-2728'), 2499);
  assert.equal(price('kit-pantaloncino-2728'), 1499);
  assert.equal(price('kit-calzettoni-2728'), 999);
  assert.equal(price('kit-borsone-2728'), 3999);
  assert.equal(KIT_ITEMS.reduce((n, id) => n + price(id), 0), 14995);
  assert.equal(price('kit-completo-2728'), 18999);
  assert.equal(KIT_GADGETS.length, 6);
  assert.ok(KIT_SAVING_CENTS > 0);
});
test('personalizzazione libera: valori ostili ripuliti, sovrapprezzo applicato', () => {
  const c = normalizeConfig({ model: 'drago', type: 'jersey', ctext: '<b>Forza</b>', cfont: '__proto__', ccolor: 'red', csize: 999, cx: -5, logo: 1, ksz: { giubbotto: 'ZZ' } });
  assert.equal(c.cfont, 'compatto');
  assert.ok(!/[<>]/.test(c.ctext));
  assert.equal(c.csize, 30); assert.equal(c.cx, 0);
  assert.equal(c.ksz.giubbotto, 'M');
  assert.equal(unitPriceCents({ ...c }), 5900 + 400 + 600);
  assert.equal(unitPriceCents({ model: 'gadget-penne', type: 'pen', ctext: 'X', logo: true }), 399);
});
