-- Sincronizzazione tra dispositivi: le modifiche a clip, montaggio e progetto arrivano in tempo reale.
-- Realtime rispetta la Row Level Security: ognuno riceve solo le proprie righe.
alter publication supabase_realtime add table public.clips, public.reel_versions, public.projects;
