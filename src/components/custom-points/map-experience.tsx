'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, LocateFixed, MapPin } from 'lucide-react';
import { LazyFishingMap } from '@/components/map/lazy-fishing-map';
import type { Spot } from '@/types/spot';
import { useI18n } from '@/i18n/provider';
import { formatCoordinates, type Coordinates } from '@/lib/custom-points/grid';

function conditionsHref(coords: Coordinates): string {
  const params = new URLSearchParams({
    lat: String(coords.latitude),
    lng: String(coords.longitude),
  });
  return `/forecast/custom?${params.toString()}`;
}

/**
 * Map + custom-point picking (step 1): tap anywhere or use GPS, then
 * view conditions for that point. Saving/naming places comes later
 * with accounts — not in this step.
 */
export function MapExperience({ spots }: { spots: Spot[] }) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);

  function nearMe() {
    if (!navigator.geolocation) {
      setLocationError(true);
      return;
    }
    setLocating(true);
    setLocationError(false);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setPicked({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {
        setLocating(false);
        setLocationError(true);
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }

  return (
    <div className="space-y-5">
      <LazyFishingMap spots={spots} onPick={setPicked} picked={picked} />

      <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-h3">{t('custom.pickTitle')}</h2>
            <p className="text-sm text-muted-foreground">
              {t('custom.pickHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={nearMe}
            disabled={locating}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium transition hover:border-primary/60 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <LocateFixed className="size-4" aria-hidden />
            )}
            {locating ? t('custom.locating') : t('custom.nearMe')}
          </button>
        </div>

        {locationError ? (
          <p className="mt-3 text-sm text-destructive">
            {t('custom.locationError')}
          </p>
        ) : null}

        {picked ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm">
              <MapPin className="size-4 text-primary" aria-hidden />
              <span className="font-medium">{t('custom.picked')}:</span>
              <span className="tabular-nums">
                {formatCoordinates(picked)}
              </span>
            </p>
            <Link
              href={conditionsHref(picked)}
              className="rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              {t('custom.viewConditions')}
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
