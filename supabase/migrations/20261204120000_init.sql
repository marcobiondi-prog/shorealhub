-- Reelhub: schema iniziale.
-- Profili, progetti, clip, versioni del reel e bucket per i file video.
-- Ogni tabella ha la Row Level Security attiva: ognuno vede e modifica solo i propri dati.

-- ---------------------------------------------------------------------------
-- Profili
-- ---------------------------------------------------------------------------

create type public.plan as enum ('studente', 'pro', 'studio');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  role text not null default '',
  plan public.plan,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profilo: lettura propria" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profilo: modifica propria" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Crea il profilo alla registrazione.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Progetti
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  -- Durata obiettivo del reel in secondi.
  target_seconds int not null default 60 check (target_seconds in (30, 60, 90)),
  style text not null default 'cinematico',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_owner_idx on public.projects (owner_id);

alter table public.projects enable row level security;

create policy "progetti: solo proprietario" on public.projects
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- Clip
-- ---------------------------------------------------------------------------

create type public.clip_status as enum ('uploaded', 'analyzing', 'ready', 'failed');

create table public.clips (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  -- Percorso nel bucket "clips": <owner_id>/<project_id>/<file>
  storage_path text not null unique,
  duration_seconds numeric(8, 2),
  status public.clip_status not null default 'uploaded',
  -- Punteggio AI 0-100 e dettaglio per criterio (qualità, movimento, volti, varietà).
  score smallint check (score between 0 and 100),
  score_breakdown jsonb,
  tags text[] not null default '{}',
  excluded boolean not null default false,
  created_at timestamptz not null default now()
);

create index clips_project_idx on public.clips (project_id);
create index clips_owner_idx on public.clips (owner_id);

alter table public.clips enable row level security;

create policy "clip: solo proprietario" on public.clips
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Versioni del reel
-- ---------------------------------------------------------------------------

create table public.reel_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version int not null,
  -- Sequenza: [{ "clip_id": uuid, "in": secondi, "out": secondi, "transition": "taglio" }]
  timeline jsonb not null default '[]',
  duration_seconds numeric(8, 2) not null default 0,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create index reel_versions_project_idx on public.reel_versions (project_id);

alter table public.reel_versions enable row level security;

create policy "versioni: solo proprietario" on public.reel_versions
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- updated_at automatico
-- ---------------------------------------------------------------------------

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Storage: bucket privato per le clip
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clips', 'clips', false, 2147483648, array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska'])
on conflict (id) do nothing;

-- La prima cartella del percorso è l'id dell'utente.
create policy "clips bucket: lettura propria" on storage.objects
  for select to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "clips bucket: caricamento proprio" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'clips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "clips bucket: modifica propria" on storage.objects
  for update to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "clips bucket: eliminazione propria" on storage.objects
  for delete to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = (select auth.uid())::text);
