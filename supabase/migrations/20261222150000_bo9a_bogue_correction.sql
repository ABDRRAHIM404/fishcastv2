-- FishCast bo9a correction (owner-confirmed 2026-12-22).
-- بوقة bo9a was wrongly European Conger/Conger conger.
-- Real bo9a = Bogue / Boops boops: reddish-golden bream, large eye,
-- black spot at pectoral-fin base. Sanour row stays European Conger.
-- Picture was replaced in storage under the same URL.

begin;

update public.species set
  common_name = 'Bogue',
  scientific_name = 'Boops boops',
  description = 'The bogue, called بوقة locally, is a reddish-golden bream with a large eye, golden lines along its sides and a black spot at the base of the pectoral fin. It swims in schools over rocky and weedy ground close to shore and is caught on small baits and floats, often in numbers.',
  preferred_conditions = '{"wind_max_kmh":25,"wave_max_m":1.5,"time_of_day":["morning","afternoon","dusk"]}'::jsonb
where id = '33333333-0000-0000-0000-000000000037';

update public.spot_species set notes = 'Bogue (بوقة) schools over the rocky ground.'
where species_id = '33333333-0000-0000-0000-000000000037' and notes like 'Conger%';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222150000', 'bo9a_bogue_correction')
on conflict (version) do nothing;

commit;
