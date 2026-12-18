# SEO, SERP e SEM: stato e prossimi passi

Aggiornato al 18/12/2026. Sito: https://lucadeg.github.io/Trepuzzi-rugby/

## Già fatto nel sito
- `title`, `description`, canonical, Open Graph su tutte le pagine pubbliche; immagine social predefinita 1200×630 (`assets/og-default.jpg`) dove manca una specifica.
- Dati strutturati JSON-LD: `SportsOrganization` e `WebSite` + `SearchAction` (home, la ricerca accetta `?q=`), `Article` (notizie), `BreadcrumbList` (tutte le sotto-pagine), `WebApplication` (Academy).
- `sitemap.xml` con `lastmod` da git e `blog/feed.xml` (RSS), rigenerabili con `node scripts/build-seo-files.mjs`. Le pagine `noindex` (newsletter disiscrizione, area riservata, admin) sono escluse.
- Favicon, apple-touch-icon, `site.webmanifest`, `theme-color`, pagina `404.html`.
- Accessibilità: axe senza violazioni su 60+ pagine a 1366 e 390 px; immagini con dimensioni e `lazy`.
- Footer legale comune (Contatti, Privacy, Termini, Press kit, Preferenze cookie).

## Limite importante: dominio
Il sito è un *project site* GitHub Pages (`/Trepuzzi-rugby/`). Per questo:
- `robots.txt` viene letto dai motori solo alla radice del dominio (`lucadeg.github.io/robots.txt`), quindi quello del progetto non ha effetto. Le aree riservate sono protette da `noindex` nelle pagine.
- Il dominio `github.io` è condiviso: autorevolezza e brand search ne risentono. **Il passo SEO con il maggior impatto è un dominio proprio** (es. `trepuzzirugby.it`) collegato a GitHub Pages (Impostazioni → Pages → Custom domain), poi aggiornare canonical/sitemap (`BASE` negli script) e fare il redirect 301 dal vecchio indirizzo.

## Da fare a cura del club (richiedono i suoi account)
1. **Google Search Console**: aggiungere la proprietà (prefisso URL o dominio), verificare, inviare `sitemap.xml`. Controllare «Copertura» e «Esperienza pagina» dopo 1–2 settimane.
2. **Google Business Profile**: scheda della società (campo, orari allenamenti, link al sito con `?utm_source=google&utm_medium=organic&utm_campaign=gbp`). Importante per le ricerche locali («rugby Trepuzzi», «rugby Lecce»).
3. **Analytics**: il sito ha statistiche proprie, senza cookie di profilazione, visibili in admin. Se si aggiunge GA4, caricarlo solo dopo il consenso (la banner cookie lo prevede) e aggiornare la privacy policy.
4. **Foto**: sostituire le 10 foto della home (384–697 px) con originali ≥1600 px; è il principale difetto visivo e di performance rimasto.
5. **Backlink e citazioni**: federazione (FIR), comitato regionale, comune, sponsor, siti dei club avversari e pagine social con link al sito.

## SEM (Google Ads, Meta Ads): impostazione consigliata
Non avviare campagne finché il checkout non è attivo e testato (`docs/payments-setup.md`) e i Termini non sono rivisti.

| Obiettivo | Pagina di atterraggio | Parole chiave di partenza (corrispondenza frase/esatta) |
|---|---|---|
| Iscrizioni e minirugby | `/contatti/` (o pagina dedicata) | «rugby bambini Trepuzzi», «scuola rugby Lecce», «minirugby Salento» |
| Fan shop e pre-ordini 2027-28 | `/shop/` | «maglia rugby personalizzata», «merchandising Trepuzzi Rugby» |
| Formazione regolamento | `/academy/` | «quiz regolamento rugby», «regole del rugby per principianti» |
| Eventi e partite | `/eventi/` | «partite rugby Serie B Puglia», «calendario Salento XV» |

Convenzione UTM: `utm_source` (google, meta, newsletter, instagram), `utm_medium` (cpc, social, email, organic), `utm_campaign` (es. `preordini-2027`, `iscrizioni-2027`), `utm_content` per la variante. Escludere termini come «gratis», «scommesse», «fantasy soldi veri».

## Google Merchant Center: non ancora
Il catalogo dello shop è «concept»: prezzi indicativi e modelli ancora da approvare (vedi `shop/catalog.mjs`). Un feed prodotti con articoli non ancora producibili violerebbe le policy Merchant. Generare il feed solo quando i prodotti reali, i prezzi finali, le spese di spedizione e il diritto di recesso (vedi `docs/condizioni-vendita-bozza.md`) sono definiti.
