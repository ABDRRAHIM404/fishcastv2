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
import { productDateKey } from '@/lib/time/casablanca';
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
 * difficulty, no exposure, no species. Those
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

export interface CustomBestWindow {
  start: string;
  end: string;
  avgWindKmh: number | null;
  avgGustKmh: number | null;
  avgWaveHeightM: number | null;
  avgSwellHeightM: number | null;
}

export interface CustomDailySummary {
  date: string;
  windMinKmh: number | null;
  windMaxKmh: number | null;
  gustMaxKmh: number | null;
  waveMaxM: number | null;
  swellMaxM: number | null;
  temperatureMinC: number | null;
  temperatureMaxC: number | null;
  precipitationMm: number | null;
  bestWindow: CustomBestWindow | null;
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
  bestWindow: CustomBestWindow | null;
  daily: CustomDailySummary[];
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
export const HOURLY_POINTS = 7 * 24;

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


function avg(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}
function minOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return nums.length ? Math.min(...nums) : null;
}
function maxOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return nums.length ? Math.max(...nums) : null;
}

/** Internal calmness ranking only — never exposed as a score. */
function hourPenalty(point: CustomHourlyPoint): number {
  let penalty = 0;
  penalty += point.windSpeedKmh === null ? 0.5 : point.windSpeedKmh / 30;
  penalty += point.windGustKmh === null ? 0.25 : point.windGustKmh / 60;
  penalty += point.waveHeightM === null ? 0.5 : point.waveHeightM * 1.2;
  penalty += point.swellHeightM === null ? 0.25 : point.swellHeightM;
  penalty += (point.precipitationMm ?? 0) * 2;
  return penalty;
}

const WINDOW_HOURS = 3;

export function bestWindowForHours(
  hours: CustomHourlyPoint[],
  notBeforeMs = 0
): CustomBestWindow | null {
  let best: { points: CustomHourlyPoint[]; penalty: number } | null = null;
  for (let i = 0; i + WINDOW_HOURS <= hours.length; i += 1) {
    const points = hours.slice(i, i + WINDOW_HOURS);
    if (new Date(points[0]!.time).getTime() + 3600_000 <= notBeforeMs) continue;
    const withData = points.filter(
      (point) => point.windSpeedKmh !== null || point.waveHeightM !== null
    ).length;
    if (withData < 2) continue;
    const penalty = points.reduce((sum, point) => sum + hourPenalty(point), 0);
    if (!best || penalty < best.penalty) best = { points, penalty };
  }
  if (!best) return null;
  const start = best.points[0]!.time;
  const end = new Date(
    new Date(best.points[best.points.length - 1]!.time).getTime() + 3600_000
  ).toISOString();
  return {
    start,
    end,
    avgWindKmh: avg(best.points.map((point) => point.windSpeedKmh)),
    avgGustKmh: avg(best.points.map((point) => point.windGustKmh)),
    avgWaveHeightM: avg(best.points.map((point) => point.waveHeightM)),
    avgSwellHeightM: avg(best.points.map((point) => point.swellHeightM)),
  };
}

export function summarizeDaily(
  hourly: CustomHourlyPoint[]
): CustomDailySummary[] {
  const byDate = new Map<string, CustomHourlyPoint[]>();
  for (const point of hourly) {
    let date: string;
    try {
      date = productDateKey(point.time);
    } catch {
      continue;
    }
    const list = byDate.get(date) ?? [];
    list.push(point);
    byDate.set(date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 7)
    .map(([date, hours]) => ({
      date,
      windMinKmh: minOf(hours.map((h) => h.windSpeedKmh)),
      windMaxKmh: maxOf(hours.map((h) => h.windSpeedKmh)),
      gustMaxKmh: maxOf(hours.map((h) => h.windGustKmh)),
      waveMaxM: maxOf(hours.map((h) => h.waveHeightM)),
      swellMaxM: maxOf(hours.map((h) => h.swellHeightM)),
      temperatureMinC: minOf(hours.map((h) => h.temperatureC)),
      temperatureMaxC: maxOf(hours.map((h) => h.temperatureC)),
      precipitationMm: (() => {
        const nums = hours
          .map((h) => h.precipitationMm)
          .filter((v): v is number => v !== null && Number.isFinite(v));
        return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
      })(),
      bestWindow: bestWindowForHours(hours),
    }));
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

  // Marine series includes past_days=1; keep today onward only.
  const todayKey = productDateKey(generatedAt);
  const hourly = buildHourly(
    hourlyForecast.status === 'fulfilled' ? hourlyForecast.value : null,
    hourlyMarine.status === 'fulfilled' ? hourlyMarine.value : null
  )
    .filter((point) => {
      try {
        return productDateKey(point.time) >= todayKey;
      } catch {
        return false;
      }
    })
    .slice(0, HOURLY_POINTS);
  const daily = summarizeDaily(hourly);
  const todayHours = hourly.filter((point) => {
    try {
      return productDateKey(point.time) === productDateKey(generatedAt);
    } catch {
      return false;
    }
  });
  return {
    generatedAt: cachedAt,
    weather,
    wind,
    waves,
    tide,
    astronomy: section(astronomy, cachedAt),
    hourly,
    bestWindow:
      bestWindowForHours(todayHours, generatedAt.getTime()) ??
      daily[0]?.bestWindow ??
      null,
    daily,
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
