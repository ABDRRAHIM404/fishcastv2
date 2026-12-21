'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, BookmarkCheck, Loader2 } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { useAuth } from '@/components/auth/auth-provider';
import { createClient } from '@/lib/supabase/client';
import type { Coordinates } from '@/lib/custom-points/grid';
import {
  findSavedPlaceAt,
  savePlace,
  validatePlaceName,
  type SavedPlace,
} from '@/lib/saved-places/saved-places';

/**
 * "Save this place" — naming is the feature: the fisherman's own name
 * for his point, prominent, stored private to his account.
 */
export function SavePlace({
  coords,
  nextPath,
}: {
  coords: Coordinates;
  /** Internal path to return to after login. */
  nextPath: string;
}) {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SavedPlace | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSaved(null);
    setError(null);
    if (!user) return;
    let cancelled = false;
    findSavedPlaceAt(createClient(), user.id, coords).then((place) => {
      if (!cancelled && place) setSaved(place);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, coords.latitude, coords.longitude]);

  if (loading) {
    return (
      <div
        className="flex items-center gap-2 rounded-2xl border border-border/60 p-4 text-sm text-muted-foreground"
        role="status"
        aria-label={t('places.loading')}
      >
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t('places.loading')}
      </div>
    );
  }

  if (!user) {
    return (
      <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
        <h2 className="flex items-center gap-2 font-display text-h3">
          <Bookmark className="size-5 text-primary" aria-hidden />
          {t('places.saveTitle')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('places.loginToSave')}
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(nextPath)}`}
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          {t('places.loginButton')}
        </Link>
      </section>
    );
  }

  if (saved) {
    return (
      <section className="surface-glass rounded-2xl border border-primary/40 bg-primary/5 p-4 shadow-premium sm:p-5">
        <p className="flex items-center gap-2 font-medium">
          <BookmarkCheck className="size-5 text-primary" aria-hidden />
          {t('places.saved', { name: saved.name })}
        </p>
        <Link
          href="/account"
          className="mt-2 inline-block text-sm text-primary underline"
        >
          {t('places.title')}
        </Link>
      </section>
    );
  }

  async function onSave() {
    if (!user) return;
    const validated = validatePlaceName(name);
    if (!validated.ok) {
      setError(
        validated.error === 'empty'
          ? t('places.errorNameEmpty')
          : t('places.errorNameLong')
      );
      return;
    }
    setSaving(true);
    setError(null);
    const result = await savePlace(createClient(), user.id, name, coords);
    setSaving(false);
    if (result.ok) {
      setSaved(result.place);
    } else {
      setError(
        result.error === 'cap'
          ? t('places.errorCap')
          : result.error === 'invalid-name'
            ? t('places.errorNameEmpty')
            : t('places.errorGeneric')
      );
    }
  }

  return (
    <section className="surface-glass rounded-2xl border border-border/60 p-4 shadow-premium sm:p-5">
      <h2 className="flex items-center gap-2 font-display text-h3">
        <Bookmark className="size-5 text-primary" aria-hidden />
        {t('places.saveTitle')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('places.saveHint')}
      </p>
      <label
        htmlFor="place-name"
        className="mt-4 block text-sm font-medium"
      >
        {t('places.nameLabel')}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="place-name"
          type="text"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void onSave();
          }}
          placeholder={t('places.namePlaceholder')}
          className="min-h-12 flex-1 rounded-xl border border-border bg-background px-4 text-base outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/40"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave()}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Bookmark className="size-4" aria-hidden />
          )}
          {saving ? t('places.saving') : t('places.saveButton')}
        </button>
      </div>
      {error ? (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
