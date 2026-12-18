// Genera /tesseramento/index.html. Tutti gli importi sono calcolati in centesimi
// da questa configurazione, così pagina e test non possono andare fuori allineamento.
import { writeFileSync, mkdirSync } from 'node:fs';

export const IVA = 22;
export const BENEFITS = [
  ['Kit completo: borsone, giubbotto, completo da allenamento tecnico, calzettoni e maglia gara', 18900],
  ['Treputium Pass all inclusive (all’anno)', 35000],
  ['Formazione Coursera illimitata (all’anno)', 40000],
  ['Palestra gratuita + preparatore atletico + kinesiologo + fisioterapista (all’anno)', 80000],
  ['Trasferte e pernotto a carico della società (all’anno)', 80000],
  ['Maglia ufficiale personalizzata con il tuo nome', 7900],
  ['Spese di tesseramento e gestione societaria (all’anno)', 5000],
];
// Servizi inclusi senza valore economico: non entrano nei totali.
export const INCLUDED = [
  ['Pubblicazione del giocatore tesserato sul sito web del club (per i minorenni previo consenso dei genitori)', 'Inclusa'],
];
export const CATEGORIES = [
  { id: 'under18', name: 'Under 18', enrol: 15000, monthly: 999 },
  { id: 'over18', name: 'Over 18', enrol: 15000, monthly: 1499 },
];
const pct = (c) => Math.round((c * IVA) / 100); // IVA arrotondata al centesimo
export function packageValue() {
  const net = BENEFITS.reduce((s, [, c]) => s + c, 0);
  return { net, vat: pct(net), gross: net + pct(net) };
}
export function yearCost(cat) {
  const net = cat.enrol + cat.monthly * 12;
  return { net, vat: pct(net), gross: net + pct(net), enrolGross: cat.enrol + pct(cat.enrol), monthlyGross: cat.monthly + pct(cat.monthly) };
}
const eur = (c) => {
  const [i, d] = (c / 100).toFixed(2).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d + '\u00a0€';
};
const BASE = 'https://lucadeg.github.io/Trepuzzi-rugby/';

const FAQ = [
  ['Come funziona la pubblicazione del giocatore sul sito?', 'Il tesseramento include la scheda del giocatore sul sito del club, con foto e dati sportivi. Per i minorenni serve il consenso scritto di chi esercita la responsabilità genitoriale; per i maggiorenni basta il consenso dell’interessato. Il consenso si può revocare in qualsiasi momento scrivendo al club e la scheda viene rimossa.'],
  ['Quanto costa davvero in un anno?', 'Il costo è l’iscrizione una tantum più dodici rate mensili, tutto con IVA al 22%. I totali esatti per la tua categoria sono nel riquadro qui sopra.'],
  ['Il piano mensile si rinnova da solo?', 'Sì: l’abbonamento mensile si rinnova finché non viene disdetto, come previsto dall’articolo 9 dei Termini e condizioni. La disdetta vale dal rinnovo successivo.'],
  ['Posso iscrivere un minorenne?', 'Sì, la richiesta per un under 18 deve essere fatta da un genitore o da chi esercita la responsabilità genitoriale.'],
  ['Come funziona il pagamento?', 'Dopo la tua richiesta il club ti conferma disponibilità e modalità di pagamento. Il club non conosce né conserva i dati della tua carta.'],
  ['Cosa significa “valore” dei benefici?', 'Sono stime del club del valore di mercato dei servizi inclusi, non uno sconto sul prezzo pagato. I benefici sono quelli elencati nel pacchetto.'],
];

export function render() {
  const pv = packageValue();
  const cards = CATEGORIES.map((c) => {
    const y = yearCost(c);
    return `<article class="tcard" aria-labelledby="c-${c.id}"><h2 id="c-${c.id}">${c.name}</h2>
<p class="tprice"><span>${eur(c.enrol)} + IVA</span> all’iscrizione<br><span>${eur(c.monthly)} + IVA</span> al mese</p>
<dl class="tsum"><div><dt>Iscrizione (IVA inclusa)</dt><dd>${eur(y.enrolGross)}</dd></div><div><dt>Rata mensile (IVA inclusa)</dt><dd>${eur(y.monthlyGross)}</dd></div>
<div><dt>Imponibile primo anno</dt><dd>${eur(y.net)}</dd></div><div><dt>IVA ${IVA}%</dt><dd>${eur(y.vat)}</dd></div><div class="tot"><dt>Totale primo anno</dt><dd>${eur(y.gross)}</dd></div></dl>
${c.id === 'over18' ? '<p class="tnote">Include un fondo cassa aggiuntivo per feste e grigliate: l’importo e le regole sono comunicati dal club.</p>' : '<p class="tnote">La richiesta è presentata da un genitore o tutore.</p>'}
<a class="tbtn" href="../contatti/?tema=tesseramento&amp;cat=${c.id}">Richiedi il tesseramento ${c.name}</a></article>`;
  }).join('\n');
  const rows = BENEFITS.map(([n, c]) => `<tr><th scope="row">${n}</th><td>${eur(c)}</td></tr>`).join('');
  const rows2 = INCLUDED.map(([n, v]) => `<tr><th scope="row">${n}</th><td>${v}</td></tr>`).join('');
  const faq = FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n');
  const ld = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
    { '@type': 'ListItem', position: 2, name: 'Tesseramento', item: BASE + 'tesseramento/' }] };
  const desc = 'Nuovi tesseramenti Trepuzzi Rugby Salento XV: pacchetto completo per under 18 e over 18 con kit, Treputium Pass, formazione, palestra e trasferte inclusi.';
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tesseramento 2026-27 | Trepuzzi Rugby</title><meta name="description" content="${desc}"><meta property="og:title" content="Tesseramento · Trepuzzi Rugby"><meta property="og:description" content="${desc}"><meta property="og:url" content="${BASE}tesseramento/"><meta property="og:image" content="${BASE}assets/og-default.jpg"><meta property="og:locale" content="it_IT"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${BASE}tesseramento/"><link rel="stylesheet" href="../v2.css"><link rel="stylesheet" href="../accessibility.css"><link rel="stylesheet" href="../assets/legal.css"><link rel="stylesheet" href="../assets/tesseramento.css"><link rel="icon" type="image/png" href="../assets/favicon.png"><link rel="apple-touch-icon" href="../assets/apple-touch-icon.png"><link rel="manifest" href="../site.webmanifest"><meta name="theme-color" content="#101c30"><script type="application/ld+json">${JSON.stringify(crumbs)}</script><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><a class="skip-link" href="#main">Salta al contenuto</a><header><nav aria-label="Principale"><a href="../"><img width="42" height="57" src="../assets/stemma.png" alt="Trepuzzi Rugby"></a><a href="../">Home</a><a href="../squadre/">Squadre</a><a href="../eventi/">Eventi</a><a href="../shop/">Fan Shop</a><a href="../contatti/">Contatti</a></nav></header><main id="main" tabindex="-1"><h1>Tesseramento: costruisci il tuo futuro</h1>
<p class="tlead">Unisciti al Salento XV Trepuzzi Rugby. Un unico pacchetto con attrezzatura, formazione, preparazione atletica e trasferte, con una quota di iscrizione e una rata mensile semplici da capire.</p>
<div class="tgrid">${cards}</div>
<section aria-labelledby="pk"><h2 id="pk">Cosa include il pacchetto</h2><p>Il pacchetto è lo stesso per entrambe le categorie. Importi in euro, valore stimato dal club.</p>
<table class="ttable"><caption class="sr">Benefici inclusi e relativo valore</caption><thead><tr><th scope="col">Beneficio</th><th scope="col">Valore</th></tr></thead><tbody>${rows}${rows2}</tbody><tfoot><tr><th scope="row">Subtotale (imponibile)</th><td>${eur(pv.net)}</td></tr><tr><th scope="row">IVA (${IVA}%)</th><td>${eur(pv.vat)}</td></tr><tr class="tot"><th scope="row">Totale valore (IVA inclusa)</th><td>${eur(pv.gross)}</td></tr></tfoot></table></section>
<section aria-labelledby="co"><h2 id="co">Come si fa</h2><ol class="tsteps"><li><strong>Richiedi</strong> il tesseramento dal modulo: scegli la categoria e lascia i tuoi recapiti.</li><li><strong>Conferma</strong>: il club ti risponde con disponibilità, documenti e modalità di pagamento.</li><li><strong>Inizia</strong>: versi l’iscrizione, ritiri il kit e parte la rata mensile.</li></ol></section>
<section aria-labelledby="fq"><h2 id="fq">Domande frequenti</h2>${faq}</section>
<p class="tfine">Importi con IVA al ${IVA}%. Il piano mensile si rinnova automaticamente fino a disdetta (<a href="../termini/">Termini e condizioni</a>). I dati inviati sono trattati secondo l’<a href="../privacy/">informativa privacy</a>. I soci con tesseramento attivo accedono gratuitamente ad Academy e giochi dall’<a href="../area-riservata/">area riservata</a>.</p></main><footer>Salento XV Trepuzzi Rugby ASD<nav class="legal" aria-label="Informazioni legali e contatti"><a href="../contatti/">Contatti</a><a href="../privacy/">Privacy</a><a href="../termini/">Termini e condizioni</a><a href="../press/">Press kit</a><a href="../mappa-del-sito/">Mappa del sito</a><a href="../privacy/#cookie" data-cookie-prefs>Preferenze cookie</a></nav></footer><script src="../assets/breadcrumbs.js" defer></script><script src="../assets/consent.js" defer></script><script src="../assets/analytics.js" defer></script></body></html>
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync('tesseramento', { recursive: true });
  writeFileSync('tesseramento/index.html', render());
  console.log('tesseramento/index.html generato');
}
