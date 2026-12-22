import type { Locale } from '@/i18n/config';
import type { ForecastSpotIdentity } from '@/lib/forecast/ui/types';
import type { Spot } from '@/types/spot';

/** Repository rows call this spot Massa; the public product name is Amkerss. */
export function publicSpotName(slug: string, name: string): string {
  return slug === 'massa' || slug === 'am9erss' ? 'Amkerss' : name;
}

type LocalizedSpotName = Pick<Spot, 'slug' | 'name' | 'nameAr' | 'nameFr'>;
type LocalizedSpotDescription = Pick<
  Spot,
  'description' | 'descriptionAr' | 'descriptionFr'
>;

/** Localized spot name, falling back to the public (Amkerss-mapped) name. */
export function localizedSpotName(spot: LocalizedSpotName, locale: Locale): string {
  if (locale === 'ar' && spot.nameAr) return spot.nameAr;
  if (locale === 'fr' && spot.nameFr) return spot.nameFr;
  return publicSpotName(spot.slug, spot.name);
}

/** Localized spot description, falling back to the English description. */
export function localizedSpotDescription(
  spot: LocalizedSpotDescription,
  locale: Locale
): string | null {
  if (locale === 'ar' && spot.descriptionAr) return spot.descriptionAr;
  if (locale === 'fr' && spot.descriptionFr) return spot.descriptionFr;
  return spot.description;
}

export function toForecastSpotIdentity(spot: Spot): ForecastSpotIdentity {
  return {
    id: spot.id,
    slug: spot.slug,
    name: spot.name,
    nameAr: spot.nameAr,
    nameFr: spot.nameFr,
    displayName: publicSpotName(spot.slug, spot.name),
  };
}
