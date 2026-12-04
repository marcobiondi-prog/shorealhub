# Reelhub

Web app per generare showreel video con l'aiuto dell'AI: carichi le clip, l'AI dà un punteggio a ciascuna e propone un montaggio che puoi rivedere, ritoccare ed esportare.

## Stato

Prima versione del frontend, con **dati di esempio** (`src/lib/data.ts`). Non c'è ancora un backend: il reel corrente è salvato nel `localStorage` del browser. L'analisi AI, il caricamento, il rendering video e la chat in tempo reale sono simulati.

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
