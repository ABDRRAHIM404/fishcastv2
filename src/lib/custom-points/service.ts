import 'server-only';
import { fetchOpenMeteoForecast } from '@/lib/weather/client';
import { normalizeWeather } from '@/lib/weather/normalize';
import { normalizeWind } from '@/lib/wind/normalize';
import { fetchOpenMeteoMarine } from '@/lib/waves/client';
import { normalizeWaves } from '@/lib/waves/normalize';
import { normalizeTides } from '@/lib/tides/normalize';
import { calculateAstronomy } from '@/lib/daylight/solar';
import {
  fetchHourlyForecast,
  fetchHourlyMarine,
  type HourlyForecastSeries,
  type HourlyMarineSeries,
} from '@/lib/marine/forecast';
import type {
  AstronomyConditions,
  MarineSection,
  TideConditions,
  WaveConditions,
  WeatherConditions,
  WindConditions,
} from '@/types/marine';
import {
  gridKey,
  haversineKm,
  probePoints,
  roundToGrid,
  type Coordinates,
} from './grid';

/**
 * Custom-point conditions: CONDITIONS ONLY.
 *
 * A user-picked point has no verified local knowledge, so this response
 * deliberately contains no fishing score, no safety verdict, no
 * difficulty, no exposure, no species and no AI recommendation. Those
 * stay exclusive to the curated spots. Astronomy score-like fields
 * (solunar / time-of-day factors) are stripped for the same reason.
 */
export type CustomAstronomy = Omit<
  AstronomyConditions,
  'moonTransitScore' | 'timeOfDayScore'
>;

export interface CustomHourlyPoint {
  time: string;
  windSpeedKmh: number | null;
  windGustKmh: number | null;
  waveHeightM: number | null;
  swellHeightM: number | null;
  seaLevelM: number | null;
  temperatureC: number | null;
  precipitationMm: number | null;
}

export interface CustomConditions {
  requested: Coordinates;
  /** Grid-cell centre the data actually describes. */
  resolved: Coordinates;
  /** 0 when the tapped point already had marine data. */
  snappedKm: number;
  generatedAt: string;
  weather: MarineSection<WeatherConditions>;
  wind: MarineSection<WindConditions>;
  waves: MarineSection<WaveConditions>;
  tide: MarineSection<TideConditions>;
  astronomy: MarineSection<CustomAstronomy>;
  hourly: CustomHourlyPoint[];
}

export class TooFarFromCoastError extends Error {
  readonly code = 'too_far_from_coast';
  constructor() {
    super('No marine data near this point');
    this.name = 'TooFarFromCoastError';
  }
}

export interface CustomConditionsDeps {
  /** True when Open-Meteo Marine has data at the point (sea, not land). */
  hasMarineData: (coords: Coordinates) => Promise<boolean>;
  loadConditions: (
    coords: Coordinates,
    generatedAt: Date
  ) => Promise<
    Omit<CustomConditions, 'requested' | 'resolved' | 'snappedKm'>
  >;
  now: () => number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const SNAP_RINGS_KM = [2, 5, 10];
export const HOURLY_POINTS = 48;

async function defaultHasMarineData(coords: Coordinates): Promise<boolean> {
  const raw = await fetchOpenMeteoMarine(coords.latitude, coords.longitude);
  if (typeof raw.current?.wave_height === 'number') return true;
  return (raw.hourly?.wave_height ?? []).some(
    (v) => typeof v === 'number' && Number.isFinite(v)
  );
}

function section<T>(data: T, cachedAt: string): MarineSection<T> {
  return { status: 'ok', data, cachedAt };
}

function errorSection<T>(error: unknown): MarineSection<T> {
  return {
    status: 'error',
    message: error instanceof Error ? error.message : 'Unavailable',
  };
}

function buildHourly(
  forecast: HourlyForecastSeries | null,
  marine: HourlyMarineSeries | null
): CustomHourlyPoint[] {
  const times = forecast?.time?.length ? forecast.time : marine?.time ?? [];
  const seaLevelByTime = new Map(
    (marine?.seaLevelPoints ?? []).map((p) => [p.time, p.heightM])
  );
  const marineIndexByTime = new Map(
    (marine?.time ?? []).map((time, i) => [time, i])
  );
  return times.slice(0, HOURLY_POINTS).map((time, i) => {
    const mi = marineIndexByTime.get(time);
    return {
      time,
      windSpeedKmh: forecast?.windSpeedKmh[i] ?? null,
      windGustKmh: forecast?.windGustKmh[i] ?? null,
      waveHeightM: mi !== undefined ? marine?.waveHeightM[mi] ?? null : null,
      swellHeightM:
        mi !== undefined ? marine?.swellHeightM[mi] ?? null : null,
      seaLevelM: seaLevelByTime.get(time) ?? null,
      temperatureC: forecast?.temperatureC[i] ?? null,
      precipitationMm: forecast?.precipitationMm[i] ?? null,
    };
  });
}

async function defaultLoadConditions(
  coords: Coordinates,
  generatedAt: Date
): Promise<Omit<CustomConditions, 'requested' | 'resolved' | 'snappedKm'>> {
  const cachedAt = generatedAt.toISOString();
  const [forecastRaw, marineRaw, hourlyForecast, hourlyMarine] =
    await Promise.allSettled([
      fetchOpenMeteoForecast(coords.latitude, coords.longitude),
      fetchOpenMeteoMarine(coords.latitude, coords.longitude),
      fetchHourlyForecast(coords.latitude, coords.longitude),
      fetchHourlyMarine(coords.latitude, coords.longitude),
    ]);

  const weather: MarineSection<WeatherConditions> =
    forecastRaw.status === 'fulfilled'
      ? section(normalizeWeather(forecastRaw.value), cachedAt)
      : errorSection(forecastRaw.reason);
  const wind: MarineSection<WindConditions> =
    forecastRaw.status === 'fulfilled'
      ? section(normalizeWind(forecastRaw.value), cachedAt)
      : errorSection(forecastRaw.reason);
  const waves: MarineSection<WaveConditions> =
    marineRaw.status === 'fulfilled'
      ? section(normalizeWaves(marineRaw.value), cachedAt)
      : errorSection(marineRaw.reason);
  let tide: MarineSection<TideConditions>;
  if (marineRaw.status === 'fulfilled') {
    const normalized = normalizeTides(marineRaw.value);
    tide = normalized
      ? section(normalized, cachedAt)
      : errorSection(new Error('Modelled sea-level data is unavailable'));
  } else {
    tide = errorSection(marineRaw.reason);
  }

  const astronomyFull = calculateAstronomy(
    coords.latitude,
    coords.longitude,
    generatedAt
  );
  const { moonTransitScore, timeOfDayScore, ...astronomy } = astronomyFull;
  void moonTransitScore;
  void timeOfDayScore;

  return {
    generatedAt: cachedAt,
    weather,
    wind,
    waves,
    tide,
    astronomy: section(astronomy, cachedAt),
    hourly: buildHourly(
      hourlyForecast.status === 'fulfilled' ? hourlyForecast.value : null,
      hourlyMarine.status === 'fulfilled' ? hourlyMarine.value : null
    ),
  };
}

export function createCustomConditionsService(
  deps: CustomConditionsDeps = {
    hasMarineData: defaultHasMarineData,
    loadConditions: defaultLoadConditions,
    now: () => Date.now(),
  }
) {
  // In-memory grid-cell cache: nearby taps in one cell share one entry.
  // Per-instance on serverless, like the rate limiter; TTL matches the
  // existing 30-minute marine cache.
  const cache = new Map<
    string,
    { expiresAt: number; value: Promise<CustomConditions> }
  >();

  async function resolvePoint(
    requested: Coordinates
  ): Promise<{ resolved: Coordinates; snappedKm: number }> {
    const cell = roundToGrid(requested);
    if (await deps.hasMarineData(cell)) {
      return { resolved: cell, snappedKm: 0 };
    }
    for (const ringKm of SNAP_RINGS_KM) {
      const probes = probePoints(cell, ringKm);
      const results = await Promise.allSettled(
        probes.map(async (probe) => ({
          probe,
          ok: await deps.hasMarineData(probe),
        }))
      );
      const hits = results
        .filter(
          (r): r is PromiseFulfilledResult<{ probe: Coordinates; ok: boolean }> =>
            r.status === 'fulfilled' && r.value.ok
        )
        .map((r) => r.value.probe)
        .sort((a, b) => haversineKm(cell, a) - haversineKm(cell, b));
      const nearest = hits[0];
      if (nearest) {
        const resolved = roundToGrid(nearest);
        return {
          resolved,
          snappedKm: Math.round(haversineKm(requested, resolved) * 10) / 10,
        };
      }
    }
    throw new TooFarFromCoastError();
  }

  async function getCustomConditions(
    requested: Coordinates
  ): Promise<CustomConditions> {
    const key = gridKey(requested);
    const now = deps.now();
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) return cached.value;

    const value = (async () => {
      const { resolved, snappedKm } = await resolvePoint(requested);
      const rest = await deps.loadConditions(resolved, new Date(now));
      return { requested, resolved, snappedKm, ...rest };
    })();
    cache.set(key, { expiresAt: now + CACHE_TTL_MS, value });
    // Never cache failures (e.g. too-far-from-coast, provider outage).
    value.catch(() => {
      if (cache.get(key)?.value === value) cache.delete(key);
    });
    return value;
  }

  return { getCustomConditions };
}

const defaultService = createCustomConditionsService();

export function getCustomConditions(
  requested: Coordinates
): Promise<CustomConditions> {
  return defaultService.getCustomConditions(requested);
}
