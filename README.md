# Trepuzzi Rugby – Frontend V1

Aprire `index.html` nel browser oppure servirlo su un server statico. Il file è autonomo (CSS, JavaScript, dataset, stemma incorporati); le foto ufficiali sono collegate via URL e hanno fallback grafico. Non è un sito pubblicato.

## Dati e fonti
- `data.json`, `risultati.csv`, `notizie.csv`: 15 schede editoriali sintetiche, 17 resoconti di risultato (16 punteggi completi e 1 parziale), 74 collegamenti a mesi dell'archivio storico. Le date dei risultati sono quelle dei resoconti. I dati non costituiscono l'archivio completo o una classifica live.
- `assets/`: logo fornito dal committente, stemma ritagliato e reso trasparente. Il logo raster non è un master vettoriale.
- Fonte primaria: https://salentoxvtrepuzzirugby.org/ ; storia /storia/ ; contatti /contatti/ ; notizie e risultati collegati alle fonti nel dataset. I link ai social provengono dal sito.
- Nessuna rosa ufficiale recente verificata; nessun profilo individuale inventato. Minirugby è una sezione proposta. Nessuna importazione di dati dei minori.

## Migrazione
Con accesso amministrativo, scaricare l'export XML WordPress (Strumenti → Esporta → Tutti i contenuti), conservare l'originale e la libreria media in una posizione protetta; quindi eseguire:

```
python import_wordpress.py --wxr export.xml --output coda-import.json
```

Alternativa per endpoint REST pubblici:

```
python import_wordpress.py --site https://salentoxvtrepuzzirugby.org --output coda-import.json
```

Lo script esporta metadati pubblici di post/pagine/allegati in una coda separata, non i corpi integrali o i file media. Non modifica WordPress, non importa commenti, account o bozze, e non sovrascrive l'output. I contenuti integrali rimangono nel file WXR dell'amministratore. Verificare licenze, duplicati, allegati, risultati, date e consensi prima di importare nel CMS definitivo. L'API live non era raggiungibile nell'ambiente di creazione; il percorso XML è stato verificato su fixture.

## Produzione: gate aperti
- CMS e database per articoli, partite, categorie, stagioni, profili e highlight; import idempotente e fonti tracciate.
- Autenticazione e autorizzazione server-side: staff amministratore/editor, allenatore per categoria, atleta e tutore con accesso limitato al proprio profilo. Nessun accesso anonimo ai profili privati. Il form attuale è solo un'anteprima ed esporta una bozza locale di prova, non autentica né salva dati.
- Consenso documentato per media e profili, revisione e revoca; minori privati per impostazione predefinita. Media con accessi autorizzati, nessuna indicizzazione di schede private. Verifica normativa prima del rilascio.
- Integrazione Facebook/Instagram: link e condivisione frontend già presenti; feed automatico e cross-posting richiedono account autorizzati, credenziali server-side e configurazione API ufficiali.
- Calendari e classifiche: collegamenti alla fonte, da popolare con feed/documentazione ufficiale; nessuna classifica inventata.
- Test e deploy su infrastruttura del club dopo approvazione. Le immagini remote non sono state scaricate né testate in rete; sono state testate le fallback offline.