'use client';

import { Badge } from '@/components/ui/badge';
import { WINDOW_BADGE } from '@/components/forecast/timeline/window-colors';
import type { FishingWindow } from '@/lib/forecast/timeline/types';

import {
  formatTimeLabel,
  formatWindowLabel,
} from '@/lib/forecast/timeline/format';

function time(iso: string): string {
  return formatTimeLabel(iso);
}

/**
 * Ranked list of the day's best fishing windows (Poor windows omitted). Answers
 * "when should I fish today?" Display only.
 */
export function BestWindows({ windows }: { windows: FishingWindow[] }) {
  const ranked = windows;

  if (ranked.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
        No recommended window for this day.
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {ranked.map((w, i) => (
        <li
          key={`${w.start}-${i}`}
          className="flex flex-col gap-3 rounded-lg border border-border/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <Badge variant={WINDOW_BADGE[w.label]}>{w.label}</Badge>
            <span className="tabular-nums font-medium">
              {formatWindowLabel(w.start, w.end)}
            </span>
          </div>
          <span className="text-sm text-muted-foreground">
            Peak {w.peakScore.toFixed(1)} at {time(w.peakTime)} ·{' '}
            {w.safetyStatus} · {w.confidence} confidence
          </span>
        </li>
      ))}
    </ul>
  );
}
