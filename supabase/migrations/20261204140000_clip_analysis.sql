-- Analisi delle clip fatta nel browser: miniatura e colori dominanti.
alter table public.clips
  add column thumbnail_path text,
  -- Due colori esadecimali (#rrggbb) usati per la varietà e come segnaposto della miniatura.
  add column palette text[] not null default '{}';

-- I punteggi arrivano dal client al momento del caricamento.
alter table public.clips
  add constraint clips_palette_len check (cardinality(palette) <= 4);
