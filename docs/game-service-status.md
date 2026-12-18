# Treputium: stato del servizio di gioco (Fantasy e Turbo)

Aggiornato al 18/12/2026.

## Cosa è pubblico oggi
- **Rugby Academy** (`/academy/`): completa e funzionante, 100% statica. 500 quiz, 9 lezioni illustrate, 15 scenari, sfida del giorno, sopravvivenza, contro il tempo. Progressi solo nel browser, nessun premio. Dati generati da `node scripts/build-academy-data.mjs`.
- **Fantasy Rugby** e **Turbo Rugby**: le pagine esistono ma mostrano «Connessione al servizio di gioco non configurata», perché il servizio non è distribuito. Nel hub sono indicate come «In preparazione».

## Perché Fantasy e Turbo non sono completabili solo con il sito statico
Il sito è su GitHub Pages. Fantasy e Turbo richiedono un backend con database:
- `backend/fantasy-app.mjs` esporta `createFantasyApplication(...)`, una **libreria**: nel repository non c'è un file che avvii un server HTTP (`.listen(` compare solo nei test). Serve un piccolo entrypoint che crei il pool Postgres, la verifica identità, il segreto di sessione e monti il gestore.
- Servono ~55 file SQL `backend/fantasy_*.sql` da applicare in ordine su un Postgres dedicato (mercato, leghe, draft, H2H, Turbo, quote, manutenzione).
- Il client si aspetta `<meta name="fantasy-api" content="/api/fantasy">` **sulla stessa origine** (cookie di sessione HttpOnly + CSRF). GitHub Pages non può fare da proxy: serve un dominio che serva sito e API insieme (es. reverse proxy).
- I documenti `docs/gamification-architecture.md` e `fantasy/server/README.md` fissano **gate di rilascio**: test SQL su database isolato (`backend/FANTASY_DATABASE_QA.md`, `FANTASY_CONCURRENCY_GATE.md`, `FANTASY_LOCK_ORDER_QA.md`), E2E, rate limit, revisione editoriale, privacy. Nessun XP/premio server-side prima dell'accettazione.

Questi passaggi richiedono un database reale, un hosting per il servizio Node e decisioni di prodotto (premi, regole, età minima, privacy): non sono eseguibili né testabili dal solo repository.

## Percorso consigliato
1. Provisioning di un Postgres 15+ separato da Supabase del sito e di un hosting Node (VM, Fly.io, Render o simili) dietro un dominio comune al sito.
2. Scrivere l'entrypoint e applicare gli SQL su un database di prova, eseguendo i gate QA elencati sopra.
3. Impostare le variabili segrete lato server (mai nel repository) e la meta `fantasy-api`.
4. Attivare i flag (`turboEnabled`, `academyEnabled`, ...) uno per volta, solo dopo l'accettazione.
5. Solo allora riportare nel hub Fantasy e Turbo come «Gioca ora».

## Academy registrata (con punteggi su account)
Resta disattivata per lo stesso motivo (richiede il servizio sopra). La Academy pubblica non la sostituisce per classifiche o qualifiche: il catalogo è consultabile da chiunque, quindi non è una prova anti-copia.
