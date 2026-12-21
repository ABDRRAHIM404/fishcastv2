/** Coordinate helpers for custom (user-picked) points. */

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Grid cell size in degrees (~1.1 km). Nearby taps share one cache entry. */
export const GRID_STEP_DEGREES = 0.01;

export function isValidCoordinates(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Parse + validate lat/lng query params. Returns null when invalid. */
export function parseCoordinates(
  latParam: string | null,
  lngParam: string | null
): Coordinates | null {
  if (latParam === null || lngParam === null) return null;
  if (latParam.trim() === '' || lngParam.trim() === '') return null;
  const latitude = Number(latParam);
  const longitude = Number(lngParam);
  if (!isValidCoordinates(latitude, longitude)) return null;
  return { latitude, longitude };
}

function roundToStep(value: number): number {
  // Avoid -0 so grid keys and labels stay clean.
  const rounded = Math.round(value / GRID_STEP_DEGREES) * GRID_STEP_DEGREES;
  return Math.round(rounded * 100) / 100 + 0;
}

/** Snap coordinates to the centre of their grid cell. */
export function roundToGrid(coords: Coordinates): Coordinates {
  return {
    latitude: roundToStep(coords.latitude),
    longitude: roundToStep(coords.longitude),
  };
}

export function gridKey(coords: Coordinates): string {
  const cell = roundToGrid(coords);
  return `${cell.latitude.toFixed(2)},${cell.longitude.toFixed(2)}`;
}

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Probe points at `distanceKm` from the origin in 8 compass directions,
 * used to snap an inland tap to the nearest point with marine data.
 */
export function probePoints(
  origin: Coordinates,
  distanceKm: number
): Coordinates[] {
  const latStep = distanceKm / 111.32;
  const lngStep =
    distanceKm /
    (111.32 * Math.max(0.1, Math.cos((origin.latitude * Math.PI) / 180)));
  const points: Coordinates[] = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    points.push({
      latitude: origin.latitude + Math.cos(angle) * latStep,
      longitude: origin.longitude + Math.sin(angle) * lngStep,
    });
  }
  return points.filter((p) => isValidCoordinates(p.latitude, p.longitude));
}

export function formatCoordinates(coords: Coordinates): string {
  return `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`;
}
