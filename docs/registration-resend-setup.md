# Registrazione utenti e conferma email con Resend (piano gratuito)

Pagina pubblica: `area-riservata/registrati/`

## 1. Attiva la tabella e il bucket privato su Supabase
1. Esegui `backend/member_registrations.sql` nel **SQL Editor** di Supabase.
2. Crea il bucket Storage privato **`parental-consents`** (`Public: OFF`) per le autorizzazioni firmate dei minori.

## 2. Configura Resend gratuito (3.000 email/mese)
1. Crea un account gratuito su [Resend](https://resend.com/) e genera una **API Key**.
2. Imposta i segreti su Supabase (mai nel repository):
   ```bash
   supabase secrets set RESEND_API_KEY="re_..." RESEND_FROM="Trepuzzi Rugby <noreply@tuodominio.it>"
   supabase functions deploy send-confirmation
   ```
3. *(Consigliato)* Per la conferma nativa di Supabase Auth, puoi anche inserire lo **SMTP di Resend** direttamente in **Supabase → Authentication → SMTP Settings**:
   - Host: `smtp.resend.com` · Port: `465` (SSL)
   - User: `resend` · Password: la tua `RESEND_API_KEY`

## 3. Sicurezza e minori
- Quando `età < 18`, il modulo richiede obbligatoriamente **nome/recapito del genitore o tutore** e **allegato firmato** (PDF/PNG/JPEG/WebP, max 5 MB).
- Nessun dato di minori è pubblico; l'accettazione di **Termini e condizioni** e **Privacy** viene registrata con timestamp UTC.
