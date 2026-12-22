-- FishCast species name corrections (owner-confirmed 2026-12-22).
-- Local names were correct; English/scientific names were wrong for 4 rows:
--   اولاح awla7  Smooth Hound/Mustelus mustelus      -> Leerfish/Lichia amia
--   ابلاغ ablagh Striped Sea Bream/Lithognathus      -> Spotted Sea Bass/Dicentrarchus punctatus
--   الصنور sanour Comber/Serranus cabrilla           -> European Conger/Conger conger
--     (another European Conger row بوقة exists; both kept, local names differ)
--   ميرنا mirna  Wrasse/Labrus mixtus                -> European Hake/Merluccius merluccius
-- Pictures were replaced in storage under the same URLs.

begin;

update public.species set
  common_name = 'Leerfish',
  scientific_name = 'Lichia amia',
  description = 'The leerfish, called اولاح locally, is a deep-bodied silver predator with a steep blunt head and a strongly forked tail. It hunts mullet and other baitfish in the surf and around rocky points, especially in the warmer months, and fights hard on light tackle.'
where id = '33333333-0000-0000-0000-000000000022';

update public.species set
  common_name = 'Spotted Sea Bass',
  scientific_name = 'Dicentrarchus punctatus',
  description = 'The spotted sea bass, called ابلاغ, نبيرة or لولو locally, is a silver bass covered in small dark spots with a dark blotch on the gill cover. A strong surf predator of sandy beaches and estuary edges, most active at dawn and dusk on a rising tide.'
where id = '33333333-0000-0000-0000-000000000005';

update public.species set
  common_name = 'European Conger',
  scientific_name = 'Conger conger',
  description = 'The European conger, called الصنور or الفرخ locally, is a thick eel-like nocturnal predator that hides in rock crevices and harbour walls by day and hunts after dark. Powerful and prized, it needs strong tackle and a wire trace to avoid bite-offs.'
where id = '33333333-0000-0000-0000-000000000008';

update public.species set
  common_name = 'European Hake',
  scientific_name = 'Merluccius merluccius',
  description = 'The European hake, called ميرنا locally, is an elongated silvery fish with a large head and sharp teeth. It lives over deeper sandy and muddy ground and moves closer inshore at night to hunt small fish. A prized table fish along the Moroccan Atlantic coast.'
where id = '33333333-0000-0000-0000-000000000010';

update public.spot_species set notes = 'Spotted sea bass (ابلاغ) reliably present in the surf year-round.'
where species_id = '33333333-0000-0000-0000-000000000005' and notes like 'Striped bream%reliably%';
update public.spot_species set notes = 'Spotted sea bass (ابلاغ) in the clean surf.'
where species_id = '33333333-0000-0000-0000-000000000005' and notes like 'Striped bream%clean surf%';
update public.spot_species set notes = 'Leerfish (اولاح) active in summer.'
where species_id = '33333333-0000-0000-0000-000000000022' and notes like 'Smooth hound active%';
update public.spot_species set notes = 'Leerfish (اولاح) in the surf in summer.'
where species_id = '33333333-0000-0000-0000-000000000022' and notes like 'Smooth hound in the surf%';
update public.spot_species set notes = 'Conger (الصنور) in the rocky patches after dark.'
where species_id = '33333333-0000-0000-0000-000000000008' and notes like 'Comber%';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222140000', 'species_name_corrections')
on conflict (version) do nothing;

commit;
