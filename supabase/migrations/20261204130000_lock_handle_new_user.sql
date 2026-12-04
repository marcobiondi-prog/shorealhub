-- handle_new_user serve solo al trigger su auth.users: non deve essere chiamabile via API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
