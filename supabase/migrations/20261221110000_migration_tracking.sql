-- FishCast migration tracking (audit 2026-12-21, fix 3).
--
-- Migrations were applied manually (dashboard SQL), so the database had
-- no supabase_migrations.schema_migrations table and repo/DB could drift
-- silently. Every migration below was verified present in the live
-- database during the audit (tables, policies, grants, cache cleanup).
-- This creates the standard Supabase CLI tracking table and backfills
-- all applied migrations, including this one, so `supabase migration
-- list` / `db push` from now on see the true state.

begin;

create schema if not exists supabase_migrations;

create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text
);

insert into supabase_migrations.schema_migrations (version, name) values
  ('20260613090000', 'init_schema'),
  ('20260613090100', 'rls_policies'),
  ('20260614090000', 'phase3_spots_extend'),
  ('20260615090000', 'marine_cache'),
  ('20260616090000', 'marine_timeline_cache'),
  ('20260617090000', 'ai_recommendations'),
  ('20260727090000', 'harden_public_database_access'),
  ('20261221090000', 'security_grants_hardening'),
  ('20261221100000', 'cache_cleanup'),
  ('20261221110000', 'migration_tracking')
on conflict (version) do nothing;

commit;
