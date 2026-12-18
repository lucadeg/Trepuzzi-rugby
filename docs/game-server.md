# Servizio di gioco Treputium: server, database, deploy

Aggiornato al 18/12/2026. Descrive il servizio **completo** (Fantasy Rugby, Turbo Rugby, Academy con account): quello con account, server e salvataggio dati per ogni utente. Le modalità [Arcade](games.md#modalità-arcade) del sito statico sono un'altra cosa e non lo usano.

## Architettura

```
Browser ──HTTPS──► Caddy (stessa origine del sito)
                    ├─ /api/fantasy/*, /fantasy/*, /area-riservata/academy/*, /healthz ─► servizio Node (backend/server.mjs)
                    └─ tutto il resto ─► sito statico (build di scripts/build-pages.mjs)

servizio Node ──► Postgres/Supabase  (fantasy.*, platform.*, treputium.*, public.sport_*)
              └─► SQLite su volume   (partite Turbo, turbo/store.mjs)
Supabase Auth  ◄── verifica del token di accesso al login (solo email confermate)
```

- **Identità**: l'utente accede con Supabase Auth; il browser invia il token a `POST /api/fantasy/auth/login`, il server lo verifica presso Supabase (`/auth/v1/user`) e apre una **sessione propria**: cookie `__Host-fantasy` (HttpOnly, Secure, SameSite=Strict) + cookie CSRF. Le sessioni stanno nella tabella `fantasy.sessions`, quindi **sopravvivono ai riavvii**.
- **Persistenza per account**: ogni scrittura passa da funzioni SQL transazionali (`fantasy.*`) che usano l'`user_id` della sessione, mai quello inviato dal client. Rose, leghe, draft, formazioni, mercato, punteggi, notifiche, progressi Academy e ammissioni Turbo sono legati all'account.
- **Privilegi minimi**: tre pool, ognuno con il proprio ruolo Postgres (`SET ROLE`): `fantasy_api` (richieste utente), `fantasy_draft_worker` (scadenza dei draft), `service_role` (manutenzione quote e lettura del calendario partite).
- **Processi interni**: scheduler dei draft scaduti (ogni secondo), manutenzione delle quote comandi (ogni ora), worker di Turbo (scadenze e pescate).
- **Sicurezza di base** (già nel codice): controllo dell'origine e di `Sec-Fetch-Site`, CSRF, rate limit per utente (`fantasy.rate_windows`), limite di tentativi di login per IP, intestazioni di sicurezza e CSP, idempotenza dei comandi, blocco della distribuzione statica dei cataloghi riservati.

## File

| File | Ruolo |
|---|---|
| `backend/server.mjs` | Punto di avvio: configurazione da variabili d'ambiente, pool a ruoli separati, `/healthz`, scheduler. |
| `backend/fantasy-app.mjs` | Assembla API, sessioni, Academy, ponte Turbo (libreria). |
| `backend/migrate.mjs` + `backend/migrations.json` | Applica gli SQL in ordine verificato, una volta sola ciascuno (tabella `public.game_migrations`). |
| `backend/*.sql` | Schema: `fantasy_*`, `platform_*`, `treputium_*`, `academy_core`, `gamification_core`. |
| `turbo/*` | Motore e servizio di Turbo (partite, mazzi, aste, matchmaking, tornei, replay). |
| `Dockerfile`, `deploy/` | Immagine, Docker Compose, Caddyfile, `.env.example`. |

## Variabili d'ambiente

| Variabile | Obbligatoria | Note |
|---|---|---|
| `PUBLIC_ORIGIN` | sì | Origine pubblica, es. `https://gioca.esempio.it` (https, senza slash finale). |
| `DATABASE_URL` | sì | Utente di login con privilegi minimi (vedi sotto). |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | sì | Per verificare i token di accesso. La chiave pubblicabile è pubblica per natura. |
| `SESSION_SECRET` | sì | ≥ 32 byte in base64: `openssl rand -base64 48`. Solo come segreto dell'hosting. |
| `PORT`, `HOST` | no | Default `8080`, `127.0.0.1` (nel container `0.0.0.0`). |
| `TRUST_PROXY` | no | `on` dietro Caddy, per leggere l'IP reale nel limite di login. |
| `LOGIN_PER_MINUTE`, `SESSION_TTL_SECONDS` | no | Default 10 e 3600. |
| `ACADEMY_ENABLED`, `ACADEMY_ACCOUNT_ENABLED` | no | Default spenti: vedi gate di accettazione. |
| `TURBO_ENABLED`, `TURBO_DATABASE` | no | Turbo richiede un file SQLite persistente (es. `/data/turbo.db`). |
| `DRAFT_WORKER` | no | Default acceso. |

## Messa in linea, passo per passo

1. **Dominio unico.** Sito e API devono stare sulla stessa origine (cookie `__Host-` e CSRF). GitHub Pages non può fare da proxy: serve un dominio (es. `www.trepuzzirugby.it`) che punti al server che esegue Caddy. Il sito statico viene servito da Caddy e non più da GitHub Pages.
2. **Database.** Consigliato il Postgres del progetto Supabase già in uso (esistono `auth.users`, i ruoli `anon`/`authenticated`/`service_role` e le tabelle del sito richieste da `community_memberships.sql` e `treputium_access.sql`). In alternativa un Postgres 15+ proprio, con `node backend/migrate.mjs --bootstrap` che crea ruoli e schema `auth` minimo; in quel caso l'identità resta comunque quella di Supabase Auth, quindi serve replicare gli utenti in `auth.users`.
3. **Prerequisiti del sito.** Prima delle migrazioni del gioco devono esistere le tabelle del sito (`club_core_rls.sql` ecc., vedi `docs/backend-setup.md`).
4. **Utente di login a privilegi minimi** (una volta, come amministratore):
   ```sql
   create role fantasy_app login password '…password lunga…';
   grant fantasy_api, fantasy_draft_worker, service_role to fantasy_app with inherit false, set true;
   ```
   Il ruolo esiste dopo il passo 5: eseguire questo blocco **dopo** le migrazioni. Su Supabase, se il `GRANT service_role` è rifiutato, concederlo dal ruolo `postgres` o dal supporto.
5. **Migrazioni** (con un utente amministratore): `DATABASE_URL=… node backend/migrate.mjs --dry-run`, poi senza `--dry-run`. È sicuro rilanciarlo: salta i file già applicati e avvisa se un file è cambiato.
6. **Sito e servizio.** `node scripts/build-pages.mjs deploy/site-dist`, `cp deploy/.env.example deploy/.env` (compilare), poi `docker compose -f deploy/docker-compose.yml up -d --build`.
7. **Controlli.** `https://DOMINIO/healthz` risponde `{"ok":true}`; un utente di prova fa login da `/fantasy/account.html`.
8. **Attivazione graduale** dei flag (`ACADEMY_*`, `TURBO_ENABLED`) solo dopo i gate di accettazione.

## Cosa è stato provato

`backend/server.integration.test.mjs` (con `TEST_DATABASE_ADMIN_URL=postgres://…`) crea un database vuoto e verifica con **Postgres 16 reale**:
- le 73 migrazioni si applicano in ordine, e la seconda esecuzione non cambia nulla;
- il servizio parte con i tre ruoli a privilegi minimi;
- login con un finto Supabase Auth: token errato → 401, token valido → cookie di sessione; richieste senza sessione → 401;
- la sessione è salvata in `fantasy.sessions` e **resta valida dopo il riavvio** del servizio;
- logout: la sessione viene revocata;
- scheduler dei draft e manutenzione partono; Turbo attivo risponde con le opzioni delle partite programmate.

`backend/server.test.mjs` (senza database) copre configurazione, verifica identità, limite di login e coerenza di `migrations.json`.
Resta in vigore l'intera suite storica: `node --test` sui `*.test.mjs` e i controlli SQL in `tests/`.

Durante la messa in prova sono stati corretti due difetti reali: `fantasy_api_role.sql` e `fantasy_draft_worker.sql` non erano rieseguibili (ruolo già esistente) e mancava il permesso di lettura su `sport_seasons`, `sport_competitions`, `sport_clubs` (`treputium_registry_reads.sql`).

## Cosa NON è ancora verificato o pronto

- **Nessuna prova su Supabase reale né sul dominio finale**: i test usano un Postgres locale e un finto Auth. Va fatta una prova di accettazione sull'ambiente vero.
- **Client web e flusso di login**: le pagine `fantasy/` e `fantasy/account.html` si aspettano la meta `fantasy-api` iniettata dal server sulla stessa origine; vanno provate end to end con un account reale (E2E Playwright in `tests/*.spec.cjs`, da eseguire contro lo stack distribuito).
- **Gate di rilascio** (`docs/game-service-status.md`, `backend/FANTASY_*_QA.md`): test di concorrenza e lock-order, revisione editoriale delle domande, privacy, età minima. Nessun XP o premio server-side prima dell'accettazione.
- **Dati di gioco**: giocatori, calendario (`public.sport_*`) e punteggi ufficiali vanno caricati da fonti verificate; il repository non contiene rose reali.
- **Backup**: Postgres (backup gestiti da Supabase o dump) **e** il volume `/data` con `turbo.db`.
- **Account minorenni**: serve una decisione del club (consenso dei genitori, visibilità, classifiche); il tesseramento under 18 della pagina `/tesseramento/` richiede la stessa cura.
