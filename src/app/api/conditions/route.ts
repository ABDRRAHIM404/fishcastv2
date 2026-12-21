import { NextResponse } from 'next/server';
import { parseCoordinates } from '@/lib/custom-points/grid';
import { clientIp, createRateLimiter } from '@/lib/custom-points/rate-limit';
import {
  getCustomConditions,
  TooFarFromCoastError,
} from '@/lib/custom-points/service';

export const dynamic = 'force-dynamic';

// Custom points are unlimited by nature, so cap per IP. 60/min is far
// above real use (one page load = one request, grid cache absorbs taps).
const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 });

/**
 * GET /api/conditions?lat=<lat>&lng=<lng>
 * Conditions ONLY for a user-picked point: weather, wind, waves, tide,
 * daylight and an hourly conditions series. No score/safety/species —
 * those need verified local knowledge and stay with curated spots.
 */
export async function GET(request: Request) {
  if (!limiter.check(clientIp(request))) {
    return NextResponse.json(
      { error: 'Too many requests', code: 'rate_limited' },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const coords = parseCoordinates(
    searchParams.get('lat'),
    searchParams.get('lng')
  );
  if (!coords) {
    return NextResponse.json(
      { error: 'Invalid lat/lng', code: 'invalid_coordinates' },
      { status: 400 }
    );
  }

  try {
    const conditions = await getCustomConditions(coords);
    return NextResponse.json(conditions);
  } catch (error) {
    if (error instanceof TooFarFromCoastError) {
      return NextResponse.json(
        {
          error: 'No marine data near this point; pick a point on the coast',
          code: error.code,
        },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to load conditions', code: 'provider_error' },
      { status: 502 }
    );
  }
}
