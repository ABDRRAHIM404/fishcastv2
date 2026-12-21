-- FishCast expired-cache cleanup (audit 2026-12-21, fix 2).
--
-- All cache rows were expired (TTLs are 30-60 minutes) and nothing ever
-- deleted them: marine_timeline_cache alone held 125 expired rows /
-- 61 MB of the 82 MB database. The app already ignores expired rows, so
-- deleting them changes nothing for visitors.
--
-- This migration adds cleanup_expired_cache(), runs it once, and
-- schedules it daily with pg_cron so expired rows cannot pile up again.

begin;

create or replace function public.cleanup_expired_cache()
returns void
language plpgsql
set search_path = public
as $$
begin
  delete from public.marine_timeline_cache where expires_at < now();
  delete from public.marine_cache          where expires_at < now();
  delete from public.ai_recommendations    where expires_at < now();
  -- score_cache has no expires_at; its TTL is 30 minutes in code.
  -- Keep a 1-day buffer so cleanup never races a fresh computation.
  delete from public.score_cache
   where computed_at < now() - interval '1 day';
end;
$$;

revoke execute on function public.cleanup_expired_cache()
  from public, anon, authenticated;

select public.cleanup_expired_cache();

create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('fishcast-cache-cleanup');
exception
  when others then
    null; -- job did not exist yet
end;
$$;

select cron.schedule(
  'fishcast-cache-cleanup',
  '17 3 * * *',
  $$select public.cleanup_expired_cache()$$
);

commit;
