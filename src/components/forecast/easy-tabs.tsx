'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Clock, Droplets, Moon, Star, Waves, Wind } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import type { TranslationKey } from '@/i18n/types';
import { formatTime } from '@/i18n/formatting';
import type { CustomConditions } from '@/lib/custom-points/service';
import {
  nearestHourIndex,
  starsForWindow,
  tideExtremes,
  waveVerdict,
  windVerdict,
} from '@/lib/forecast-ui/easy';
import { moonInfo, moonTimes } from '@/lib/daylight/moon';
import { calculateAstronomy } from '@/lib/daylight/solar';
import { cn } from '@/lib/utils';

export type EasyTab = 'best' | 'tides' | 'waves' | 'wind' | 'moon';

const TABS: Array<{ id: EasyTab; labelKey: TranslationKey; icon: typeof Clock }> = [
  { id: 'best', labelKey: 'easy.tabBest', icon: Clock },
  { id: 'tides', labelKey: 'easy.tabTides', icon: Droplets },
  { id: 'waves', labelKey: 'easy.tabWaves', icon: Waves },
  { id: 'wind', labelKey: 'easy.tabWind', icon: Wind },
  { id: 'moon', labelKey: 'easy.tabMoon', icon: Moon },
];

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function compass(deg: number | null): string {
  if (deg === null) return '—';
  return COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]!;
}

function dateKeyCasa(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Casablanca',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

function BigAnswer({
  value,
  unit,
  verdict,
  tone,
  sub,
}: {
  value: string;
  unit?: string;
  verdict?: string | null;
  tone: 'good' | 'warn' | 'bad' | 'neutral';
  sub?: ReactNode;
}) {
  const toneClass =
    tone === 'good'
      ? 'text-emerald-500'
      : tone === 'warn'
        ? 'text-amber-500'
        : tone === 'bad'
          ? 'text-red-500'
          : 'text-primary';
  return (
    <div className="py-2 text-center">
      <p className="font-display text-5xl font-bold tabular-nums sm:text-6xl" dir="ltr">
        {value}
        {unit ? <span className="ms-1 text-2xl font-semibold text-muted-foreground">{unit}</span> : null}
      </p>
      {verdict ? (
        <p className={cn('mt-1 text-xl font-bold', toneClass)}>{verdict}</p>
      ) : null}
      {sub ? <div className="mt-2 text-sm text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/20 px-3 py-2 text-center">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-sm font-semibold tabular-nums sm:text-base" dir="ltr">{value}</p>
    </div>
  );
}

/**
 * Fishing-Points presentation model, our data/design: separate tab-pages
 * per data type, easy big answer first, −24h/+24h time scrubber, raw
 * data below (passed in as `raw` per tab by the parent page).
 */
export function EasyTabs({
  data,
  latitude,
  longitude,
  raw,
  whyWindow,
}: {
  data: CustomConditions;
  latitude: number;
  longitude: number;
  raw?: Partial<Record<EasyTab, ReactNode>>;
  whyWindow?: ReactNode;
}) {
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<EasyTab>('best');
  const [offsetH, setOffsetH] = useState(0);

  const nowMs = useMemo(() => new Date(data.generatedAt).getTime(), [data.generatedAt]);
  const selectedMs = nowMs + offsetH * 3600_000;
  const idx = nearestHourIndex(data.hourly, selectedMs);
  const point = idx >= 0 ? data.hourly[idx]! : null;
  const extremes = useMemo(() => tideExtremes(data.hourly), [data.hourly]);

  const dayLabel =
    dateKeyCasa(selectedMs) === dateKeyCasa(nowMs)
      ? t('easy.today')
      : dateKeyCasa(selectedMs) === dateKeyCasa(nowMs + 24 * 3600_000)
        ? t('easy.tomorrow')
        : dateKeyCasa(selectedMs) === dateKeyCasa(nowMs - 24 * 3600_000)
          ? t('easy.yesterday')
          : new Intl.DateTimeFormat(locale, {
              timeZone: 'Africa/Casablanca',
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            }).format(new Date(selectedMs));
  const selectedLabel =
    offsetH === 0
      ? `${t('easy.now')} · ${formatTime(locale, new Date(selectedMs).toISOString())}`
      : `${dayLabel} ${formatTime(locale, new Date(selectedMs).toISOString())}`;

  const inBestWindow =
    data.bestWindow !== null &&
    selectedMs >= new Date(data.bestWindow.start).getTime() &&
    selectedMs < new Date(data.bestWindow.end).getTime();

  const fmt = (v: number | null | undefined, digits = 0) =>
    v === null || v === undefined ? '—' : v.toFixed(digits);

  function countdown(targetMs: number): string {
    const diffMin = Math.round(Math.abs(targetMs - selectedMs) / 60_000);
    const h = String(Math.floor(diffMin / 60));
    const m = String(diffMin % 60).padStart(2, '0');
    return targetMs >= selectedMs
      ? t('easy.inHours', { h, m })
      : t('easy.agoHours', { h, m });
  }

  const nextHigh = extremes.find(
    (e) => e.state === 'high' && new Date(e.time).getTime() >= selectedMs - 30 * 60_000
  );
  const nextLow = extremes.find(
    (e) => e.state === 'low' && new Date(e.time).getTime() >= selectedMs - 30 * 60_000
  );
  const tideTrend =
    point && idx + 1 < data.hourly.length
      ? (data.hourly[idx + 1]!.seaLevelM ?? 0) >= (point.seaLevelM ?? 0)
        ? t('easy.rising')
        : t('easy.falling')
      : null;

  const moon = moonInfo(new Date(selectedMs));
  const moonDay = moonTimes(dateKeyCasa(selectedMs), latitude, longitude);
  const astro = calculateAstronomy(latitude, longitude, new Date(selectedMs));
  const phaseKey = `easy.phase${moon.phaseName[0]!.toUpperCase()}${moon.phaseName.slice(1)}` as TranslationKey;

  const stars = starsForWindow(data.bestWindow);
  const wv = waveVerdict(point?.swellHeightM ?? point?.waveHeightM ?? null);
  const wnd = windVerdict(point?.windSpeedKmh ?? null);

  return (
    <section className="min-w-0">
      <div
        role="tablist"
        aria-label={t('easy.tabBest')}
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted/10 text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      <div className="mt-3 rounded-2xl border border-border/60 bg-card/40 p-4 sm:p-5">
        {tab === 'best' ? (
          <>
            <p className="text-center text-sm text-muted-foreground">{t('easy.bestWindow')}</p>
            <BigAnswer
              value={
                data.bestWindow
                  ? `${formatTime(locale, data.bestWindow.start)}–${formatTime(locale, data.bestWindow.end)}`
                  : '—'
              }
              tone={stars >= 3 ? 'good' : stars === 2 ? 'warn' : 'bad'}
              verdict={null}
              sub={
                <span className="inline-flex items-center gap-1" aria-label={`${stars}/3`}>
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={cn(
                        'size-6',
                        n <= stars ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'
                      )}
                      aria-hidden
                    />
                  ))}
                </span>
              }
            />
            {whyWindow}
            {point ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                <MiniStat label={t('custom.wind')} value={`${fmt(point.windSpeedKmh)} km/h`} />
                <MiniStat label={t('easy.swell')} value={`${fmt(point.swellHeightM ?? point.waveHeightM, 1)} m`} />
                <MiniStat label={t('custom.tide')} value={tideTrend ?? '—'} />
              </div>
            ) : null}
          </>
        ) : tab === 'tides' ? (
          <>
            <BigAnswer
              value={fmt(point?.seaLevelM, 2)}
              unit="m"
              verdict={tideTrend}
              tone="neutral"
              sub={t('easy.tideHeightNow')}
            />
            <TideCurve data={data} selectedMs={selectedMs} nowMs={nowMs} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <MiniStat
                label={t('easy.nextHigh')}
                value={
                  nextHigh
                    ? `${formatTime(locale, nextHigh.time)} · ${countdown(new Date(nextHigh.time).getTime())}`
                    : '—'
                }
              />
              <MiniStat
                label={t('easy.nextLow')}
                value={
                  nextLow
                    ? `${formatTime(locale, nextLow.time)} · ${countdown(new Date(nextLow.time).getTime())}`
                    : '—'
                }
              />
            </div>
          </>
        ) : tab === 'waves' ? (
          <>
            <BigAnswer
              value={fmt(point?.waveHeightM, 1)}
              unit="m"
              verdict={wv ? t(wv === 'good' ? 'easy.good' : wv === 'big' ? 'easy.big' : 'easy.flat') : null}
              tone={wv === 'good' ? 'good' : wv === 'big' ? 'bad' : 'warn'}
              sub={t('custom.waveHeight')}
            />
            <div className="mt-3 grid grid-cols-3 gap-2">
              <MiniStat label={t('easy.swell')} value={`${fmt(point?.swellHeightM, 1)} m`} />
              <MiniStat label={t('easy.period')} value={`${fmt(point?.swellPeriodS ?? point?.wavePeriodS)} s`} />
              <MiniStat label={t('custom.wind')} value={`${fmt(point?.windSpeedKmh)} km/h`} />
            </div>
          </>
        ) : tab === 'wind' ? (
          <>
            <BigAnswer
              value={fmt(point?.windSpeedKmh)}
              unit="km/h"
              verdict={wnd ? t(wnd === 'strong' ? 'easy.strong' : wnd === 'light' ? 'easy.light' : 'easy.good') : null}
              tone={wnd === 'strong' ? 'bad' : 'good'}
              sub={`${t('custom.wind')} ${compass(point?.windDirectionDeg ?? null)}`}
            />
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniStat label={t('easy.gusts')} value={`${fmt(point?.windGustKmh)} km/h`} />
              <MiniStat label={t('easy.rain')} value={`${fmt(point?.precipitationMm, 1)} mm`} />
              <MiniStat label={t('easy.pressure')} value={`${fmt(point?.pressureMb)} mb`} />
              <MiniStat label={t('easy.temp')} value={`${fmt(point?.temperatureC)}°C`} />
            </div>
          </>
        ) : (
          <>
            <BigAnswer
              value={`${Math.round(moon.illuminationPct)}%`}
              verdict={t(phaseKey)}
              tone="neutral"
              sub={t('easy.illumination')}
            />
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniStat label={t('easy.moonrise')} value={moonDay.rise ? formatTime(locale, moonDay.rise) : '—'} />
              <MiniStat label={t('easy.moonset')} value={moonDay.set ? formatTime(locale, moonDay.set) : '—'} />
              <MiniStat label={t('custom.sunrise')} value={astro.sunrise ? formatTime(locale, astro.sunrise) : '—'} />
              <MiniStat label={t('custom.sunset')} value={astro.sunset ? formatTime(locale, astro.sunset) : '—'} />
            </div>
          </>
        )}

        {/* Time scrubber −24h … +24h */}
        <div className="mt-5 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between gap-2">
            <p
              className={cn(
                'text-base font-bold tabular-nums',
                inBestWindow && 'text-emerald-500'
              )}
              dir="auto"
            >
              {selectedLabel}
              {inBestWindow ? ' ★' : ''}
            </p>
            {offsetH !== 0 ? (
              <button
                type="button"
                onClick={() => setOffsetH(0)}
                className="min-h-11 shrink-0 rounded-full border border-primary px-4 text-sm font-semibold text-primary"
              >
                {t('easy.now')}
              </button>
            ) : null}
          </div>
          <input
            type="range"
            min={-24}
            max={24}
            step={1}
            value={offsetH}
            onChange={(e) => setOffsetH(Number(e.target.value))}
            aria-label={t('easy.scrubber')}
            className="mt-1 h-11 w-full accent-[hsl(var(--primary))]"
            dir="ltr"
          />
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums" dir="ltr">
            <span>−24h</span>
            <span>{t('easy.now')}</span>
            <span>+24h</span>
          </div>
        </div>
      </div>

      {raw?.[tab] ? (
        <div className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{t('easy.rawData')}</h2>
          {raw[tab]}
        </div>
      ) : null}
    </section>
  );
}

function TideCurve({
  data,
  selectedMs,
  nowMs,
}: {
  data: CustomConditions;
  selectedMs: number;
  nowMs: number;
}) {
  const points = data.hourly.filter((p) => {
    const ms = new Date(p.time).getTime();
    return p.seaLevelM !== null && ms >= nowMs - 24 * 3600_000 && ms <= nowMs + 24 * 3600_000;
  });
  if (points.length < 3) return null;
  const levels = points.map((p) => p.seaLevelM!);
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const range = Math.max(0.1, max - min);
  const W = 320;
  const H = 90;
  const x = (ms: number) => ((ms - (nowMs - 24 * 3600_000)) / (48 * 3600_000)) * W;
  const y = (level: number) => H - 8 - ((level - min) / range) * (H - 16);
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(new Date(p.time).getTime()).toFixed(1)},${y(p.seaLevelM!).toFixed(1)}`)
    .join(' ');
  const sel = points.reduce((a, b) =>
    Math.abs(new Date(b.time).getTime() - selectedMs) <
    Math.abs(new Date(a.time).getTime() - selectedMs)
      ? b
      : a
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Tide curve">
      <path d={path} fill="none" stroke="#0ea5e9" strokeWidth={2.5} />
      <line x1={x(nowMs)} y1={0} x2={x(nowMs)} y2={H} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 3" />
      <circle cx={x(new Date(sel.time).getTime())} cy={y(sel.seaLevelM!)} r={5} fill="#f59e0b" stroke="#fff" strokeWidth={2} />
    </svg>
  );
}
