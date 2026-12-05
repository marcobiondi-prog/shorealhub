-- Lavagne del Coworking eliminabili: chi ha aperto la lavagna (autore della prima nota) e gli amministratori
-- possono cancellarne tutte le note, anche quelle degli altri. La lavagna «generale» non si elimina.
-- Da eseguire una volta nel pannello SQL di Supabase.

create or replace function public.room_owner(p_room text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select author_id from public.notes where room = p_room order by created_at limit 1;
$$;

revoke execute on function public.room_owner(text) from public, anon;
grant execute on function public.room_owner(text) to authenticated;

create policy "note: eliminazione della lavagna" on public.notes
  for delete to authenticated using (
    room <> 'generale'
    and ((select public.is_admin()) or public.room_owner(room) = (select auth.uid()))
  );
