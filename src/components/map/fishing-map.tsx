'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPinned } from 'lucide-react';
import { MAP_CONFIG } from '@/config/map';
import type { Spot } from '@/types/spot';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/provider';
import { spotTypeLabel } from '@/i18n/presentation';
import { localizedSpotName } from '@/lib/forecast-ui/spots';
import type { Coordinates } from '@/lib/custom-points/grid';
import {
  savedPlaceHref,
  type SavedPlace,
} from '@/lib/saved-places/saved-places';

interface FishingMapProps {
  spots: Spot[];
  className?: string;
  /** Called when the user taps anywhere on the map to pick a point. */
  onPick?: (coords: Coordinates) => void;
  picked?: Coordinates | null;
  /** The signed-in user's own named places, shown as amber pins. */
  savedPlaces?: SavedPlace[];
}

/** Picked point: big orange teardrop with a pulsing ring, unmistakable
 * next to the blue spot pins and amber saved ★ pins. */
const pickedIcon = L.divIcon({
  className: '',
  html:
    '<style>@keyframes fishcast-picked-pulse{0%{transform:scale(.55);opacity:.85}100%{transform:scale(1.9);opacity:0}}</style>' +
    '<div style="position:relative;width:38px;height:46px">' +
    '<div style="position:absolute;left:50%;bottom:0;width:34px;height:34px;margin-left:-17px;border-radius:9999px;background:rgba(249,115,22,.45);animation:fishcast-picked-pulse 1.4s ease-out infinite"></div>' +
    '<div style="position:absolute;left:50%;top:0;width:32px;height:32px;margin-left:-16px;background:#f97316;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center">' +
    '<div style="width:11px;height:11px;border-radius:9999px;background:#fff"></div>' +
    '</div></div>',
  iconSize: [38, 46],
  iconAnchor: [19, 44],
});

const savedPlaceIcon = L.divIcon({
  className: '',
  html: '<div style="width:26px;height:26px;border-radius:9999px;background:#f59e0b;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;line-height:1">★</div>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

function PickHandler({ onPick }: { onPick?: (coords: Coordinates) => void }) {
  useMapEvents({
    click(event) {
      onPick?.({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    },
  });
  return null;
}

function FlyToPicked({ picked }: { picked?: Coordinates | null }) {
  const map = useMap();
  useEffect(() => {
    if (picked) {
      // Zoom in enough that the 1 km same-conditions circle around the
      // pin is clearly visible (at the regional zoom it is a tiny dot).
      // Never zoom out if the user is already closer than that.
      map.flyTo(
        [picked.latitude, picked.longitude],
        Math.max(map.getZoom(), 13),
        { duration: 0.8 }
      );
    }
  }, [map, picked]);
  return null;
}

function SpotBounds({ spots }: { spots: Spot[] }) {
  const map = useMap();

  useEffect(() => {
    if (spots.length <= 1) return;

    const bounds = L.latLngBounds(
      spots.map((spot) => [spot.latitude, spot.longitude] as [number, number])
    );

    map.fitBounds(bounds, {
      padding: [MAP_CONFIG.fitBoundsPadding, MAP_CONFIG.fitBoundsPadding],
      maxZoom: 11,
      animate: false,
    });
  }, [map, spots]);

  return null;
}

function configureLeafletIconDefaults() {
  delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;

  L.Icon.Default.mergeOptions({
    iconRetinaUrl: new URL('leaflet/dist/images/marker-icon-2x.png', import.meta.url).href,
    iconUrl: new URL('leaflet/dist/images/marker-icon.png', import.meta.url).href,
    shadowUrl: new URL('leaflet/dist/images/marker-shadow.png', import.meta.url).href,
  });
}

export function FishingMap({
  spots,
  className,
  onPick,
  picked,
  savedPlaces = [],
}: FishingMapProps) {
  const { locale, t } = useI18n();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    configureLeafletIconDefaults();
    setIsReady(true);
  }, []);

  const markers = useMemo(
    () =>
      spots.map((spot) => (
        <Marker key={spot.id} position={[spot.latitude, spot.longitude]}>
          <Popup>
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{localizedSpotName(spot, locale)}</p>
              <p className="text-muted-foreground">{spotTypeLabel(t, spot.spotType)}</p>
              <a className="text-primary underline" href={`/spots/${spot.slug}`}>
                {t('map.viewSpot')}
              </a>
            </div>
          </Popup>
        </Marker>
      )),
    [spots, locale, t]
  );

  return (
    <div
      className={cn(
        'relative h-[60vh] min-h-[420px] w-full overflow-hidden rounded-2xl border border-border/70 shadow-premium',
        className
      )}
    >
      <MapContainer
        center={MAP_CONFIG.center}
        zoom={MAP_CONFIG.zoom}
        minZoom={MAP_CONFIG.minZoom}
        maxZoom={MAP_CONFIG.maxZoom}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {spots.length > 1 && !picked ? <SpotBounds spots={spots} /> : null}
        <PickHandler onPick={onPick} />
        <FlyToPicked picked={picked} />
        {markers}
        {savedPlaces.map((place) => (
          <Marker
            key={place.id}
            position={[place.latitude, place.longitude]}
            icon={savedPlaceIcon}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">{place.name}</p>
                <a className="text-primary underline" href={savedPlaceHref(place)}>
                  {t('places.viewConditions')}
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
        {picked ? (
          <>
            <Circle
              center={[picked.latitude, picked.longitude]}
              radius={1000}
              pathOptions={{
                color: '#f97316',
                weight: 2,
                fillColor: '#f97316',
                fillOpacity: 0.12,
              }}
            />
            <Marker
              position={[picked.latitude, picked.longitude]}
              icon={pickedIcon}
              zIndexOffset={1000}
            />
          </>
        ) : null}
      </MapContainer>

      {!isReady ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/80 backdrop-blur-sm">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">{t('map.loading')}</p>
        </div>
      ) : null}

      {isReady && spots.length === 0 ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/90 p-6 text-center">
          <MapPinned className="size-6 text-muted-foreground" />
          <p className="max-w-sm text-sm text-muted-foreground">
            {t('map.empty')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
