'use client';

import { useEffect, useState } from 'react';
import { EasyTabs } from './easy-tabs';
import { Skeleton } from '@/components/ui/skeleton';
import type { CustomConditions } from '@/lib/custom-points/service';

/**
 * Easy tab-pages for a curated spot, fed by the same conditions API.
 * Presentation layer only — spot score, safety and species stay in
 * their existing sections below.
 */
export function EasyTabsForCoords({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const [data, setData] = useState<CustomConditions | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/conditions?lat=${latitude}&lng=${longitude}`)
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | CustomConditions
          | { code?: string }
          | null;
        if (cancelled) return;
        if (response.ok && body && 'resolved' in body) setData(body);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);

  if (failed) return null;
  if (!data) {
    return (
      <div className="space-y-3" role="status">
        <Skeleton className="h-11 rounded-full" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }
  return <EasyTabs data={data} latitude={latitude} longitude={longitude} />;
}
