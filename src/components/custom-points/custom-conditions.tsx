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
import { ArrowLeft, Cloud, Droplets, Sun, Waves, Wind } from 'lucide-react';
import { MarineCard, MarineMetric } from '@/components/marine/marine-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/i18n/provider';
import { formatCoordinates } from '@/lib/custom-points/grid';
import type { CustomConditions } from '@/lib/custom-points/service';
import { SavePlace } from '@/components/saved-places/save-place';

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

/** Conditions-only view for a user-picked point. */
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
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });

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
    return state.data.hourly.map((point) => ({
      time: timeLabel(point.time),
      wind: point.windSpeedKmh,
      wave: point.waveHeightM,
      seaLevel: point.seaLevelM,
    }));
  }, [state]);

  const title = placeName ?? formatCoordinates({ latitude, longitude });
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
        <p className="tabular-nums text-muted-foreground">
          {formatCoordinates({ latitude, longitude })}
        </p>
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
              })}{' '}
              <span className="tabular-nums">
                ({formatCoordinates(state.data.resolved)})
              </span>
            </p>
          ) : null}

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
                    value={state.data.tide.data.trend ?? '—'}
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

          {chartData.length > 0 ? (
            <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
              <h2 className="font-display text-h3">{t('custom.hourly')}</h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 12, right: 16, bottom: 0, left: 0 }}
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
