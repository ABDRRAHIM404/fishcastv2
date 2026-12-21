import { describe, expect, it } from 'vitest';
import {
  accountInitial,
  isValidEmail,
  mapAuthError,
  safeNextPath,
  validateCredentials,
} from './auth';

describe('validateCredentials', () => {
  it('accepts a valid email and 8+ password', () => {
    expect(validateCredentials('a@b.co', '12345678')).toBeNull();
  });
  it('rejects bad emails', () => {
    expect(isValidEmail('nope')).toBe(false);
    expect(validateCredentials('nope', '12345678')).toBe('auth.errorInvalidEmail');
  });
  it('rejects short passwords', () => {
    expect(validateCredentials('a@b.co', 'short')).toBe('auth.errorPasswordShort');
  });
});

describe('mapAuthError', () => {
  it('maps wrong credentials', () => {
    expect(mapAuthError({ code: 'invalid_credentials' })).toBe('auth.errorWrongCredentials');
    expect(mapAuthError({ message: 'Invalid login credentials' })).toBe('auth.errorWrongCredentials');
  });
  it('maps email taken', () => {
    expect(mapAuthError({ code: 'user_already_exists' })).toBe('auth.errorEmailTaken');
  });
  it('maps weak password, signup disabled, rate limit', () => {
    expect(mapAuthError({ code: 'weak_password' })).toBe('auth.errorWeakPassword');
    expect(mapAuthError({ message: 'Signups not allowed for this instance' })).toBe('auth.errorSignupDisabled');
    expect(mapAuthError({ status: 429 })).toBe('auth.errorRateLimit');
  });
  it('falls back to generic', () => {
    expect(mapAuthError({ message: 'boom' })).toBe('auth.errorGeneric');
  });
});

describe('safeNextPath', () => {
  it('keeps internal paths', () => {
    expect(safeNextPath('/map')).toBe('/map');
    expect(safeNextPath('/forecast/custom?lat=1&lng=2')).toBe('/forecast/custom?lat=1&lng=2');
  });
  it('rejects external and tricky paths', () => {
    expect(safeNextPath('https://evil.example')).toBe('/');
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('/\\evil.example')).toBe('/');
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath('')).toBe('/');
  });
});

describe('accountInitial', () => {
  it('uppercases first letter', () => {
    expect(accountInitial('abderrahim@example.com')).toBe('A');
    expect(accountInitial(null)).toBe('?');
  });
});
