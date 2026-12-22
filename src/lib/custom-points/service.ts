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
  windDirectionDeg: number | null;
  wavePeriodS: number | null;
  swellPeriodS: number | null;
  pressureMb: number | null;
  cloudCoverPct: number | null;
}

export type BestWindowProblem =
  | 'bigSwell'
  | 'strongWind'
  | 'flatSea'
  | 'awayFromHighTide';

export interface CustomBestWindow {
  start: string;
  end: string;
  avgWindKmh: number | null;
  avgGustKmh: number | null;
  avgWaveHeightM: number | null;
  avgSwellHeightM: number | null;
  /** High tide nearest the window midpoint, when tide data exists. */
  highTideTime: string | null;
  /** 'leastBad' when even the best window has big swell or strong wind. */
  quality: 'good' | 'leastBad';
  problems: BestWindowProblem[];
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
/** Past 24h (scrubber) + 7 forecast days. */
export const HOURLY_POINTS = 8 * 24;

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
      windDirectionDeg: forecast?.windDirectionDeg[i] ?? null,
      wavePeriodS: mi !== undefined ? marine?.wavePeriodS[mi] ?? null : null,
      swellPeriodS:
        mi !== undefined ? marine?.swellPeriodS[mi] ?? null : null,
      pressureMb: forecast?.pressureMb[i] ?? null,
      cloudCoverPct: forecast?.cloudCoverPct[i] ?? null,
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

/**
 * Rule-based best window (owner model, verified): moving water around
 * high tide ±2h, moderate swell 0.5–1.5 m (not flat, not big), light
 * wind <20 km/h. Internal ranking only — never exposed as a score.
 *
 * Per-hour penalty weights:
 * - Tide: distance d hours to nearest high tide. d≤2 → d×0.15 (≤0.3);
 *   beyond → 0.3+(d−2)×0.35, so slack low water (~6h) ≈1.7.
 *   No tide data → 0.6 neutral.
 * - Swell s (wave height as fallback): 0.5–1.5 ideal → 0.1×|s−1|;
 *   flat s<0.5 → 0.25+(0.5−s)×0.8; big s>1.5 → (s−1.5)×1.6, plus
 *   (s−2.5)×2 beyond 2.5 m. Missing → 0.5.
 * - Wind w: ≤20 → w/40 (≤0.5); above → 0.5+(w−20)/12.
 *   Gusts g: ≤30 → g/100; above → 0.3+(g−30)/25. Missing → 0.5/0.25.
 * - Rain: +1.5 per mm.
 */
export function highTideTimes(hours: CustomHourlyPoint[]): number[] {
  const peaks: number[] = [];
  for (let i = 1; i + 1 < hours.length; i += 1) {
    const prev = hours[i - 1]!.seaLevelM;
    const curr = hours[i]!.seaLevelM;
    const next = hours[i + 1]!.seaLevelM;
    if (prev === null || curr === null || next === null) continue;
    if (curr >= prev && curr > next) {
      // Parabolic refinement of the peak time between hourly samples.
      const denom = prev - 2 * curr + next;
      const offsetH = denom !== 0 ? (0.5 * (prev - next)) / denom : 0;
      const clamped = Math.max(-1, Math.min(1, offsetH));
      peaks.push(new Date(hours[i]!.time).getTime() + clamped * 3600_000);
    }
  }
  return peaks;
}

function tidePenalty(timeMs: number, peaks: number[]): number {
  if (!peaks.length) return 0.6;
  const d =
    Math.min(...peaks.map((peak) => Math.abs(timeMs - peak))) / 3600_000;
  return d <= 2 ? d * 0.15 : 0.3 + (d - 2) * 0.35;
}

function swellPenalty(swell: number | null): number {
  if (swell === null) return 0.5;
  if (swell < 0.5) return 0.25 + (0.5 - swell) * 0.8;
  if (swell <= 1.5) return Math.abs(swell - 1) * 0.1;
  return (swell - 1.5) * 1.6 + Math.max(0, swell - 2.5) * 2;
}

function hourPenalty(point: CustomHourlyPoint, peaks: number[]): number {
  let penalty = tidePenalty(new Date(point.time).getTime(), peaks);
  penalty += swellPenalty(point.swellHeightM ?? point.waveHeightM);
  penalty +=
    point.windSpeedKmh === null
      ? 0.5
      : point.windSpeedKmh <= 20
        ? point.windSpeedKmh / 40
        : 0.5 + (point.windSpeedKmh - 20) / 12;
  penalty +=
    point.windGustKmh === null
      ? 0.25
      : point.windGustKmh <= 30
        ? point.windGustKmh / 100
        : 0.3 + (point.windGustKmh - 30) / 25;
  penalty += (point.precipitationMm ?? 0) * 1.5;
  return penalty;
}

const WINDOW_HOURS = 3;

export function bestWindowForHours(
  hours: CustomHourlyPoint[],
  notBeforeMs = 0,
  peaks: number[] = highTideTimes(hours)
): CustomBestWindow | null {
  let best: { points: CustomHourlyPoint[]; penalty: number } | null = null;
  for (let i = 0; i + WINDOW_HOURS <= hours.length; i += 1) {
    const points = hours.slice(i, i + WINDOW_HOURS);
    if (new Date(points[0]!.time).getTime() + 3600_000 <= notBeforeMs) continue;
    const withData = points.filter(
      (point) => point.windSpeedKmh !== null || point.waveHeightM !== null
    ).length;
    if (withData < 2) continue;
    const penalty = points.reduce(
      (sum, point) => sum + hourPenalty(point, peaks),
      0
    );
    if (!best || penalty < best.penalty) best = { points, penalty };
  }
  if (!best) return null;
  const start = best.points[0]!.time;
  const endMs =
    new Date(best.points[best.points.length - 1]!.time).getTime() + 3600_000;
  const midMs = (new Date(start).getTime() + endMs) / 2;
  const nearestPeak = peaks.length
    ? peaks.reduce((a, b) =>
        Math.abs(b - midMs) < Math.abs(a - midMs) ? b : a
      )
    : null;
  const avgWindKmh = avg(best.points.map((point) => point.windSpeedKmh));
  const avgGustKmh = avg(best.points.map((point) => point.windGustKmh));
  const avgSwellHeightM = avg(
    best.points.map((point) => point.swellHeightM ?? point.waveHeightM)
  );
  const problems: BestWindowProblem[] = [];
  if (avgSwellHeightM !== null && avgSwellHeightM > 1.5)
    problems.push('bigSwell');
  if (avgSwellHeightM !== null && avgSwellHeightM < 0.3)
    problems.push('flatSea');
  if (
    (avgWindKmh !== null && avgWindKmh > 20) ||
    (avgGustKmh !== null && avgGustKmh > 35)
  )
    problems.push('strongWind');
  if (nearestPeak !== null && Math.abs(midMs - nearestPeak) > 2.5 * 3600_000)
    problems.push('awayFromHighTide');
  return {
    start,
    end: new Date(endMs).toISOString(),
    avgWindKmh,
    avgGustKmh,
    avgWaveHeightM: avg(best.points.map((point) => point.waveHeightM)),
    avgSwellHeightM,
    highTideTime:
      nearestPeak !== null ? new Date(nearestPeak).toISOString() : null,
    quality:
      problems.includes('bigSwell') || problems.includes('strongWind')
        ? 'leastBad'
        : 'good',
    problems,
  };
}

export function summarizeDaily(
  hourly: CustomHourlyPoint[]
): CustomDailySummary[] {
  const peaks = highTideTimes(hourly);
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
      bestWindow: bestWindowForHours(hours, 0, peaks),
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
      fetchHourlyForecast(coords.latitude, coords.longitude, 1),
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

  // Both series include past_days=1 for the -24h scrubber; keep the
  // window [now-25h, now+7d). Daily summaries stay today onward.
  const windowStartMs = generatedAt.getTime() - 25 * 3600_000;
  const windowEndMs = generatedAt.getTime() + 7 * 24 * 3600_000;
  const hourly = buildHourly(
    hourlyForecast.status === 'fulfilled' ? hourlyForecast.value : null,
    hourlyMarine.status === 'fulfilled' ? hourlyMarine.value : null
  ).filter((point) => {
    const ms = new Date(point.time).getTime();
    return Number.isFinite(ms) && ms >= windowStartMs && ms < windowEndMs;
  });
  const todayKey = productDateKey(generatedAt);
  const daily = summarizeDaily(
    hourly.filter((point) => {
      try {
        return productDateKey(point.time) >= todayKey;
      } catch {
        return false;
      }
    })
  );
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
      bestWindowForHours(
        todayHours,
        generatedAt.getTime(),
        highTideTimes(hourly)
      ) ??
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
