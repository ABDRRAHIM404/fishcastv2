-- Step 3: saved places per account.
-- Fishermen save a picked point with their own name for it, private to
-- their account. RLS owner-only; anon gets nothing.

begin;

-- Supersedes the abandoned per-device draft (migration 20261221200000,
-- applied by a cancelled build, 0 rows, never used by prod): owner
-- decided saved places are per account. Drop that empty table first.
drop table if exists public.saved_places;

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index saved_places_user_created_idx
  on public.saved_places (user_id, created_at desc);

alter table public.saved_places enable row level security;

create policy "saved_places_select_own"
  on public.saved_places for select
  to authenticated
  using (auth.uid() = user_id);

create policy "saved_places_insert_own"
  on public.saved_places for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "saved_places_update_own"
  on public.saved_places for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "saved_places_delete_own"
  on public.saved_places for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.saved_places from anon;
revoke all on public.saved_places from authenticated;
grant select, insert, update, delete on public.saved_places to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261221210000', 'saved_places')
on conflict (version) do nothing;

commit;
