'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, LocateFixed, MapPin } from 'lucide-react';
import { LazyFishingMap } from '@/components/map/lazy-fishing-map';
import type { Spot } from '@/types/spot';
import { useI18n } from '@/i18n/provider';
import type { Coordinates } from '@/lib/custom-points/grid';
import { SavePlace } from '@/components/saved-places/save-place';
import {
  SavedPlacesList,
  useSavedPlaces,
} from '@/components/saved-places/saved-places-list';
import { useAuth } from '@/components/auth/auth-provider';

function conditionsHref(coords: Coordinates): string {
  const params = new URLSearchParams({
    lat: String(coords.latitude),
    lng: String(coords.longitude),
  });
  return `/forecast/custom?${params.toString()}`;
}

/**
 * Map + custom-point picking: tap anywhere or use GPS, view conditions,
 * and save the point with your own name (step 3, per account).
 */
export function MapExperience({ spots }: { spots: Spot[] }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { places } = useSavedPlaces();
  const [picked, setPicked] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const saveRef = useRef<HTMLDivElement>(null);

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
    <div className="space-y-4">
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-h3">{t('custom.pickTitle')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('custom.pickHint')}
          </p>
          {locationError ? (
            <p className="mt-2 text-sm text-destructive">
              {t('custom.locationError')}
            </p>
          ) : null}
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
      </section>

      <div className="relative">
        <LazyFishingMap
          spots={spots}
          onPick={setPicked}
          picked={picked}
          savedPlaces={places}
        />

        {picked ? (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[1100] flex justify-center">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl border border-border/70 bg-background/95 px-4 py-3 shadow-premium backdrop-blur">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <MapPin className="size-4 text-orange-500" aria-hidden />
                {t('custom.picked')}
                <span className="text-xs font-normal text-muted-foreground">
                  {t('custom.sameWithin1km')}
                </span>
              </p>
              <Link
                href={conditionsHref(picked)}
                className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                {t('custom.chooseSpot')}
              </Link>
              <button
                type="button"
                onClick={() =>
                  saveRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  })
                }
                className="rounded-full border border-border px-4 py-2 text-sm font-medium transition hover:border-primary/60"
              >
                {t('places.saveTitle')}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {picked ? (
        <div ref={saveRef}>
          <SavePlace coords={picked} nextPath={conditionsHref(picked)} />
        </div>
      ) : null}

      {user ? <SavedPlacesList /> : null}
    </div>
  );
}
