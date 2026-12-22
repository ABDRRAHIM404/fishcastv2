import { describe, expect, it } from 'vitest';
import { nearestHourIndex, starsForWindow, tideExtremes, waveVerdict, windVerdict } from './easy';
import type { CustomHourlyPoint } from '@/lib/custom-points/service';

function point(time: string, seaLevelM: number | null = null): CustomHourlyPoint {
  return { time, windSpeedKmh: 5, windGustKmh: 8, waveHeightM: 1, swellHeightM: 1, seaLevelM, temperatureC: 18, precipitationMm: 0, windDirectionDeg: 270, wavePeriodS: 8, swellPeriodS: 10, pressureMb: 1015, cloudCoverPct: 10 };
}

describe('scrubber hour selection', () => {
  const hourly = [0,1,2,3].map(h => point(`2026-12-22T0${h}:00:00.000Z`));
  it('picks nearest hour for -24h/+24h offsets', () => {
    expect(nearestHourIndex(hourly, new Date('2026-12-22T02:20:00Z').getTime())).toBe(2);
    expect(nearestHourIndex(hourly, new Date('2026-12-21T00:00:00Z').getTime())).toBe(0);
    expect(nearestHourIndex([], 0)).toBe(-1);
  });
});

describe('verdicts and stars', () => {
  it('wave/wind verdicts follow owner rule', () => {
    expect(waveVerdict(1.2)).toBe('good');
    expect(waveVerdict(2)).toBe('big');
    expect(waveVerdict(0.1)).toBe('flat');
    expect(windVerdict(5)).toBe('light');
    expect(windVerdict(30)).toBe('strong');
  });
  it('stars from quality, no score', () => {
    const base = { start:'', end:'', avgWindKmh:5, avgGustKmh:8, avgWaveHeightM:1, avgSwellHeightM:1, highTideTime:null };
    expect(starsForWindow({ ...base, quality:'good', problems:[] })).toBe(3);
    expect(starsForWindow({ ...base, quality:'good', problems:['flatSea'] })).toBe(2);
    expect(starsForWindow({ ...base, quality:'leastBad', problems:['bigSwell'] })).toBe(1);
    expect(starsForWindow(null)).toBe(0);
  });
  it('tide extremes alternate high/low', () => {
    const levels=[0,1,2,1,0,1,2,1,0];
    const hourly=levels.map((l,h)=>point(`2026-12-22T0${h}:00:00.000Z`,l));
    expect(tideExtremes(hourly).map(e=>e.state)).toEqual(['high','low','high']);
  });
});
