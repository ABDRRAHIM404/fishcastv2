import { describe, expect, it, vi } from 'vitest';
import {
  MAX_SAVED_PLACES,
  canSaveMore,
  deleteSavedPlace,
  listSavedPlaces,
  parsePlaceNameParam,
  renameSavedPlace,
  savePlace,
  savedPlaceHref,
  validatePlaceName,
} from './saved-places';

/** Chainable fake PostgREST builder that records .eq() scoping. */
function fakeClient(result: { data?: unknown; error?: unknown; count?: number }) {
  const eqCalls: Array<[string, unknown]> = [];
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ['select', 'insert', 'update', 'delete', 'order', 'limit', 'gte', 'lte']) {
    builder[method] = vi.fn(chain);
  }
  builder.eq = vi.fn((column: string, value: unknown) => {
    eqCalls.push([column, value]);
    return builder;
  });
  builder.single = vi.fn(async () => ({
    data: result.data ?? null,
    error: result.error ?? null,
  }));
  // Awaiting the builder directly (list/count/delete paths).
  builder.then = (
    resolve: (value: unknown) => void
  ) =>
    resolve({
      data: result.data ?? [],
      error: result.error ?? null,
      count: result.count ?? 0,
    });
  const client = { from: vi.fn(() => builder) };
  return { client: client as never, eqCalls, builder };
}

describe('validatePlaceName', () => {
  it('trims and accepts a fisherman name', () => {
    expect(validatePlaceName('  My point  ')).toEqual({ ok: true, name: 'My point' });
  });
  it('rejects empty and whitespace-only names', () => {
    expect(validatePlaceName('')).toEqual({ ok: false, error: 'empty' });
    expect(validatePlaceName('   ')).toEqual({ ok: false, error: 'empty' });
  });
  it('rejects names over 80 characters', () => {
    expect(validatePlaceName('x'.repeat(81))).toEqual({
      ok: false,
      error: 'too-long',
    });
    expect(validatePlaceName('x'.repeat(80)).ok).toBe(true);
  });
});

describe('cap logic', () => {
  it('allows saving below the cap and blocks at it', () => {
    expect(canSaveMore(0)).toBe(true);
    expect(canSaveMore(MAX_SAVED_PLACES - 1)).toBe(true);
    expect(canSaveMore(MAX_SAVED_PLACES)).toBe(false);
  });
});

describe('savedPlaceHref / parsePlaceNameParam', () => {
  it('builds a conditions link carrying their name', () => {
    const href = savedPlaceHref({ name: 'My point', latitude: 30.42, longitude: -9.62 });
    expect(href).toContain('/forecast/custom?');
    expect(href).toContain('lat=30.42');
    expect(href).toContain('name=My+point');
  });
  it('sanitizes the name param', () => {
    expect(parsePlaceNameParam(null)).toBeNull();
    expect(parsePlaceNameParam('  ')).toBeNull();
    expect(parsePlaceNameParam('  My point ')).toBe('My point');
    expect(parsePlaceNameParam('x'.repeat(200))).toHaveLength(80);
  });
});

describe('ownership scoping in code', () => {
  it('list filters by user_id', async () => {
    const { client, eqCalls } = fakeClient({ data: [] });
    await listSavedPlaces(client, 'user-a');
    expect(eqCalls).toContainEqual(['user_id', 'user-a']);
  });

  it('rename scopes by id AND user_id', async () => {
    const { client, eqCalls } = fakeClient({});
    await renameSavedPlace(client, 'user-a', 'place-1', 'New name');
    expect(eqCalls).toContainEqual(['id', 'place-1']);
    expect(eqCalls).toContainEqual(['user_id', 'user-a']);
  });

  it('delete scopes by id AND user_id', async () => {
    const { client, eqCalls } = fakeClient({});
    await deleteSavedPlace(client, 'user-a', 'place-1');
    expect(eqCalls).toContainEqual(['id', 'place-1']);
    expect(eqCalls).toContainEqual(['user_id', 'user-a']);
  });

  it('save counts only own places before inserting', async () => {
    const { client, eqCalls } = fakeClient({
      count: 3,
      data: {
        id: 'p1',
        name: 'My point',
        latitude: 30.42,
        longitude: -9.62,
        created_at: '2026-12-21T20:00:00Z',
      },
    });
    const result = await savePlace(client, 'user-a', 'My point', {
      latitude: 30.42,
      longitude: -9.62,
    });
    expect(result.ok).toBe(true);
    expect(eqCalls).toContainEqual(['user_id', 'user-a']);
  });

  it('save refuses at the cap without inserting', async () => {
    const { client, builder } = fakeClient({ count: MAX_SAVED_PLACES });
    const result = await savePlace(client, 'user-a', 'My point', {
      latitude: 30.42,
      longitude: -9.62,
    });
    expect(result).toEqual({ ok: false, error: 'cap' });
    expect(builder.insert).not.toHaveBeenCalled();
  });

  it('save rejects invalid name and coordinates before any query', async () => {
    const { client } = fakeClient({});
    expect(
      await savePlace(client, 'user-a', '  ', { latitude: 30, longitude: -9 })
    ).toEqual({ ok: false, error: 'invalid-name' });
    expect(
      await savePlace(client, 'user-a', 'Rock', { latitude: 999, longitude: -9 })
    ).toEqual({ ok: false, error: 'invalid-coordinates' });
  });
});
