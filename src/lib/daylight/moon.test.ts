import { describe, expect, it } from 'vitest';
import { moonInfo, moonTimes } from './moon';

describe('moonInfo', () => {
  it('new moon 2000-01-06 18:14 UTC is ~0% illuminated', () => {
    const info = moonInfo(new Date('2000-01-06T18:14:00Z'));
    expect(info.illuminationPct).toBeLessThan(2);
    expect(info.phaseName).toBe('new');
  });

  it('full moon 2000-01-21 ~04:40 UTC is ~100% illuminated', () => {
    const info = moonInfo(new Date('2000-01-21T04:40:00Z'));
    expect(info.illuminationPct).toBeGreaterThan(98);
    expect(info.phaseName).toBe('full');
  });

  it('first quarter is about half illuminated and waxing', () => {
    // 2000-01-14 first quarter.
    const info = moonInfo(new Date('2000-01-14T12:00:00Z'));
    expect(info.illuminationPct).toBeGreaterThan(40);
    expect(info.illuminationPct).toBeLessThan(65);
    expect(info.phase).toBeGreaterThan(0.15);
    expect(info.phase).toBeLessThan(0.35);
  });

  it('illumination grows from new to full', () => {
    const early = moonInfo(new Date('2026-12-12T12:00:00Z'));
    const late = moonInfo(new Date('2026-12-20T12:00:00Z'));
    expect(late.illuminationPct).toBeGreaterThan(early.illuminationPct);
  });
});

describe('moonTimes', () => {
  it('finds a moonrise or moonset for Agadir on a normal day', () => {
    const times = moonTimes('2026-12-22', 30.42, -9.62);
    expect(times.rise !== null || times.set !== null).toBe(true);
    for (const value of [times.rise, times.set]) {
      if (value) expect(Number.isNaN(new Date(value).getTime())).toBe(false);
    }
  });

  it('rejects invalid input', () => {
    expect(moonTimes('nope', 30.42, -9.62)).toEqual({
      rise: null,
      set: null,
    });
  });
});
