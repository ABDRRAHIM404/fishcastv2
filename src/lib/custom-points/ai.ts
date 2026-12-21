import 'server-only';
import {
  GEMINI_API_BASE,
  GEMINI_FALLBACK_MODEL,
  GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
  GENERATION_CONFIG,
  isAiEnabled,
} from '@/lib/ai/constants';
import { gridKey, type Coordinates } from './grid';
import { getCustomConditions, type CustomConditions } from './service';

export type CustomAiLocale = 'en' | 'fr' | 'ar';

export interface CustomAiSummary {
  summary: string;
  tips: string[];
  source: 'gemini' | 'fallback';
  generatedAt: string;
}

const LANGUAGE: Record<CustomAiLocale, string> = {
  en: 'English',
  fr: 'French',
  ar: 'Arabic',
};

const SYSTEM_PROMPT = `You summarize sea and weather conditions for a fisherman's own chosen point on the Moroccan Atlantic coast.
Hard rules:
- Use ONLY the numbers provided. Never invent data.
- Never mention fish species, bait, or what to catch.
- Never give a safety verdict (never say safe, dangerous, or risky) and never give a numeric score or rating.
- Never claim local knowledge about this exact place.
- Talk about wind, waves, swell, tide timing, temperature, rain, and the best window times provided.
- Write in the requested language, simple and short.
Reply with JSON only: {"summary": "2-3 sentences", "tips": ["short tip", "short tip"]}`;

function contextText(data: CustomConditions): string {
  const wind = data.wind.status === 'ok' ? data.wind.data : null;
  const waves = data.waves.status === 'ok' ? data.waves.data : null;
  const weather = data.weather.status === 'ok' ? data.weather.data : null;
  const tide = data.tide.status === 'ok' ? data.tide.data : null;
  const lines = [
    `Now: wind ${wind?.speedKmh ?? '?'} km/h, gusts ${wind?.gustKmh ?? '?'} km/h, direction ${wind?.directionCompass ?? '?'}.`,
    `Waves ${waves?.waveHeightM ?? '?'} m, swell ${waves?.swellHeightM ?? '?'} m, sea temperature ${waves?.seaSurfaceTemperatureC ?? '?'} C.`,
    `Air ${weather?.temperatureC ?? '?'} C, rain ${weather?.precipitationMm ?? '?'} mm, cloud ${weather?.cloudCoverPct ?? '?'}%.`,
    `Tide height ${tide?.heightM ?? '?'} m, trend ${tide?.trend ?? '?'}.`,
  ];
  if (data.bestWindow) {
    lines.push(
      `Best window today (Africa/Casablanca): ${data.bestWindow.start} to ${data.bestWindow.end}, average wind ${data.bestWindow.avgWindKmh?.toFixed(0) ?? '?'} km/h, average swell ${data.bestWindow.avgSwellHeightM?.toFixed(1) ?? '?'} m.`
    );
  }
  for (const day of data.daily.slice(0, 7)) {
    lines.push(
      `${day.date}: wind ${day.windMinKmh?.toFixed(0) ?? '?'}-${day.windMaxKmh?.toFixed(0) ?? '?'} km/h, max swell ${day.swellMaxM?.toFixed(1) ?? '?'} m, temp ${day.temperatureMinC?.toFixed(0) ?? '?'}-${day.temperatureMaxC?.toFixed(0) ?? '?'} C, rain ${day.precipitationMm?.toFixed(1) ?? '?'} mm.`
    );
  }
  return lines.join('\n');
}

const BANNED =
  /\b(score|rating|\d+\s*\/\s*10|safe|dangerous|risky|species|bait|sea bass|bream|mackerel|sardine|octopus|dorade|barracuda|grouper|sole|mullet)\b|درجة|آمن|خطير|أنواع|طُعم/i;

export function isCustomAiGrounded(text: string): boolean {
  return text.length > 0 && text.length <= 1200 && !BANNED.test(text);
}

function parseSummary(text: string): { summary: string; tips: string[] } | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as {
      summary?: unknown;
      tips?: unknown;
    };
    if (typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
      return null;
    }
    const tips = Array.isArray(parsed.tips)
      ? parsed.tips
          .filter((tip): tip is string => typeof tip === 'string' && tip.trim().length > 0)
          .slice(0, 3)
      : [];
    const all = [parsed.summary, ...tips].join(' ');
    if (!isCustomAiGrounded(all)) return null;
    return { summary: parsed.summary.trim(), tips };
  } catch {
    return null;
  }
}

async function callGemini(
  model: string,
  apiKey: string,
  data: CustomConditions,
  locale: CustomAiLocale
): Promise<{ summary: string; tips: string[] } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const res = await fetch(`${GEMINI_API_BASE}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Language: ${LANGUAGE[locale]}.\nConditions:\n${contextText(data)}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: GENERATION_CONFIG.temperature,
          maxOutputTokens: GENERATION_CONFIG.maxOutputTokens,
          candidateCount: GENERATION_CONFIG.candidateCount,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === 'string' ? parseSummary(text) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function timeHm(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Africa/Casablanca',
  }).format(new Date(iso));
}

/** Deterministic fallback built only from the same numbers. */
export function fallbackSummary(
  data: CustomConditions,
  locale: CustomAiLocale
): { summary: string; tips: string[] } {
  const wind = data.wind.status === 'ok' ? data.wind.data.speedKmh : null;
  const swell = data.waves.status === 'ok' ? data.waves.data.swellHeightM : null;
  const windowText = data.bestWindow
    ? `${timeHm(data.bestWindow.start)}–${timeHm(data.bestWindow.end)}`
    : null;
  if (locale === 'fr') {
    return {
      summary: `Vent ${wind?.toFixed(0) ?? '—'} km/h et houle ${swell?.toFixed(1) ?? '—'} m maintenant.${windowText ? ` Le créneau le plus calme aujourd’hui : ${windowText}.` : ''}`,
      tips: windowText ? [`Visez le créneau ${windowText}.`] : [],
    };
  }
  if (locale === 'ar') {
    return {
      summary: `الرياح ${wind?.toFixed(0) ?? '—'} كم/س والانتفاخ ${swell?.toFixed(1) ?? '—'} م الآن.${windowText ? ` أهدأ فترة اليوم: ${windowText}.` : ''}`,
      tips: windowText ? [`استهدف فترة ${windowText}.`] : [],
    };
  }
  return {
    summary: `Wind ${wind?.toFixed(0) ?? '—'} km/h and swell ${swell?.toFixed(1) ?? '—'} m now.${windowText ? ` Calmest window today: ${windowText}.` : ''}`,
    tips: windowText ? [`Aim for the ${windowText} window.`] : [],
  };
}

const cache = new Map<string, { expiresAt: number; value: CustomAiSummary }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

export async function getCustomAiSummary(
  coords: Coordinates,
  locale: CustomAiLocale
): Promise<CustomAiSummary> {
  const data = await getCustomConditions(coords);
  const key = `${gridKey(data.resolved)}:${locale}:${data.generatedAt.slice(0, 13)}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let result: CustomAiSummary | null = null;
  const apiKey = process.env.GEMINI_API_KEY;
  if (isAiEnabled() && apiKey) {
    const fromModel =
      (await callGemini(GEMINI_MODEL, apiKey, data, locale)) ??
      (await callGemini(GEMINI_FALLBACK_MODEL, apiKey, data, locale));
    if (fromModel) {
      result = {
        ...fromModel,
        source: 'gemini',
        generatedAt: new Date().toISOString(),
      };
    }
  }
  if (!result) {
    result = {
      ...fallbackSummary(data, locale),
      source: 'fallback',
      generatedAt: new Date().toISOString(),
    };
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return result;
}
