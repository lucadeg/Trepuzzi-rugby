# Database Supabase: ordine di esecuzione (sito, admin, pagamenti)

Questi file vanno eseguiti nel SQL editor di Supabase, **uno alla volta e in quest'ordine**. Se un file risponde "already exists" significa che è già stato eseguito: passa al successivo, tranne dove indicato. I file `fantasy_*` e `platform_*` riguardano il gioco Fantasy e non servono al sito pubblico né all'admin.

## 1. Base del sito
1. `club_core_rls.sql`: categorie, articoli, partite, eventi, prodotti, ordini degli utenti.
2. `cms_editor_permissions.sql`: chi può modificare i contenuti (tabella `cms_editors`).
3. `seed_public.sql`: dati iniziali (categorie, articoli e partite importati).

## 2. Community
4. `community_memberships.sql`: piani e abbonamenti.
5. `community_tags.sql`, poi `seed_community_tags.sql`.
6. `community_comments.sql`, `community_referrals.sql`, `community_services.sql`.
7. `community_membership_editor.sql`, `community_referral_editor.sql`: permessi di modifica per gli editor.
8. `treputium_access.sql`: crea i piani Treputium, **non attivi** finché non li attivi dall'admin.

## 3. Admin (contenuti, analytics, ruoli)
9. `site_content.sql`: slideshow Senior e archivio immagini.
10. `site_content_blocks.sql`: testi del sito e modifiche al catalogo shop.
11. `admin_analytics.sql`: statistiche, registro vendite e IVA, offerte.
12. `roles_privacy.sql`: ruoli del personale, registro attività, richieste privacy. **Eseguilo una sola volta.** Tutti gli utenti già presenti in `cms_editors` diventano titolari: controlla che ci siano solo persone di cui ti fidi.

## 4. Pagamenti, newsletter e contatti
13. `payments.sql`: ordini dello shop (`shop_orders`) e collegamento con le vendite. Si può rieseguire senza danni.
14. `newsletter.sql`: iscritti e disiscrizione. Si può rieseguire senza danni.
15. `contact.sql`: messaggi del modulo contatti (letti da admin → Messaggi). Si può rieseguire senza danni.
16. `tesserati.sql`: elenco tesserati (admin → Tesserati), accesso gratuito a Academy/Treputium e progressi Academy sull'account. Eseguire dopo `roles_privacy.sql` e dopo `treputium_access.sql` (se lo usi; se lo esegui dopo, rilancia `tesserati.sql`). Si può rieseguire senza danni.

## Dopo il database
- Pagamenti: segui `docs/payments-setup.md` (Stripe, segreti, funzioni, webhook).
- Newsletter e eventi: vedi `docs/newsletter.md`.
- Per gli abbonamenti soci serve almeno un piano **attivo** (admin → prezzi e abbonamenti).
- Per creare il primo utente admin: registra l'utente in Supabase (Authentication), poi aggiungilo a `cms_editors` con il suo `user_id` prima di eseguire `roles_privacy.sql`.
