-- Canali delle Discussioni gestiti dagli amministratori (profiles.is_admin): crearli, rinominarli ed eliminarli.
-- Eliminando un canale spariscono anche i suoi messaggi (messages.channel_id ... on delete cascade).
-- Da eseguire una volta nel pannello SQL di Supabase.

alter table public.channels
  add constraint channels_id_formato check (char_length(id) between 1 and 40 and id = lower(id) and id !~ '\s'),
  add constraint channels_topic_lunghezza check (char_length(topic) <= 120);

create policy "canali: creazione per amministratori" on public.channels
  for insert to authenticated with check ((select public.is_admin()));
create policy "canali: modifica per amministratori" on public.channels
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "canali: eliminazione per amministratori" on public.channels
  for delete to authenticated using ((select public.is_admin()));

grant insert, update, delete on public.channels to authenticated;
