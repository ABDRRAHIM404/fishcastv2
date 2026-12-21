-- FishCast storage hygiene (audit 2026-12-21, fix 4).
--
-- Two public buckets existed with no size/MIME limits: an empty "SPOTS"
-- and "spot photos" holding one object (am9erss.png), which is the
-- Amkerss spot image. spot_photos was empty, so the gallery never saw it.
--
-- Delete the empty bucket, cap the real one (5 MB, images only), and
-- link the existing photo to its spot. No storage.objects policies are
-- added on purpose: public URLs keep working, but anon/authenticated
-- cannot list or write through the API; uploads stay service-role only.
-- The other five spot images and all species images are still hotlinked
-- from external sites; replacing them needs photos we have rights to,
-- which is a content decision, not a migration.

begin;

-- Storage tables block direct deletes unless explicitly allowed.
set local storage.allow_delete_query = 'true';

delete from storage.buckets
 where id = 'SPOTS'
   and not exists (select 1 from storage.objects where bucket_id = 'SPOTS');

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'spot photos';

insert into public.spot_photos (spot_id, url, position)
select s.id, s.image_url, 0
  from public.spots s
 where s.slug = 'massa'
   and s.image_url like '%/storage/v1/object/public/%'
   and not exists (
     select 1 from public.spot_photos p where p.spot_id = s.id
   );

insert into supabase_migrations.schema_migrations (version, name)
values ('20261221130000', 'storage_hygiene')
on conflict (version) do nothing;

commit;
