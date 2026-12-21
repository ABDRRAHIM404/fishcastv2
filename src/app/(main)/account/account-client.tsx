'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, LogOut } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { useAuth } from '@/components/auth/auth-provider';
import { accountInitial } from '@/lib/auth/auth';
import { SavedPlacesList } from '@/components/saved-places/saved-places-list';
import { useState } from 'react';

export function AccountClient() {
  const { t, locale } = useI18n();
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-40 items-center justify-center" role="status" aria-label={t('auth.loading')}>
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-md text-center">
        <h1 className="font-display text-h2">{t('auth.account')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('auth.loginHint')}</p>
        <Link
          href="/login?next=/account"
          className="mt-6 flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('auth.loginButton')}
        </Link>
      </div>
    );
  }

  const memberSince = user.created_at
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
        new Date(user.created_at)
      )
    : null;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <h1 className="font-display text-h2">{t('auth.account')}</h1>
      <div className="mt-6 flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/20 text-lg font-semibold text-primary">
          {accountInitial(user.email)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{user.email}</p>
          {memberSince ? (
            <p className="text-sm text-muted-foreground">
              {t('auth.memberSince', { date: memberSince })}
            </p>
          ) : null}
        </div>
      </div>
      <SavedPlacesList />
      <button
        type="button"
        disabled={signingOut}
        onClick={async () => {
          setSigningOut(true);
          await signOut();
          router.push('/');
          router.refresh();
        }}
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 font-medium transition hover:border-destructive/50 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {signingOut ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <LogOut className="size-5" aria-hidden />}
        {t('auth.logoutButton')}
      </button>
    </div>
  );
}
