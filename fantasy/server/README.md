# Academy V2: release candidate (2026-12-17)
 
## Stato
- Catalogo: 5 moduli × 20 domande, versione `wr-xv-2026-12-17-v2`.
- Import SQL: `academy-seed-v2.sql`, idempotente per ID, lascia i moduli inattivi. Il readback deve confrontare tutti i campi, non soltanto il numero di righe.
- Allenamento pubblico: `fantasy/#academy`, risposte e risultati locali, nessun credito/qualifica ufficiale. La versione V2 usa una nuova chiave locale e non promuove i risultati V1.
- `academy-service-v2.sql` e `academy-api.mjs`: candidato non distribuito. Non applicare al database attivo senza ambiente di test, revisione e accettazione.
 
## Contratto HTTP
Montare il gestore **solo sul backend** sulle route esatte `GET /academy/progress`, `POST /academy/start`, `POST /academy/submit`. L'identità proviene dalla verifica Auth del bearer token. Configurare lato server URL HTTPS, chiave pubblicabile e credenziale legacy service-role JWT; non esporre quest'ultima nei bundle, log, HTML o URL. Escludere la directory `fantasy/server` dagli asset distribuiti.
 
- start: `{"level":1}` → sessionId, scadenza, 20 domande con opzioni mescolate, nessuna soluzione.
- submit: `{"sessionId":"<uuid>","answers":[0,...]}` → attemptId, score, maximum, passed. Le 20 risposte devono seguire l'ordine della sessione.
- progress: restituisce il miglior punteggio persistito dei 5 livelli. Nessun input userId.
- La sessione conserva lo snapshot, scade dopo 60 minuti, serializza il submit tramite row lock. Un reinvio identico restituisce lo stesso risultato; un reinvio diverso è rifiutato.
 
## Gate produzione
1. Testare SQL su database isolato con utenti di test: owner/non-owner, accesso anonimo, scadenza, livello bloccato, doppio submit concorrente, risposta non valida, disattivazione catalogo, rollback atomico e grant.
2. Eseguire `node --test fantasy/academy.test.mjs fantasy/server/academy-api.test.mjs`; installare le dipendenze bloccate e lanciare `npm run test:academy` per Playwright.
3. Revisione editoriale dei 100 quesiti, inclusa applicabilità FIR per categoria e stagione.
4. Implementare frontend autenticato del percorso server, mantenere la modalità locale separata; gestire retry, errori, scadenza e cancellazione.
5. Il catalogo di allenamento è pubblico e quindi consultabile: il punteggio calcolato sul server non prova da solo che l'utente non abbia consultato le risposte. Prima di assegnare qualifiche o premi, usare un catalogo di valutazione separato, non pubblicato, e un modello di integrità coerente con le finalità.
6. Configurare rate limit, monitoraggio, retention delle sessioni e privacy; nessun premio o qualifica fino ad accettazione.

## Integrazione runtime V3
Il percorso raccomandato è il runtime Fantasy esistente: `backend/fantasy-academy.mjs`, montato da `createFantasyApplication` tramite `academyEnabled: false` (default). Le route effettive sono `GET /api/fantasy/academy/progress`, `POST /api/fantasy/academy/start`, `POST /api/fantasy/academy/submit`. Usano la sessione cookie HttpOnly esistente, il contesto CSRF, il rate limit condiviso e l'adapter SQL parametrizzato; non richiedono un bearer nel browser. Il precedente adapter bearer è un candidato alternativo non montato. Il client richiede la meta fantasy-api con percorso /api/fantasy e stessa origine. In assenza di configurazione o attivazione, la valutazione registrata non può produrre risultati. Il runtime nega la distribuzione statica di fantasy/server anche via percorso canonico; un eventuale deploy statico indipendente deve escludere esplicitamente questa directory. Non pubblicare mai una chiave o un catalogo riservato. L'allenamento locale continua ad essere disponibile.

Test: `node --test backend/fantasy-academy.test.mjs fantasy/academy-registered.test.mjs`. I test unitari utilizzano adapter controllati, non una connessione DB live. Prima di abilitare: verificare ruolo del pool SQL, grant, migration isolata, integrazione auth, rate limit, E2E e revisione del catalogo. Non assegnare XP o qualifiche ufficiali con il catalogo pubblico.
