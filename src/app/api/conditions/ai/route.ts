import { NextResponse } from 'next/server';
import { parseCoordinates } from '@/lib/custom-points/grid';
import { clientIp, createRateLimiter } from '@/lib/custom-points/rate-limit';
import { getCustomAiSummary, type CustomAiLocale } from '@/lib/custom-points/ai';
import { TooFarFromCoastError } from '@/lib/custom-points/service';

export const dynamic = 'force-dynamic';

// AI summaries are cached per grid cell + locale + hour; this cap only
// stops abuse loops.
const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 });

/**
 * GET /api/conditions/ai?lat=&lng=&locale=en|fr|ar
 * AI summary from conditions + best window + week data only.
 * No species, no safety verdict, no score. Falls back deterministically.
 */
export async function GET(request: Request) {
  if (!limiter.check(clientIp(request))) {
    return NextResponse.json(
      { error: 'Too many requests', code: 'rate_limited' },
      { status: 429 }
    );
  }
  const { searchParams } = new URL(request.url);
  const coords = parseCoordinates(searchParams.get('lat'), searchParams.get('lng'));
  if (!coords) {
    return NextResponse.json(
      { error: 'Invalid lat/lng', code: 'invalid_coordinates' },
      { status: 400 }
    );
  }
  const rawLocale = searchParams.get('locale');
  const locale: CustomAiLocale =
    rawLocale === 'fr' || rawLocale === 'ar' ? rawLocale : 'en';
  try {
    return NextResponse.json(await getCustomAiSummary(coords, locale));
  } catch (error) {
    if (error instanceof TooFarFromCoastError) {
      return NextResponse.json(
        { error: 'No marine data near this point', code: error.code },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to load summary', code: 'provider_error' },
      { status: 502 }
    );
  }
}
