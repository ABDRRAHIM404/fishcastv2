import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import {
  gridKey,
  haversineKm,
  parseCoordinates,
  probePoints,
  roundToGrid,
} from './grid';
import { createRateLimiter } from './rate-limit';
import {
  bestWindowForHours,
  createCustomConditionsService,
  summarizeDaily,
  TooFarFromCoastError,
  type CustomConditionsDeps,
  type CustomHourlyPoint,
} from './service';

describe('coordinate validation', () => {
  it('accepts valid coordinates', () => {
    expect(parseCoordinates('30.42', '-9.62')).toEqual({
      latitude: 30.42,
      longitude: -9.62,
    });
  });
  it('rejects missing, non-numeric and out-of-range values', () => {
    expect(parseCoordinates(null, '-9.62')).toBeNull();
    expect(parseCoordinates('30.42', null)).toBeNull();
    expect(parseCoordinates('', '-9.62')).toBeNull();
    expect(parseCoordinates('abc', '-9.62')).toBeNull();
    expect(parseCoordinates('91', '0')).toBeNull();
    expect(parseCoordinates('0', '181')).toBeNull();
    expect(parseCoordinates('NaN', '0')).toBeNull();
  });
});

describe('grid rounding', () => {
  it('nearby taps share a grid cell and cache key', () => {
    const a = { latitude: 30.4211, longitude: -9.6211 };
    const b = { latitude: 30.4244, longitude: -9.6244 };
    expect(roundToGrid(a)).toEqual({ latitude: 30.42, longitude: -9.62 });
    expect(gridKey(a)).toBe(gridKey(b));
  });
  it('haversine and probes are sane', () => {
    const origin = { latitude: 30.42, longitude: -9.62 };
    expect(haversineKm(origin, origin)).toBe(0);
    const probes = probePoints(origin, 5);
    expect(probes).toHaveLength(8);
    for (const probe of probes) {
      expect(haversineKm(origin, probe)).toBeGreaterThan(4);
      expect(haversineKm(origin, probe)).toBeLessThan(6);
    }
  });
});

describe('rate limiter', () => {
  it('allows up to the limit then blocks until the window resets', () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000 });
    expect(limiter.check('1.2.3.4', 0)).toBe(true);
    expect(limiter.check('1.2.3.4', 1)).toBe(true);
    expect(limiter.check('1.2.3.4', 2)).toBe(true);
    expect(limiter.check('1.2.3.4', 3)).toBe(false);
    expect(limiter.check('5.6.7.8', 3)).toBe(true);
    expect(limiter.check('1.2.3.4', 60_001)).toBe(true);
  });
});


function fakeDeps(
  hasMarineData: CustomConditionsDeps['hasMarineData']
): CustomConditionsDeps & { loadCalls: number } {
  const deps = {
    hasMarineData,
    loadCalls: 0,
    now: () => 1_700_000_000_000,
    loadConditions: vi.fn(async () => {
      deps.loadCalls += 1;
      return {
        generatedAt: new Date(1_700_000_000_000).toISOString(),
        weather: { status: 'error', message: 'x' } as const,
        wind: { status: 'error', message: 'x' } as const,
        waves: { status: 'error', message: 'x' } as const,
        tide: { status: 'error', message: 'x' } as const,
        astronomy: { status: 'error', message: 'x' } as const,
        hourly: [],
        bestWindow: null,
        daily: [],
      };
    }),
  };
  return deps;
}

describe('custom conditions service', () => {
  it('serves the tapped cell directly when marine data exists, cached by grid', async () => {
    const deps = fakeDeps(async () => true);
    const service = createCustomConditionsService(deps);
    const first = await service.getCustomConditions({
      latitude: 30.4211,
      longitude: -9.6211,
    });
    expect(first.resolved).toEqual({ latitude: 30.42, longitude: -9.62 });
    expect(first.snappedKm).toBe(0);
    await service.getCustomConditions({
      latitude: 30.4244,
      longitude: -9.6244,
    });
    expect(deps.loadCalls).toBe(1);
  });

  it('snaps an inland tap to the nearest probe with marine data', async () => {
    // Marine data only west of the tap (towards the Atlantic).
    const deps = fakeDeps(async (coords) => coords.longitude < -9.64);
    const service = createCustomConditionsService(deps);
    const result = await service.getCustomConditions({
      latitude: 30.42,
      longitude: -9.62,
    });
    expect(result.snappedKm).toBeGreaterThan(0);
    expect(result.snappedKm).toBeLessThanOrEqual(10);
    expect(result.resolved.longitude).toBeLessThan(-9.62);
  });

  it('throws too-far-from-coast when no probe has marine data', async () => {
    const deps = fakeDeps(async () => false);
    const service = createCustomConditionsService(deps);
    await expect(
      service.getCustomConditions({ latitude: 31.63, longitude: -8.0 })
    ).rejects.toBeInstanceOf(TooFarFromCoastError);
    expect(deps.loadCalls).toBe(0);
  });

  it('response carries conditions only — no score/safety/species fields', async () => {
    const deps = fakeDeps(async () => true);
    const service = createCustomConditionsService(deps);
    const result = await service.getCustomConditions({
      latitude: 30.42,
      longitude: -9.62,
    });
    const keys = JSON.stringify(Object.keys(result)).toLowerCase();
    for (const banned of [
      'score',
      'safety',
      'difficulty',
      'exposure',
      'species',
      'recommendation',
    ]) {
      expect(keys).not.toContain(banned);
    }
    expect(Object.keys(result).sort()).toEqual(
      [
        'astronomy',
        'bestWindow',
        'daily',
        'generatedAt',
        'hourly',
        'requested',
        'resolved',
        'snappedKm',
        'tide',
        'waves',
        'weather',
        'wind',
      ].sort()
    );
  });
});


describe('best window and daily summary', () => {
  function hour(time: string, wind: number, swell: number): CustomHourlyPoint {
    return {
      time,
      windSpeedKmh: wind,
      windGustKmh: wind + 5,
      waveHeightM: swell,
      swellHeightM: swell,
      seaLevelM: null,
      temperatureC: 18,
      precipitationMm: 0,
      windDirectionDeg: 270,
      wavePeriodS: 8,
      swellPeriodS: 10,
      pressureMb: 1015,
      cloudCoverPct: 20,
    };
  }
  const hours = [
    hour('2026-12-22T05:00:00.000Z', 30, 3),
    hour('2026-12-22T06:00:00.000Z', 28, 3),
    hour('2026-12-22T07:00:00.000Z', 25, 2.5),
    hour('2026-12-22T08:00:00.000Z', 8, 1),
    hour('2026-12-22T09:00:00.000Z', 6, 0.8),
    hour('2026-12-22T10:00:00.000Z', 7, 0.9),
    hour('2026-12-22T11:00:00.000Z', 20, 2),
  ];

  it('picks the calmest 3-hour window without exposing a score', () => {
    const window = bestWindowForHours(hours);
    expect(window?.start).toBe('2026-12-22T08:00:00.000Z');
    expect(window?.end).toBe('2026-12-22T11:00:00.000Z');
    expect(Object.keys(window ?? {})).not.toContain('score');
  });

  function tideHour(
    hourUtc: number,
    wind: number,
    swell: number,
    seaLevel: number
  ): CustomHourlyPoint {
    return {
      ...hour(
        `2026-12-22T${String(hourUtc).padStart(2, '0')}:00:00.000Z`,
        wind,
        swell
      ),
      seaLevelM: seaLevel,
    };
  }
  // Sea level peaking (high tide) at 12:00 UTC.
  const tideCurve = [0, 0.2, 0.5, 0.9, 1.3, 1.6, 1.8, 1.9, 1.95, 1.98, 2, 2.05, 2.1, 2.05, 2, 1.98, 1.95, 1.9, 1.8, 1.6, 1.3, 0.9, 0.5, 0.2];

  it('centres the window on high tide when conditions are equal', () => {
    const day = tideCurve.map((level, h) => tideHour(h, 10, 1, level));
    const window = bestWindowForHours(day);
    expect(window?.start).toBe('2026-12-22T11:00:00.000Z');
    expect(window?.highTideTime).toBe('2026-12-22T12:00:00.000Z');
    expect(window?.quality).toBe('good');
    expect(window?.problems).toEqual([]);
  });

  it('high-tide proximity beats a calmer slack-water window', () => {
    const day = tideCurve.map((level, h) =>
      // Very calm early (far from high tide), breezier around high tide.
      tideHour(h, h < 6 ? 2 : 15, 1, level)
    );
    const window = bestWindowForHours(day);
    expect(window?.start).toBe('2026-12-22T11:00:00.000Z');
  });

  it('penalizes big swell and flags the least-bad window honestly', () => {
    const rough = tideCurve.map((level, h) => tideHour(h, 5, 3, level));
    const roughWindow = bestWindowForHours(rough);
    expect(roughWindow?.quality).toBe('leastBad');
    expect(roughWindow?.problems).toContain('bigSwell');

    const mixed = tideCurve.map((level, h) =>
      // Big swell around high tide, moderate swell in the evening.
      tideHour(h, 8, h >= 9 && h <= 15 ? 2.8 : 1, level)
    );
    const mixedWindow = bestWindowForHours(mixed);
    expect(mixedWindow?.avgSwellHeightM).toBeLessThanOrEqual(1.5);
  });

  it('summarizes a day with ranges and its best window', () => {
    const daily = summarizeDaily(hours);
    expect(daily).toHaveLength(1);
    expect(daily[0]?.windMinKmh).toBe(6);
    expect(daily[0]?.windMaxKmh).toBe(30);
    expect(daily[0]?.bestWindow?.start).toBe('2026-12-22T08:00:00.000Z');
  });
});
