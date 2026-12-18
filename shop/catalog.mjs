// Catalogo concept del Fan Shop: ogni prodotto è una configurazione del Jersey Studio.
// Prezzi indicativi, modelli da approvare dalla società prima della produzione.
import { normalizeConfig, priceCents } from './garments.mjs';

export const CATEGORIES = Object.freeze({
  all: 'Tutto',
  gara: 'Maglie gara',
  allenamento: 'Allenamento',
  abbigliamento: 'Abbigliamento',
  fan: 'Fan e accessori',
  treputium: 'Treputium'
});

const Y = '#ffda35', R = '#bd232e', N = '#101c30', B = '#154c88', W = '#ffffff', K = '#111111', G = '#d4a537', S = '#8d97a6', P = '#f1e6cf';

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
  { id: 'berretto-salento-xv', category: 'fan', name: 'Berretto Salento XV', desc: 'Berretto invernale blu notte con risvolto giallo.', cfg: { type: 'beanie', pattern: 'solid', base: N, alt: Y, accent: Y, trim: Y } }
];

// Foto realistiche (assets/shop/<id>.webp, retro: <id>-back.webp) e posizioni di stampa, in frazioni dell'immagine.
const GOLD = '#f3c53a';
const JERSEY_PRINT = { crest: { x: .60, y: .285, w: .085 }, name: { x: .5, y: .235, w: .30 }, number: { x: .5, y: .40, h: .19 } };
const PRINT = {
  'home-giallorossa': { ...JERSEY_PRINT, color: N, back: true },
  'away-notte-salentina': { ...JERSEY_PRINT, color: GOLD, back: true },
  'third-torre': { ...JERSEY_PRINT, color: N, back: true },
  'heritage-1997': { ...JERSEY_PRINT, color: Y, back: true },
  'gala-serie-b': { ...JERSEY_PRINT, color: GOLD, back: true },
  'treputium-legio': { ...JERSEY_PRINT, color: K, back: true },
  'treputium-nera': { ...JERSEY_PRINT, color: Y, back: true },
  'felpa-treputium': { crest: { x: .64, y: .395, w: .075 }, slogan: { x: .5, y: .535, w: .34 }, color: GOLD },
  'allenamento-tecnica': { crest: { x: .60, y: .285, w: .085 }, color: W },
  'tee-allenamento': { crest: { x: .62, y: .235, w: .065 }, slogan: { x: .5, y: .35, w: .40 }, color: N },
  'shorts-home': { number: { x: .25, y: .66, h: .13 }, color: Y },
  'calzettoni-home': {},
  'polo-rappresentanza': { crest: { x: .61, y: .30, w: .07 }, slogan: { x: .5, y: .47, w: .34 }, color: GOLD },
  'felpa-terzo-tempo': { crest: { x: .62, y: .36, w: .075 }, slogan: { x: .5, y: .43, w: .36 }, color: GOLD },
  'giacca-capitano': { crest: { x: .64, y: .30, w: .075 }, slogan: { x: .5, y: .50, w: .30 }, color: Y },
  'tee-rugby-casa': { crest: { x: .62, y: .235, w: .065 }, slogan: { x: .5, y: .33, w: .42 }, color: N },
  'sciarpa-giallorossa': {},
  'berretto-salento-xv': { crest: { x: .5, y: .70, w: .12 }, color: N }
};

export const PRODUCTS = Object.freeze(raw.map(p => {
  const print = PRINT[p.id] || {};
  return Object.freeze({
    ...p,
    photo: `assets/shop/${p.id}.webp`,
    photoBack: print.back ? `assets/shop/${p.id}-back.webp` : null,
    print: Object.freeze(print),
    cfg: Object.freeze(normalizeConfig({ ...p.cfg, model: p.id })),
    priceCents: priceCents(p.cfg)
  });
}));
export const findProduct = id => PRODUCTS.find(p => p.id === id) || null;
