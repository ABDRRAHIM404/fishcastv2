-- FishCast dead auth removal (audit 2026-12-21, fix 3, his decision).
--
-- The app has no login (favorites are local) and no code reads these
-- tables, yet email signup was open through the API. Remove the dead
-- account surface entirely; signup is disabled in Auth config alongside
-- this migration. The old schema remains in git history if accounts
-- are ever built properly.
--
-- Rows removed: profiles 2, favorites 1, community_reports 0,
-- condition_snapshots 0, auth users 2.

begin;

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

drop table if exists public.community_reports;
drop table if exists public.favorites;
drop table if exists public.profiles;
drop table if exists public.condition_snapshots;

delete from auth.users;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261221120000', 'drop_dead_auth_tables')
on conflict (version) do nothing;

commit;
