'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, CalendarDays, Clock, Cloud, Droplets, Sparkles, Sun, Waves, Wind } from 'lucide-react';
import { MarineCard, MarineMetric } from '@/components/marine/marine-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/i18n/provider';
import type { CustomConditions } from '@/lib/custom-points/service';
import { SavePlace } from '@/components/saved-places/save-place';
import { PremiumCard } from '@/components/spot/premium-card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDayLabel, formatTime } from '@/i18n/formatting';
import { tideStatus } from '@/i18n/presentation';
import type { CustomAiSummary } from '@/lib/custom-points/ai';

type State =
  | { kind: 'loading' }
  | { kind: 'too-far' }
  | { kind: 'error' }
  | { kind: 'ok'; data: CustomConditions };

function fmt(value: number | null | undefined, unit: string, digits = 0) {
  return value === null || value === undefined
    ? '—'
    : `${value.toFixed(digits)}${unit}`;
}

function timeLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Casablanca',
  }).format(new Date(iso));
}

function dateKeyOf(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Casablanca',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

function AiSummarySection({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const { locale, t } = useI18n();
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'error' }
    | { kind: 'ok'; data: CustomAiSummary }
  >({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    fetch(
      `/api/conditions/ai?lat=${latitude}&lng=${longitude}&locale=${locale}`
    )
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | CustomAiSummary
          | null;
        if (cancelled) return;
        if (response.ok && body && typeof body.summary === 'string') {
          setState({ kind: 'ok', data: body });
        } else {
          setState({ kind: 'error' });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, locale]);

  return (
    <PremiumCard className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-5 text-primary" aria-hidden />
        <h2 className="font-display text-h3">{t('custom.aiTitle')}</h2>
        {state.kind === 'ok' ? (
          <Badge variant="outline">
            {state.data.source === 'gemini'
              ? t('ai.generated')
              : t('ai.fallback')}
          </Badge>
        ) : null}
      </div>
      {state.kind === 'loading' ? (
        <div className="mt-4 space-y-3" role="status" aria-label={t('custom.aiLoading')}>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      ) : state.kind === 'error' ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t('custom.aiUnavailable')}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-body-lg text-muted-foreground" dir="auto">
            {state.data.summary}
          </p>
          {state.data.tips.length > 0 ? (
            <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
              {state.data.tips.map((tip) => (
                <li key={tip} dir="auto">
                  {tip}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </PremiumCard>
  );
}

/** Conditions view for a user-picked point, mirroring the spot forecast. */
export function CustomConditionsView({
  latitude,
  longitude,
  placeName,
}: {
  latitude: number;
  longitude: number;
  /** The fisherman's own name for this place, when opened from saved places. */
  placeName?: string | null;
}) {
  const { locale, t } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    fetch(`/api/conditions?lat=${latitude}&lng=${longitude}`)
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | CustomConditions
          | { code?: string }
          | null;
        if (cancelled) return;
        if (response.ok && body && 'resolved' in body) {
          setState({ kind: 'ok', data: body });
        } else if (
          body &&
          'code' in body &&
          body.code === 'too_far_from_coast'
        ) {
          setState({ kind: 'too-far' });
        } else {
          setState({ kind: 'error' });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);

  const chartData = useMemo(() => {
    if (state.kind !== 'ok') return [];
    return state.data.hourly.slice(0, 48).map((point) => ({
      time: timeLabel(point.time),
      wind: point.windSpeedKmh,
      wave: point.waveHeightM,
      seaLevel: point.seaLevelM,
    }));
  }, [state]);

  const daily = state.kind === 'ok' ? state.data.daily : [];
  const activeDate =
    selectedDate && daily.some((day) => day.date === selectedDate)
      ? selectedDate
      : daily[0]?.date ?? null;
  const dayHours =
    state.kind === 'ok' && activeDate
      ? state.data.hourly.filter((point) => dateKeyOf(point.time) === activeDate)
      : [];

  const title = placeName ?? t('custom.picked');
  const nextPath = `/forecast/custom?lat=${latitude}&lng=${longitude}${
    placeName ? `&name=${encodeURIComponent(placeName)}` : ''
  }`;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/map"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
          {t('custom.backToMap')}
        </Link>
        <h1 className="mt-2 font-display text-h1">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {t('custom.conditionsOnly')}
        </p>
      </div>

      <SavePlace coords={{ latitude, longitude }} nextPath={nextPath} />

      {state.kind === 'loading' ? (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label={t('custom.loading')}
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : state.kind === 'too-far' ? (
        <p className="rounded-2xl border border-border/60 p-5 text-sm">
          {t('custom.tooFar')}
        </p>
      ) : state.kind === 'error' ? (
        <p className="rounded-2xl border border-border/60 p-5 text-sm">
          {t('custom.loadError')}
        </p>
      ) : (
        <>
          {state.data.snappedKm > 0 ? (
            <p className="rounded-2xl border border-primary/40 bg-primary/5 p-4 text-sm">
              {t('custom.snapped', {
                km: state.data.snappedKm.toFixed(1),
              })}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <section
              className="rounded-xl border border-primary/35 bg-primary/5 p-5"
              aria-labelledby="custom-window-title"
            >
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="size-4 text-primary" aria-hidden />
                {t('custom.bestWindowToday')}
              </p>
              <h2
                id="custom-window-title"
                className="mt-1 font-display text-h3 tabular-nums"
                dir="ltr"
              >
                {state.data.bestWindow
                  ? `${formatTime(locale, state.data.bestWindow.start)}–${formatTime(locale, state.data.bestWindow.end)}`
                  : t('custom.noWindow')}
              </h2>
              {state.data.bestWindow ? (
                <p className="mt-2 text-sm text-muted-foreground tabular-nums" dir="auto">
                  {t('custom.wind')}{' '}
                  <span dir="ltr">
                    {fmt(state.data.bestWindow.avgWindKmh, ' km/h')}
                  </span>{' '}
                  · {t('custom.swell')}{' '}
                  <span dir="ltr">
                    {fmt(state.data.bestWindow.avgSwellHeightM, ' m', 1)}
                  </span>
                </p>
              ) : null}
            </section>

            <section
              className="rounded-xl border border-border bg-muted/10 p-5"
              aria-labelledby="custom-now-title"
            >
              <p className="text-sm text-muted-foreground">
                {t('overview.currentConditions')}
              </p>
              <h2 id="custom-now-title" className="sr-only">
                {t('overview.currentConditions')}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Wind className="size-4 text-primary" aria-hidden />
                    {t('custom.wind')}
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums" dir="ltr">
                    {state.data.wind.status === 'ok'
                      ? fmt(state.data.wind.data.speedKmh, ' km/h')
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Waves className="size-4 text-primary" aria-hidden />
                    {t('custom.waveHeight')}
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums" dir="ltr">
                    {state.data.waves.status === 'ok'
                      ? fmt(state.data.waves.data.waveHeightM, ' m', 1)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">
                    {t('custom.swellHeight')}
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums" dir="ltr">
                    {state.data.waves.status === 'ok'
                      ? fmt(state.data.waves.data.swellHeightM, ' m', 1)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Droplets className="size-4 text-primary" aria-hidden />
                    {t('custom.tide')}
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums" dir="ltr">
                    {state.data.tide.status === 'ok'
                      ? fmt(state.data.tide.data.heightM, ' m', 2)
                      : '—'}
                  </dd>
                  <dd className="text-sm text-muted-foreground">
                    {state.data.tide.status === 'ok'
                      ? tideStatus(t, state.data.tide.data.trend)
                      : '—'}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          <AiSummarySection latitude={latitude} longitude={longitude} />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MarineCard
              title={t('custom.wind')}
              icon={<Wind className="size-4" aria-hidden />}
              error={state.data.wind.status === 'error' ? 'x' : null}
            >
              {state.data.wind.status === 'ok' ? (
                <>
                  <MarineMetric
                    label={t('custom.wind')}
                    value={fmt(state.data.wind.data.speedKmh, ' km/h')}
                  />
                  <MarineMetric
                    label={t('conditions.gusts')}
                    value={fmt(state.data.wind.data.gustKmh, ' km/h')}
                  />
                  <MarineMetric
                    label={t('conditions.direction')}
                    value={
                      state.data.wind.data.directionCompass ??
                      fmt(state.data.wind.data.directionDeg, '°')
                    }
                  />
                </>
              ) : null}
            </MarineCard>

            <MarineCard
              title={t('custom.waves')}
              icon={<Waves className="size-4" aria-hidden />}
              error={state.data.waves.status === 'error' ? 'x' : null}
            >
              {state.data.waves.status === 'ok' ? (
                <>
                  <MarineMetric
                    label={t('custom.waveHeight')}
                    value={fmt(state.data.waves.data.waveHeightM, ' m', 1)}
                  />
                  <MarineMetric
                    label={t('custom.wavePeriod')}
                    value={fmt(state.data.waves.data.wavePeriodS, ' s')}
                  />
                  <MarineMetric
                    label={t('custom.swellHeight')}
                    value={fmt(state.data.waves.data.swellHeightM, ' m', 1)}
                  />
                  <MarineMetric
                    label={t('custom.swellPeriod')}
                    value={fmt(state.data.waves.data.swellPeriodS, ' s')}
                  />
                  <MarineMetric
                    label={t('conditions.seaTemperature')}
                    value={fmt(
                      state.data.waves.data.seaSurfaceTemperatureC,
                      '°C'
                    )}
                  />
                </>
              ) : null}
            </MarineCard>

            <MarineCard
              title={t('custom.tide')}
              icon={<Droplets className="size-4" aria-hidden />}
              error={state.data.tide.status === 'error' ? 'x' : null}
            >
              {state.data.tide.status === 'ok' ? (
                <>
                  <MarineMetric
                    label={t('custom.tideHeight')}
                    value={fmt(state.data.tide.data.heightM, ' m', 2)}
                  />
                  <MarineMetric
                    label={t('custom.tideTrend')}
                    value={tideStatus(t, state.data.tide.data.trend)}
                  />
                  <MarineMetric
                    label={t('custom.dailyRange')}
                    value={fmt(state.data.tide.data.dailyRangeM, ' m', 2)}
                  />
                  {state.data.tide.data.extremes.slice(0, 2).map((extreme) => (
                    <MarineMetric
                      key={extreme.time}
                      label={extreme.state === 'high' ? t('custom.highTide') : t('custom.lowTide')}
                      value={`${timeLabel(extreme.time)} · ${fmt(extreme.heightM, ' m', 2)}`}
                    />
                  ))}
                </>
              ) : null}
            </MarineCard>

            <MarineCard
              title={t('custom.weather')}
              icon={<Cloud className="size-4" aria-hidden />}
              error={state.data.weather.status === 'error' ? 'x' : null}
            >
              {state.data.weather.status === 'ok' ? (
                <>
                  <MarineMetric
                    label={t('conditions.temperature')}
                    value={fmt(state.data.weather.data.temperatureC, '°C')}
                  />
                  <MarineMetric
                    label={t('custom.feelsLike')}
                    value={fmt(state.data.weather.data.apparentTemperatureC, '°C')}
                  />
                  <MarineMetric
                    label={t('table.row.cloudCover')}
                    value={fmt(state.data.weather.data.cloudCoverPct, '%')}
                  />
                  <MarineMetric
                    label={t('custom.precipitation')}
                    value={fmt(state.data.weather.data.precipitationMm, ' mm', 1)}
                  />
                  <MarineMetric
                    label={t('conditions.pressure')}
                    value={fmt(state.data.weather.data.pressureMb, ' mb')}
                  />
                </>
              ) : null}
            </MarineCard>

            <MarineCard
              title={t('custom.daylight')}
              icon={<Sun className="size-4" aria-hidden />}
              error={state.data.astronomy.status === 'error' ? 'x' : null}
            >
              {state.data.astronomy.status === 'ok' ? (
                <>
                  <MarineMetric
                    label={t('custom.sunrise')}
                    value={timeLabel(state.data.astronomy.data.sunrise)}
                  />
                  <MarineMetric
                    label={t('custom.sunset')}
                    value={timeLabel(state.data.astronomy.data.sunset)}
                  />
                </>
              ) : null}
            </MarineCard>
          </div>

          {daily.length > 0 ? (
            <PremiumCard className="overflow-hidden p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-5 text-primary" aria-hidden />
                <h2 className="font-display text-h2">{t('custom.week')}</h2>
              </div>
              <div
                className="mt-5 flex gap-2 overflow-x-auto pb-2 lg:grid lg:grid-cols-7"
                dir="ltr"
              >
                {daily.map((day) => (
                  <Button
                    key={day.date}
                    type="button"
                    variant={activeDate === day.date ? 'controlActive' : 'control'}
                    aria-pressed={activeDate === day.date}
                    onClick={() => setSelectedDate(day.date)}
                    className="h-auto min-w-44 shrink-0 flex-col items-stretch justify-start whitespace-normal p-4 text-start text-sm lg:min-w-0 lg:p-3"
                  >
                    <span className="block text-sm font-medium">
                      {formatDayLabel(
                        locale,
                        day.date,
                        state.data.generatedAt,
                        t('common.today'),
                        t('common.tomorrow')
                      )}
                    </span>
                    <span className="mt-2 block tabular-nums" dir="ltr">
                      {t('custom.windRange')}{' '}
                      {fmt(day.windMinKmh, '')}–{fmt(day.windMaxKmh, ' km/h')}
                    </span>
                    <span className="block tabular-nums" dir="ltr">
                      {t('custom.swell')} {fmt(day.swellMaxM, ' m', 1)}
                    </span>
                    <span className="block tabular-nums" dir="ltr">
                      {t('custom.temp')} {fmt(day.temperatureMinC, '°')}–
                      {fmt(day.temperatureMaxC, '°C')}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground tabular-nums" dir="ltr">
                      {t('custom.bestTime')}{' '}
                      {day.bestWindow
                        ? `${formatTime(locale, day.bestWindow.start)}–${formatTime(locale, day.bestWindow.end)}`
                        : '—'}
                    </span>
                  </Button>
                ))}
              </div>

              {dayHours.length > 0 ? (
                <div className="mt-5">
                  <h3 className="font-display text-h3">
                    {t('custom.hourByHour')}
                    {activeDate
                      ? ` · ${formatDayLabel(locale, activeDate, state.data.generatedAt, t('common.today'), t('common.tomorrow'))}`
                      : ''}
                  </h3>
                  <div className="mt-3 overflow-x-auto rounded-lg border border-border/70">
                    <table className="w-full min-w-[560px] text-sm tabular-nums">
                      <thead>
                        <tr className="border-b border-border/70 text-start text-muted-foreground">
                          <th className="px-3 py-2 text-start font-medium">{t('custom.time')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.wind')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.gusts')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.waveHeight')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.swell')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.temp')}</th>
                          <th className="px-3 py-2 text-start font-medium">{t('custom.rain')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dayHours.map((point) => (
                          <tr
                            key={point.time}
                            className={cn(
                              'border-b border-border/40 last:border-0',
                              state.data.bestWindow &&
                                point.time >= state.data.bestWindow.start &&
                                point.time < state.data.bestWindow.end &&
                                activeDate === daily[0]?.date
                                ? 'bg-primary/10'
                                : undefined
                            )}
                          >
                            <td className="px-3 py-2 font-medium" dir="ltr">
                              {formatTime(locale, point.time)}
                            </td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.windSpeedKmh, ' km/h')}</td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.windGustKmh, ' km/h')}</td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.waveHeightM, ' m', 1)}</td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.swellHeightM, ' m', 1)}</td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.temperatureC, '°C')}</td>
                            <td className="px-3 py-2" dir="ltr">{fmt(point.precipitationMm, ' mm', 1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </PremiumCard>
          ) : null}

          {chartData.length > 0 ? (
            <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
              <h2 className="font-display text-h3">{t('custom.hourly')}</h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 28, right: 16, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="time"
                      minTickGap={40}
                      fontSize={12}
                      padding={{ left: 12, right: 12 }}
                    />
                    <YAxis
                      fontSize={12}
                      width={36}
                      domain={[
                        0,
                        (dataMax: number) =>
                          Math.max(10, Math.ceil(dataMax * 1.2)),
                      ]}
                    />
                    <Tooltip
                      position={{ y: 0 }}
                      allowEscapeViewBox={{ x: false, y: false }}
                      wrapperStyle={{ zIndex: 20, outline: 'none' }}
                      contentStyle={{
                        background: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '0.5rem',
                        color: 'hsl(var(--popover-foreground))',
                      }}
                      labelStyle={{
                        color: 'hsl(var(--popover-foreground))',
                        fontWeight: 600,
                      }}
                      itemStyle={{
                        color: 'hsl(var(--popover-foreground))',
                      }}
                      cursor={{ stroke: 'hsl(var(--border))' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="wind"
                      name={`${t('custom.wind')} (km/h)`}
                      stroke="#f59e0b"
                      strokeWidth={2}
                      fill="#f59e0b"
                      fillOpacity={0.15}
                      connectNulls
                    />
                    <Area
                      type="monotone"
                      dataKey="wave"
                      name={`${t('custom.waves')} (m)`}
                      stroke="#0ea5e9"
                      fill="#0ea5e9"
                      fillOpacity={0.2}
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
