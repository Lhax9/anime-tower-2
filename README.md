# Anime Tower

Prototype web multiplayer per giocare a Torre Anime in due giocatori.

## Configurazione

1. Installa Node.js 20 o superiore.
2. Copia `.env.example` in `.env.local`.
3. Inserisci `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` nel file `.env.local`.
4. In Supabase > SQL Editor, esegui `supabase/schema.sql`. Per aggiornare una versione già esistente, puoi eseguire nuovamente questo script: le nuove istruzioni aggiungono i campi necessari senza cancellare stanze o cronologia.
5. Esegui `npm install` e poi `npm run dev`.

## Sicurezza

Il browser non si collega direttamente alle tabelle. Le richieste passano dalle API Next.js e ogni giocatore riceve un token casuale, conservato nel browser; nel database viene salvato solo l'hash del token. Le categorie sono conservate nella tabella `players`, ma non vengono mai incluse nella risposta dell'API di stato. La `SUPABASE_SERVICE_ROLE_KEY` è un segreto server-side: non inserirla in variabili `NEXT_PUBLIC_*`, non caricarla su GitHub e non condividerla in chat.

Questa è una base di prototipo: prima di un uso pubblico esteso servono ulteriori controlli anti-abuso, rate limiting, scadenza automatica delle stanze e test di sicurezza.

## Ultime funzionalità

- Durante il proprio turno si può proporre un personaggio oppure tentare di indovinare la categoria segreta dell'avversario.
- L'avversario accetta o rifiuta la categoria proposta; se la accetta, la partita termina e viene mostrato il vincitore. Se la rifiuta, il turno passa all'altro giocatore.
- Le proposte di personaggio mostrano nome, anime e immagine anche nella schermata di chi deve rispondere.
- 
