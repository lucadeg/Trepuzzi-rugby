# Newsletter e calendario eventi

## Attivazione
1. Su Supabase esegui `backend/newsletter.sql` (una sola volta, dopo `roles_privacy.sql`).
2. Il modulo di iscrizione compare in home, Magazine ed Eventi. Le iscrizioni registrano email, data del consenso, pagina di provenienza e versione del testo di consenso.

## Come si usa
- **Elenco e esportazione**: admin, sezione Newsletter (titolare ed editor). Il CSV contiene solo gli iscritti attivi e, per ciascuno, il link personale di disiscrizione.
- **Invio**: il sito non invia email. Importa il CSV nel tuo servizio di invio (per esempio Brevo, Mailchimp, MailerLite) e inserisci in ogni messaggio il link della colonna `link_disiscrizione`.
- **Disiscrizione**: il link porta a `/newsletter/?u=...`, dove l'utente conferma con un clic. Chi si è disiscritto non viene reiscritto da un nuovo modulo: serve una richiesta al club (evita iscrizioni forzate da terzi). Le disiscrizioni fatte nel servizio di invio vanno riportate a mano, oppure elimina l'iscritto dall'admin.
- **Cancellazione dati**: pulsante "Elimina" accanto a ogni iscritto.

## Limiti
- Iscrizione senza conferma via email (nessun double opt-in): l'invio email non è gestito dal sito. Se vuoi il double opt-in, serve un servizio di invio con funzione di conferma.
- Limite di base: 300 iscrizioni all'ora in totale.
- Il CSV contiene dati personali: custodiscilo e cancellalo dopo l'uso.

## Eventi
Gli eventi si gestiscono dall'admin, modulo Eventi (titolo, data e ora in UTC, descrizione, pubblicato). Quelli futuri e pubblicati compaiono in `/eventi/` con il pulsante "Aggiungi al calendario" (file .ics) e i dati strutturati per i motori di ricerca. Il luogo va scritto nella descrizione.

## Modulo contatti, Termini e Press kit
- `/contatti/`: il modulo salva i messaggi (richiede `backend/contact.sql`). Si leggono in admin → "Messaggi dal modulo contatti" (titolare ed editor), con "Rispondi", "Segna come gestito" ed "Elimina". Limite: 5 messaggi/ora per email e 200/ora in totale.
- `/termini/` e `/press/`: i testi principali (dati del venditore, pre-ordini, consegna, abbonamenti, presentazione del club, contatti stampa) si modificano da admin → Contenuti, pagine "Termini", "Press kit" e "Contatti". Le altre clausole sono fisse nel codice.
- Footer comune su tutte le pagine pubbliche: Contatti, Privacy, Termini e condizioni, Press kit, Preferenze cookie.
