'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Loader2, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { useAuth } from '@/components/auth/auth-provider';
import { createClient } from '@/lib/supabase/client';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCoordinates } from '@/lib/custom-points/grid';
import {
  deleteSavedPlace,
  listSavedPlaces,
  renameSavedPlace,
  savedPlaceHref,
  validatePlaceName,
  type SavedPlace,
} from '@/lib/saved-places/saved-places';

/** Load the signed-in user's saved places (empty when logged out). */
export function useSavedPlaces(): {
  places: SavedPlace[];
  loading: boolean;
  error: boolean;
  reload: () => void;
} {
  const { user, loading: authLoading } = useAuth();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPlaces([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(false);
    listSavedPlaces(createClient(), user.id)
      .then((rows) => {
        if (!cancelled) setPlaces(rows);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, authLoading, version]);

  return { places, loading: authLoading || loading, error, reload };
}

export function SavedPlacesList() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { places, loading, error, reload } = useSavedPlaces();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!user) return null;

  async function onRename(place: SavedPlace) {
    if (!user) return;
    const validated = validatePlaceName(editName);
    if (!validated.ok) {
      setActionError(
        validated.error === 'empty'
          ? t('places.errorNameEmpty')
          : t('places.errorNameLong')
      );
      return;
    }
    setBusyId(place.id);
    setActionError(null);
    const ok = await renameSavedPlace(
      createClient(),
      user.id,
      place.id,
      editName
    );
    setBusyId(null);
    if (ok) {
      setEditingId(null);
      reload();
    } else {
      setActionError(t('places.errorGeneric'));
    }
  }

  async function onDelete(place: SavedPlace) {
    if (!user) return;
    if (!window.confirm(t('places.deleteConfirm', { name: place.name }))) {
      return;
    }
    setBusyId(place.id);
    setActionError(null);
    const ok = await deleteSavedPlace(createClient(), user.id, place.id);
    setBusyId(null);
    if (ok) reload();
    else setActionError(t('places.errorGeneric'));
  }

  return (
    <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
      <h2 className="flex items-center gap-2 font-display text-h3">
        <Bookmark className="size-5 text-primary" aria-hidden />
        {t('places.title')}
      </h2>

      {loading ? (
        <div
          className="mt-4 space-y-2"
          role="status"
          aria-label={t('places.loading')}
        >
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
        </div>
      ) : error ? (
        <p className="mt-3 text-sm text-destructive">{t('places.loadError')}</p>
      ) : places.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {t('places.empty')}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border/60">
          {places.map((place) => (
            <li key={place.id} className="py-3">
              {editingId === place.id ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={editName}
                    maxLength={80}
                    autoFocus
                    aria-label={t('places.nameLabel')}
                    onChange={(event) => setEditName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void onRename(place);
                    }}
                    className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-base outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/40"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === place.id}
                      onClick={() => void onRename(place)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                    >
                      {busyId === place.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : null}
                      {t('places.renameSave')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-medium transition hover:border-primary/60"
                    >
                      {t('places.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{place.name}</p>
                    <p className="flex items-center gap-1 text-sm tabular-nums text-muted-foreground">
                      <MapPin className="size-3.5" aria-hidden />
                      {formatCoordinates(place)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Link
                      href={savedPlaceHref(place)}
                      className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      {t('places.viewConditions')}
                    </Link>
                    <button
                      type="button"
                      aria-label={t('places.rename')}
                      title={t('places.rename')}
                      onClick={() => {
                        setEditingId(place.id);
                        setEditName(place.name);
                        setActionError(null);
                      }}
                      className="inline-flex size-11 items-center justify-center rounded-full border border-border transition hover:border-primary/60"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={t('places.delete')}
                      title={t('places.delete')}
                      disabled={busyId === place.id}
                      onClick={() => void onDelete(place)}
                      className="inline-flex size-11 items-center justify-center rounded-full border border-border transition hover:border-destructive/50 hover:text-destructive disabled:opacity-60"
                    >
                      {busyId === place.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-4" aria-hidden />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {actionError ? (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {actionError}
        </p>
      ) : null}
    </section>
  );
}
