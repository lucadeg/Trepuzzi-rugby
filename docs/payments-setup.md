# Pagamenti online (Stripe) — messa in funzione

Il sito resta in modalità «richiesta/pre-ordine» finché non attivi tutto qui sotto. Nessuna chiave è nel repository.

1. **SQL**: nell'editor SQL di Supabase esegui `backend/payments.sql` (dopo `roles_privacy.sql`).
2. **Stripe**: crea l'account, poi in Developers → API keys copia la chiave segreta (`sk_live_…`; per le prove `sk_test_…`).
3. **Segreti** (Supabase CLI, dalla cartella del repository):
   ```
   supabase secrets set STRIPE_SECRET_KEY=sk_… SITE_URL=https://lucadeg.github.io/Trepuzzi-rugby ALLOWED_ORIGINS=https://lucadeg.github.io
   ```
4. **Deploy delle funzioni**:
   ```
   supabase functions deploy checkout --no-verify-jwt
   supabase functions deploy stripe-webhook --no-verify-jwt
   ```
5. **Webhook**: in Stripe → Developers → Webhooks aggiungi `https://<progetto>.supabase.co/functions/v1/stripe-webhook` con gli eventi
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`,
   `customer.subscription.deleted`, `charge.refunded`. Copia il «signing secret» e imposta
   `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_…`.
6. **Prova** con le chiavi `sk_test_` e la carta `4242 4242 4242 4242`: l'ordine deve comparire in Admin → Ordini e nel registro vendite.
7. **Attiva** dal pannello admin (Pagamenti online → «Abilita pagamento online», solo titolare).

## Cosa fa il sistema
- I prezzi sono ricalcolati dal server (catalogo + override admin): il browser non può cambiare importi.
- Prezzi dello shop trattati come IVA 22% inclusa; l'imponibile è scorporato nel registro vendite (può differire di 1 centesimo per arrotondamento).
- Ogni evento Stripe produce al massimo una riga di vendita (idempotenza). Rimborsi → righe negative. Rinnovi abbonamento → vendite di tipo «rinnovo».
- Ritiro al campo / consegna: non gestiti dal pagamento, vanno concordati col club.

## Da verificare prima di incassare (non è consulenza legale)
- Pre-ordini 2027-28 pagati in anticipo, diritto di recesso e prodotti personalizzati (esclusi dal recesso solo se chiaramente su misura): termini di vendita approvati dal club.
- Dati fiscali del club in fattura/ricevuta, informativa privacy aggiornata con Stripe come responsabile, fatturazione/IVA con il commercialista.
- Limite di base sul checkout: massimo 5 ordini all'ora per email e 100 ogni 10 minuti in totale (risposta 429). Non sostituisce una protezione anti-bot: valuta Cloudflare/Turnstile se arrivano abusi.
