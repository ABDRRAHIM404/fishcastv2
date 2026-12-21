import type { Metadata } from 'next';
import { PageTransition } from '@/components/shared/motion';
import { CustomConditionsView } from '@/components/custom-points/custom-conditions';
import { parseCoordinates } from '@/lib/custom-points/grid';
import { parsePlaceNameParam } from '@/lib/saved-places/saved-places';
import { createTranslator } from '@/i18n/dictionaries';
import { getRequestLocale } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getRequestLocale());
  const title = t('custom.title');
  const description = t('custom.conditionsOnly');
  return { title, description, openGraph: { title, description } };
}

export default async function CustomForecastPage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string; lng?: string; name?: string }>;
}) {
  const params = await searchParams;
  const coords = parseCoordinates(params.lat ?? null, params.lng ?? null);
  const placeName = parsePlaceNameParam(params.name ?? null);
  const t = createTranslator(await getRequestLocale());

  return (
    <PageTransition className="space-y-5">
      {coords ? (
        <CustomConditionsView
          latitude={coords.latitude}
          longitude={coords.longitude}
          placeName={placeName}
        />
      ) : (
        <p className="rounded-2xl border border-border/60 p-5 text-sm">
          {t('custom.pickFirst')}
        </p>
      )}
    </PageTransition>
  );
}
