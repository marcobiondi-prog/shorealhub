# Reelhub

Web app per generare showreel video con l'aiuto dell'AI: carichi le clip, l'AI dà un punteggio a ciascuna e propone un montaggio che puoi rivedere, ritoccare ed esportare.

## Stato

Con Supabase configurato tutto è reale: login con email (e con Google, se il provider è attivo), profilo, clip analizzate nel browser, reel con transizioni, titoli e musica, Player, esportazione MP4, pubblicazione in classifica con voti, chat e vocali, lavagna condivisa. Senza variabili d'ambiente l'app gira in **modalità demo** con dati di esempio (`src/lib/data.ts`), senza login. Restano non collegati i pagamenti (tutti i piani sono gratuiti durante il lancio) e la pubblicazione diretta su YouTube, Vimeo e LinkedIn: dall'Esporta il file si condivide con la condivisione del sistema o si scarica.

## Supabase

1. Applica le migrazioni di `supabase/migrations/` in ordine (SQL Editor oppure `npx supabase db push`). Creano profili, progetti, clip, versioni del reel, canali, messaggi, note, reel pubblicati e voti, tutti con Row Level Security, il bucket privato `clips` e quello pubblico `showcase`.
2. Copia `.env.example` in `.env.local` e inserisci URL e chiave _publishable_ (Project Settings → API Keys).
3. In Authentication → URL Configuration aggiungi `http://localhost:3000/auth/callback` (e l'URL di produzione) tra i Redirect URL.
4. Accesso con Google (facoltativo): in Google Cloud Console crea un client OAuth "Applicazione web" con URI di reindirizzamento `https://<ref>.supabase.co/auth/v1/callback`, poi inserisci ID client e segreto in Authentication → Sign In / Providers → Google. Il pulsante "Accedi con Google" compare da solo quando il provider è attivo.

### Tempo reale

Chat, like, presenza online, voti e lavagna usano Supabase Realtime. I canali vocali sono WebRTC peer-to-peer (segnalazione via Realtime, server STUN pubblico di Google): su alcune reti aziendali senza un server TURN la connessione può non riuscire.

### Analisi delle clip

Il punteggio si calcola **nel browser**, senza servizi esterni a pagamento (`src/lib/analysis.ts`): si campionano 8 fotogrammi e si misurano nitidezza (varianza del Laplaciano), esposizione, contrasto, risoluzione e movimento tra fotogrammi; la varietà confronta i colori dominanti con quelli delle altre clip. Pesi: qualità 50%, movimento 30%, varietà 20%. I volti non sono ancora rilevati. Si salvano anche una miniatura JPEG e i tag (orientamento, risoluzione, movimento, luminosità).

Lo spazio Supabase gratuito accetta file fino a 50 MB: i video più grandi vengono compressi nel browser (H.264, bitrate calcolato sulla durata, `src/lib/compress.ts`) prima del caricamento.

Con le variabili impostate, tutte le pagine richiedono il login (`src/proxy.ts`) e "Carica clip" nel Generatore analizza i video e li carica nel bucket, in `<id utente>/<id progetto>/`. Il Generatore mostra le clip dell'utente e ogni "Genera reel" o modifica nell'Editor salva una nuova versione in `reel_versions`.

## Schermate

| Percorso       | Contenuto                                                                                                                                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`            | Panoramica: clip, ultimo reel, posizione in classifica                                                                                                                                                                                                                                  |
| `/generatore`  | Clip con punteggio AI, filtri, durata del reel, "Genera reel"                                                                                                                                                                                                                           |
| `/player`      | Riproduce il reel generato: i video caricati, uno dopo l'altro (simulato in modalità demo)                                                                                                                                                                                              |
| `/editor`      | Montaggio in stile Premiere: monitor del programma, timeline con traccia video e audio, lama e divisione al cursore, rifilo dei bordi, eliminazione con chiusura, duplica, velocità, volume, colore, transizioni, titoli, musica, annulla/ripeti e scorciatoie da tastiera (vedi sotto) |
| `/esporta`     | Esporta il reel in un file MP4 (H.264) con titoli e musica, tutto nel browser con WebCodecs e [Mediabunny](https://mediabunny.dev); poi pubblicalo in classifica o condividi il file                                                                                                    |
| `/classifica`  | Reel pubblicati, voti della settimana o di sempre, per categoria                                                                                                                                                                                                                        |
| `/discussioni` | Canali testuali in tempo reale, like, reel allegati, messaggi vocali (fino a 2 minuti), stanze vocali                                                                                                                                                                                   |
| `/coworking`   | Lavagna condivisa: note e testi, spostamento e cursori in tempo reale                                                                                                                                                                                                                   |
| `/abbonamento` | Piani Studente, Pro, Studio (gratuiti durante il lancio)                                                                                                                                                                                                                                |
| `/profilo`     | Nome, ruolo, città e contatti, usati anche nei titoli del reel                                                                                                                                                                                                                          |

## Scorciatoie dell'Editor

| Tasto                           | Azione                                                          |
| ------------------------------- | --------------------------------------------------------------- |
| Spazio                          | Riproduci / pausa                                               |
| J · K · L                       | Indietro · stop · avanti (premi di nuovo per andare più veloce) |
| ← → (Maiusc: 1 s)               | Fotogramma precedente / successivo                              |
| ↑ ↓                             | Punto di montaggio precedente / successivo                      |
| Home · Fine                     | Inizio · fine del reel                                          |
| V · C                           | Strumento Selezione · Lama                                      |
| Ctrl+K                          | Dividi la clip al cursore                                       |
| Q · W                           | Rifila l'inizio / la fine della clip fino al cursore            |
| Canc                            | Elimina la clip e chiudi lo spazio                              |
| Ctrl+D                          | Dissolvenza in uscita sulla clip selezionata                    |
| Alt+← →                         | Sposta la clip selezionata                                      |
| Ctrl+Z · Ctrl+Maiusc+Z / Ctrl+Y | Annulla · ripeti                                                |
| + − \\                          | Zoom avanti · indietro · adatta                                 |
| S                               | Aggancio on/off                                                 |

Ogni segmento della timeline ha attacco, stacco, velocità, volume e colore propri e la stessa clip può comparire più volte; tutto è salvato nella versione del reel e rispettato da Player ed esportazione.

## Web app (PWA)

Reelhub si installa come app su telefono e computer:

- **Android / Chrome / Edge**: menu ☰ → "Installa l'app" (oppure l'icona di installazione nella barra dell'indirizzo).
- **iPhone / iPad**: in Safari tocca Condividi → "Aggiungi alla schermata Home".

Pezzi: `src/app/manifest.ts` (nome, colori, icone in `public/icons`), `public/sw.js` (service worker: mette in cache
solo i file statici, mai pagine con dati personali; senza rete mostra `/offline`), `src/lib/pwa.ts` (registrazione e
pulsante di installazione). Con `experimental.useOffline` le navigazioni senza rete restano in attesa e ripartono
da sole; in alto compare un avviso. Quando si cambia la strategia di cache, aumentare `VERSION` in `public/sw.js`.

## Sviluppo

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # build di produzione
npm run lint
```

Stack: Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · font Plus Jakarta Sans.

I colori del design system sono in `src/app/globals.css` (`@theme`); i componenti condivisi (sidebar, barra superiore, pulsanti) sono in `src/components/`.
