# Soci del club (tesserati, dirigenti, collaboratori): accesso gratuito

Tesserati, dirigenti e collaboratori hanno Academy, quiz e (quando attivo) tutto Treputium gratis, accedendo all'area riservata.

## Come si attiva
1. Esegui `backend/tesserati.sql` su Supabase (dopo `roles_privacy.sql`).
2. In **admin → Tesserati, dirigenti e collaboratori** aggiungi ogni persona (email, tipo, nome, stagione, scadenza) oppure importa un elenco `email;Nome Cognome`.
3. Il socio crea un account nell'area riservata **con la stessa email** e conferma l'indirizzo (link ricevuto da Supabase). Poi accede da `/area-riservata/academy/`.
4. Alla scadenza (`valid_until`) l'accesso gratuito cessa da solo; per rinnovare aggiorna la data e la stagione.

## Cosa ottengono
- **Academy dei tesserati** (`/area-riservata/academy/`): stesso contenuto della pubblica, con XP, badge e record salvati sul loro account (tabella `academy_progress`, solo per i tesserati con tessera valida).
- **Area riservata**: invece delle offerte di abbonamento vedono «Sei tesserato… tutto gratuito».
- **Treputium**: `treputium.has_entitlement` riconosce i tesserati per Fantasy, Turbo, Academy e Community, senza limite di 10 partite al mese. Ha effetto quando il servizio di gioco sarà attivo (`docs/game-service-status.md`).

## Sicurezza e privacy
- L'accesso si basa sull'email **confermata** dell'account: chi si registra con un'email non confermata non è tesserato.
- Gli utenti non possono leggere l'elenco tesserati: solo owner ed editor (RLS). `my_membership()` restituisce soltanto lo stato di chi la chiama.
- I progressi sono visibili solo al proprietario dell'account. Dati e finalità sono descritti nella privacy policy.
- Se togli un tesserato dall'elenco, perde subito l'accesso; i suoi progressi restano finché non li cancelli.
