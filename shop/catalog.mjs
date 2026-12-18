// Catalogo concept del Fan Shop: ogni prodotto è una configurazione del Jersey Studio.
// Prezzi indicativi, modelli da approvare dalla società prima della produzione.
import { normalizeConfig, priceCents, TYPES, CUSTOM_EXTRA } from './garments.mjs';

export const CATEGORIES = Object.freeze({
  all: 'Tutto',
  kit: 'Kit 2027-28',
  gara: 'Maglie gara',
  fantasie: 'Fantasie speciali',
  allenamento: 'Allenamento',
  abbigliamento: 'Abbigliamento',
  fan: 'Fan e accessori',
  treputium: 'Treputium',
  gadget: 'Gadget'
});

const Y = '#ffda35', R = '#bd232e', N = '#101c30', B = '#154c88', W = '#ffffff', K = '#111111', G = '#d4a537', S = '#8d97a6', P = '#f1e6cf';

const KIT_NOTE = 'Pre-ordine stagione 2027-28.';
const raw = [
  { id: 'home-giallorossa', category: 'gara', name: 'Maglia Home Giallorossa', desc: 'Le righe storiche giallorosse, colletto a V e finiture blu notte.', cfg: { type: 'jersey', pattern: 'hoops', base: Y, alt: R, accent: N, trim: N, number: '9', name: 'TREPUZZI' } },
  { id: 'away-notte-salentina', category: 'gara', name: 'Maglia Away Notte Salentina', desc: 'Blu notte con fascia oro: la trasferta elegante.', cfg: { type: 'jersey', pattern: 'chest', base: N, alt: G, accent: G, trim: Y, number: '10', name: 'SALENTO' } },
  { id: 'third-torre', category: 'gara', name: 'Maglia Third Torre', desc: 'Base panna e banda diagonale rossa, dedicata alla torre dello stemma.', cfg: { type: 'jersey', pattern: 'sash', base: P, alt: R, accent: N, trim: R, number: '7', name: 'TORRE' } },
  { id: 'heritage-1997', category: 'gara', name: 'Maglia Heritage 1997', desc: 'Omaggio all\'anno di fondazione: rosso pieno, fascia gialla, maniche a contrasto.', cfg: { type: 'jersey', pattern: 'chest', base: R, alt: Y, accent: Y, trim: Y, sleeves: 'alt', number: '97', name: 'HERITAGE' } },
  { id: 'gala-serie-b', category: 'gara', name: 'Maglia Gala Serie B', desc: 'Bande verticali blu per celebrare il ritorno in Serie B.', cfg: { type: 'jersey', pattern: 'bands', base: B, alt: N, accent: G, trim: Y, number: '1', name: 'SERIE B' } },
  { id: 'treputium-legio', category: 'treputium', name: 'Maglia Treputium Legio', desc: 'Sfumatura dal giallo al rosso: la sfida tra le due fiamme di Treputium.', cfg: { type: 'jersey', pattern: 'fade', base: Y, alt: R, accent: K, trim: K, sleeves: 'base', number: '15', name: 'TREPUTIVM', stemma: true } },
  { id: 'treputium-nera', category: 'treputium', name: 'Maglia Treputium Nera', desc: 'Nero profondo con banda rossa e dettagli oro.', cfg: { type: 'jersey', pattern: 'sash', base: K, alt: R, accent: Y, trim: Y, number: '8', name: 'LEGIO' } },
  { id: 'felpa-treputium', category: 'treputium', name: 'Felpa Treputium', desc: 'Felpa nera con fascia rossa e scritta dorata.', cfg: { type: 'hoodie', pattern: 'chest', base: K, alt: R, accent: Y, trim: Y, slogan: 'TREPUTIVM', stemma: true } },
  { id: 'allenamento-tecnica', category: 'allenamento', name: 'Maglia Allenamento Tecnica', desc: 'Grigio e rosso, leggera e traspirante per gli allenamenti.', cfg: { type: 'jersey', pattern: 'halves', base: S, alt: R, accent: W, trim: N, number: '', name: '' } },
  { id: 'tee-allenamento', category: 'allenamento', name: 'T-shirt Allenamento', desc: 'T-shirt blu notte con fascia gialla sul petto.', cfg: { type: 'tee', pattern: 'chest', base: N, alt: Y, accent: W, trim: Y } },
  { id: 'shorts-home', category: 'allenamento', name: 'Pantaloncini Home', desc: 'Blu notte con bande laterali gialle, abbinati alla maglia Home.', cfg: { type: 'shorts', pattern: 'solid', base: N, alt: N, accent: Y, trim: Y, number: '9' } },
  { id: 'calzettoni-home', category: 'allenamento', name: 'Calzettoni Home', desc: 'Rossi con righe gialle, risvolto blu notte.', cfg: { type: 'socks', pattern: 'hoops', base: R, alt: Y, accent: Y, trim: N } },
  { id: 'polo-rappresentanza', category: 'abbigliamento', name: 'Polo Rappresentanza', desc: 'Per dirigenti, staff e trasferte ufficiali.', cfg: { type: 'polo', pattern: 'solid', base: N, alt: N, accent: Y, trim: Y } },
  { id: 'felpa-terzo-tempo', category: 'abbigliamento', name: 'Felpa Terzo Tempo', desc: 'Felpa con cappuccio blu notte e cordini gialli.', cfg: { type: 'hoodie', pattern: 'solid', base: N, alt: N, accent: Y, trim: Y } },
  { id: 'giacca-capitano', category: 'abbigliamento', name: 'Giacca Antipioggia Capitano', desc: 'Rosso e nero con zip frontale: per il bordo campo.', cfg: { type: 'jacket', pattern: 'halves', base: R, alt: K, accent: Y, trim: K } },
  { id: 'tee-rugby-casa', category: 'fan', name: 'T-shirt Il rugby è casa', desc: 'T-shirt panna con lo slogan del club.', cfg: { type: 'tee', pattern: 'solid', base: P, alt: P, accent: N, trim: R, slogan: 'IL RUGBY È CASA' } },
  { id: 'sciarpa-giallorossa', category: 'fan', name: 'Sciarpa Giallorossa', desc: 'Righe giallorosse con frange, per il tifo sugli spalti.', cfg: { type: 'scarf', pattern: 'hoops', base: Y, alt: R, accent: N, trim: N } },
  { id: 'berretto-salento-xv', category: 'fan', name: 'Berretto Salento XV', desc: 'Berretto invernale blu notte con risvolto giallo.', cfg: { type: 'beanie', pattern: 'solid', base: N, alt: Y, accent: Y, trim: Y } },
  { id: 'drago', category: 'fantasie', name: 'Maglia Drago', desc: 'Squame di drago tono su tono e un\'ala dorata e cremisi che attraversa il petto.', cfg: { type: 'jersey' } },
  { id: 'piovra', category: 'fantasie', name: 'Maglia Piovra', desc: 'Tentacoli blu e oro che risalgono dall\'orlo: il mare del Salento in versione feroce.', cfg: { type: 'jersey' } },
  { id: 'tarantola', category: 'fantasie', name: 'Maglia Tarantola', desc: 'Nera con una ragnatela dorata che nasce dalla spalla, omaggio alla pizzica.', cfg: { type: 'jersey' } },
  { id: 'onda-salentina', category: 'fantasie', name: 'Maglia Onda Salentina', desc: 'Onde concentriche gialle su blu mare che sfumano nel rosso.', cfg: { type: 'jersey' } },
  { id: 'ulivo', category: 'fantasie', name: 'Maglia Ulivo', desc: 'Rami d\'ulivo dorati con olive rosse su blu notte, collo crema.', cfg: { type: 'jersey' } },
  { id: 'tramontana', category: 'fantasie', name: 'Maglia Tramontana', desc: 'Gialla con schegge di fulmine rosse e blu: il vento che spinge la mischia.', cfg: { type: 'jersey' } },
  { id: 'kit-giubbotto-2728', category: 'kit', preorder: true, price: 5999, name: 'Giubbotto invernale 2027-28', desc: 'Imbottito, blu notte con maniche e fianchi a squame di drago giallorosse. ' + KIT_NOTE, cfg: { type: 'jacket' } },
  { id: 'kit-maglia-2728', category: 'kit', preorder: true, price: 2499, name: 'Maglia tecnica allenamento 2027-28', desc: 'Traspirante, con pannelli laterali a squame di drago. ' + KIT_NOTE, cfg: { type: 'tee' } },
  { id: 'kit-pantaloncino-2728', category: 'kit', preorder: true, price: 1499, name: 'Pantaloncino tecnico 2027-28', desc: 'Leggero, blu notte con fasce laterali a squame. ' + KIT_NOTE, cfg: { type: 'shorts' } },
  { id: 'kit-calzettoni-2728', category: 'kit', preorder: true, price: 999, name: 'Calzettoni 2027-28', desc: 'Blu notte con fascia a squame al polpaccio e risvolto rosso. ' + KIT_NOTE, cfg: { type: 'socks' } },
  { id: 'kit-borsone-2728', category: 'kit', preorder: true, price: 3999, name: 'Borsone 2027-28', desc: 'Capiente, con tasca laterale e pannello a squame di drago. ' + KIT_NOTE, cfg: { type: 'bag' } },
  { id: 'kit-completo-2728', category: 'kit', preorder: true, price: 18999, kit: true, name: 'Kit completo 2027-28 + gadget', desc: 'Giubbotto, maglia, pantaloncino, calzettoni, borsone e tutti i gadget in un unico pre-ordine.', cfg: { type: 'bag' } },
  { id: 'gadget-portachiavi', category: 'gadget', price: 499, name: 'Portachiavi smaltato', desc: 'Metallo e smalto con drago dorato su blu notte.', cfg: { type: 'keychain' } },
  { id: 'gadget-penne', category: 'gadget', price: 399, name: 'Set 2 penne', desc: 'Blu notte e rosso con clip dorata e trama a squame.', cfg: { type: 'pen' } },
  { id: 'gadget-spille', category: 'gadget', price: 599, name: 'Set 3 spille', desc: 'Drago, piovra e torre dello stemma in smalto dorato.', cfg: { type: 'pin' } },
  { id: 'gadget-cappello', category: 'gadget', price: 1499, name: 'Cappello con visiera', desc: 'Blu notte con visiera e pannelli a squame di drago.', cfg: { type: 'cap' } },
  { id: 'gadget-guanti', category: 'gadget', price: 1299, name: 'Guanti in lana', desc: 'Blu notte con fascia a squame e polsino rosso.', cfg: { type: 'gloves' } },
  { id: 'gadget-borraccia', category: 'gadget', price: 999, name: 'Borraccia termica', desc: 'Acciaio, blu notte con squame di drago sfumate.', cfg: { type: 'bottle' } }
];

// Foto realistiche (assets/shop/<id>.webp, retro: <id>-back.webp) e posizioni di stampa, in frazioni dell'immagine.
const GOLD = '#f3c53a';
// Stemma e scritta «TREPUZZI RUGBY» sono già impressi nelle foto (scripts/brand-shop-images.py).
const JERSEY_PRINT = { name: { x: .5, y: .235, w: .30 }, number: { x: .5, y: .40, h: .19 } };
const PRINT = {
  'home-giallorossa': { ...JERSEY_PRINT, color: N, back: true },
  'away-notte-salentina': { ...JERSEY_PRINT, color: GOLD, back: true },
  'third-torre': { ...JERSEY_PRINT, color: N, back: true },
  'heritage-1997': { ...JERSEY_PRINT, color: Y, back: true },
  'gala-serie-b': { ...JERSEY_PRINT, color: GOLD, back: true },
  'treputium-legio': { ...JERSEY_PRINT, color: K, back: true },
  'treputium-nera': { ...JERSEY_PRINT, color: Y, back: true },
  'felpa-treputium': { slogan: { x: .5, y: .535, w: .34 }, name: { x: .5, y: .32, w: .36 }, number: { x: .5, y: .55, h: .17 }, color: GOLD, back: true },
  'allenamento-tecnica': { name: { x: .5, y: .24, w: .30 }, number: { x: .5, y: .42, h: .18 }, color: W, back: true },
  'tee-allenamento': { slogan: { x: .5, y: .35, w: .40 }, name: { x: .5, y: .215, w: .34 }, number: { x: .5, y: .47, h: .18 }, color: N, numberColor: Y, back: true },
  'shorts-home': { fnumber: { x: .25, y: .66, h: .13 }, name: { x: .5, y: .30, w: .30 }, number: { x: .5, y: .52, h: .16 }, color: Y, back: true },
  'calzettoni-home': { name: [{ x: .365, y: .08, w: .16 }, { x: .635, y: .08, w: .16 }], color: Y, back: true },
  'polo-rappresentanza': { slogan: { x: .5, y: .47, w: .34 }, name: { x: .5, y: .25, w: .30 }, number: { x: .5, y: .42, h: .18 }, color: GOLD, back: true },
  'felpa-terzo-tempo': { slogan: { x: .5, y: .43, w: .36 }, name: { x: .5, y: .42, w: .34 }, number: { x: .5, y: .58, h: .17 }, color: GOLD, back: true },
  'giacca-capitano': { slogan: { x: .5, y: .50, w: .30 }, name: { x: .5, y: .28, w: .32 }, number: { x: .5, y: .45, h: .17 }, color: Y, back: true },
  'tee-rugby-casa': { slogan: { x: .5, y: .33, w: .42 }, name: { x: .5, y: .26, w: .32 }, number: { x: .5, y: .43, h: .18 }, color: N, back: true },
  'sciarpa-giallorossa': { name: { x: .44, y: .49, w: .32, angle: -90 }, color: GOLD, back: true },
  'berretto-salento-xv': { name: { x: .5, y: .73, w: .52 }, color: N, back: true },
  'drago': { ...JERSEY_PRINT, color: GOLD, back: true },
  'piovra': { ...JERSEY_PRINT, color: Y, back: true },
  'tarantola': { ...JERSEY_PRINT, color: GOLD, back: true },
  'onda-salentina': { ...JERSEY_PRINT, color: Y, back: true },
  'ulivo': { ...JERSEY_PRINT, color: GOLD, back: true },
  'tramontana': { ...JERSEY_PRINT, color: N, back: true },
  'kit-giubbotto-2728': { name: { x: .5, y: .40, w: .30 }, number: { x: .5, y: .56, h: .16 }, color: GOLD, back: true },
  'kit-maglia-2728': { name: { x: .5, y: .235, w: .30 }, number: { x: .5, y: .40, h: .19 }, color: GOLD, back: true },
  'kit-pantaloncino-2728': { name: { x: .5, y: .28, w: .24 }, number: { x: .5, y: .50, h: .15 }, color: GOLD, back: true },
  'kit-calzettoni-2728': { name: [{ x: .375, y: .075, w: .15 }, { x: .63, y: .075, w: .15 }], color: W, back: true },
  'kit-borsone-2728': { name: { x: .77, y: .50, w: .26 }, color: GOLD, back: true },
  'kit-completo-2728': {},
  'gadget-portachiavi': { name: { x: .5, y: .72, w: .24 }, color: '#5b430c', engrave: true, back: true },
  'gadget-penne': {},
  'gadget-spille': {},
  'gadget-cappello': { name: { x: .5, y: .30, w: .36 }, color: GOLD, back: true },
  'gadget-guanti': {},
  'gadget-borraccia': { name: { x: .5, y: .33, w: .28, angle: -90 }, color: GOLD, back: true }
};

// Foto particolari: alcuni file non seguono la regola <id>.webp
const PHOTO = { 'kit-giubbotto-2728': 'kit-giubbotto', 'kit-maglia-2728': 'kit-maglia', 'kit-pantaloncino-2728': 'kit-pantaloncino', 'kit-calzettoni-2728': 'kit-calzettoni', 'kit-borsone-2728': 'kit-borsone', 'kit-completo-2728': 'kit-completo' };
export const KIT_ITEMS = Object.freeze(['kit-giubbotto-2728', 'kit-maglia-2728', 'kit-pantaloncino-2728', 'kit-calzettoni-2728', 'kit-borsone-2728']);
export const KIT_GADGETS = Object.freeze(['gadget-portachiavi', 'gadget-penne', 'gadget-spille', 'gadget-cappello', 'gadget-guanti', 'gadget-borraccia']);

export const PRODUCTS = raw.map(p => {
  const print = PRINT[p.id] || {};
  return ({
    ...p,
    photo: `assets/shop/${PHOTO[p.id] || p.id}.webp`,
    photoBack: print.back ? `assets/shop/${PHOTO[p.id] || p.id}-back.webp` : null,
    custom: !['keychain', 'pen', 'pin'].includes(p.cfg.type) && !p.kit,
    print: Object.freeze(print),
    cfg: Object.freeze(normalizeConfig({ ...p.cfg, model: p.id })),
    priceCents: p.price ?? priceCents(p.cfg)
  });
});
export const findProduct = id => PRODUCTS.find(p => p.id === id) || null;


/** Prezzo unitario indicativo in centesimi: prezzo fisso del prodotto (se c'è) + opzioni di stampa e personalizzazione. */
export function unitPriceCents(cfgIn) {
  const c = normalizeConfig(cfgIn);
  const p = findProduct(c.model);
  if (p && p.kit) return p.price;
  const extras = priceCents(c) - TYPES[c.type].base;
  let total = (p && p.price != null ? p.price : TYPES[c.type].base) + extras;
  if (p && p.custom) {
    if (c.ctext) total += CUSTOM_EXTRA.text;
    if (c.logo) total += CUSTOM_EXTRA.logo;
  }
  return total;
}

export const KIT_SAVING_CENTS = KIT_ITEMS.concat(KIT_GADGETS).reduce((n, id) => n + findProduct(id).price, 0) - findProduct('kit-completo-2728').price;

/** Applica gli override del pannello admin (nome, descrizione, prezzo, foto, nascosto). Idempotente: riparte sempre dai valori originali. */
export function applyOverrides(rows) {
  for (const p of PRODUCTS) {
    if (!p._orig) p._orig = { name: p.name, desc: p.desc, price: p.price, priceCents: p.priceCents, photo: p.photo };
    Object.assign(p, { name: p._orig.name, desc: p._orig.desc, price: p._orig.price, priceCents: p._orig.priceCents, photo: p._orig.photo, hidden: false });
  }
  for (const o of Array.isArray(rows) ? rows : []) {
    const p = PRODUCTS.find(x => x.id === o.product_id); if (!p) continue;
    if (o.name) p.name = String(o.name).slice(0, 120);
    if (o.description) p.desc = String(o.description).slice(0, 500);
    if (Number.isInteger(o.price_cents) && o.price_cents >= 0) {
      p.price = p._orig.price != null ? o.price_cents : TYPES[p.cfg.type].base + (o.price_cents - p._orig.priceCents);
      p.priceCents = o.price_cents;
    }
    if (typeof o.photo_url === 'string' && /^https:\/\//.test(o.photo_url)) p.photo = o.photo_url;
    if (o.hidden) p.hidden = true;
  }
}
