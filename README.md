# Trepuzzi Rugby · Salento XV

Sito ufficiale del **Salento XV Trepuzzi Rugby ASD** (Trepuzzi, Lecce): notizie, risultati, squadre, shop, tesseramento, area riservata per i soci, Rugby Academy e i giochi Treputium.

- **Sito online (GitHub Pages): https://lucadeg.github.io/Trepuzzi-rugby/**
- Repository: https://github.com/lucadeg/Trepuzzi-rugby
- Ultimo aggiornamento di questo documento: 18/12/2026

## Indice
1. [Cosa c'è nel sito](#cosa-cè-nel-sito)
2. [Stato: cosa è online e cosa no](#stato-cosa-è-online-e-cosa-no)
3. [Architettura](#architettura)
4. [Struttura del repository](#struttura-del-repository)
5. [Sviluppo in locale](#sviluppo-in-locale)
6. [Test](#test)
7. [Pubblicazione su GitHub Pages](#pubblicazione-su-github-pages)
8. [Database e servizi esterni](#database-e-servizi-esterni)
9. [I giochi](#i-giochi)
10. [Documentazione](#documentazione)
11. [Regole e sicurezza](#regole-e-sicurezza)
12. [Dati, fonti e migrazione da WordPress](#dati-fonti-e-migrazione-da-wordpress)

## Cosa c'è nel sito

| Area | Pagina | Note |
|---|---|---|
| Home | `/` | Slideshow foto, banner Treputium, risultati, notizie, rosa Senior XV a carosello, social. |
| Squadre | `/squadre/`, `/squadre/senior/` | Indice, rosa e schede giocatore (soprannomi gestiti dall'admin). |
| **Tesseramento** | `/tesseramento/` | Offerta per **Under 18** e **Over 18**: pacchetto completo (kit, Treputium Pass, formazione, palestra e staff, trasferte, maglia personalizzata), iscrizione + rata mensile, IVA al 22%, FAQ. Importi generati da `scripts/build-tesseramento.mjs` e coperti da test. |
| Magazine | `/blog/`, `/argomenti/`, `/cerca/` | Articoli, argomenti, ricerca interna, feed RSS (`blog/feed.xml`). |
| Eventi | `/eventi/` | Calendario con download `.ics`. |
| Shop | `/shop/` | Fan shop, configuratore maglia (nome, numero, scritte), pre-ordine kit 2027-28. Pagamento con Stripe (vedi sotto). |
| Servizi | `/servizi/`, `/referral/` | Piani e abbonamenti soci, inviti personali. |
| Area riservata | `/area-riservata/` | Accesso soci, badge, notifiche, Academy per tesserati, dirigenti e collaboratori. |
| Treputium | `/treputium/` | Hub del gioco del rugby: giochi completi, modalità Arcade, Academy, piani. |
| Rugby Academy | `/academy/` | 500 quiz sul regolamento, 9 lezioni, 15 scenari da arbitro. |
| **Arcade** | `/arcade/turbo/`, `/arcade/fantasy/` | Partite contro il computer e sfide asincrone via link, senza account. |
| Informazioni | `/contatti/`, `/privacy/`, `/termini/`, `/press/`, `/newsletter/`, `/mappa-del-sito/` | Modulo contatti, privacy e cookie, termini di vendita, press kit, newsletter, mappa del sito. |
| Admin | `/admin/` | Slideshow Senior, testi del sito, shop e prezzi, tesserati, vendite e IVA, statistiche, messaggi, ruoli, richieste privacy. |

Funzioni trasversali: breadcrumb visibili e dichiarati (JSON-LD), sitemap XML e HTML, dati strutturati (WebSite, SportsOrganization, BreadcrumbList, FAQPage, WebApplication), pagina 404, manifest, gestione cookie con consenso, accessibilità (WCAG 2.x AA verificata con axe), layout responsive.

## Stato: cosa è online e cosa no

| Componente | Stato |
|---|---|
| Sito statico (tutte le pagine sopra) | **Online** su GitHub Pages. |
| Contenuti dinamici, admin, contatti, newsletter, tesserati | **Richiedono Supabase** con gli SQL applicati (`docs/backend-setup.md`). |
| Pagamenti shop e abbonamenti | Codice pronto (Stripe via funzioni Supabase): da configurare (`docs/payments-setup.md`). Mai provato con Stripe reale. |
| Modalità Arcade, Rugby Academy | **Online**, senza server. |
| **Giochi completi Fantasy e Turbo** (account, leghe, salvataggio sul server) | **Codice completo e provato su Postgres locale; non in linea.** Servono dominio unico e hosting: `docs/game-server.md`. |
| Tesseramento: pagamento online | Non collegato: la richiesta passa dal modulo contatti e il club conferma modalità di pagamento. |
| Foto della home | Le immagini disponibili sono piccole (384–697 px): sostituirle con gli originali dall'admin. |

Nota: i test automatici usano un Postgres locale e un finto Supabase/Stripe. Nulla è stato verificato contro i servizi reali.

## Architettura

```
GitHub Pages (sito statico)  ─────────────►  Supabase (Postgres + Auth + funzioni)
  HTML/CSS/JS, nessun framework                contenuti, tesserati, ordini, newsletter, contatti
        │                                      Stripe (pagamenti) via funzioni edge
        │
        └── (da attivare) dominio unico ► Caddy ► servizio di gioco Node (backend/server.mjs)
                                                    ├─ Postgres: fantasy.*, platform.*, treputium.*
                                                    └─ SQLite: partite Turbo
```

- **Sito**: pagine HTML statiche, JavaScript senza dipendenze, chiave Supabase *pubblicabile* (pubblica per natura). Nessun segreto nel repository.
- **Supabase**: database con Row Level Security, autenticazione, funzioni `checkout` e `stripe-webhook` (cartella `supabase/`).
- **Servizio di gioco**: processo Node separato (vedi `docs/game-server.md`).

## Struttura del repository

```
index.html, v2.css, accessibility.css   Home e stili comuni
404.html, site.webmanifest, robots.txt, sitemap.xml   (sitemap generata)
assets/        script comuni (consenso, analytics, form), stemma, icone, foto hero, immagini shop
admin/         pannello di amministrazione (moduli JS per sezione)
area-riservata/ accesso soci, Academy soci, badge, notifiche
academy/       Rugby Academy pubblica
arcade/        modalità Arcade (motori .js + test)
treputium/     hub dei giochi e dei piani
fantasy/       client dei giochi completi (Fantasy, Turbo) e Academy server-side
turbo/         motore e servizio di Turbo (Node, SQLite)
backend/       server di gioco, migrazioni, adapter e file SQL (Supabase/Postgres)
engine/        worker, scoring e infrastruttura del servizio di gioco
supabase/      funzioni edge (Stripe)
shop/, squadre/, blog/, eventi/, servizi/, referral/, contatti/, termini/, privacy/, press/, newsletter/, cerca/, argomenti/, social/, live/, tesseramento/, mappa-del-sito/
scripts/       generatori e build (vedi sotto)
deploy/, Dockerfile   messa in linea del servizio di gioco
docs/          documentazione
tests/         test E2E (Playwright) e controlli SQL
data/, data.json, *.csv   dati editoriali e quiz
```

Script principali (`scripts/`):

| Comando | Cosa fa |
|---|---|
| `node scripts/build-pages.mjs <cartella>` | Costruisce il sito pubblicabile (solo file consentiti; esclude test e moduli riservati). |
| `node scripts/build-tesseramento.mjs` | Genera `/tesseramento/` da prezzi e benefici configurati nello script. |
| `node scripts/build-sitemap-page.mjs` | Genera `/mappa-del-sito/` e l'indice `/squadre/`. |
| `node scripts/add-breadcrumbs.mjs` | Aggiunge i breadcrumb (JSON-LD + script) alle pagine interne. Idempotente. |
| `node scripts/build-seo-files.mjs` | Rigenera `sitemap.xml` (date da git) e `blog/feed.xml`. |
| `node scripts/build-academy-data.mjs` | Rigenera `data/academy.json` (500 quesiti, lezioni, scenari). |
| `node backend/migrate.mjs` | Applica le migrazioni SQL del gioco (vedi `docs/game-server.md`). |

Ordine consigliato dopo aver cambiato prezzi o pagine: `build-tesseramento` → `build-sitemap-page` → `add-breadcrumbs` → `build-seo-files`.

## Sviluppo in locale

Il sito è statico: basta un server qualsiasi dalla radice del repository.

```
python3 -m http.server 8765        # poi apri http://127.0.0.1:8765/
npm install                        # solo per test E2E e servizio di gioco
```

Senza Supabase le sezioni dinamiche mostrano i dati locali di riserva.

## Test

```
node --test $(git ls-files -co --exclude-standard | grep -E '\.test\.mjs$' | grep -v -E 'postgres|integration')
```

Per provare i giochi pubblici, avvia il sito su `127.0.0.1:8765` ed esegui `npm run test:games` con Chromium di Playwright installato. Per collaudare un altro ambiente imposta `SITE_URL` con lo slash finale, compreso il percorso del progetto. Le prove usano contesti browser isolati. Vedi `docs/games.md`.

- Prezzi del tesseramento: `scripts/build-tesseramento.test.mjs`.
- Arcade: `node --test arcade/*.test.mjs`.
- Servizio di gioco (senza database): `node --test backend/server.test.mjs`.
- Servizio di gioco con **Postgres reale**: `TEST_DATABASE_ADMIN_URL=postgres://utente@host:5432/postgres node --test backend/server.integration.test.mjs`.
- Accessibilità e Academy E2E: `npm test`, `npm run test:academy` (Playwright, richiedono browser).
- Controlli SQL e di concorrenza: `tests/sql-*.mjs`, `tests/native-*.mjs`, e i `backend/*integration.test.mjs`.

## Pubblicazione su GitHub Pages

Il sito online è il ramo `gh-pages`; `main` contiene i sorgenti. Procedura:

```
rm -rf /tmp/pages-dist && node scripts/build-pages.mjs /tmp/pages-dist
git fetch --depth=1 origin gh-pages && git worktree add --detach /tmp/ghp FETCH_HEAD
# in /tmp/ghp: eliminare tutto tranne .git, copiare /tmp/pages-dist/., poi
git add -A && git commit -m "Publish <sha>" && git push origin HEAD:gh-pages
```

L'aggiornamento è visibile dopo circa 90 secondi. Nota: `build-pages.mjs` usa `git ls-files`, quindi i file nuovi vanno aggiunti con `git add`. GitHub può stampare «This repository moved…»: è innocuo.

Limite: su GitHub Pages il sito vive sotto `/Trepuzzi-rugby/` e non può fare da proxy per le API di gioco. Per il servizio completo serve un dominio proprio (vedi `docs/seo-sem.md`, «Limite importante: dominio»).

## Database e servizi esterni

L'ordine degli SQL del **sito** (contenuti, community, admin, pagamenti, newsletter, contatti, tesserati) è in `docs/backend-setup.md`. Dopo il database:

- **Pagamenti** (Stripe): `docs/payments-setup.md`. Le chiavi Stripe sono segreti di Supabase, mai nel repository.
- **Newsletter ed eventi**: `docs/newsletter.md`.
- **Tesserati, dirigenti, collaboratori**: `docs/tesserati.md` (accesso gratuito ad Academy e giochi dall'area riservata; elenco gestito da admin → Tesserati). Dopo l'ultimo aggiornamento va **rieseguito `backend/tesserati.sql`** (aggiunge il tipo di socio; è sicuro rilanciarlo).
- **Giochi completi**: `docs/game-server.md`.

Ruoli dell'admin: titolare, editor, finanza, analista; con registro delle attività e gestione delle richieste privacy.

## I giochi

Tre famiglie diverse, descritte in `docs/games.md`:

1. **Giochi completi** (Fantasy Rugby con leghe, mercato, draft, H2H, coppe, punteggi; Turbo Rugby con mazzi, aste, matchmaking, tornei): server, account e salvataggio dati per ogni utente. Codice completo, **non ancora in linea**.
2. **Modalità Arcade** (`/arcade/`): Turbo Arcade e Fantasy Arcade, partite contro il computer e sfide asincrone tramite link. **In linea**, senza account né server.
3. **Rugby Academy**: quiz e formazione sul regolamento; progressi su account per i soci.

Regole per tutti: nessuna scommessa, nessun premio in denaro, crediti solo virtuali, giocatori fittizi dove non ci sono dati ufficiali verificati.

## Documentazione

| Documento | Contenuto |
|---|---|
| `docs/backend-setup.md` | Ordine degli SQL del sito su Supabase. |
| `docs/payments-setup.md` | Stripe, segreti, funzioni edge, webhook, verifiche prima di incassare. |
| `docs/condizioni-vendita-bozza.md` | Bozza delle condizioni di vendita (da far rivedere a un legale). |
| `docs/tesserati.md` | Soci con accesso gratuito, tipi, sicurezza e privacy. |
| `docs/seo-sem.md` | SEO, SERP, SEM, dominio, Merchant Center. |
| `docs/marketing.md`, `docs/newsletter.md` | Marketing e newsletter. |
| `docs/games.md` | Catalogo dei giochi e differenze tra completi, Arcade e Academy. |
| `docs/game-server.md` | Server di gioco: architettura, variabili, deploy, cosa è provato. |
| `docs/game-service-status.md` | Stato e gate di rilascio del servizio di gioco. |
| `docs/gamification-architecture.md` | Principi di Fantasy e Academy (sicurezza, minori, niente premi). |
| `docs/fantasy-*.md` | Specifiche del client Fantasy (mercato, formazione, comandi, live). |
| `docs/community-commerce-roadmap.md` | Cancelli di accettazione della parte community e commercio. |
| `backend/FANTASY_*_QA.md` | Procedure di collaudo del database di gioco. |
| `fantasy/server/README.md` | Academy registrata (V2/V3) e gate di produzione. |

## Regole e sicurezza

- Nessun segreto nel repository. Chiavi Stripe e di servizio solo come segreti dell'hosting o di Supabase. La chiave Supabase *pubblicabile* è pubblica.
- Contenuti dinamici inseriti nella pagina solo come testo (`textContent`), non come HTML.
- Dati personali: informativa in `/privacy/`, consensi ai cookie, richieste privacy gestite dall'admin; minori con particolare cautela.
- Il sito non invia mai dati di carte: il pagamento avviene su Stripe.
- Le informazioni fiscali e legali (IVA sulle quote, termini di vendita, privacy) sono bozze tecniche: **vanno validate da commercialista e legale** prima dell'uso commerciale.

## Dati, fonti e migrazione da WordPress

- `data.json`, `risultati.csv`, `notizie.csv`: schede editoriali, resoconti e collegamenti all'archivio storico. Non sono l'archivio completo né una classifica live.
- Fonte primaria: https://salentoxvtrepuzzirugby.org/ (storia, contatti, notizie, risultati); i link ai social provengono da lì.
- Nessun profilo individuale inventato; per i minori nessuna importazione di dati.

Migrazione dall'export WordPress (Strumenti → Esporta → Tutti i contenuti), conservando originale e libreria media in luogo protetto:

```
python import_wordpress.py --wxr export.xml --output coda-import.json
# oppure, dagli endpoint REST pubblici:
python import_wordpress.py --site https://salentoxvtrepuzzirugby.org --output coda-import.json
```

Lo script esporta solo metadati pubblici in una coda separata, non modifica WordPress, non importa commenti, account o bozze e non sovrascrive l'output. Verificare licenze, duplicati, date e consensi prima di importare nel CMS definitivo.
