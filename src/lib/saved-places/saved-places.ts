import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidCoordinates, type Coordinates } from '@/lib/custom-points/grid';
import type { Database } from '@/lib/supabase/types';

/**
 * Saved places (step 3): a fisherman's own named points, private to
 * their account. Every query here is scoped to the signed-in user_id
 * in code, and RLS enforces the same rule in the database.
 */

export const MAX_SAVED_PLACES = 100;
export const MAX_PLACE_NAME_LENGTH = 80;

export interface SavedPlace {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  createdAt: string;
}

export type PlaceNameError = 'empty' | 'too-long';

export function validatePlaceName(
  raw: string
): { ok: true; name: string } | { ok: false; error: PlaceNameError } {
  const name = raw.trim();
  if (name.length === 0) return { ok: false, error: 'empty' };
  if (name.length > MAX_PLACE_NAME_LENGTH) {
    return { ok: false, error: 'too-long' };
  }
  return { ok: true, name };
}

export function canSaveMore(currentCount: number): boolean {
  return currentCount < MAX_SAVED_PLACES;
}

/** Conditions page link for a saved place, titled with their name. */
export function savedPlaceHref(place: {
  name: string;
  latitude: number;
  longitude: number;
}): string {
  const params = new URLSearchParams({
    lat: String(place.latitude),
    lng: String(place.longitude),
    name: place.name,
  });
  return `/forecast/custom?${params.toString()}`;
}

/** Sanitize the ?name= display param (never trusted beyond display). */
export function parsePlaceNameParam(raw: string | null): string | null {
  if (!raw) return null;
  const name = raw.trim().slice(0, MAX_PLACE_NAME_LENGTH);
  return name.length > 0 ? name : null;
}

type Client = SupabaseClient<Database>;

interface SavedPlaceRow {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  created_at: string;
}

function toSavedPlace(row: SavedPlaceRow): SavedPlace {
  return {
    id: row.id,
    name: row.name,
    latitude: row.latitude,
    longitude: row.longitude,
    createdAt: row.created_at,
  };
}

const COLUMNS = 'id, name, latitude, longitude, created_at';

export async function listSavedPlaces(
  supabase: Client,
  userId: string
): Promise<SavedPlace[]> {
  const { data, error } = await supabase
    .from('saved_places')
    .select(COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(MAX_SAVED_PLACES);
  if (error) throw error;
  return (data ?? []).map(toSavedPlace);
}

export type SavePlaceResult =
  | { ok: true; place: SavedPlace }
  | { ok: false; error: 'invalid-name' | 'invalid-coordinates' | 'cap' | 'failed' };

export async function savePlace(
  supabase: Client,
  userId: string,
  name: string,
  coords: Coordinates
): Promise<SavePlaceResult> {
  const validated = validatePlaceName(name);
  if (!validated.ok) return { ok: false, error: 'invalid-name' };
  if (!isValidCoordinates(coords.latitude, coords.longitude)) {
    return { ok: false, error: 'invalid-coordinates' };
  }

  const { count, error: countError } = await supabase
    .from('saved_places')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (countError) return { ok: false, error: 'failed' };
  if (!canSaveMore(count ?? 0)) return { ok: false, error: 'cap' };

  const { data, error } = await supabase
    .from('saved_places')
    .insert({
      user_id: userId,
      name: validated.name,
      latitude: coords.latitude,
      longitude: coords.longitude,
    })
    .select(COLUMNS)
    .single();
  if (error || !data) return { ok: false, error: 'failed' };
  return { ok: true, place: toSavedPlace(data) };
}

/** The place already saved at (nearly) these coordinates, if any. */
export async function findSavedPlaceAt(
  supabase: Client,
  userId: string,
  coords: Coordinates
): Promise<SavedPlace | null> {
  const epsilon = 0.0001; // ~11 m
  const { data, error } = await supabase
    .from('saved_places')
    .select(COLUMNS)
    .eq('user_id', userId)
    .gte('latitude', coords.latitude - epsilon)
    .lte('latitude', coords.latitude + epsilon)
    .gte('longitude', coords.longitude - epsilon)
    .lte('longitude', coords.longitude + epsilon)
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return data[0] ? toSavedPlace(data[0]) : null;
}

export async function renameSavedPlace(
  supabase: Client,
  userId: string,
  placeId: string,
  name: string
): Promise<boolean> {
  const validated = validatePlaceName(name);
  if (!validated.ok) return false;
  const { error } = await supabase
    .from('saved_places')
    .update({ name: validated.name, updated_at: new Date().toISOString() })
    .eq('id', placeId)
    .eq('user_id', userId);
  return !error;
}

export async function deleteSavedPlace(
  supabase: Client,
  userId: string,
  placeId: string
): Promise<boolean> {
  const { error } = await supabase
    .from('saved_places')
    .delete()
    .eq('id', placeId)
    .eq('user_id', userId);
  return !error;
}
