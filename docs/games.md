# Giochi Treputium: catalogo e differenze

Tre famiglie, da non confondere.

| | **Giochi completi** (servizio online) | **Modalità Arcade** | **Rugby Academy** |
|---|---|---|---|
| Dove | `fantasy/`, `fantasy/turbo.html` | `arcade/turbo/`, `arcade/fantasy/` | `academy/`, `area-riservata/academy/` |
| Server | Sì (`backend/server.mjs`) | **No**, tutto nel browser | Pubblica: no. Con account: sì |
| Account | Sì, ogni dato è legato all'utente | No | Opzionale (soci) |
| Avversari | Altri utenti, leghe, tornei | CPU e sfide asincrone via link | — |
| Dati | Postgres (+ SQLite per Turbo) | `localStorage` del browser | `localStorage`; soci: tabella `academy_progress` |
| Stato oggi | **Codice completo e provato su Postgres locale; non ancora in linea** (serve dominio e hosting, vedi `game-server.md`) | **In linea** | **In linea** |

Regole comuni a tutti: **nessuna scommessa, nessun premio in denaro, crediti solo virtuali.** Le valutazioni riservate dello staff restano separate dai punti di gioco; nessun ranking pubblico di minori (`gamification-architecture.md`).

## Fantasy Rugby (completo)

Gioco a leghe con mercato, draft, formazioni e punteggi ufficiali. Moduli (SQL in `backend/fantasy_*.sql`, logica in `backend/*.mjs`, `engine/*.mjs`, interfaccia in `fantasy/`):

- **Leghe e inviti**: creazione, iscrizione, inviti con transazione atomica (`fantasy_league_*`, `fantasy_invites*`).
- **Mercato**: acquisto con prezzo confermato dal client e verificato dal server (`fantasy_market*`, `fantasy_purchase_price_fence`, `docs/fantasy-purchase-price-fence.md`, `docs/fantasy-market-snapshot.md`).
- **Formazioni**: XV con panchina e capitano, scadenza imposta dal server (`fantasy_lineups`, `fantasy_lineup_atomic`, `docs/fantasy-lineup-builder.md`).
- **Draft**: configurazione, turni, scadenza automatica con worker (`fantasy_draft*`, `backend/fantasy-draft-*.mjs`).
- **Sfide dirette (H2H) e coppe a eliminazione** (`fantasy_h2h*`, `fantasy_knockout`, `fantasy/knockout-ui.mjs`).
- **Tornei** e classifiche per giornata (`fantasy_tournaments`, `fantasy_round_ranking`, `fantasy_tournament_ranking`).
- **Carte live** consumate in modo atomico (`fantasy_card_*`, `fantasy_live_cards`).
- **Punteggi**: versione di punteggio immutabile, inserimento statistiche approvate, pubblicazione, ricalcolo idempotente delle correzioni (`fantasy_scoring*`, `fantasy_score_*`, `engine/fantasy-scoring.mjs`).
- **Match center live** (`docs/fantasy-live-match-center.md`), **comandi idempotenti** e quote (`fantasy_request_idempotency`, `fantasy_command_quotas`), **orologio autorevole** del server (`fantasy_authoritative_clock`).
- **Social e notifiche**: profili, follow, blocchi, preferenze (`fantasy_social`, `platform_notifications*`).

Persistenza: ogni dato è in Postgres, associato all'`user_id` della sessione.

## Turbo Rugby (completo)

Gioco di carte e strategia con partite autoritative sul server (`turbo/`, specifiche nei test `turbo/*.test.mjs`):

- **Mazzo e carte**: rarità (comune → leggendaria), catalogo versionato, pescate periodiche (`deck`, `catalog`, `hand`).
- **Rosa e formazione**: XV con posizioni valide, panchina e capitano (`positions`, `lineup`).
- **Aste** con budget e tempo limite (`domain`, `tournament`).
- **Azioni di gioco**: attacco, difesa, effetti e azioni speciali con orologio del server (`tactical`, `strategy`, `effects`, `due`).
- **Matchmaking**: coda pubblica e sfide programmate legate al calendario ufficiale; ammissione e quota gratuita mensile per account (`matchmaking-queue`, `public-matchmaking`, `scheduled-match`, `backend/treputium-turbo-*.mjs`).
- **Valutazioni, storico, previsioni, sinergie** (`rating`, `history`, `forecast`, `synergy`), **ricompense** a scrigni (`rewards`), **replay** deterministico (`journal`, `replay`, `snapshot`).
- **Persistenza**: partite e sessioni in **SQLite** (`node:sqlite`) su volume persistente (`TURBO_DATABASE`); l'ammissione degli utenti è in Postgres (`treputium_turbo_admission.sql`).
- Avvio: dentro `backend/server.mjs` con `TURBO_ENABLED=on`, oppure standalone `TURBO_DATABASE=/data/turbo.db node turbo/server.mjs` (solo loopback, dietro un gateway).

Accesso: **10 partite gratuite al mese** per tutti dal lancio delle sfide online; tesserati, dirigenti e collaboratori giocano senza limiti (`backend/tesserati.sql`). I piani Treputium (Pass) restano disattivati finché non li attivi dall'admin.

## Modalità Arcade

Versioni **semplificate** per giocare subito. Non usano account né server e non alimentano classifiche o leghe.

- **Turbo Arcade** (`arcade/turbo/`, motore `arcade/turbo-engine.js`): duello a carte contro la CPU, 18 turni; tattiche d'attacco (Pick & Go, Ampiezza, Calcio tattico) contro difese (Muro, Pressione, Copertura); 2 boost; 3 difficoltà, con la CPU che impara dalle tue scelte. Record in `localStorage` (`trepuzzi.turbo.v1`). Le decisioni in `trepuzzi.turbo.match.v1` permettono di riprendere la stessa mano dopo una ricarica.
- **Fantasy Arcade** (`arcade/fantasy/`, motore `arcade/fantasy-engine.js`): rosa da 15 con 200 crediti virtuali, capitano, stagione di 10 giornate contro 5 squadre CPU, 2 trasferimenti per giornata, storico giornate, medie/totali stagionali e MVP. **50 giocatori fittizi**. Stato in `localStorage` (`trepuzzi.fantasy.v1`).
- **Match Center & Simulatore Tornei** (`arcade/live/`, motore `arcade/matches-catalog.js`): simulazione deterministica di 80 minuti (cronaca live, statistiche, storico locale `trepuzzi.sim.history.v1`) per **Serie B Girone 6** (club e risultati registrati da `fixtures-2026-27.json`), **Serie A Elite**, **Sei Nazioni** e **tornei internazionali**. Lancio diretto di qualsiasi sfida in Turbo Arcade.
- Test dei motori con `node --test arcade/*.test.mjs` e dei percorsi nel browser con `npm run test:games`.

### Sfide tra amici

In Turbo scegli **Sfida un amico** dopo il fischio finale. Il link contiene il valore iniziale del generatore, la difficoltà e le 18 mosse. Il browser ricalcola il risultato e propone la stessa situazione iniziale. Si confrontano gli scarti di punteggio.

In Fantasy apri **Sfida un amico** nella stagione. Il link fissa la formazione di quel momento e il capitano. Chi lo riceve gioca contro il XV ospite nelle giornate 1 e 6 e contro altre quattro squadre controllate dal computer.

Il link non include nomi di squadra, account o dati personali. Le scelte di gioco sono leggibili e modificabili nel frammento URL. La sfida è amichevole, senza premi o classifiche ufficiali. Ogni gioco conserva soltanto l’ultima sfida della scheda in `sessionStorage`, separata dalla partita personale. Chiudi la scheda per terminare la sessione.

Su GitHub Pages i vecchi indirizzi di Fantasy, Turbo e dell’account rimandano rispettivamente ai due giochi Arcade e alla scelta dei giochi. Se il server inserisce la configurazione `fantasy-api`, i client con account mantengono il proprio flusso.

## Rugby Academy

Quiz e formazione sul regolamento (`docs/gamification-architecture.md`, `fantasy/server/README.md`).
- **Pubblica** (`academy/`): 500 quesiti, 9 lezioni, 15 scenari, sfida del giorno, sopravvivenza, contro il tempo. Dati generati da `scripts/build-academy-data.mjs`. Progressi nel browser.
- **Soci** (`area-riservata/academy/`): accesso con email dell'elenco tesserati/dirigenti/collaboratori, progressi sul tuo account (`backend/tesserati.sql`, `docs/tesserati.md`).
- **Valutazione registrata** (punteggi calcolati dal server, catalogo separato) è un candidato non attivo: flag `ACADEMY_ENABLED`/`ACADEMY_ACCOUNT_ENABLED`, con i gate descritti in `fantasy/server/README.md`.
