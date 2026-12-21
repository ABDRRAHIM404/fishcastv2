'use client';

import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Spot } from '@/types/spot';
import type { Coordinates } from '@/lib/custom-points/grid';
import type { SavedPlace } from '@/lib/saved-places/saved-places';
import { useI18n } from '@/i18n/provider';

function MapLoading() {
  const { t } = useI18n();
  return (
    <div
      className="relative flex h-[60vh] min-h-[420px] w-full items-center justify-center overflow-hidden rounded-2xl border border-border/70 bg-background/60 shadow-premium"
      role="status"
      aria-label={t('map.loadingLabel')}
    >
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">{t('map.loading')}</p>
      </div>
    </div>
  );
}

/**
 * Lazy wrapper for the interactive Leaflet map. Leaflet depends on the DOM/window,
 * so we defer loading the map component until the /map page renders on the client.
 * ssr:false avoids server-side rendering issues.
 *
 * The placeholder matches the map container box (h-[60vh] / min-h-[420px],
 * rounded-2xl) so there is no layout shift when the map mounts.
 */
const FishingMap = dynamic(
  () => import('@/components/map/fishing-map').then((m) => m.FishingMap),
  {
    ssr: false,
    loading: () => <MapLoading />,
  }
);

export function LazyFishingMap({
  spots,
  className,
  onPick,
  picked,
  savedPlaces,
}: {
  spots: Spot[];
  className?: string;
  onPick?: (coords: Coordinates) => void;
  picked?: Coordinates | null;
  savedPlaces?: SavedPlace[];
}) {
  return (
    <FishingMap
      spots={spots}
      className={cn(className)}
      onPick={onPick}
      picked={picked}
      savedPlaces={savedPlaces}
    />
  );
}
