import { TYPES, SIZES, DEFAULT_CONFIG, normalizeConfig, priceCents, formatEuro } from './garments.mjs';
import { PRODUCTS, CATEGORIES, findProduct } from './catalog.mjs';

const $ = (s, r = document) => r.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const STORE = 'trepuzzi-shop-list-v1';
const ASSETS = '../assets/';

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

/* ---------- foto e stampa realistica ---------- */
const imgCache = new Map();
function loadImg(src) {
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i); i.onerror = ko; i.src = src;
    }));
  }
  return imgCache.get(src);
}
const product = c => findProduct(c.model) || findProduct(DEFAULT_CONFIG.model);
const luma = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

// Disegna un testo "stampato" sul tessuto: contorno a contrasto, poi la trama della foto sopra l'inchiostro.
function printText(ctx, photo, text, { x, y, w, h }, color, W) {
  if (!text) return;
  const layer = document.createElement('canvas');
  layer.width = layer.height = W;
  const g = layer.getContext('2d');
  let size = h ? h * W : 0.12 * W;
  const font = px => `900 ${px}px Impact, "Arial Narrow", "Arial Black", system-ui, sans-serif`;
  g.font = font(size);
  try { g.letterSpacing = text.length > 3 ? `${size * 0.06}px` : '0px'; } catch { /* non supportato */ }
  const maxW = (w || 0.5) * W;
  const m = g.measureText(text).width;
  if (!h || m > maxW) size = Math.min(size || 1e9, size * (maxW / m) || 1e9);
  g.font = font(size);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(2, size * 0.09);
  g.strokeStyle = luma(color) > 0.45 ? 'rgba(16,28,48,.9)' : 'rgba(255,255,255,.92)';
  g.strokeText(text, x * W, y * W);
  g.fillStyle = color;
  g.fillText(text, x * W, y * W);
  // la trama del tessuto passa sopra l'inchiostro (solo dove c'è stampa)
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.16;
  try { g.filter = 'grayscale(1) contrast(1.5)'; } catch { /* senza filtro */ }
  g.globalCompositeOperation = 'source-atop';
  g.drawImage(photo, 0, 0, W, W);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = size * 0.03; ctx.shadowOffsetY = size * 0.015;
  ctx.globalAlpha = 0.96;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

async function drawComposite(canvas, c, W = 1024) {
  const p = product(c);
  const back = c.view === 'back' && p.photoBack;
  const photo = await loadImg(ASSETS + (back ? p.photoBack : p.photo).replace(/^assets\//, ''));
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0, W, W);
  const pr = p.print;
  if (back) {
    printText(ctx, photo, c.name, pr.name, pr.color, W);
    printText(ctx, photo, c.number, pr.number, pr.color, W);
    return;
  }
  if (c.stemma && pr.crest) {
    try {
      const crest = await loadImg(ASSETS + 'stemma.png');
      const cw = pr.crest.w * W, ch = cw * (crest.naturalHeight / crest.naturalWidth);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = cw * 0.06; ctx.shadowOffsetY = cw * 0.03;
      ctx.drawImage(crest, pr.crest.x * W - cw / 2, pr.crest.y * W - ch / 2, cw, ch);
      ctx.restore();
    } catch { /* stemma non disponibile */ }
  }
  if (c.slogan && pr.slogan) printText(ctx, photo, c.slogan, pr.slogan, pr.color, W);
  if (c.type === 'shorts' && c.number && pr.number) printText(ctx, photo, c.number, pr.number, pr.color, W);
}

/* ---------- costruzione controlli ---------- */
function option(sel, value, text, parent = sel) { const o = document.createElement('option'); o.value = value; o.textContent = text; parent.append(o); }
function buildControls() {
  const sel = $('#model');
  for (const [k, label] of Object.entries(CATEGORIES)) {
    if (k === 'all') continue;
    const items = PRODUCTS.filter(p => p.category === k);
    if (!items.length) continue;
    const g = document.createElement('optgroup'); g.label = label;
    for (const p of items) option(sel, p.id, p.name, g);
    sel.append(g);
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
  $('#model').value = product(cfg).id;
  $('#stemma').checked = cfg.stemma;
  $('#name').value = cfg.name;
  $('#number').value = cfg.number;
  $('#slogan').value = cfg.slogan;
  $('#qty').value = cfg.qty;
  fillSizes();
  applyVisibility();
}

function applyVisibility() {
  const p = product(cfg);
  const hasBack = Boolean(p.photoBack);
  $('#name-wrap').hidden = !hasBack;
  $('#number-wrap').hidden = !(hasBack || cfg.type === 'shorts');
  $('#slogan-wrap').hidden = !p.print.slogan;
  $('#stemma-wrap').hidden = !p.print.crest;
  document.querySelector('.view-toggle').hidden = !hasBack;
  document.querySelectorAll('input[name="view"]').forEach(r => { r.checked = r.value === cfg.view; });
  $('#number-wrap').firstChild.textContent = hasBack ? 'Numero ' : 'Numero sulla gamba ';
}

function readForm() {
  return {
    model: $('#model').value,
    stemma: $('#stemma').checked, name: $('#name').value, number: $('#number').value,
    slogan: $('#slogan').value, size: $('#size').value, qty: $('#qty').value,
    view: document.querySelector('input[name="view"]:checked')?.value || 'front'
  };
}

let drawToken = 0;
async function renderPreview() {
  const token = ++drawToken;
  const p = product(cfg);
  $('#canvas').setAttribute('aria-label', `Anteprima: ${p.name}${cfg.view === 'back' ? ', retro' : ''}${cfg.name || cfg.number ? `, stampa ${[cfg.name, cfg.number].filter(Boolean).join(' ')}` : ''}`);
  $('#price').textContent = formatEuro(priceCents(cfg));
  try {
    await drawComposite($('#canvas'), cfg);
    if (token !== drawToken) return;
  } catch { say('Anteprima non disponibile: ricarica la pagina.'); }
}

function onChange(e) {
  const modelChanged = e && e.target.id === 'model';
  const prev = cfg;
  const next = { ...cfg, ...readForm() };
  if (modelChanged) {
    const p = findProduct(next.model);
    Object.assign(next, { type: p.cfg.type, name: p.photoBack ? next.name : '', number: (p.photoBack || p.cfg.type === 'shorts') ? next.number : '', slogan: p.print.slogan ? (next.slogan || p.cfg.slogan) : '', view: 'front' });
  }
  cfg = normalizeConfig(next);
  if (modelChanged) { syncForm(); } else if (prev.model !== cfg.model) applyVisibility();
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
      <div class="thumb"><img src="../${p.photo}" width="1024" height="1024" loading="lazy" decoding="async" alt="${p.name}: ${p.desc}"></div>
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
      <div class="mini"><img src="../${product(c).photo}" width="1024" height="1024" loading="lazy" alt=""></div>
      <div><h3>${product(c).name}</h3><p>${lineText(c)}</p></div>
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

function lineText(c) {
  const bits = [];
  if (c.name || c.number) bits.push([c.name, c.number && '#' + c.number].filter(Boolean).join(' '));
  if (c.slogan) bits.push('«' + c.slogan + '»');
  bits.push('Taglia ' + c.size + ' × ' + c.qty);
  return bits.join(' · ');
}

function requestText() {
  const lines = list.map((c, i) => `${i + 1}. ${product(c).name} · ${lineText(c)} — ${formatEuro(priceCents(c) * c.qty)}`);
  const total = list.reduce((n, c) => n + priceCents(c) * c.qty, 0);
  return `Richiesta Fan Shop Trepuzzi Rugby (stima indicativa, non è un ordine)\n\n${lines.join('\n')}\n\nTotale indicativo: ${formatEuro(total)}`;
}

function download(name, type, data) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([data], { type }));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    say('Aggiunto alla lista: ' + product(cfg).name + '.');
  });
  $('#reset').onclick = () => { loadConfig(DEFAULT_CONFIG); say('Configurazione ripristinata.'); };
  $('#dl-img').onclick = async () => {
    await drawComposite($('#canvas'), cfg);
    $('#canvas').toBlob(b => b && download('anteprima-' + cfg.model + (cfg.view === 'back' ? '-retro' : '') + '.png', 'image/png', b), 'image/png');
  };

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
  $('#hero-art').innerHTML = ids.map(id => `<img src="../${findProduct(id).photo}" width="1024" height="1024" alt="" decoding="async">`).join('');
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
