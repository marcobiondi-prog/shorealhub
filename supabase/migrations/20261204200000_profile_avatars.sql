-- Foto profilo reale: con l'accesso Google la foto arriva in avatar_url o picture.
-- La colonna è scritta solo dal database (trigger), mai dal browser: nessun utente può impostare URL arbitrari.

alter table public.profiles add column avatar_url text;

-- Accetta solo indirizzi https, di lunghezza ragionevole.
create or replace function public.avatar_from_meta(meta jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when u ~ '^https://' and length(u) <= 1000 then u end
  from (select coalesce(nullif(meta ->> 'avatar_url', ''), nullif(meta ->> 'picture', '')) as u) s;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(new.email, '@', 1)
    ), 80),
    public.avatar_from_meta(new.raw_user_meta_data)
  );
  return new;
end;
$$;

-- A ogni accesso Google i metadati vengono aggiornati: la foto segue quella dell'account.
create or replace function public.sync_user_avatar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text := public.avatar_from_meta(new.raw_user_meta_data);
begin
  if url is not null then
    update public.profiles set avatar_url = url where id = new.id and avatar_url is distinct from url;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_meta_updated
  after update of raw_user_meta_data on auth.users
  for each row execute function public.sync_user_avatar();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_user_avatar() from public, anon, authenticated;

-- Utenti già registrati con Google.
update public.profiles p
set avatar_url = public.avatar_from_meta(u.raw_user_meta_data)
from auth.users u
where u.id = p.id and public.avatar_from_meta(u.raw_user_meta_data) is not null;
