'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import {
  mapAuthError,
  safeNextPath,
  validateCredentials,
  type AuthErrorKey,
} from '@/lib/auth/auth';
import { cn } from '@/lib/utils';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next'), '/account');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorKey, setErrorKey] = useState<AuthErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateCredentials(email, password);
    if (validationError) {
      setErrorKey(validationError);
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    const supabase = createClient();
    const { data, error } =
      mode === 'signup'
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
    setSubmitting(false);
    if (error) {
      setErrorKey(mapAuthError(error));
      return;
    }
    // With autoconfirm on, signup returns a session immediately.
    if (mode === 'signup' && !data.session) {
      setErrorKey('auth.errorGeneric');
      return;
    }
    router.push(next);
    router.refresh();
  }

  const inputClass =
    'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="font-display text-h2">
        {t(mode === 'signup' ? 'auth.signupTitle' : 'auth.loginTitle')}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(mode === 'signup' ? 'auth.signupHint' : 'auth.loginHint')}
      </p>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        <div className="grid gap-1.5">
          <label htmlFor="auth-email" className="text-sm font-medium">
            {t('auth.email')}
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="auth-password" className="text-sm font-medium">
            {t('auth.password')}
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={cn(inputClass, 'pe-11')}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
              className="absolute inset-y-0 end-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
            </button>
          </div>
          {mode === 'signup' ? (
            <p className="text-xs text-muted-foreground">{t('auth.passwordHint')}</p>
          ) : null}
        </div>
        {errorKey ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t(errorKey)}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {submitting ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
          {t(mode === 'signup' ? 'auth.signupButton' : 'auth.loginButton')}
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {t(mode === 'signup' ? 'auth.haveAccount' : 'auth.noAccount')}{' '}
        <Link
          href={mode === 'signup' ? '/login' : '/signup'}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t(mode === 'signup' ? 'auth.loginButton' : 'auth.signupButton')}
        </Link>
      </p>
    </div>
  );
}
