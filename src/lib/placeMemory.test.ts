import { describe, expect, it } from 'vitest';
import { placeMemory } from './placeMemory';
import { placeKey } from './scoring';
import type { CupEntry, Method } from './types';

let n = 0;
const cup = (method: Method, rating: number | null, extra: Partial<CupEntry> = {}): CupEntry => ({
  id: `c${n}`, createdAt: new Date(2026, 5, 1, 9, n++).toISOString(), photoUri: null, method, placeName: 'Moc', venueKind: 'independent', notes: [], origin: null,
  rating, score: 60, parts: { base: 60, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x', ...extra,
});
const key = placeKey({ placeName: 'Moc', venueKind: 'independent' });

describe('mekan hafızası', () => {
  it('yıldızlı fincan yoksa hiçbir şey demez (not olsa bile)', () => {
    expect(placeMemory([], key)).toBeNull();
    expect(placeMemory([cup('filter', null, { note: 'güzel' })], key)).toBeNull();
    expect(placeMemory([cup('filter', 5)], null)).toBeNull();
  });
  it('yöntem başına ortalama ve yalnız yıldızlı fincan sayısı; başka mekan karışmaz', () => {
    const m = placeMemory([cup('milk', 2), cup('filter', 5), cup('filter', 4), cup('filter', null), cup('filter', 1, { placeName: 'Başka' })], key)!;
    expect(m.methods).toEqual([{ method: 'filter', rated: 2, avg: 4.5 }, { method: 'milk', rated: 1, avg: 2 }]);
    expect(m.best?.method).toBe('filter');
  });
  it('tek fincana, az farka, tek yönteme ya da düşük ortalamaya "en sevdiğin" demez', () => {
    expect(placeMemory([cup('filter', 5), cup('milk', 2), cup('milk', 2)], key)!.best).toBeNull();
    expect(placeMemory([cup('filter', 4), cup('filter', 4), cup('milk', 4), cup('milk', 3), cup('milk', 4)], key)!.best).toBeNull();
    expect(placeMemory([cup('filter', 5), cup('filter', 5)], key)!.best).toBeNull();
    expect(placeMemory([cup('filter', 3), cup('filter', 3), cup('milk', 1)], key)!.best).toBeNull();
  });
  it('son yazılan not, liste sırasından bağımsız', () => {
    const a = cup('filter', 4, { note: 'eski' });
    const b = cup('filter', null, { note: ' yeni ' });
    expect(placeMemory([b, a], key)!.note).toBe('yeni');
    expect(placeMemory([a, b], key)!.note).toBe('yeni');
  });
});
