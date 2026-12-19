# Treputium: stato del servizio di gioco

Aggiornato al 19/12/2026. Dettagli tecnici: `docs/game-server.md`; catalogo e differenze: `docs/games.md`.

## Stato in sintesi
| Componente | Stato |
|---|---|
| **Modalità Arcade** (`/arcade/turbo/`, `/arcade/fantasy/`) | In linea, senza server. Partite contro la CPU e sfide tra amici via link. |
| **Rugby Academy** pubblica (`/academy/`) e per i soci | In linea. |
| **Fantasy e Turbo completi** (`fantasy/`) | Codice completo, con punto di avvio (`backend/server.mjs`), migrazioni (`backend/migrate.mjs`) e deploy (`deploy/`). **Provato su Postgres 16 locale; non in linea** (mancano dominio, hosting e database di produzione). Su GitHub Pages gli indirizzi storici aprono Arcade. Il servizio con account rimane separato. |

## Cosa resta per andare in linea
Vedi i passi in `docs/game-server.md` (dominio unico, utente di login a privilegi minimi, migrazioni, Caddy + servizio, `/healthz`). Poi:
1. Prova di accettazione su Supabase e dominio reali, con un account di prova.
2. Gate di rilascio: `backend/FANTASY_DATABASE_QA.md`, `FANTASY_CONCURRENCY_GATE.md`, `FANTASY_LOCK_ORDER_QA.md`, E2E Playwright (`tests/*.spec.cjs`), rate limit, revisione editoriale, privacy.
3. Attivare un flag alla volta (`ACADEMY_ENABLED`, `ACADEMY_ACCOUNT_ENABLED`, `TURBO_ENABLED`).
4. Aggiungere gli ingressi per le partite con account accanto agli ingressi Arcade.
Nessun XP o premio server-side prima dell'accettazione; la Academy pubblica non sostituisce la valutazione registrata (catalogo pubblico, nessuna prova anti-copia).
