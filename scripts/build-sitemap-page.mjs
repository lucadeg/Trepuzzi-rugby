// Genera /mappa-del-sito/ (sitemap HTML per le persone) e /squadre/ (indice squadre).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'https://lucadeg.github.io/Trepuzzi-rugby/';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const head = (title, desc, path, crumbs) => `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Trepuzzi Rugby</title><meta name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${BASE}${path}"><meta property="og:image" content="${BASE}assets/og-default.jpg"><meta property="og:locale" content="it_IT"><meta name="twitter:card" content="summary"><link rel="canonical" href="${BASE}${path}"><link rel="stylesheet" href="../v2.css"><link rel="stylesheet" href="../accessibility.css"><link rel="stylesheet" href="../assets/legal.css"><link rel="stylesheet" href="../assets/tesseramento.css"><link rel="icon" type="image/png" href="../assets/favicon.png"><link rel="apple-touch-icon" href="../assets/apple-touch-icon.png"><link rel="manifest" href="../site.webmanifest"><meta name="theme-color" content="#101c30"><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', ''], ...crumbs].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + p })) })}</script></head><body><a class="skip-link" href="#main">Salta al contenuto</a><header><nav aria-label="Principale"><a href="../"><img width="42" height="57" src="../assets/stemma.png" alt="Trepuzzi Rugby"></a><a href="../">Home</a><a href="../squadre/">Squadre</a><a href="../tesseramento/">Tesseramento</a><a href="../eventi/">Eventi</a><a href="../shop/">Fan Shop</a><a href="../contatti/">Contatti</a></nav></header><main id="main" tabindex="-1">`;
const foot = `</main><footer>Salento XV Trepuzzi Rugby ASD<nav class="legal" aria-label="Informazioni legali e contatti"><a href="../contatti/">Contatti</a><a href="../privacy/">Privacy</a><a href="../termini/">Termini e condizioni</a><a href="../press/">Press kit</a><a href="../mappa-del-sito/">Mappa del sito</a><a href="../privacy/#cookie" data-cookie-prefs>Preferenze cookie</a></nav></footer><script src="../assets/breadcrumbs.js" defer></script><script src="../assets/consent.js" defer></script><script src="../assets/analytics.js" defer></script></body></html>
`;

const squadre = head('Le squadre', 'Le squadre del Trepuzzi Rugby Salento XV: prima squadra Senior XV in Serie B e informazioni per il settore giovanile e le altre categorie.', 'squadre/', [['Squadre', 'squadre/']]) +
`<h1>Le squadre</h1><p class="tlead">Una sola maglia, uno spazio per ogni generazione. Le rose vengono pubblicate dopo la validazione del club.</p>
<div class="tgrid"><article class="tcard" aria-labelledby="s1"><h2 id="s1">Senior XV</h2><p>La prima squadra del club, in campo nel campionato di Serie B 2026/27.</p><a class="tbtn" href="senior/">Vedi la rosa</a></article>
<article class="tcard" aria-labelledby="s2"><h2 id="s2">Settore giovanile e altre categorie</h2><p>Vuoi giocare o iscrivere un ragazzo o una ragazza? Scopri il tesseramento per under 18 e over 18.</p><a class="tbtn" href="../tesseramento/">Scopri il tesseramento</a></article></div>` + foot;
mkdirSync('squadre', { recursive: true });
writeFileSync('squadre/index.html', squadre.replace(/href="\.\.\/(v2|accessibility)\.css"/g, 'href="../$1.css"'));

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.html'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const pages = [];
for (const f of files) {
  if (f === 'mappa-del-sito/index.html') continue;
  const s = readFileSync(f, 'utf8');
  if (/name="robots"[^>]*noindex/i.test(s) || !/rel="canonical"/.test(s)) continue;
  const t = (s.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!t) continue;
  const path = f.replace(/index\.html$/, '');
  const depth = path.split('/').filter(Boolean).length;
  if (f.startsWith('blog/') && depth > 1) continue;
  if (f.startsWith('squadre/senior/') && depth > 2) continue;
  pages.push({ path, title: t.replace(/\s*[|·]\s*Trepuzzi Rugby.*$/, '').trim() });
}
const GROUPS = [
  ['Il club', ['', 'squadre/', 'squadre/senior/', 'eventi/', 'social/', 'press/', 'contatti/', 'newsletter/', 'referral/']],
  ['Tesseramento e servizi', ['tesseramento/', 'servizi/', 'shop/', 'area-riservata/']],
  ['Notizie e archivio', ['blog/', 'argomenti/', 'cerca/', 'live/']],
  ['Giochi e formazione', ['treputium/', 'academy/', 'arcade/turbo/', 'arcade/fantasy/', 'fantasy/', 'fantasy/turbo.html']],
  ['Informazioni legali', ['privacy/', 'termini/']],
];
const used = new Set();
const sections = GROUPS.map(([g, paths]) => {
  const items = paths.map((p) => pages.find((x) => x.path === p)).filter(Boolean);
  items.forEach((x) => used.add(x.path));
  return [g, items];
});
const rest = pages.filter((p) => !used.has(p.path) && p.path !== '');
if (rest.length) sections.push(['Altre pagine', rest]);
const map = head('Mappa del sito', 'Tutte le pagine del sito del Trepuzzi Rugby Salento XV in un unico elenco: club, squadre, tesseramento, notizie, giochi e informazioni legali.', 'mappa-del-sito/', [['Mappa del sito', 'mappa-del-sito/']]) +
`<h1>Mappa del sito</h1><p class="tlead">Tutte le pagine principali in un unico elenco.</p>` +
sections.map(([g, items], i) => `<section aria-labelledby="g${i}"><h2 id="g${i}">${g}</h2><ul>${items.map((x) => `<li><a href="../${x.path}">${esc(x.title)}</a></li>`).join('')}</ul></section>`).join('\n') +
`<p><a href="../sitemap.xml">Sitemap XML per i motori di ricerca</a> · <a href="../blog/feed.xml">Feed RSS del magazine</a></p>` + foot;
mkdirSync('mappa-del-sito', { recursive: true });
writeFileSync('mappa-del-sito/index.html', map);
console.log('squadre/ e mappa-del-sito/ generati;', pages.length, 'pagine indicizzabili');
