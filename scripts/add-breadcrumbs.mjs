// Aggiunge (in modo idempotente) a ogni pagina interna:
//  - il JSON-LD BreadcrumbList, se manca (percorsi dichiarati qui sotto);
//  - lo script assets/breadcrumbs.js che mostra i breadcrumb visibili.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://lucadeg.github.io/Trepuzzi-rugby/';
const SKIP = new Set(['index.html', '404.html', 'template.html', 'admin/index.html']);
const MISSING = {
  'arcade/turbo/index.html': [['Treputium', 'treputium/'], ['Turbo Arcade', 'arcade/turbo/']],
  'arcade/fantasy/index.html': [['Treputium', 'treputium/'], ['Fantasy Arcade', 'arcade/fantasy/']],
  'fantasy/index.html': [['Treputium', 'treputium/'], ['Fantasy Rugby online', 'fantasy/']],
  'fantasy/turbo.html': [['Treputium', 'treputium/'], ['Turbo Rugby online', 'fantasy/turbo.html']],
  'fantasy/account.html': [['Treputium', 'treputium/'], ['Account Fantasy', 'fantasy/account.html']],
  'live/index.html': [['Archivio dinamico', 'live/']],
  'area-riservata/academy/index.html': [['Area riservata', 'area-riservata/'], ['Academy soci', 'area-riservata/academy/']],
  'area-riservata/performance/index.html': [['Area riservata', 'area-riservata/'], ['Performance', 'area-riservata/performance/']],
};

export function ldFor(trail) {
  const items = [['Home', '']].concat(trail).map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + path }));
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items })}</script>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.html'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  let changed = 0;
  for (const f of files) {
    if (SKIP.has(f) || f.startsWith('docs/') || f.startsWith('tests/')) continue;
    let s = readFileSync(f, 'utf8');
    const orig = s;
    if (!s.includes('"BreadcrumbList"') && MISSING[f]) s = s.includes('</head>') ? s.replace('</head>', ldFor(MISSING[f]) + '</head>') : s.replace('<body', ldFor(MISSING[f]) + '<body');
    if (!s.includes('"BreadcrumbList"')) continue;
    if (!s.includes('breadcrumbs.js')) {
      const up = '../'.repeat(f.split('/').length - 1);
      s = s.replace('</body>', `<script src="${up}assets/breadcrumbs.js" defer></script></body>`);
    }
    if (s !== orig) { writeFileSync(f, s); changed++; }
  }
  console.log('pagine aggiornate:', changed);
}
