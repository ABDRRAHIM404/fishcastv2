'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { useAuth } from '@/components/auth/auth-provider';
import { accountInitial } from '@/lib/auth/auth';
import { cn } from '@/lib/utils';

/**
 * Header/sidebar account state: log-in button when signed out,
 * initial avatar linking to /account when signed in.
 */
export function AccountButton({
  compact = false,
  className,
  onNavigate,
}: {
  compact?: boolean;
  className?: string;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const pathname = usePathname();

  if (loading) {
    return <div aria-hidden className={cn('min-h-11', className)} />;
  }

  if (!user) {
    const next =
      pathname && pathname !== '/login' && pathname !== '/signup'
        ? `?next=${encodeURIComponent(pathname)}`
        : '';
    return (
      <Link
        href={`/login${next}`}
        onClick={onNavigate}
        className={cn(
          'flex min-h-11 items-center justify-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 text-sm font-medium text-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className
        )}
      >
        <LogIn className="size-5 shrink-0" aria-hidden />
        {!compact ? <span>{t('auth.loginButton')}</span> : null}
      </Link>
    );
  }

  return (
    <Link
      href="/account"
      onClick={onNavigate}
      aria-label={t('auth.account')}
      title={user.email ?? t('auth.account')}
      className={cn(
        'flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border/80 bg-card/35 px-3 text-sm font-medium transition hover:border-primary/45 hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-sm font-semibold text-primary">
        {accountInitial(user.email)}
      </span>
      {!compact ? (
        <span className="max-w-36 truncate">{user.email}</span>
      ) : null}
    </Link>
  );
}
