// Motore grafico del Jersey Studio: disegna maglie e abbigliamento sportivo come SVG.
// Nessuna dipendenza dal DOM: funziona anche in Node (test).

export const TYPES = Object.freeze({
  jersey: { label: 'Maglia gara', base: 5900, back: true, sizes: 'adult' },
  tee: { label: 'T-shirt', base: 2500, back: true, sizes: 'adult' },
  polo: { label: 'Polo', base: 4500, back: true, sizes: 'adult' },
  hoodie: { label: 'Felpa con cappuccio', base: 6000, back: true, sizes: 'adult' },
  jacket: { label: 'Giacca', base: 8500, back: true, sizes: 'adult' },
  shorts: { label: 'Pantaloncini', base: 3500, back: false, sizes: 'adult' },
  socks: { label: 'Calzettoni', base: 1200, back: false, sizes: 'socks' },
  scarf: { label: 'Sciarpa', base: 1800, back: false, sizes: 'one' },
  beanie: { label: 'Berretto', base: 1600, back: false, sizes: 'one' },
  bag: { label: 'Borsone', base: 3999, back: false, sizes: 'one' },
  keychain: { label: 'Portachiavi', base: 499, back: false, sizes: 'one' },
  pen: { label: 'Penne', base: 399, back: false, sizes: 'one' },
  pin: { label: 'Spille', base: 599, back: false, sizes: 'one' },
  cap: { label: 'Cappello', base: 1499, back: false, sizes: 'one' },
  gloves: { label: 'Guanti', base: 1299, back: false, sizes: 'gloves' },
  bottle: { label: 'Borraccia', base: 999, back: false, sizes: 'one' }
});

// Font disponibili per le scritte personalizzate (solo famiglie di sistema: nessun download, nessun tracciamento).
export const FONTS = Object.freeze({
  compatto: ['Compatto', 'Impact, "Arial Narrow", "Haettenschweiler", sans-serif'],
  moderno: ['Moderno', '"Trebuchet MS", "Segoe UI", system-ui, sans-serif'],
  nero: ['Nero pieno', '"Arial Black", "Helvetica Neue", Arial, sans-serif'],
  classico: ['Classico serif', 'Georgia, "Times New Roman", serif'],
  macchina: ['Macchina da scrivere', '"Courier New", Courier, monospace'],
  corsivo: ['Corsivo', '"Brush Script MT", "Segoe Script", "Apple Chancery", cursive'],
  fantasia: ['Fantasia', 'Papyrus, "Luminari", fantasy']
});
// Fantasie di riempimento per nome e numero sul retro.
export const NAME_FILLS = Object.freeze({
  pieno: 'Tinta unita',
  giallorosso: 'Sfumatura giallorossa',
  bande: 'Bande giallorosse',
  squame: 'Squame di drago',
  oro: 'Oro metallico',
  contorno: 'Solo contorno'
});
// Sovrapprezzi indicativi della personalizzazione libera.
export const CUSTOM_EXTRA = Object.freeze({ text: 400, logo: 600 });
export const KIT_SIZE_KEYS = Object.freeze(['giubbotto', 'maglia', 'pantaloncino', 'calzettoni', 'guanti']);

export const PATTERNS = Object.freeze({
  hoops: 'Righe orizzontali',
  bands: 'Bande verticali',
  sash: 'Banda diagonale',
  chest: 'Fascia sul petto',
  halves: 'Metà e metà',
  fade: 'Sfumatura',
  solid: 'Tinta unita'
});

export const SLEEVES = Object.freeze({ base: 'Come il corpo', alt: 'Colore secondario', trim: 'Colore finiture' });

export const PALETTE = Object.freeze([
  ['#ffda35', 'Giallo'], ['#bd232e', 'Rosso'], ['#101c30', 'Blu notte'], ['#154c88', 'Blu royal'],
  ['#ffffff', 'Bianco'], ['#111111', 'Nero'], ['#d4a537', 'Oro'], ['#8d97a6', 'Grigio'], ['#f1e6cf', 'Panna']
]);

export const SIZES = Object.freeze({
  adult: ['Junior 6-8', 'Junior 10-12', 'Junior 14', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  socks: ['EU 35-38', 'EU 39-42', 'EU 43-46'],
  one: ['Unica'],
  gloves: ['S/M', 'L/XL']
});

export const DEFAULT_CONFIG = Object.freeze({
  ctext: '', cfont: 'compatto', ccolor: '#ffda35', csize: 10, cx: 50, cy: 56, cwhere: 'front',
  logo: false, lsize: 24, lx: 50, ly: 52, lwhere: 'front', ksz: {},
  model: 'home-giallorossa', type: 'jersey', pattern: 'hoops', base: '#ffda35', alt: '#bd232e', accent: '#101c30', trim: '#101c30',
  sleeves: 'base', stemma: true, name: '', number: '', nfont: 'compatto', nfill: 'pieno', ncolor: '', slogan: '', view: 'front', size: 'M', qty: 1
});

const HEX = /^#[0-9a-f]{6}$/i;
const pickColor = (v, fb) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fb);
const pickKey = (v, table, fb) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v) ? v : fb);

const clampNum = (v, lo, hi, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fb; };
const KIT_ALLOWED = { giubbotto: 'adult', maglia: 'adult', pantaloncino: 'adult', calzettoni: 'socks', guanti: 'gloves' };
function cleanKit(k) {
  const out = {};
  const src = k && typeof k === 'object' ? k : {};
  for (const [key, table] of Object.entries(KIT_ALLOWED)) {
    const list = SIZES[table];
    out[key] = list.includes(src[key]) ? src[key] : (list.includes('M') ? 'M' : list[Math.min(1, list.length - 1)]);
  }
  return out;
}

export function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Valida e normalizza qualunque input (anche non fidato): restituisce sempre una configurazione sicura. */
export function normalizeConfig(input = {}) {
  const d = DEFAULT_CONFIG;
  const o = input && typeof input === 'object' ? input : {};
  const type = pickKey(o.type, TYPES, d.type);
  const sizes = SIZES[TYPES[type].sizes];
  const num = String(o.number ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 2);
  const cfg = {
    model: typeof o.model === 'string' && /^[a-z0-9-]{1,40}$/.test(o.model) ? o.model : '',
    type,
    pattern: pickKey(o.pattern, PATTERNS, d.pattern),
    base: pickColor(o.base, d.base),
    alt: pickColor(o.alt, d.alt),
    accent: pickColor(o.accent, d.accent),
    trim: pickColor(o.trim, d.trim),
    sleeves: pickKey(o.sleeves, SLEEVES, d.sleeves),
    stemma: o.stemma === undefined ? d.stemma : Boolean(o.stemma),
    name: String(o.name ?? '').replace(/[^\p{L}' .-]/gu, '').toUpperCase().replace(/\s+/g, ' ').trimStart().slice(0, 14),
    number: num === '' ? '' : String(Number(num)),
    slogan: String(o.slogan ?? '').replace(/[^\p{L}\p{N}' .,!?-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, 24).toUpperCase(),
    nfont: pickKey(o.nfont, FONTS, d.nfont),
    nfill: pickKey(o.nfill, NAME_FILLS, d.nfill),
    ncolor: o.ncolor === '' || o.ncolor === undefined ? '' : pickColor(o.ncolor, ''),
    view: o.view === 'back' ? 'back' : 'front',
    ctext: String(o.ctext ?? '').replace(/[^\p{L}\p{N}' .,!?&-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, 24),
    cfont: pickKey(o.cfont, FONTS, d.cfont),
    ccolor: pickColor(o.ccolor, d.ccolor),
    csize: clampNum(o.csize, 4, 30, d.csize), cx: clampNum(o.cx, 0, 100, d.cx), cy: clampNum(o.cy, 0, 100, d.cy),
    cwhere: o.cwhere === 'back' ? 'back' : 'front',
    logo: Boolean(o.logo),
    lsize: clampNum(o.lsize, 5, 60, d.lsize), lx: clampNum(o.lx, 0, 100, d.lx), ly: clampNum(o.ly, 0, 100, d.ly),
    lwhere: o.lwhere === 'back' ? 'back' : 'front',
    ksz: cleanKit(o.ksz),
    size: sizes.includes(o.size) ? o.size : (sizes.includes('M') ? 'M' : sizes[0]),
    qty: Math.min(20, Math.max(1, Math.trunc(Number(o.qty)) || 1))
  };
  return cfg;
}

export function priceCents(cfgIn) {
  const c = normalizeConfig(cfgIn);
  const t = TYPES[c.type];
  let p = t.base;
  if (t.back) { if (c.name) p += 500; if (c.number) p += 300; }
  if (c.type === 'shorts' && c.number) p += 300;
  if (c.slogan && c.type !== 'socks') p += 400;
  return p;
}

export function formatEuro(cents) {
  return (cents / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}

export const colorName = hex => (PALETTE.find(([h]) => h === String(hex).toLowerCase()) || [hex, hex])[1];

export function describe(cfgIn) {
  const c = normalizeConfig(cfgIn);
  const t = TYPES[c.type];
  const parts = [`${t.label}, ${PATTERNS[c.pattern].toLowerCase()}`];
  parts.push(c.pattern === 'solid' ? colorName(c.base) : `${colorName(c.base)} e ${colorName(c.alt)}`);
  parts.push(`finiture ${colorName(c.trim)}`);
  if (c.view === 'back') parts.push('vista dal retro');
  if (c.name) parts.push(`nome ${c.name}`);
  if (c.number) parts.push(`numero ${c.number}`);
  if (c.slogan) parts.push(`scritta ${c.slogan}`);
  return parts.join(', ');
}

// ---------- utilità colore ----------
function lum(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export const contrastRatio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const outline = hex => (lum(hex) > 0.4 ? '#101c30' : '#ffffff');

// ---------- sagome ----------
const topPath = neck => 'M100 25 L55 40 L12 105 L65 140 L85 115 L85 315 L215 315 L215 115 L235 140 L288 105 L245 40 L200 25 ' +
  ({ v: 'L150 70', polo: 'L150 58', crew: 'Q150 62 100 25', back: 'Q150 42 100 25' }[neck] || 'L150 70') + 'Z';
const LONG = (neck) => 'M95 40 L45 58 L12 250 L58 264 L88 150 L88 322 L212 322 L212 150 L242 264 L288 250 L255 58 L205 40 ' +
  (neck === 'back' ? 'Q150 52 95 40Z' : 'Q150 62 95 40Z');

function silhouette(type, view) {
  switch (type) {
    case 'jersey': return { d: topPath(view === 'back' ? 'back' : 'v'), sl: ['M55 40 L12 105 L65 140 L85 115 L85 38Z', 'M245 40 L288 105 L235 140 L215 115 L215 38Z'], hem: 315, cuffs: [[12, 105, 65, 140], [288, 105, 235, 140]] };
    case 'tee': return { d: topPath(view === 'back' ? 'back' : 'crew'), sl: ['M55 40 L12 105 L65 140 L85 115 L85 38Z', 'M245 40 L288 105 L235 140 L215 115 L215 38Z'], hem: 315, cuffs: [[12, 105, 65, 140], [288, 105, 235, 140]] };
    case 'polo': return { d: topPath(view === 'back' ? 'back' : 'polo'), sl: ['M55 40 L12 105 L65 140 L85 115 L85 38Z', 'M245 40 L288 105 L235 140 L215 115 L215 38Z'], hem: 315, cuffs: [[12, 105, 65, 140], [288, 105, 235, 140]] };
    case 'hoodie': case 'jacket': return { d: LONG(view === 'back' ? 'back' : 'front'), sl: ['M45 58 L12 250 L58 264 L88 150 L88 52Z', 'M255 58 L288 250 L242 264 L212 150 L212 52Z'], hem: 322, cuffs: [[12, 250, 58, 264], [288, 250, 242, 264]] };
    default: return null;
  }
}

function pattern(p, c, uid, box) {
  const [x0, y0, w, h] = box;
  const r = (x, y, ww, hh, f) => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="${f}"/>`;
  let out = r(x0, y0, w, h, c.base);
  switch (p) {
    case 'hoops': for (let y = y0 + 14; y < y0 + h; y += 68) out += r(x0, y, w, 34, c.alt); break;
    case 'bands': for (let x = x0 + 30; x < x0 + w; x += 60) out += r(x, y0, 30, h, c.alt); break;
    case 'sash': out += `<polygon points="${x0},${y0 + 60} ${x0},${y0 + 128} ${x0 + w},${y0 + 300} ${x0 + w},${y0 + 232}" fill="${c.alt}"/>`; break;
    case 'chest': out += r(x0, y0 + 98, w, 46, c.alt); break;
    case 'halves': out += r(x0 + w / 2, y0, w / 2, h, c.alt); break;
    case 'fade': out = `<defs><linearGradient id="${uid}-fd" x1="0" x2="1" y1="0" y2="0"><stop offset=".1" stop-color="${c.base}"/><stop offset=".9" stop-color="${c.alt}"/></linearGradient></defs>` + r(x0, y0, w, h, `url(#${uid}-fd)`); break;
    default: break;
  }
  return out;
}

function shade(uid) {
  return `<defs><linearGradient id="${uid}-sh" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".22" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>` +
    `<linearGradient id="${uid}-sv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>`;
}

function label(text, x, y, size, c, extra = '') {
  if (!text) return '';
  return `<text x="${x}" y="${y}" text-anchor="middle" font-family="Georgia,'Times New Roman',serif" font-weight="700" font-size="${size}" fill="${c}" stroke="${outline(c)}" stroke-width="${Math.max(1, size / 14).toFixed(1)}" paint-order="stroke" stroke-linejoin="round" ${extra}>${escapeXml(text)}</text>`;
}
const sloganSize = s => Math.max(11, Math.min(24, 34 - s.length * 0.9));
const crest = (assetBase, x, y, w) => `<image href="${escapeXml(assetBase)}stemma.png" x="${x}" y="${y}" width="${w}" height="${(w * 500 / 369).toFixed(1)}"/>`;

// ---------- capi ----------
function drawTop(c, uid, o) {
  const s = silhouette(c.type, c.view);
  const back = c.view === 'back';
  const long = c.type === 'hoodie' || c.type === 'jacket';
  const box = [0, 20, 300, 310];
  let body = '';
  if (c.type === 'hoodie') {
    const hood = back ? '' : `<path d="M95 40 Q95 6 150 6 Q205 6 205 40 Q150 85 95 40Z" fill="${c.base}"/><path d="M95 40 Q95 6 150 6 Q205 6 205 40 Q150 85 95 40Z" fill="#000" opacity=".28"/>`;
    body += hood;
  }
  body += `<clipPath id="${uid}-cl"><path d="${s.d}"/></clipPath><g clip-path="url(#${uid}-cl)">` + pattern(c.pattern, c, uid, box);
  if (c.sleeves !== 'base') {
    const f = c.sleeves === 'alt' ? c.alt : c.trim;
    s.sl.forEach(p => { body += `<path d="${p}" fill="${f}"/>`; });
  }
  body += `<path d="M85 ${long ? 52 : 38} V${long ? 150 : 115} M215 ${long ? 52 : 38} V${long ? 150 : 115}" stroke="#000" stroke-opacity=".18" stroke-width="2" fill="none"/>`;
  s.cuffs.forEach(([a, b, x, y]) => { body += `<line x1="${a}" y1="${b}" x2="${x}" y2="${y}" stroke="${c.trim}" stroke-width="${long ? 22 : 16}"/>`; });
  body += `<line x1="80" y1="${s.hem}" x2="220" y2="${s.hem}" stroke="${c.trim}" stroke-width="${long ? 28 : 14}"/>`;
  body += `<rect width="300" height="340" fill="url(#${uid}-sh)"/><rect width="300" height="340" fill="url(#${uid}-sv)"/></g>`;
  body += `<path d="${s.d}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5" stroke-linejoin="round"/>`;
  // finiture del collo
  if (!back) {
    if (c.type === 'jersey') body += `<path d="M100 25 L150 70 L200 25" fill="none" stroke="${c.trim}" stroke-width="9" stroke-linejoin="round"/>`;
    if (c.type === 'tee') body += `<path d="M100 25 Q150 62 200 25" fill="none" stroke="${c.trim}" stroke-width="9"/>`;
    if (c.type === 'polo') {
      body += `<path d="M92 22 L136 30 L150 66 L118 54Z" fill="${c.trim}" stroke="#000" stroke-opacity=".3"/><path d="M208 22 L164 30 L150 66 L182 54Z" fill="${c.trim}" stroke="#000" stroke-opacity=".3"/>`;
      body += `<rect x="144" y="58" width="12" height="72" rx="2" fill="${c.base}" stroke="#000" stroke-opacity=".35"/><circle cx="150" cy="82" r="3" fill="${c.trim}"/><circle cx="150" cy="106" r="3" fill="${c.trim}"/>`;
    }
    if (c.type === 'jacket') {
      body += `<path d="M104 36 Q150 56 196 36 L196 54 Q150 74 104 54Z" fill="${c.trim}" stroke="#000" stroke-opacity=".3"/>`;
      body += `<line x1="150" y1="64" x2="150" y2="322" stroke="#fff" stroke-opacity=".75" stroke-width="3"/><rect x="146" y="64" width="8" height="14" rx="2" fill="${c.accent}"/>`;
      body += `<path d="M100 240 L100 300 M200 240 L200 300" stroke="#000" stroke-opacity=".4" stroke-width="2" fill="none"/>`;
    }
    if (c.type === 'hoodie') {
      body += `<path d="M150 66 L146 126 M150 66 L154 126" stroke="${c.accent}" stroke-width="3" fill="none"/><circle cx="146" cy="128" r="3" fill="${c.accent}"/><circle cx="154" cy="128" r="3" fill="${c.accent}"/>`;
      body += `<path d="M108 240 L192 240 L206 292 L94 292Z" fill="#000" fill-opacity=".08" stroke="#000" stroke-opacity=".4" stroke-width="2"/>`;
    }
  } else {
    if (c.type === 'jacket') body += `<path d="M104 36 Q150 46 196 36 L196 50 Q150 60 104 50Z" fill="${c.trim}"/>`;
    if (c.type === 'hoodie') body += `<path d="M95 40 Q150 120 205 40 Q205 6 150 6 Q95 6 95 40Z" fill="${c.base}" stroke="#000" stroke-opacity=".35"/><path d="M95 40 Q150 120 205 40 Q205 6 150 6 Q95 6 95 40Z" fill="#000" opacity=".18"/>`;
  }
  // grafica
  const cy = long ? 160 : 150;
  if (back) {
    body += label(c.name, 150, long ? 120 : 98, c.name.length > 9 ? 17 : 21, c.accent, 'letter-spacing="1.5"');
    body += label(c.number, 150, long ? 232 : 205, c.number.length > 1 ? 96 : 110, c.accent);
  } else {
    if (c.stemma) body += crest(o.assetBase, long ? 176 : 168, long ? 84 : 72, 30);
    body += label(c.slogan, 150, cy + (c.type === 'tee' ? 28 : 14), sloganSize(c.slogan), c.accent);
  }
  return body;
}

function drawShorts(c, uid, o) {
  const d = 'M62 55 H238 L262 285 L168 285 L150 140 L132 285 L38 285Z';
  let b = `<clipPath id="${uid}-cl"><path d="${d}"/></clipPath><g clip-path="url(#${uid}-cl)">` + pattern(c.pattern, c, uid, [0, 40, 300, 260]);
  b += `<path d="M62 80 L40 285 M238 80 L260 285" stroke="${c.accent}" stroke-width="12" fill="none"/>`;
  b += `<rect x="40" y="55" width="220" height="28" fill="${c.trim}"/>`;
  b += `<line x1="30" y1="283" x2="270" y2="283" stroke="${c.trim}" stroke-width="10"/>`;
  b += `<rect width="300" height="340" fill="url(#${uid}-sh)"/><rect width="300" height="340" fill="url(#${uid}-sv)"/></g>`;
  b += `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>`;
  b += `<path d="M150 83 L142 118 M150 83 L158 118" stroke="${c.accent}" stroke-width="3" fill="none"/>`;
  if (c.stemma) b += crest(o.assetBase, 178, 108, 26);
  b += label(c.number, 92, 205, 56, c.accent);
  b += label(c.slogan, 150, 250, Math.min(15, sloganSize(c.slogan) * .7), c.accent);
  return b;
}

function drawSocks(c, uid, o) {
  const d = 'M10 15 H90 V200 L98 235 Q125 262 128 292 Q128 318 100 318 H8 Q0 318 0 300 L0 215Z';
  let b = '';
  [20, 152].forEach((tx, i) => {
    const id = `${uid}-s${i}`;
    b += `<g transform="translate(${tx} 8)"><clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">`;
    b += pattern(c.pattern, c, `${uid}${i}`, [-10, 15, 150, 310]);
    b += `<rect x="-5" y="15" width="110" height="32" fill="${c.trim}"/><rect x="-5" y="280" width="140" height="40" fill="${c.trim}" opacity=".9"/>`;
    b += `<rect width="300" height="340" fill="url(#${uid}-sh)" x="-20"/></g><path d="${d}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>`;
    if (c.stemma) b += crest(o.assetBase, 28, 70, 28);
    b += '</g>';
  });
  return b;
}

function drawScarf(c, uid, o) {
  let b = `<clipPath id="${uid}-cl"><rect x="100" y="40" width="100" height="250"/></clipPath><g clip-path="url(#${uid}-cl)">` + pattern(c.pattern, c, uid, [100, 40, 100, 250]);
  b += `<rect x="100" y="40" width="100" height="14" fill="${c.trim}"/><rect x="100" y="276" width="100" height="14" fill="${c.trim}"/>`;
  b += `<rect width="300" height="340" fill="url(#${uid}-sh)"/></g><rect x="100" y="40" width="100" height="250" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>`;
  for (let x = 104; x <= 196; x += 8) b += `<line x1="${x}" y1="290" x2="${x}" y2="318" stroke="${c.trim}" stroke-width="4"/><line x1="${x}" y1="40" x2="${x}" y2="14" stroke="${c.trim}" stroke-width="4"/>`;
  b += `<text transform="translate(157 165) rotate(-90)" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="${c.slogan ? Math.min(22, 200 / Math.max(8, c.slogan.length) * 1.5) : 20}" fill="${c.accent}" stroke="${outline(c.accent)}" stroke-width="1.6" paint-order="stroke">${escapeXml(c.slogan || 'TREPUZZI RUGBY')}</text>`;
  if (c.stemma) b += crest(o.assetBase, 135, 68, 30);
  return b;
}

function drawBeanie(c, uid, o) {
  const dome = 'M60 205 Q60 70 150 62 Q240 70 240 205Z';
  let b = `<clipPath id="${uid}-cl"><path d="${dome}"/></clipPath><g clip-path="url(#${uid}-cl)">` + pattern(c.pattern, c, uid, [40, 40, 220, 190]) + `<rect width="300" height="340" fill="url(#${uid}-sh)"/></g>`;
  b += `<path d="${dome}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>`;
  b += `<rect x="52" y="200" width="196" height="56" rx="10" fill="${c.trim}" stroke="#000" stroke-opacity=".3"/>`;
  for (let x = 66; x < 240; x += 14) b += `<line x1="${x}" y1="204" x2="${x}" y2="252" stroke="#000" stroke-opacity=".14" stroke-width="2"/>`;
  b += `<circle cx="150" cy="52" r="24" fill="${c.alt}" stroke="#000" stroke-opacity=".3"/>`;
  if (c.stemma) b += crest(o.assetBase, 133, 207, 32);
  return b;
}

/** Restituisce una stringa SVG completa (viewBox 0 0 300 340). */
export function renderGarment(cfgIn, opts = {}) {
  const c = normalizeConfig(cfgIn);
  const uid = String(opts.uid || 'g0').replace(/[^\w-]/g, '');
  const o = { assetBase: opts.assetBase ?? '../assets/' };
  const draw = { shorts: drawShorts, socks: drawSocks, scarf: drawScarf, beanie: drawBeanie }[c.type] || drawTop;
  const aria = escapeXml(opts.label || describe(c));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 340" role="img" aria-label="${aria}">` +
    `<ellipse cx="150" cy="332" rx="105" ry="6" fill="#000" opacity=".18"/>` + shade(uid) + draw(c, uid, o) + '</svg>';
}

export function summaryLine(cfgIn) {
  const c = normalizeConfig(cfgIn);
  const bits = [TYPES[c.type].label + ' · ' + PATTERNS[c.pattern]];
  if (c.name || c.number) bits.push([c.name, c.number && '#' + c.number].filter(Boolean).join(' '));
  if (c.slogan) bits.push('«' + c.slogan + '»');
  bits.push('Taglia ' + c.size + ' × ' + c.qty);
  return bits.join(' · ');
}
