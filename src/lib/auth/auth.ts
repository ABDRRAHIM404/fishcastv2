/** Pure auth helpers: validation, error mapping, safe redirects. */

export const PASSWORD_MIN_LENGTH = 8;

export type AuthErrorKey =
  | 'auth.errorInvalidEmail'
  | 'auth.errorPasswordShort'
  | 'auth.errorWrongCredentials'
  | 'auth.errorEmailTaken'
  | 'auth.errorWeakPassword'
  | 'auth.errorSignupDisabled'
  | 'auth.errorRateLimit'
  | 'auth.errorGeneric';

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validateCredentials(
  email: string,
  password: string
): AuthErrorKey | null {
  if (!isValidEmail(email)) return 'auth.errorInvalidEmail';
  if (password.length < PASSWORD_MIN_LENGTH) return 'auth.errorPasswordShort';
  return null;
}

/** Map a Supabase Auth error (code and/or message) to a dictionary key. */
export function mapAuthError(error: {
  code?: string;
  message?: string;
  status?: number;
}): AuthErrorKey {
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();
  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials')
  ) {
    return 'auth.errorWrongCredentials';
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'auth.errorEmailTaken';
  }
  if (code === 'weak_password' || message.includes('password should be')) {
    return 'auth.errorWeakPassword';
  }
  if (code === 'signup_disabled' || message.includes('signups not allowed')) {
    return 'auth.errorSignupDisabled';
  }
  if (
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    error.status === 429
  ) {
    return 'auth.errorRateLimit';
  }
  if (code === 'validation_failed' || message.includes('invalid email')) {
    return 'auth.errorInvalidEmail';
  }
  return 'auth.errorGeneric';
}

/**
 * Only internal paths may be used as a post-login destination.
 * Anything else (absolute URLs, protocol-relative, backslashes) falls back.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback;
  if (!next.startsWith('/') || next.startsWith('//')) return fallback;
  if (next.includes('\\') || next.includes('://')) return fallback;
  if (/[\s\u0000-\u001f]/.test(next)) return fallback;
  return next;
}

export function accountInitial(email: string | null | undefined): string {
  const first = email?.trim().charAt(0);
  return first ? first.toUpperCase() : '?';
}
