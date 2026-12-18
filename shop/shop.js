import { TYPES, SIZES, FONTS, NAME_FILLS, DEFAULT_CONFIG, KIT_SIZE_KEYS, CUSTOM_EXTRA, normalizeConfig, formatEuro } from './garments.mjs';
import { PRODUCTS, CATEGORIES, findProduct, unitPriceCents, applyOverrides, KIT_ITEMS, KIT_GADGETS, KIT_SAVING_CENTS } from './catalog.mjs';
const priceCents = unitPriceCents;

const $ = (s, r = document) => r.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const STORE = 'trepuzzi-shop-list-v1';
const ASSETS = '../assets/';
const ph = u => (/^https:\/\//.test(u) ? u : '../' + u);

let cfg = normalizeConfig(DEFAULT_CONFIG);
let list = loadList();
let filter = 'all';
let checkoutOn = false;
const SB_URL = 'https://lsyuurxsxyyonjhkcuxe.supabase.co', SB_KEY = 'sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';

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
      const i = new Image(); if (/^https:/.test(src)) i.crossOrigin = 'anonymous';
      i.onload = () => ok(i); i.onerror = ko; i.src = src;
    }));
  }
  return imgCache.get(src);
}
const product = c => findProduct(c.model) || findProduct(DEFAULT_CONFIG.model);
const luma = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

// Riempimenti ("fantasie") per nome e numero: restituiscono lo stile da usare per fillText.
function fillStyle(g, kind, color, box) {
  const [x0, y0, x1, y1] = box;
  const grad = stops => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
  if (kind === 'giallorosso') return grad([[0, '#ffda35'], [0.5, '#f0a62c'], [1, '#bd232e']]);
  if (kind === 'oro') return grad([[0, '#fff1a8'], [0.35, '#d4a537'], [0.55, '#8a6a12'], [0.8, '#f3c53a'], [1, '#b8892a']]);
  if (kind === 'bande' || kind === 'squame') {
    const t = document.createElement('canvas'); const n = Math.max(6, Math.round((y1 - y0) / 7));
    t.width = t.height = n * 2; const q = t.getContext('2d');
    if (kind === 'bande') {
      q.fillStyle = '#ffda35'; q.fillRect(0, 0, n * 2, n * 2); q.fillStyle = '#bd232e'; q.fillRect(0, n, n * 2, n);
    } else {
      q.fillStyle = '#101c30'; q.fillRect(0, 0, n * 2, n * 2); q.lineWidth = Math.max(1.5, n * 0.18);
      for (let r = 0; r < 2; r++) for (let c = -1; c < 3; c++) {
        const cx = c * n + (r % 2 ? n / 2 : 0), cy = r * n;
        q.strokeStyle = r ? '#bd232e' : '#f3c53a'; q.beginPath(); q.arc(cx + n / 2, cy, n / 2, 0, Math.PI); q.stroke();
        q.beginPath(); q.arc(cx + n / 2, cy, n / 4, 0, Math.PI); q.stroke();
      }
    }
    return g.createPattern(t, 'repeat');
  }
  return color;
}

// Disegna un testo "stampato" sul tessuto: contorno a contrasto, poi la trama della foto sopra l'inchiostro.
// opts: angle (gradi), fill (fantasia), engrave (incisione senza contorno), family (font).
function printText(ctx, photo, text, { x, y, w, h, angle = 0 }, color, W, opts = {}) {
  if (!text) return;
  const family = opts.family || 'Impact, "Arial Narrow", "Arial Black", system-ui, sans-serif';
  const fill = opts.fill || 'pieno';
  const layer = document.createElement('canvas');
  layer.width = layer.height = W;
  const g = layer.getContext('2d');
  let size = h ? h * W : 0.12 * W;
  const font = px => `900 ${px}px ${family}`;
  g.font = font(size);
  try { g.letterSpacing = text.length > 3 ? `${size * 0.06}px` : '0px'; } catch { /* non supportato */ }
  const maxW = (w || 0.5) * W;
  const m = g.measureText(text).width;
  if (!h || m > maxW) size = Math.min(size || 1e9, size * (maxW / m) || 1e9);
  g.font = font(size);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.save();
  g.translate(x * W, y * W);
  if (angle) g.rotate(angle * Math.PI / 180);
  g.lineWidth = Math.max(2, size * 0.09);
  const dark = 'rgba(16,28,48,.9)', light = 'rgba(255,255,255,.92)';
  if (fill === 'contorno') {
    g.lineWidth = Math.max(2, size * 0.07); g.strokeStyle = color; g.strokeText(text, 0, 0);
  } else {
    if (!opts.engrave) { g.strokeStyle = fill === 'pieno' ? (luma(color) > 0.45 ? dark : light) : dark; g.strokeText(text, 0, 0); }
    g.fillStyle = fillStyle(g, fill, color, [-maxW / 2, -size / 2, maxW / 2, size / 2]);
    g.fillText(text, 0, 0);
  }
  g.restore();
  // la trama del tessuto passa sopra l'inchiostro (solo dove c'è stampa)
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = opts.engrave ? 0.3 : 0.16;
  try { g.filter = 'grayscale(1) contrast(1.5)'; } catch { /* senza filtro */ }
  g.drawImage(photo, 0, 0, W, W);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = size * 0.03; ctx.shadowOffsetY = size * 0.015;
  ctx.globalAlpha = opts.engrave ? 0.85 : 0.96;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

let logoImg = null; // il file caricato resta solo in questa pagina (memoria), non viene mai inviato né salvato

function drawLogo(ctx, c, W) {
  if (!c.logo || !logoImg) return;
  const lw = c.lsize / 100 * W;
  const lh = lw * (logoImg.naturalHeight / logoImg.naturalWidth);
  const layer = document.createElement('canvas');
  layer.width = layer.height = W;
  const g = layer.getContext('2d');
  g.drawImage(logoImg, c.lx / 100 * W - lw / 2, c.ly / 100 * W - lh / 2, lw, lh);
  // trama del tessuto leggera sopra la stampa
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.12;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, W);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = lw * 0.02; ctx.shadowOffsetY = lw * 0.01;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

function drawCustom(ctx, photo, c, side, W) {
  if (c.ctext && c.cwhere === side) {
    printText(ctx, photo, c.ctext, { x: c.cx / 100, y: c.cy / 100, w: 0.8, h: c.csize / 100 }, c.ccolor, W, { family: FONTS[c.cfont][1] });
  }
  if (c.lwhere === side) drawLogo(ctx, c, W);
}

async function drawComposite(canvas, c, W = 1024) {
  const p = product(c);
  const back = c.view === 'back' && p.photoBack;
  const photo = await loadImg(ph(back ? p.photoBack : p.photo));
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0, W, W);
  const pr = p.print;
  if (back) {
    const style = { family: FONTS[c.nfont][1], fill: c.nfill, engrave: Boolean(pr.engrave) };
    for (const box of [].concat(pr.name || [])) printText(ctx, photo, c.name, box, c.ncolor || pr.nameColor || pr.color, W, style);
    if (pr.number) printText(ctx, photo, c.number, pr.number, c.ncolor || pr.numberColor || pr.color, W, style);
    if (product(c).custom) drawCustom(ctx, photo, c, 'back', W);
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
  if (c.type === 'shorts' && c.number && pr.fnumber) printText(ctx, photo, c.number, pr.fnumber, pr.color, W, { family: FONTS[c.nfont][1], fill: c.nfill });
  if (product(c).custom) drawCustom(ctx, photo, c, 'front', W);
}

/* ---------- costruzione controlli ---------- */
function option(sel, value, text, parent = sel) { const o = document.createElement('option'); o.value = value; o.textContent = text; parent.append(o); }
function buildControls() {
  const sel = $('#model');
  const keepModel = sel.value;
  sel.replaceChildren();
  for (const [k, label] of Object.entries(CATEGORIES)) {
    if (k === 'all') continue;
    const items = PRODUCTS.filter(p => !p.hidden && p.category === k);
    if (!items.length) continue;
    const g = document.createElement('optgroup'); g.label = label;
    for (const p of items) option(sel, p.id, p.name, g);
    sel.append(g);
  }
  if (keepModel && [...sel.options].some(o => o.value === keepModel)) sel.value = keepModel;
}

function fillSizes() {
  const sel = $('#size');
  const keep = cfg.size;
  sel.replaceChildren();
  for (const s of SIZES[TYPES[cfg.type].sizes]) option(sel, s, s);
  sel.value = keep;
}

const KIT_LABELS = { giubbotto: 'Giubbotto', maglia: 'Maglia tecnica', pantaloncino: 'Pantaloncino', calzettoni: 'Calzettoni', guanti: 'Guanti' };
const KIT_TABLE = { giubbotto: 'adult', maglia: 'adult', pantaloncino: 'adult', calzettoni: 'socks', guanti: 'gloves' };
function buildKitSizes() {
  const box = $('#kit-sizes-grid');
  for (const k of KIT_SIZE_KEYS) {
    const l = document.createElement('label');
    l.textContent = KIT_LABELS[k] + ' ';
    const sel = document.createElement('select');
    sel.id = 'ksz-' + k; sel.dataset.kit = k;
    for (const v of SIZES[KIT_TABLE[k]]) option(sel, v, v);
    l.append(sel); box.append(l);
  }
}

function buildFonts() {
  for (const id of ['cfont', 'nfont']) for (const [k, [label]] of Object.entries(FONTS)) option($('#' + id), k, label);
  for (const [k, label] of Object.entries(NAME_FILLS)) option($('#nfill'), k, label);
}

/* ---------- stato -> interfaccia ---------- */
function syncForm() {
  $('#model').value = product(cfg).id;
  $('#stemma').checked = cfg.stemma;
  $('#name').value = cfg.name; $('#nfont').value = cfg.nfont; $('#nfill').value = cfg.nfill; $('#ncolor').value = cfg.ncolor || '#ffda35'; $('#ncolor-auto').checked = !cfg.ncolor;
  $('#number').value = cfg.number;
  $('#slogan').value = cfg.slogan;
  $('#qty').value = cfg.qty;
  $('#ctext').value = cfg.ctext; $('#cfont').value = cfg.cfont; $('#ccolor').value = cfg.ccolor;
  $('#csize').value = cfg.csize; $('#cx').value = cfg.cx; $('#cy').value = cfg.cy; $('#cwhere').value = cfg.cwhere;
  $('#lsize').value = cfg.lsize; $('#lx').value = cfg.lx; $('#ly').value = cfg.ly; $('#lwhere').value = cfg.lwhere;
  for (const k of KIT_SIZE_KEYS) $('#ksz-' + k).value = cfg.ksz[k];
  fillSizes();
  applyVisibility();
}

function applyVisibility() {
  const p = product(cfg);
  const hasBack = Boolean(p.photoBack);
  $('#name-wrap').hidden = !(hasBack || p.kit);
  $('#number-wrap').hidden = !(p.print.number || p.print.fnumber);
  $('#name-style').hidden = !(hasBack || p.kit);
  $('#slogan-wrap').hidden = !p.print.slogan;
  $('#stemma-wrap').hidden = !p.print.crest;
  $('#size-wrap').hidden = Boolean(p.kit);
  $('#kit-sizes').hidden = !p.kit;
  $('#custom-box').hidden = !p.custom;
  $('#logo-name').textContent = cfg.logo && logoImg ? logoName : 'Nessun file';
  $('#logo-remove').hidden = !cfg.logo;
  $('#logo-controls').hidden = !cfg.logo;
  for (const id of ['cwhere', 'lwhere']) {
    const back = $('#' + id).querySelector('option[value="back"]');
    back.disabled = !hasBack;
    if (!hasBack && $('#' + id).value === 'back') $('#' + id).value = 'front';
  }
  document.querySelector('.view-toggle').hidden = !hasBack;
  document.querySelectorAll('input[name="view"]').forEach(r => { r.checked = r.value === cfg.view; });
  $('#number-wrap').firstChild.textContent = p.print.number ? 'Numero ' : 'Numero sulla gamba ';
  $('#name-wrap').firstChild.textContent = p.id === 'kit-maglia-2728' ? 'Nome sulla maglia ' : 'Nome sul retro ';
}

function readForm() {
  const ksz = {};
  for (const k of KIT_SIZE_KEYS) ksz[k] = $('#ksz-' + k).value;
  return {
    model: $('#model').value,
    stemma: $('#stemma').checked, name: $('#name').value, number: $('#number').value,
    nfont: $('#nfont').value, nfill: $('#nfill').value, ncolor: $('#ncolor-auto').checked ? '' : $('#ncolor').value,
    slogan: $('#slogan').value, size: $('#size').value, qty: $('#qty').value,
    view: document.querySelector('input[name="view"]:checked')?.value || 'front',
    ctext: $('#ctext').value, cfont: $('#cfont').value, ccolor: $('#ccolor').value,
    csize: $('#csize').value, cx: $('#cx').value, cy: $('#cy').value, cwhere: $('#cwhere').value,
    lsize: $('#lsize').value, lx: $('#lx').value, ly: $('#ly').value, lwhere: $('#lwhere').value,
    logo: cfg.logo, ksz
  };
}

let drawToken = 0;
async function renderPreview() {
  const token = ++drawToken;
  const p = product(cfg);
  const extra = [cfg.name, cfg.number].filter(Boolean).join(' ');
  $('#canvas').setAttribute('aria-label', `Anteprima: ${p.name}${cfg.view === 'back' ? ', retro' : ''}${extra ? `, stampa ${extra}` : ''}${cfg.ctext ? `, scritta ${cfg.ctext}` : ''}${cfg.logo ? ', con logo' : ''}`);
  $('#price').textContent = formatEuro(priceCents(cfg));
  try {
    await drawComposite($('#canvas'), cfg);
    if (token !== drawToken) return;
  } catch { say('Anteprima non disponibile: ricarica la pagina.'); }
}

function onChange(e) {
  const id = e && e.target.id;
  if (id === 'ncolor') $('#ncolor-auto').checked = false;
  const modelChanged = id === 'model';
  const prev = cfg;
  const next = { ...cfg, ...readForm() };
  if (modelChanged) {
    const p = findProduct(next.model);
    Object.assign(next, { type: p.cfg.type, name: (p.photoBack || p.kit) ? next.name : '', number: (p.photoBack || p.kit || p.cfg.type === 'shorts') ? next.number : '', slogan: p.print.slogan ? (next.slogan || p.cfg.slogan) : '', view: 'front', ctext: p.custom ? next.ctext : '', logo: p.custom ? next.logo : false });
  }
  // se si modifica un livello personalizzato, mostra il lato in cui verrà stampato
  if (id && /^c(text|font|color|size|x|y|where)$/.test(id)) next.view = next.cwhere;
  if (id && /^l(size|x|y|where)$/.test(id)) next.view = next.lwhere;
  if (id && /^(name|nfont|nfill|ncolor|ncolor-auto)$/.test(id) && product(next).photoBack) next.view = 'back';
  cfg = normalizeConfig(next);
  if (cfg.view === 'back' && !product(cfg).photoBack) cfg.view = 'front';
  if (modelChanged) { fillSizesKeep(); syncForm(); } else if (prev.model !== cfg.model) applyVisibility();
  else document.querySelectorAll('input[name="view"]').forEach(r => { r.checked = r.value === cfg.view; });
  renderPreview();
}
function fillSizesKeep() { fillSizes(); }

let logoName = '';
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
function onLogoFile(file) {
  if (!file) return;
  if (!LOGO_TYPES.includes(file.type)) { say('Formato non supportato: usa PNG, JPG, WebP o GIF.'); return; }
  if (file.size > 5 * 1024 * 1024) { say('Il file supera i 5 MB: scegli un\'immagine più leggera.'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    logoImg = img; logoName = file.name.slice(0, 60);
    cfg = normalizeConfig({ ...cfg, logo: true, view: cfg.lwhere });
    if (cfg.view === 'back' && !product(cfg).photoBack) cfg.view = 'front';
    applyVisibility(); renderPreview();
    say('Logo caricato: lo vedi solo in questa pagina, non viene inviato a nessuno.');
  };
  img.onerror = () => { URL.revokeObjectURL(url); say('Impossibile leggere l\'immagine.'); };
  img.src = url;
}
function removeLogo() {
  if (logoImg && logoImg.src.startsWith('blob:')) URL.revokeObjectURL(logoImg.src);
  logoImg = null; logoName = '';
  $('#logo-file').value = '';
  cfg = normalizeConfig({ ...cfg, logo: false });
  applyVisibility(); renderPreview();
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
  const items = PRODUCTS.filter(p => !p.hidden && (filter === 'all' || p.category === filter));
  grid.innerHTML = items.map(p => `
    <article class="card" data-id="${p.id}">
      <div class="thumb"><img src="${ph(p.photo)}" width="1024" height="1024" loading="lazy" decoding="async" alt="${p.name}: ${p.desc}"></div>
      <div class="body">
        <span class="tag">${CATEGORIES[p.category]}${p.preorder ? ' · <b class="pre">Pre-order</b>' : ''}</span>
        <h3>${p.name}</h3>
        <p>${p.desc}</p>
        <p class="price-row">${formatEuro(p.priceCents)} <small>${p.preorder ? 'pre-ordine' : 'indicativo'}</small></p>
        <div class="row">
          ${(p.custom || p.photoBack || p.print.slogan || p.kit) ? `<button class="btn small" type="button" data-act="customize" aria-label="${p.kit ? 'Scegli le taglie' : 'Personalizza'}: ${p.name}">${p.kit ? 'Scegli le taglie' : 'Personalizza'}</button>` : ''}
          <button class="btn small outline-dark" type="button" data-act="add" aria-label="${p.preorder ? 'Pre-ordina' : 'Aggiungi alla lista'}: ${p.name}">${p.preorder ? 'Pre-ordina' : 'Aggiungi alla lista'}</button>
        </div>
      </div>
    </article>`).join('');
  $('#cat-status').textContent = `${items.length} ${items.length === 1 ? 'prodotto' : 'prodotti'} · ${CATEGORIES[filter]}`;
}

function renderKit() {
  const bundle = findProduct('kit-completo-2728');
  const rows = ids => ids.map(id => { const p = findProduct(id); return `<li><span>${p.name}</span><b>${formatEuro(p.price)}</b></li>`; }).join('');
  $('#kit-box').innerHTML = `
    <div class="kit-art"><img src="${ph(bundle.photo)}" width="1024" height="1024" loading="lazy" decoding="async" alt="Kit completo 2027-28: giubbotto, maglia, pantaloncino, calzettoni, borsone e gadget con la fantasia Drago giallorossa"></div>
    <div class="kit-copy">
      <p class="eyebrow dark">Pre-ordine stagione 2027-28 · fantasia Drago</p>
      <h2 id="kit-title">Il kit completo del Drago</h2>
      <p>Squame di drago dal giallo al rosso su blu notte: la divisa della prossima stagione, con borsone e gadget coordinati.</p>
      <div class="kit-lists">
        <div><h3>Kit stagione</h3><ul>${rows(KIT_ITEMS)}</ul></div>
        <div><h3>Gadget inclusi</h3><ul>${rows(KIT_GADGETS)}</ul></div>
      </div>
      <p class="kit-price"><strong>${formatEuro(bundle.price)}</strong> <small>tutto incluso, pre-ordine · risparmi ${formatEuro(KIT_SAVING_CENTS)} rispetto ai singoli pezzi</small></p>
      <div class="actions">
        <button class="btn" type="button" data-act="kit-config">Scegli le taglie e pre-ordina</button>
        <button class="btn outline-dark" type="button" data-act="kit-list">Vedi i pezzi singoli</button>
      </div>
      <p class="muted">Pre-ordine non vincolante: nessun pagamento online. Prezzi e disponibilità vanno confermati dalla società.</p>
    </div>`;
  $('#kit-box').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'kit-config') { loadConfig(bundle.cfg); scrollToStudio(); }
    else { filter = 'kit'; renderChips(); renderGrid(); $('#catalogo').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' }); }
  });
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
      <div class="mini"><img src="${ph(product(c).photo)}" width="1024" height="1024" loading="lazy" alt=""></div>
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
    </div>` + (checkoutOn ? `
    <form class="total pay" id="pay-form" novalidate>
      <label for="pay-email">Email per la ricevuta</label>
      <input id="pay-email" type="email" autocomplete="email" required maxlength="160">
      <label class="ck" for="pay-terms"><input id="pay-terms" type="checkbox" required><span>Ho letto e accetto i <a href="../termini/" target="_blank" rel="noopener">termini e condizioni di vendita</a> (anche il recesso e i prodotti personalizzati).</span></label><button class="btn" type="submit" id="pay-btn">Paga online · ${formatEuro(total)}</button>
      <p class="muted" id="pay-msg" role="status">Pagamento sicuro con carta tramite Stripe. Prezzi IVA inclusa. Ritiro e consegna da concordare con il club. I loghi caricati vanno inviati al club.</p>
    </form>` : '');
}

function lineText(c) {
  const p = product(c);
  const bits = [];
  if (c.name || c.number) bits.push([c.name, c.number && '#' + c.number].filter(Boolean).join(' ') + (c.name && p.photoBack ? ` (${FONTS[c.nfont][0]}, ${NAME_FILLS[c.nfill].toLowerCase()}${c.ncolor ? ', colore ' + c.ncolor : ''})` : ''));
  if (c.slogan) bits.push('«' + c.slogan + '»');
  if (p.custom && c.ctext) bits.push(`scritta «${c.ctext}» (${FONTS[c.cfont][0]}, ${c.cwhere === 'back' ? 'retro' : 'fronte'})`);
  if (p.custom && c.logo) bits.push(`logo personale (${c.lwhere === 'back' ? 'retro' : 'fronte'}): da inviare al club`);
  if (p.kit) bits.push(KIT_SIZE_KEYS.map(k => `${KIT_LABELS[k]} ${c.ksz[k]}`).join(', ') + ' × ' + c.qty);
  else bits.push('Taglia ' + c.size + ' × ' + c.qty);
  if (p.preorder) bits.push('pre-ordine 2027-28');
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
  $('#logo-file').addEventListener('change', e => onLogoFile(e.target.files[0]));
  $('#logo-remove').onclick = removeLogo;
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

  $('#list').addEventListener('submit', async e => {
    if (e.target.id !== 'pay-form') return;
    e.preventDefault();
    const email = $('#pay-email').value.trim(), msg = $('#pay-msg'), btn = $('#pay-btn');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Inserisci un indirizzo email valido.'; return; }
    if (!$('#pay-terms').checked) { msg.textContent = 'Per procedere devi accettare i termini e condizioni di vendita.'; return; }
    btn.disabled = true; msg.textContent = 'Preparo il pagamento…';
    try {
      const r = await fetch(SB_URL + '/functions/v1/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY }, body: JSON.stringify({ type: 'cart', email, items: list }) });
      const out = await r.json().catch(() => ({}));
      if (r.ok && typeof out.url === 'string' && /^https:\/\/checkout\.stripe\.com\//.test(out.url)) { location.href = out.url; return; }
      msg.textContent = out.error === 'disabled' || out.error === 'not_configured' ? 'Il pagamento online non è ancora attivo: scarica la richiesta e inviala al club.' : out.error === 'rate_limited' ? 'Troppi tentativi ravvicinati: riprova tra qualche minuto.' : out.error === 'product_unavailable' ? 'Un prodotto in lista non è più disponibile.' : 'Pagamento non avviato. Riprova o invia la richiesta al club.';
    } catch { msg.textContent = 'Connessione non riuscita. Riprova o invia la richiesta al club.'; }
    btn.disabled = false;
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
  $('#hero-art').innerHTML = ids.map(id => `<img src="${ph(findProduct(id).photo)}" width="1024" height="1024" alt="" decoding="async">`).join('');
}

buildControls();
buildFonts();
buildKitSizes();
bind();
renderChips();
renderGrid();
renderKit();
heroArt();
const wanted = new URLSearchParams(location.search).get('modello');
const preset = wanted && findProduct(wanted);
loadConfig(preset ? preset.cfg : DEFAULT_CONFIG);
renderList();

/* ---------- override dal pannello admin (best effort, il catalogo statico resta il default) ---------- */
(async () => {
  try {
    const SB = 'https://lsyuurxsxyyonjhkcuxe.supabase.co', KEY = 'sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch(SB + '/rest/v1/shop_overrides?select=*', { headers: { apikey: KEY }, signal: ctl.signal });
    clearTimeout(to);
    const rows = r.ok ? await r.json() : [];
    if (!Array.isArray(rows) || !rows.length) return;
    applyOverrides(rows);
    buildControls(); renderGrid(); renderKit(); renderList(); heroArt(); syncForm();
  } catch (e) { console.warn("override shop non applicati", e); }
})();

/* ---------- pagamento online: interruttore dal pannello admin + esito del ritorno da Stripe ---------- */
(async () => {
  const q = new URLSearchParams(location.search).get('pagamento');
  if (q === 'ok') { list = []; saveList(); renderList(); say('Pagamento ricevuto, grazie! Il club ti scriverà all\u2019indirizzo indicato per ritiro o consegna.'); }
  else if (q === 'annullato') say('Pagamento annullato: la tua lista è ancora qui.');
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch(SB_URL + '/rest/v1/site_content?select=value&key=eq.shop.checkout', { headers: { apikey: SB_KEY }, signal: ctl.signal });
    clearTimeout(to);
    const rows = r.ok ? await r.json() : [];
    checkoutOn = rows?.[0]?.value === 'on';
    if (checkoutOn) renderList();
  } catch { /* resta la modalità richiesta */ }
})();
