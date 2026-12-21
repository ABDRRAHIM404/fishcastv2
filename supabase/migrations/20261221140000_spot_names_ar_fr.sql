-- FishCast spot names/descriptions in Arabic and French
-- (audit 2026-12-21, fix 4). name_ar/description_ar and
-- name_fr/description_fr were null for all six spots; Arabic names
-- confirmed by the owner. Code wiring to read these fields by locale
-- is part of the repo step.

begin;

update public.spots set
  name_ar = 'أكلو',
  name_fr = 'Aglou',
  description_ar = 'شاطئ معروف قرب تزنيت، رماله واسعة وفيه تشكيلات صخرية قريبة. مناسب وسهل للمبتدئين في الصيد.',
  description_fr = 'Plage populaire près de Tiznit, au rivage sablonneux bordé de formations rocheuses. Accessible et adaptée aux pêcheurs débutants.'
where slug = 'aglou';

update public.spots set
  name_ar = 'الدويرة',
  name_fr = 'Douira',
  description_ar = 'جزء هادئ من الساحل داخل الحديقة الوطنية، رماله مختلطة بالصخور. ظروفه الهادئة مناسبة للصيادين متوسطي الخبرة.',
  description_fr = 'Tronçon de côte calme dans le parc national, sable mêlé de rochers. Ses conditions tranquilles conviennent aux pêcheurs de niveau intermédiaire.'
where slug = 'douira';

update public.spots set
  name_ar = 'أمقرس',
  name_fr = 'Amkerss',
  description_ar = 'جزء هادئ من الساحل بين سيدي أوساي وسيدي بولفضايل، رمال مفتوحة ومحيط وعر. أقل تطوراً من جيرانه ويمنح إحساساً بالعزلة على هذا الجزء من ساحل سوس ماسة.',
  description_fr = 'Tronçon de côte calme entre Sidi Ouassay et Sidi Boulfdail, sable ouvert et environnement accidenté. Moins développé que ses voisins, il offre un sentiment d''isolement sur cette partie du littoral de Souss-Massa.'
where slug = 'massa';

update public.spots set
  name_ar = 'سيدي بولفضايل',
  name_fr = 'Sidi Boulfdail',
  description_ar = 'شاطئ جنوبي بعيد، رماله طويلة ومفتوحة وأمواجه قوية. الظروف المكشوفة ترفع صعوبته الفعلية.',
  description_fr = 'Plage du sud isolée, longue bande de sable ouverte et houle soutenue. Les conditions exposées augmentent sa difficulté réelle.'
where slug = 'sidi-boulfdail';

update public.spots set
  name_ar = 'سيدي الرباط',
  name_fr = 'Sidi R''bat',
  description_ar = 'شاطئ واسع عند مدخل حديقة سوس ماسة الوطنية، قرب مصب وادي ماسة. الوصول إليه سهل وهو نقطة بداية جيدة للصيد من الشاطئ.',
  description_fr = 'Large plage à l''entrée du parc national de Souss-Massa, près de l''embouchure de l''oued Massa. Accès facile, bon point de départ pour la pêche du bord.'
where slug = 'sidi-rbat';

update public.spots set
  name_ar = 'تيفنيت',
  name_fr = 'Tifnit',
  description_ar = 'قرية صيد تقليدية فيها نتوءات صخرية وأمواج. مجزية للصيادين ذوي الخبرة، لكن الصخور وانتفاخ البحر يتطلبان الحذر.',
  description_fr = 'Village de pêche traditionnel aux affleurements rocheux et à la houle marquée. Récompensant pour les pêcheurs expérimentés, mais les rochers et la houle demandent de la prudence.'
where slug = 'tifnit';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261221140000', 'spot_names_ar_fr')
on conflict (version) do nothing;

commit;
