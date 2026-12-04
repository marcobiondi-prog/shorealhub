# Reelhub

Web app per generare showreel video con l'aiuto dell'AI: carichi le clip, l'AI dà un punteggio a ciascuna e propone un montaggio che puoi rivedere, ritoccare ed esportare.

## Stato

Frontend con **dati di esempio** (`src/lib/data.ts`) e prima parte del backend su Supabase: login, schema del database e caricamento delle clip. Senza variabili d'ambiente l'app gira in **modalità demo** (nessun login, reel salvato nel `localStorage`). L'analisi AI, il rendering video e la chat in tempo reale sono ancora simulati.

## Supabase

1. Applica lo schema: esegui `supabase/migrations/20261204120000_init.sql` nel SQL Editor del progetto, oppure `npx supabase db push` con la CLI collegata al progetto. Crea le tabelle `profiles`, `projects`, `clips`, `reel_versions` con Row Level Security e il bucket privato `clips`.
2. Copia `.env.example` in `.env.local` e inserisci URL e chiave *publishable* (Project Settings → API Keys).
3. In Authentication → URL Configuration aggiungi `http://localhost:3000/auth/callback` (e l'URL di produzione) tra i Redirect URL.

Con le variabili impostate, tutte le pagine richiedono il login (`src/proxy.ts`) e "Carica clip" nel Generatore carica i video nel bucket, in `<id utente>/<id progetto>/`.

## Schermate

| Percorso | Contenuto |
| --- | --- |
| `/` | Panoramica del progetto |
| `/generatore` | Clip con punteggio AI, filtri, durata del reel, "Genera reel" |
| `/player` | Anteprima del reel generato |
| `/editor` | Timeline, ordine delle clip, transizioni |
| `/esporta` | Formato, qualità, pubblicazione sui social |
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
