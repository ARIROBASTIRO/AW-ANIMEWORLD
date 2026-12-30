-- ANIME WORLD 0003: let a user delete their own profile.
-- Related rows (library, progress, history, lists, follows, notifications)
-- are removed automatically via ON DELETE CASCADE.
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete using (id = auth.uid());
