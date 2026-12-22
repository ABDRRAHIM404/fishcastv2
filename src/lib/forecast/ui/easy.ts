import type {
  CustomBestWindow,
  CustomHourlyPoint,
} from '@/lib/custom-points/service';

/** Index of the hourly point nearest to `targetMs`, or -1 when empty. */
export function nearestHourIndex(
  hourly: CustomHourlyPoint[],
  targetMs: number
): number {
  let best = -1;
  let bestDiff = Infinity;
  hourly.forEach((point, i) => {
    const diff = Math.abs(new Date(point.time).getTime() - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  });
  return best;
}

/** Stars from rule quality only — never a numeric score. */
export function starsForWindow(window: CustomBestWindow | null): number {
  if (!window) return 0;
  if (window.quality === 'leastBad') return 1;
  return window.problems.length === 0 ? 3 : 2;
}

export type WaveVerdict = 'good' | 'big' | 'flat' | null;
export function waveVerdict(swellM: number | null): WaveVerdict {
  if (swellM === null) return null;
  if (swellM > 1.5) return 'big';
  if (swellM < 0.3) return 'flat';
  return 'good';
}

export type WindVerdict = 'light' | 'good' | 'strong' | null;
export function windVerdict(windKmh: number | null): WindVerdict {
  if (windKmh === null) return null;
  if (windKmh > 20) return 'strong';
  if (windKmh < 10) return 'light';
  return 'good';
}

export interface TideExtreme {
  time: string;
  heightM: number;
  state: 'high' | 'low';
}

/** High/low extremes from hourly sea level, parabolic-refined times. */
export function tideExtremes(hourly: CustomHourlyPoint[]): TideExtreme[] {
  const out: TideExtreme[] = [];
  for (let i = 1; i + 1 < hourly.length; i += 1) {
    const prev = hourly[i - 1]!.seaLevelM;
    const curr = hourly[i]!.seaLevelM;
    const next = hourly[i + 1]!.seaLevelM;
    if (prev === null || curr === null || next === null) continue;
    const isHigh = curr >= prev && curr > next;
    const isLow = curr <= prev && curr < next;
    if (!isHigh && !isLow) continue;
    const denom = prev - 2 * curr + next;
    const offsetH =
      denom !== 0
        ? Math.max(-1, Math.min(1, (0.5 * (prev - next)) / denom))
        : 0;
    out.push({
      time: new Date(
        new Date(hourly[i]!.time).getTime() + offsetH * 3600_000
      ).toISOString(),
      heightM: curr,
      state: isHigh ? 'high' : 'low',
    });
  }
  return out;
}
