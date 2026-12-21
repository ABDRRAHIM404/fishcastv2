-- FishCast database security hardening (audit 2026-12-21, fix 1).
--
-- The 2026-07-27 hardening reset anon grants but left authenticated with
-- full privileges on every table, so RLS was the only barrier. This
-- migration narrows authenticated to exactly what the policies allow,
-- removes all client access to internal cache/snapshot tables, stops
-- anon/authenticated from calling the signup trigger function as an RPC,
-- pins search_path on the remaining trigger functions, and changes the
-- default privileges so future tables/functions in public are not
-- automatically fully granted to anon and authenticated.
--
-- service_role is untouched: trusted server cache reads/writes keep
-- working. Public reference reads (anon/authenticated SELECT) are kept.

begin;

-- Public reference data: read-only for both client roles.
revoke all privileges on table
  public.regions,
  public.spots,
  public.spot_photos,
  public.species,
  public.spot_species
from authenticated;

grant select on table
  public.regions,
  public.spots,
  public.spot_photos,
  public.species,
  public.spot_species
to authenticated;

-- Owner-only account data: exactly the operations the policies allow.
revoke all privileges on table
  public.profiles,
  public.favorites,
  public.community_reports
from authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, delete on table public.favorites to authenticated;
grant select, insert, update, delete on table public.community_reports
  to authenticated;

-- Internal caches and snapshots: server-only (service_role bypasses RLS).
revoke all privileges on table
  public.condition_snapshots,
  public.marine_cache,
  public.score_cache,
  public.marine_timeline_cache,
  public.ai_recommendations
from anon, authenticated;

-- The signup trigger function must not be callable as an RPC.
-- The auth trigger itself does not need these grants to fire.
revoke execute on function public.handle_new_user()
  from public, anon, authenticated;

-- Pin search_path on trigger functions (Supabase advisor 0011).
alter function public.set_updated_at() set search_path = public;
alter function public.spots_sync_geom() set search_path = public;

-- Root cause: default privileges granted everything on new public
-- tables/sequences/functions to anon and authenticated. Future objects
-- now start closed; each migration grants explicitly what it intends.
alter default privileges for role postgres in schema public
  revoke all privileges on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all privileges on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

commit;
