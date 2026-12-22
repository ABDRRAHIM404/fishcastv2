/**
 * Moon phase, illumination, moonrise/moonset by astronomy math only
 * (standard low-precision algorithms, SunCalc-style). No external API.
 * Accuracy: illumination within ~1%, rise/set within a few minutes —
 * enough for a fishing page, not navigation.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;

function toJulian(date: Date): number {
  return date.getTime() / DAY_MS - 0.5 + J1970;
}
function fromJulian(j: number): Date {
  return new Date((j + 0.5 - J1970) * DAY_MS);
}
function toDays(date: Date): number {
  return toJulian(date) - J2000;
}

const OBLIQUITY = RAD * 23.4397;

function rightAscension(l: number, b: number): number {
  return Math.atan2(
    Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
    Math.cos(l)
  );
}
function declination(l: number, b: number): number {
  return Math.asin(
    Math.sin(b) * Math.cos(OBLIQUITY) +
      Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)
  );
}
function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}
function altitude(h: number, phi: number, dec: number): number {
  return Math.asin(
    Math.sin(phi) * Math.sin(dec) +
      Math.cos(phi) * Math.cos(dec) * Math.cos(h)
  );
}

function sunCoords(d: number): { ra: number; dec: number } {
  const m = RAD * (357.5291 + 0.98560028 * d);
  const c =
    RAD *
    (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const l = m + c + RAD * 102.9372 + Math.PI;
  return { ra: rightAscension(l, 0), dec: declination(l, 0) };
}

function moonCoords(d: number): { ra: number; dec: number; dist: number } {
  const l = RAD * (218.316 + 13.176396 * d);
  const m = RAD * (134.963 + 13.064993 * d);
  const f = RAD * (93.272 + 13.22935 * d);
  const lng = l + RAD * 6.289 * Math.sin(m);
  const lat = RAD * 5.128 * Math.sin(f);
  const dist = 385001 - 20905 * Math.cos(m);
  return { ra: rightAscension(lng, lat), dec: declination(lng, lat), dist };
}

export type MoonPhaseName =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

export interface MoonInfo {
  /** Normalized phase [0 = new, 0.5 = full, 1 = new]. */
  phase: number;
  /** Illuminated fraction of the disc, 0–100. */
  illuminationPct: number;
  phaseName: MoonPhaseName;
}

const PHASE_NAMES: MoonPhaseName[] = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
];

export function moonInfo(date: Date): MoonInfo {
  const d = toDays(date);
  const sun = sunCoords(d);
  const moon = moonCoords(d);
  const phi = Math.acos(
    Math.sin(sun.dec) * Math.sin(moon.dec) +
      Math.cos(sun.dec) * Math.cos(moon.dec) * Math.cos(sun.ra - moon.ra)
  );
  // phi is the Sun–Moon elongation: 0 at new moon, π at full.
  const illumination = (1 - Math.cos(phi)) / 2;
  // Phase from synodic age since a known new moon (2000-01-06 18:14 UTC).
  const SYNODIC_DAYS = 29.530588853;
  const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14);
  const ageDays = (date.getTime() - NEW_MOON_EPOCH_MS) / DAY_MS;
  const phase =
    (((ageDays / SYNODIC_DAYS) % 1) + 1) % 1;
  const index = Math.floor(((phase + 1 / 16) % 1) * 8);
  return {
    phase,
    illuminationPct: Math.round(illumination * 1000) / 10,
    phaseName: PHASE_NAMES[index]!,
  };
}

export interface MoonTimes {
  rise: string | null;
  set: string | null;
}

/**
 * Moonrise/moonset on the given local calendar date at lat/lng.
 * `dateKey` is YYYY-MM-DD in Africa/Casablanca; the search window is that
 * local day (UTC+1 year-round in Morocco except Ramadan shifts, which move
 * the window by an hour — rise/set are still found, labelled by clock time).
 */
export function moonTimes(
  dateKey: string,
  latitude: number,
  longitude: number
): MoonTimes {
  const [year, month, day] = dateKey.split('-').map(Number);
  if (![year, month, day, latitude, longitude].every(Number.isFinite)) {
    return { rise: null, set: null };
  }
  // Local midnight approx (UTC+1). Search the following 24h in 10-min steps,
  // refine crossings by interpolation. Moon altitude threshold +0.133°
  // accounts for refraction/parallax (standard value).
  const startMs = Date.UTC(year!, month! - 1, day!) - 3600_000;
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const threshold = RAD * 0.133;
  const altAt = (ms: number): number => {
    const date = new Date(ms);
    const d = toDays(date);
    const moon = moonCoords(d);
    const h = siderealTime(d, lw) - moon.ra;
    // Parallax correction for the Moon's closeness.
    return altitude(h, phi, moon.dec) + RAD * (0.017 * Math.cos(h));
  };
  let rise: number | null = null;
  let set: number | null = null;
  const stepMs = 10 * 60_000;
  let prevMs = startMs;
  let prevAlt = altAt(prevMs) - threshold;
  for (let ms = startMs + stepMs; ms <= startMs + DAY_MS; ms += stepMs) {
    const alt = altAt(ms) - threshold;
    if (prevAlt < 0 && alt >= 0 && rise === null) {
      rise = prevMs + (stepMs * -prevAlt) / (alt - prevAlt);
    }
    if (prevAlt >= 0 && alt < 0 && set === null) {
      set = prevMs + (stepMs * prevAlt) / (prevAlt - alt);
    }
    prevMs = ms;
    prevAlt = alt;
  }
  return {
    rise: rise !== null ? new Date(rise).toISOString() : null,
    set: set !== null ? new Date(set).toISOString() : null,
  };
}

export { fromJulian as _fromJulianForTest };
