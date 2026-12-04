# Reelhub

Web app per generare showreel video con l'aiuto dell'AI: carichi le clip, l'AI dà un punteggio a ciascuna e propone un montaggio che puoi rivedere, ritoccare ed esportare.

## Stato

Frontend con **dati di esempio** (`src/lib/data.ts`) e prima parte del backend su Supabase: login, schema del database e caricamento delle clip. Senza variabili d'ambiente l'app gira in **modalità demo** (nessun login, reel salvato nel `localStorage`). Il Player riproduce i video veri e l'esportazione crea un vero file MP4 nel browser; le transizioni (taglio, dissolvenza, whip) si vedono sia nel Player sia nel file; la pubblicazione sui social e la chat in tempo reale sono ancora simulate.

## Supabase

1. Applica lo schema: esegui `supabase/migrations/20261204120000_init.sql` nel SQL Editor del progetto, oppure `npx supabase db push` con la CLI collegata al progetto. Crea le tabelle `profiles`, `projects`, `clips`, `reel_versions` con Row Level Security e il bucket privato `clips`.
2. Copia `.env.example` in `.env.local` e inserisci URL e chiave *publishable* (Project Settings → API Keys).
3. In Authentication → URL Configuration aggiungi `http://localhost:3000/auth/callback` (e l'URL di produzione) tra i Redirect URL.

### Analisi delle clip

Il punteggio si calcola **nel browser**, senza servizi esterni a pagamento (`src/lib/analysis.ts`): si campionano 8 fotogrammi e si misurano nitidezza (varianza del Laplaciano), esposizione, contrasto, risoluzione e movimento tra fotogrammi; la varietà confronta i colori dominanti con quelli delle altre clip. Pesi: qualità 50%, movimento 30%, varietà 20%. I volti non sono ancora rilevati. Si salvano anche una miniatura JPEG e i tag (orientamento, risoluzione, movimento, luminosità).

Con le variabili impostate, tutte le pagine richiedono il login (`src/proxy.ts`) e "Carica clip" nel Generatore analizza i video e li carica nel bucket, in `<id utente>/<id progetto>/`. Il Generatore mostra le clip dell'utente e ogni "Genera reel" o modifica nell'Editor salva una nuova versione in `reel_versions`.

## Schermate

| Percorso | Contenuto |
| --- | --- |
| `/` | Panoramica del progetto |
| `/generatore` | Clip con punteggio AI, filtri, durata del reel, "Genera reel" |
| `/player` | Riproduce il reel generato: i video caricati, uno dopo l'altro (simulato in modalità demo) |
| `/editor` | Timeline, ordine delle clip, transizioni |
| `/esporta` | Esporta il reel in un file MP4 (H.264) nel formato e nella qualità scelti, tutto nel browser con WebCodecs e [Mediabunny](https://mediabunny.dev) |
| `/classifica` | Classifica della community per categoria |
| `/discussioni` | Canali testuali e vocali |
| `/coworking` | Lavagna condivisa con note adesive |
| `/abbonamento` | Piani Studente, Pro, Studio |

## Sviluppo

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # build di produzione
npm run lint
```

Stack: Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · font Plus Jakarta Sans.

I colori del design system sono in `src/app/globals.css` (`@theme`); i componenti condivisi (sidebar, barra superiore, pulsanti) sono in `src/components/`.
