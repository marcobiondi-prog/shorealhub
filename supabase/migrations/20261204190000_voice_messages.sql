-- Messaggi vocali nelle Discussioni: l'audio sta nel bucket privato `voice`, nella cartella dell'autore.
alter table public.messages
  add column audio_path text check (audio_path is null or char_length(audio_path) <= 300),
  add column audio_seconds real check (audio_seconds is null or audio_seconds between 0 and 600);

drop policy "messaggi: scrittura propria" on public.messages;
create policy "messaggi: scrittura propria" on public.messages
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and (audio_path is null or split_part(audio_path, '/', 1) = (select auth.uid())::text)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice', 'voice', false, 10485760, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac'])
on conflict (id) do nothing;

create policy "vocali: ascolto per utenti registrati" on storage.objects
  for select to authenticated using (bucket_id = 'voice');
create policy "vocali: caricamento nella propria cartella" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'voice' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "vocali: eliminazione dei propri" on storage.objects
  for delete to authenticated using (
    bucket_id = 'voice' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
