import {
  TYPES, PATTERNS, SLEEVES, PALETTE, SIZES, DEFAULT_CONFIG,
  normalizeConfig, renderGarment, priceCents, formatEuro, describe, summaryLine
} from './garments.mjs';
import { PRODUCTS, CATEGORIES, findProduct } from './catalog.mjs';

const $ = (s, r = document) => r.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const STORE = 'trepuzzi-shop-list-v1';
const ASSETS = '../assets/';
const TOP_TYPES = ['jersey', 'tee', 'polo', 'hoodie', 'jacket'];
const COLOR_GROUPS = [
  ['base', 'Colore base'], ['alt', 'Colore secondario (righe e fasce)'],
  ['accent', 'Numeri e scritte'], ['trim', 'Finiture (colletto, polsini, bordi)']
];

let cfg = normalizeConfig(DEFAULT_CONFIG);
let list = loadList();
let filter = 'all';

/* ---------- persistenza (best effort) ---------- */
function loadList() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || '[]');
    return Array.isArray(raw) ? raw.slice(0, 50).map(normalizeConfig) : [];
  } catch { return []; }
}
function saveList() { try { localStorage.setItem(STORE, JSON.stringify(list)); } catch { /* storage non disponibile */ } }
function say(msg) { const s = $('#status'); s.textContent = ''; setTimeout(() => { s.textContent = msg; }, 30); }

/* ---------- costruzione controlli ---------- */
function option(sel, value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; sel.append(o); }
function buildControls() {
  for (const [k, v] of Object.entries(TYPES)) option($('#type'), k, v.label);
  for (const [k, v] of Object.entries(PATTERNS)) option($('#pattern'), k, v);
  for (const [k, v] of Object.entries(SLEEVES)) option($('#sleeves'), k, v);
  const box = $('#swatches');
  for (const [key, title] of COLOR_GROUPS) {
    const fs = document.createElement('fieldset');
    fs.className = 'sw'; fs.id = 'sw-' + key;
    const lg = document.createElement('legend'); lg.textContent = title; fs.append(lg);
    const row = document.createElement('div'); row.className = 'sw-row';
    for (const [hex, name] of PALETTE) {
      const l = document.createElement('label');
      const i = document.createElement('input');
      i.type = 'radio'; i.name = key; i.value = hex; i.setAttribute('aria-label', name); i.title = name;
      const sp = document.createElement('span'); sp.style.setProperty('--c', hex);
      l.append(i, sp); row.append(l);
    }
    fs.append(row); box.append(fs);
  }
}

function fillSizes() {
  const sel = $('#size');
  const keep = cfg.size;
  sel.replaceChildren();
  for (const s of SIZES[TYPES[cfg.type].sizes]) option(sel, s, s);
  sel.value = keep;
}

/* ---------- stato -> interfaccia ---------- */
function syncForm() {
  const f = $('#studio-form');
  $('#type').value = cfg.type;
  $('#pattern').value = cfg.pattern;
  $('#sleeves').value = cfg.sleeves;
  $('#stemma').checked = cfg.stemma;
  $('#name').value = cfg.name;
  $('#number').value = cfg.number;
  $('#slogan').value = cfg.slogan;
  $('#qty').value = cfg.qty;
  fillSizes();
  for (const [key] of COLOR_GROUPS) {
    const r = f.querySelector(`input[name="${key}"][value="${cfg[key]}"]`);
    if (r) r.checked = true;
  }
  applyVisibility();
}

function applyVisibility() {
  const t = TYPES[cfg.type];
  $('#sleeves-wrap').hidden = !TOP_TYPES.includes(cfg.type);
  $('#sw-alt').hidden = cfg.pattern === 'solid';
  $('#name-wrap').hidden = !t.back;
  $('#number-wrap').hidden = !(t.back || cfg.type === 'shorts');
  document.querySelectorAll('input[name="view"]').forEach(r => {
    r.disabled = r.value === 'back' && !t.back;
    r.checked = r.value === cfg.view;
  });
  $('#number-wrap').firstChild.textContent = t.back ? 'Numero ' : 'Numero sulla gamba ';
}

function readForm() {
  const f = $('#studio-form');
  const pick = k => f.querySelector(`input[name="${k}"]:checked`)?.value;
  return {
    type: $('#type').value, pattern: $('#pattern').value, sleeves: $('#sleeves').value,
    base: pick('base'), alt: pick('alt'), accent: pick('accent'), trim: pick('trim'),
    stemma: $('#stemma').checked, name: $('#name').value, number: $('#number').value,
    slogan: $('#slogan').value, size: $('#size').value, qty: $('#qty').value,
    view: document.querySelector('input[name="view"]:checked')?.value || 'front'
  };
}

function renderPreview() {
  $('#preview').innerHTML = renderGarment(cfg, { uid: 'pv', assetBase: ASSETS });
  $('#price').textContent = formatEuro(priceCents(cfg));
}

function onChange(e) {
  const typeChanged = e && e.target.id === 'type';
  const prev = cfg;
  cfg = normalizeConfig({ ...cfg, ...readForm() });
  if (typeChanged) {
    // al cambio di capo manteniamo i colori ma ripuliamo i campi non supportati
    fillSizes();
    if (!TYPES[cfg.type].back) { cfg.name = ''; if (cfg.type !== 'shorts') cfg.number = ''; }
    $('#name').value = cfg.name; $('#number').value = cfg.number;
    $('#size').value = cfg.size;
  }
  if (prev.type !== cfg.type || prev.pattern !== cfg.pattern) applyVisibility();
  else document.querySelectorAll('input[name="view"]').forEach(r => { r.checked = r.value === cfg.view; });
  renderPreview();
}

/* ---------- catalogo ---------- */
function renderChips() {
  const box = $('#chips');
  box.replaceChildren();
  for (const [k, label] of Object.entries(CATEGORIES)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(k === filter));
    b.onclick = () => { filter = k; renderChips(); renderGrid(); };
    box.append(b);
  }
}

function renderGrid() {
  const grid = $('#grid');
  const items = PRODUCTS.filter(p => filter === 'all' || p.category === filter);
  grid.innerHTML = items.map(p => `
    <article class="card" data-id="${p.id}">
      <div class="thumb">${renderGarment(p.cfg, { uid: 'c-' + p.id, assetBase: ASSETS, label: p.name + ': ' + describe(p.cfg) })}</div>
      <div class="body">
        <span class="tag">${CATEGORIES[p.category]}</span>
        <h3>${p.name}</h3>
        <p>${p.desc}</p>
        <p class="price-row">${formatEuro(p.priceCents)} <small>indicativo</small></p>
        <div class="row">
          <button class="btn small" type="button" data-act="customize" aria-label="Personalizza: ${p.name}">Personalizza</button>
          <button class="btn small outline-dark" type="button" data-act="add" aria-label="Aggiungi alla lista: ${p.name}">Aggiungi alla lista</button>
        </div>
      </div>
    </article>`).join('');
  $('#cat-status').textContent = `${items.length} ${items.length === 1 ? 'prodotto' : 'prodotti'} · ${CATEGORIES[filter]}`;
}

function scrollToStudio() {
  const s = $('#studio');
  s.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
  setTimeout(() => $('#studio-title').focus({ preventScroll: true }), 350);
}

function loadConfig(c) {
  cfg = normalizeConfig(c);
  syncForm();
  renderPreview();
}

/* ---------- lista ---------- */
function addToList(c) {
  if (list.length >= 50) { say('La lista è piena (massimo 50 righe).'); return; }
  list.push(normalizeConfig(c));
  saveList(); renderList();
}

function renderList() {
  $('#list-count').textContent = String(list.reduce((n, c) => n + c.qty, 0));
  const box = $('#list');
  if (!list.length) {
    box.innerHTML = '<p class="empty">La lista è vuota. Aggiungi un prodotto dal catalogo o configura il tuo capo.</p>';
    return;
  }
  const total = list.reduce((n, c) => n + priceCents(c) * c.qty, 0);
  box.innerHTML = list.map((c, i) => `
    <div class="item" data-i="${i}">
      <div class="mini">${renderGarment(c, { uid: 'l' + i, assetBase: ASSETS })}</div>
      <div><h3>${TYPES[c.type].label}</h3><p>${summaryLine(c).replace(/^[^·]*· /, '')}</p></div>
      <div class="ctrl">
        <label>Quantità <input type="number" min="1" max="20" value="${c.qty}" data-act="qty" aria-label="Quantità riga ${i + 1}"></label>
        <span class="line-total">${formatEuro(priceCents(c) * c.qty)}</span>
        <button class="btn small outline-dark" type="button" data-act="edit">Modifica</button>
        <button class="btn small outline-dark" type="button" data-act="remove" aria-label="Rimuovi: riga ${i + 1}">Rimuovi</button>
      </div>
    </div>`).join('') + `
    <div class="total">
      <span>Totale indicativo <strong>${formatEuro(total)}</strong></span>
      <div class="actions">
        <button class="btn" type="button" id="dl-json">Scarica richiesta</button>
        <button class="btn outline-dark" type="button" id="copy">Copia riepilogo</button>
        <button class="btn outline-dark" type="button" id="clear">Svuota</button>
      </div>
    </div>`;
}

function requestText() {
  const lines = list.map((c, i) => `${i + 1}. ${summaryLine(c)} — ${formatEuro(priceCents(c) * c.qty)}`);
  const total = list.reduce((n, c) => n + priceCents(c) * c.qty, 0);
  return `Richiesta Fan Shop Trepuzzi Rugby (stima indicativa, non è un ordine)\n\n${lines.join('\n')}\n\nTotale indicativo: ${formatEuro(total)}`;
}

function download(name, type, data) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([data], { type }));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function embeddedSvg() {
  let svg = renderGarment(cfg, { uid: 'dl', assetBase: ASSETS });
  try {
    const blob = await (await fetch(ASSETS + 'stemma.png')).blob();
    const url = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
    svg = svg.split(`href="${ASSETS}stemma.png"`).join(`href="${url}"`);
  } catch { /* senza stemma incorporato */ }
  return svg;
}

/* ---------- eventi ---------- */
function bind() {
  const form = $('#studio-form');
  form.addEventListener('input', onChange);
  form.addEventListener('change', onChange);
  document.querySelectorAll('input[name="view"]').forEach(r => r.addEventListener('change', onChange));
  form.addEventListener('submit', e => {
    e.preventDefault();
    addToList(cfg);
    say('Aggiunto alla lista: ' + TYPES[cfg.type].label + '.');
  });
  $('#reset').onclick = () => { loadConfig(DEFAULT_CONFIG); say('Configurazione ripristinata.'); };
  $('#dl-svg').onclick = async () => download('anteprima-' + cfg.type + '.svg', 'image/svg+xml', await embeddedSvg());

  $('#grid').addEventListener('click', e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const p = findProduct(btn.closest('.card').dataset.id);
    if (!p) return;
    if (btn.dataset.act === 'customize') { loadConfig(p.cfg); scrollToStudio(); }
    else { addToList(p.cfg); $('#cat-status').textContent = `${p.name} aggiunto alla lista.`; }
  });

  $('#list').addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const row = btn.closest('.item');
    const i = row ? Number(row.dataset.i) : -1;
    if (btn.dataset.act === 'remove') { list.splice(i, 1); saveList(); renderList(); }
    else if (btn.dataset.act === 'edit') { loadConfig(list[i]); list.splice(i, 1); saveList(); renderList(); scrollToStudio(); say('Configurazione caricata: modifica e aggiungi di nuovo alla lista.'); }
    else if (btn.id === 'clear') { list = []; saveList(); renderList(); }
    else if (btn.id === 'dl-json') download('richiesta-fan-shop.json', 'application/json', JSON.stringify({ note: 'Stima indicativa, non è un ordine', items: list.map(c => ({ ...c, priceCents: priceCents(c) })) }, null, 2));
    else if (btn.id === 'copy') {
      try { await navigator.clipboard.writeText(requestText()); btn.textContent = 'Copiato ✓'; }
      catch { btn.textContent = 'Copia non disponibile: usa "Scarica richiesta"'; }
      setTimeout(() => { btn.textContent = 'Copia riepilogo'; }, 2500);
    }
  });
  $('#list').addEventListener('change', e => {
    if (e.target.dataset.act !== 'qty') return;
    const i = Number(e.target.closest('.item').dataset.i);
    list[i] = normalizeConfig({ ...list[i], qty: e.target.value });
    saveList(); renderList();
  });
}

/* ---------- avvio ---------- */
function heroArt() {
  const ids = ['home-giallorossa', 'felpa-terzo-tempo', 'shorts-home'];
  $('#hero-art').innerHTML = ids.map(id => renderGarment(findProduct(id).cfg, { uid: 'h-' + id, assetBase: ASSETS, label: '' })).join('');
}

buildControls();
bind();
renderChips();
renderGrid();
heroArt();
const wanted = new URLSearchParams(location.search).get('modello');
const preset = wanted && findProduct(wanted);
loadConfig(preset ? preset.cfg : DEFAULT_CONFIG);
renderList();
