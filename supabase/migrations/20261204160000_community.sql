-- Community: profili visibili, discussioni, coworking, classifica. Titoli e musica dei progetti.

-- ---------------------------------------------------------------------------
-- Profili: visibili agli utenti registrati; l'utente modifica solo i campi descrittivi.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column city text not null default '' check (char_length(city) <= 80),
  add column contacts text not null default '' check (char_length(contacts) <= 160),
  add constraint profiles_display_name_len check (char_length(display_name) <= 80),
  add constraint profiles_role_len check (char_length(role) <= 80);

drop policy "profilo: lettura propria" on public.profiles;
create policy "profilo: lettura per utenti registrati" on public.profiles
  for select to authenticated using (true);

-- Il piano non si cambia dal browser.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, role, city, contacts) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Progetti: titoli di apertura e chiusura, traccia musicale.
-- ---------------------------------------------------------------------------

alter table public.projects
  add column titles_enabled boolean not null default true,
  add column title_text text not null default '' check (char_length(title_text) <= 80),
  add column subtitle_text text not null default '' check (char_length(subtitle_text) <= 120),
  add column contacts_text text not null default '' check (char_length(contacts_text) <= 160),
  add column music_path text,
  add column music_name text,
  add column music_volume real not null default 0.8 check (music_volume between 0 and 1);

update storage.buckets
set allowed_mime_types = array[
  'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'image/jpeg',
  'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/flac'
]
where id = 'clips';

-- ---------------------------------------------------------------------------
-- Discussioni
-- ---------------------------------------------------------------------------

create table public.channels (
  id text primary key,
  topic text not null,
  position int not null default 0
);
alter table public.channels enable row level security;
create policy "canali: lettura per utenti registrati" on public.channels
  for select to authenticated using (true);

insert into public.channels (id, topic, position) values
  ('generale', 'Presentati e chiacchiera con la community', 0),
  ('feedback-showreel', 'Condividi il tuo reel e ricevi critiche costruttive', 1),
  ('modellazione-3d', 'Tecniche, software e render', 2),
  ('motion-design', 'Animazione, titoli e transizioni', 3),
  ('opportunità-lavoro', 'Offerte, call e collaborazioni', 4);

-- ---------------------------------------------------------------------------
-- Classifica: reel pubblicati (file nel bucket pubblico "showcase") e voti.
-- ---------------------------------------------------------------------------

create table public.showcase (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  category text not null check (category in ('Commercial', 'Documentario', 'Motion e 3D', 'Studenti')),
  video_path text not null,
  thumbnail_path text,
  duration_seconds numeric(8, 2) not null default 0,
  width int not null default 0,
  height int not null default 0,
  created_at timestamptz not null default now()
);
create index showcase_owner_idx on public.showcase (owner_id);
alter table public.showcase enable row level security;
create policy "vetrina: lettura per utenti registrati" on public.showcase
  for select to authenticated using (true);
create policy "vetrina: pubblicazione propria" on public.showcase
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "vetrina: modifica propria" on public.showcase
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "vetrina: eliminazione propria" on public.showcase
  for delete to authenticated using (owner_id = (select auth.uid()));

create table public.votes (
  showcase_id uuid not null references public.showcase (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (showcase_id, user_id)
);
create index votes_user_idx on public.votes (user_id);
alter table public.votes enable row level security;
create policy "voti: lettura per utenti registrati" on public.votes
  for select to authenticated using (true);
-- Si vota una volta per reel e mai il proprio.
create policy "voti: voto proprio" on public.votes
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and not exists (select 1 from public.showcase s where s.id = showcase_id and s.owner_id = (select auth.uid()))
  );
create policy "voti: ritiro proprio" on public.votes
  for delete to authenticated using (user_id = (select auth.uid()));

create view public.showcase_ranking with (security_invoker = on) as
select
  s.*,
  p.display_name as author_name,
  p.role as author_role,
  (select count(*) from public.votes v where v.showcase_id = s.id)::int as votes,
  (select count(*) from public.votes v where v.showcase_id = s.id and v.created_at > now() - interval '7 days')::int as votes_week
from public.showcase s
join public.profiles p on p.id = s.owner_id;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('showcase', 'showcase', true, 52428800, array['video/mp4', 'video/webm', 'image/jpeg']);

create policy "showcase bucket: caricamento proprio" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'showcase' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "showcase bucket: eliminazione propria" on storage.objects
  for delete to authenticated
  using (bucket_id = 'showcase' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Messaggi (possono allegare un reel della vetrina) e "mi piace".
-- ---------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null references public.channels (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  showcase_id uuid references public.showcase (id) on delete set null,
  created_at timestamptz not null default now()
);
create index messages_channel_idx on public.messages (channel_id, created_at desc);
create index messages_author_idx on public.messages (author_id);
create index messages_showcase_idx on public.messages (showcase_id);
alter table public.messages enable row level security;
create policy "messaggi: lettura per utenti registrati" on public.messages
  for select to authenticated using (true);
create policy "messaggi: scrittura propria" on public.messages
  for insert to authenticated with check (author_id = (select auth.uid()));
create policy "messaggi: eliminazione propria" on public.messages
  for delete to authenticated using (author_id = (select auth.uid()));

create table public.message_likes (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  primary key (message_id, user_id)
);
create index message_likes_user_idx on public.message_likes (user_id);
alter table public.message_likes enable row level security;
create policy "mi piace: lettura per utenti registrati" on public.message_likes
  for select to authenticated using (true);
create policy "mi piace: proprio" on public.message_likes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "mi piace: ritiro proprio" on public.message_likes
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Coworking: lavagna di note condivisa, modificabile da tutti gli utenti registrati.
-- ---------------------------------------------------------------------------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  room text not null default 'generale' check (char_length(room) between 1 and 60),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 500),
  color text not null default '#f6d365' check (color ~ '^#[0-9a-fA-F]{6}$'),
  x real not null default 40,
  y real not null default 40,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index notes_room_idx on public.notes (room);
create index notes_author_idx on public.notes (author_id);
alter table public.notes enable row level security;
create policy "note: lettura per utenti registrati" on public.notes
  for select to authenticated using (true);
create policy "note: creazione propria" on public.notes
  for insert to authenticated with check (author_id = (select auth.uid()));
create policy "note: modifica condivisa" on public.notes
  for update to authenticated using (true) with check (true);
create policy "note: eliminazione propria" on public.notes
  for delete to authenticated using (author_id = (select auth.uid()));

create trigger notes_touch before update on public.notes
  for each row execute function public.touch_updated_at();
-- L'autore di una nota non cambia.
revoke update on public.notes from authenticated, anon;
grant update (body, color, x, y) on public.notes to authenticated;

-- ---------------------------------------------------------------------------
-- Tempo reale
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.messages, public.message_likes, public.notes, public.votes;
