-- Restrizioni per piano di abbonamento, applicate dal database (non aggirabili dal browser).
--
--               Free      Studente   Pro        Studio
-- Showreel/mese 1         3          illimitati illimitati
-- Export max    720p      1080p      4K         4K
-- Editor        no        no         sì         sì
-- Classifica    vota      vota       pubblica   pubblica
-- Discussioni   legge     scrive     scrive     scrive
-- Nuove lavagne 0         1          3          illimitate
--
-- I piani li assegna a mano un amministratore (pagina /admin).

alter table public.profiles add column is_admin boolean not null default false;
-- is_admin e plan restano fuori dalle colonne modificabili dagli utenti (vedi 20261204160000_community.sql).

-- Piano effettivo: senza abbonamento si è sul Free.
create or replace function public.plan_of(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select plan::text from public.profiles where id = uid), 'free');
$$;

-- Limiti di un piano. null = illimitato.
create or replace function public.plan_limits(p text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'studio' then '{"reels_per_month": null, "max_quality": "4K", "editor": true, "publish": true, "post": true, "own_rooms": null}'
    when 'pro' then '{"reels_per_month": null, "max_quality": "4K", "editor": true, "publish": true, "post": true, "own_rooms": 3}'
    when 'studente' then '{"reels_per_month": 3, "max_quality": "1080p", "editor": false, "publish": false, "post": true, "own_rooms": 1}'
    else '{"reels_per_month": 1, "max_quality": "720p", "editor": false, "publish": false, "post": false, "own_rooms": 0}'
  end::jsonb;
$$;

create or replace function public.can(uid uuid, feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((public.plan_limits(public.plan_of(uid)) ->> feature)::boolean, false);
$$;

-- ---------------------------------------------------------------------------
-- Showreel esportati: ogni versione del reel esportata conta una volta al mese.
-- ---------------------------------------------------------------------------

create table public.exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  version int not null,
  quality text not null check (quality in ('720p', '1080p', '4K')),
  month date not null,
  created_at timestamptz not null default now(),
  unique (user_id, project_id, version, month)
);
create index exports_user_month_idx on public.exports (user_id, month);
alter table public.exports enable row level security;
create policy "export: lettura propria" on public.exports
  for select to authenticated using (user_id = (select auth.uid()));
-- Nessun inserimento diretto: si passa da start_export().

-- Uso del mese corrente (ora italiana).
create or replace function public.export_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'plan', public.plan_of(auth.uid()),
    'used', (select count(*) from public.exports e
             where e.user_id = auth.uid()
               and e.month = date_trunc('month', now() at time zone 'Europe/Rome')::date),
    'limit', public.plan_limits(public.plan_of(auth.uid())) -> 'reels_per_month'
  );
$$;

-- Da chiamare prima di esportare: controlla piano e quota e registra l'export.
create or replace function public.start_export(p_project uuid, p_version int, p_quality text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  pl text := public.plan_of(uid);
  lim jsonb := public.plan_limits(pl);
  m date := date_trunc('month', now() at time zone 'Europe/Rome')::date;
  used int;
  q_rank int := array_position(array['720p', '1080p', '4K'], p_quality);
begin
  if uid is null then
    raise exception 'Accedi per esportare.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projects where id = p_project and owner_id = uid) then
    raise exception 'Progetto non trovato.' using errcode = '42501';
  end if;
  if q_rank is null then
    raise exception 'Qualità non valida.' using errcode = '22023';
  end if;
  if q_rank > array_position(array['720p', '1080p', '4K'], lim ->> 'max_quality') then
    raise exception 'Il tuo piano esporta al massimo in %.', lim ->> 'max_quality' using errcode = 'P0001', hint = 'piano';
  end if;

  -- Riesportare la stessa versione non consuma un altro showreel.
  if exists (select 1 from public.exports
             where user_id = uid and project_id = p_project and version = p_version and month = m) then
    update public.exports set quality = p_quality
      where user_id = uid and project_id = p_project and version = p_version and month = m;
    return public.export_usage();
  end if;

  select count(*) into used from public.exports where user_id = uid and month = m;
  if lim -> 'reels_per_month' <> 'null'::jsonb and used >= (lim ->> 'reels_per_month')::int then
    raise exception 'Hai esportato % showreel su % questo mese.', used, lim ->> 'reels_per_month'
      using errcode = 'P0001', hint = 'piano';
  end if;

  insert into public.exports (user_id, project_id, version, quality, month)
    values (uid, p_project, p_version, p_quality, m);
  return public.export_usage();
end;
$$;

-- ---------------------------------------------------------------------------
-- Classifica: pubblica solo chi ha Pro o Studio (anche il caricamento del file).
-- ---------------------------------------------------------------------------

drop policy "vetrina: pubblicazione propria" on public.showcase;
create policy "vetrina: pubblicazione propria" on public.showcase
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.can((select auth.uid()), 'publish'));

drop policy "showcase bucket: caricamento proprio" on storage.objects;
create policy "showcase bucket: caricamento proprio" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'showcase'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.can((select auth.uid()), 'publish')
  );

-- ---------------------------------------------------------------------------
-- Discussioni: il Free legge, mette "mi piace" e vota, ma non scrive.
-- ---------------------------------------------------------------------------

drop policy "messaggi: scrittura propria" on public.messages;
create policy "messaggi: scrittura propria" on public.messages
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and public.can((select auth.uid()), 'post')
    and (audio_path is null or split_part(audio_path, '/', 1) = (select auth.uid())::text)
  );

-- ---------------------------------------------------------------------------
-- Coworking: tutti scrivono sulle lavagne esistenti; aprirne di nuove dipende dal piano.
-- Una lavagna "appartiene" a chi ci ha scritto la prima nota.
-- ---------------------------------------------------------------------------

create or replace function public.can_write_room(uid uuid, p_room text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_room = 'generale'
    or exists (select 1 from public.notes where room = p_room)
    or public.plan_limits(public.plan_of(uid)) -> 'own_rooms' = 'null'::jsonb
    or (
      select count(*) from (
        select distinct on (room) room, author_id from public.notes
        where room <> 'generale'
        order by room, created_at
      ) first_notes
      where first_notes.author_id = uid
    ) < (public.plan_limits(public.plan_of(uid)) ->> 'own_rooms')::int;
$$;

drop policy "note: creazione propria" on public.notes;
create policy "note: creazione propria" on public.notes
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_write_room((select auth.uid()), room));

-- ---------------------------------------------------------------------------
-- Amministrazione: elenco utenti e assegnazione dei piani, solo per gli amministratori.
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.admin_list_users()
returns table (id uuid, display_name text, email text, plan text, is_admin boolean, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo per amministratori.' using errcode = '42501';
  end if;
  return query
    select p.id, p.display_name, u.email::text, coalesce(p.plan::text, 'free'), p.is_admin, p.created_at, u.last_sign_in_at
    from public.profiles p join auth.users u on u.id = p.id
    order by p.created_at;
end;
$$;

create or replace function public.admin_set_plan(p_user uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo per amministratori.' using errcode = '42501';
  end if;
  if p_plan not in ('free', 'studente', 'pro', 'studio') then
    raise exception 'Piano non valido.' using errcode = '22023';
  end if;
  update public.profiles
    set plan = case when p_plan = 'free' then null else p_plan::public.plan end
    where id = p_user;
end;
$$;

-- Solo utenti registrati. plan_of/can/can_write_room servono alle policy, che girano con i permessi dell'utente.
revoke execute on function public.plan_of(uuid), public.can(uuid, text), public.can_write_room(uuid, text),
  public.export_usage(), public.start_export(uuid, int, text), public.is_admin(),
  public.admin_list_users(), public.admin_set_plan(uuid, text)
  from public, anon;
grant execute on function public.plan_of(uuid), public.can(uuid, text), public.can_write_room(uuid, text),
  public.export_usage(), public.start_export(uuid, int, text), public.is_admin(),
  public.admin_list_users(), public.admin_set_plan(uuid, text)
  to authenticated;
