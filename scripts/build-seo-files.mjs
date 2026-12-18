// Rigenera sitemap.xml (con lastmod da git) e blog/feed.xml (RSS) dalle pagine tracciate.
// Uso: node scripts/build-seo-files.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const BASE = 'https://lucadeg.github.io/Trepuzzi-rugby/';
const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).trim().split('\n');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lastmod = f => {
  try { const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', f], { encoding: 'utf8' }).trim(); return d || new Date().toISOString().slice(0, 10); }
  catch { return new Date().toISOString().slice(0, 10); }
};
const SKIP = /^(admin|fantasy|backend|docs|tests|engine|turbo|area-riservata|supabase|scripts)\//;
const pages = files.filter(f => f.endsWith('.html') && (f === 'index.html' || (/^[a-z-]+\/(.+\/)?index\.html$/.test(f) && !SKIP.test(f))));
const urls = [];
for (const f of pages) {
  const h = readFileSync(f, 'utf8');
  if (/noindex/i.test(h)) continue;
  const c = h.match(/<link rel="canonical" href="([^"]+)"/);
  if (!c) continue;
  urls.push({ loc: c[1], lm: lastmod(f), pri: f === 'index.html' ? '1.0' : f.split('/').length === 2 ? '0.8' : '0.6' });
}
urls.sort((a, b) => a.loc.localeCompare(b.loc));
writeFileSync('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => `<url><loc>${esc(u.loc)}</loc><lastmod>${u.lm}</lastmod><priority>${u.pri}</priority></url>`).join('\n') + '\n</urlset>\n');
// RSS del blog
const items = [];
for (const f of files.filter(x => /^blog\/articolo-\d+\/index\.html$/.test(x))) {
  const h = readFileSync(f, 'utf8');
  const m = h.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"Article".*?\})<\/script>/);
  if (!m) continue;
  const a = JSON.parse(m[1]);
  items.push({ t: a.headline, d: a.description, date: a.datePublished, url: a.mainEntityOfPage });
}
items.sort((a, b) => b.date.localeCompare(a.date));
const rfc = d => new Date(d + 'T12:00:00Z').toUTCString();
writeFileSync('blog/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Trepuzzi Rugby · Notizie</title><link>${BASE}blog/</link><description>Le notizie del Trepuzzi Rugby / Salento XV.</description><language>it</language>\n` +
  items.map(i => `<item><title>${esc(i.t)}</title><link>${esc(i.url)}</link><guid>${esc(i.url)}</guid><pubDate>${rfc(i.date)}</pubDate><description>${esc(i.d)}</description></item>`).join('\n') + '\n</channel></rss>\n');
console.log('sitemap', urls.length, 'url; feed', items.length, 'articoli');
