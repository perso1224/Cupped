// Hızlandırmalar sonucu değiştirmemeli: tarih sıralaması, zincir önbelleği.
import { describe, expect, it } from 'vitest';
import { newestFirst, sortedByDate } from './palate';
import { matchChain } from './scoring';
import type { CupEntry } from './types';


function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const PLACES = ['Starbucks Moda', 'Starbucks Kadıköy', 'Kafe X', 'Armado', 'Кофе', ' '.repeat(90) + 'x'];
function cup(r: () => number, id: string): CupEntry {
  const place = r() < 0.6 ? PLACES[Math.floor(r() * PLACES.length)] : null;
  return {
    id,
    createdAt: new Date(Date.UTC(2026, 9, 1) + Math.floor(r() * 60) * 43_200_000).toISOString(), // eşit tarihler de olsun
    photoUri: null,
    method: (['espresso', 'filter', 'turkish'] as const)[Math.floor(r() * 3)],
    placeName: place,
    venueKind: place ? (matchChain(place) ? 'chain' : 'independent') : 'home',
    notes: r() < 0.4 ? ['fruity'] : [],
    origin: null,
    brew: null,
    note: r() < 0.2 ? 'güzel "not"' : null,
    rating: null,
    captureMs: 5,
    photoCheck: 'skipped',
    score: 60,
    parts: { base: 30, effort: 15, depth: 5, discovery: 10, selectivity: 0 },
    palateTypeId: 'pure_intensity',
    ...(r() < 0.2 ? { ileride: { a: 1 }, bos: undefined } : {}),
  } as CupEntry;
}

describe('tarih sıralaması', () => {
  it('localeCompare ile birebir aynı sıra (karışık, düz, ters, eşit tarihli)', () => {
    const r = rng(5);
    for (let t = 0; t < 200; t++) {
      const list = Array.from({ length: Math.floor(r() * 30) }, (_, i) => cup(r, String(i)));
      const asc = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const desc = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      for (const input of [list, asc, desc, [...asc].reverse()]) {
        const before = [...input];
        expect(sortedByDate(input)).toEqual([...input].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        expect(newestFirst(input)).toEqual([...input].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        expect(input).toEqual(before);
      }
    }
  });
});

describe('zincir önbelleği', () => {
  it('ikinci sorguda da aynı cevap (zincir olmayan ad dahil)', () => {
    for (let i = 0; i < 2; i++) {
      expect(matchChain('Starbucks Moda')).toBe('Starbucks');
      expect(matchChain('Armado Coffee')).toBeNull();
      expect(matchChain('')).toBeNull();
    }
  });
});
