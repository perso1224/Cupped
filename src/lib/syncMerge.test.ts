import { describe, expect, it } from 'vitest';
import { entryHash, planMerge, stableStringify } from './syncMerge';
import type { CupEntry } from './types';

const cup = (id: string, p: Partial<CupEntry> = {}): CupEntry => ({
  id,
  createdAt: '2026-12-01T08:00:00.000Z',
  photoUri: null,
  method: 'filter',
  placeName: null,
  venueKind: 'home',
  notes: [],
  origin: null,
  score: 60,
  parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 },
  palateTypeId: 'pourover_philosopher',
  ...p,
});
const remote = (e: CupEntry, deleted = false) => ({ id: e.id, data: JSON.parse(JSON.stringify(e)), deleted });

describe('stableStringify', () => {
  it('anahtar sırasından bağımsız', () => {
    expect(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(stableStringify({ a: [2, { c: 2, d: 1 }], b: 1 }));
  });
});

describe('planMerge', () => {
  it('ilk eşitleme: telefondakiler yüklenir', () => {
    const p = planMerge([cup('a'), cup('b')], [], {});
    expect(p.upload.map((e) => e.id).sort()).toEqual(['a', 'b']);
    expect(Object.keys(p.known).sort()).toEqual(['a', 'b']);
  });

  it('yeniden kurulum: hesaptakiler indirilir', () => {
    const a = cup('a');
    const p = planMerge([], [remote(a)], {});
    expect(p.download.map((e) => e.id)).toEqual(['a']);
    expect(p.deleteRemote).toEqual([]);
  });

  it('telefonda silinen hesapta da silinir', () => {
    const a = cup('a');
    const p = planMerge([], [remote(a)], { a: entryHash(a) });
    expect(p.deleteRemote).toEqual(['a']);
    expect(p.known.a).toBeUndefined();
  });

  it('başka cihazda silinen burada da silinir (burada değişmediyse)', () => {
    const a = cup('a');
    const p = planMerge([a], [remote(a, true)], { a: entryHash(a) });
    expect(p.deleteLocal).toEqual(['a']);
  });

  it('başka cihazda düzenlenen indirilir; burada düzenlenen yüklenir', () => {
    const a = cup('a');
    const edited = cup('a', { note: 'güzel' });
    expect(planMerge([a], [remote(edited)], { a: entryHash(a) }).download[0].note).toBe('güzel');
    expect(planMerge([edited], [remote(a)], { a: entryHash(a) }).upload[0].note).toBe('güzel');
  });

  it('aynıysa hiçbir şey yapılmaz', () => {
    const a = cup('a');
    const p = planMerge([a], [remote(a)], {});
    expect(p.upload).toEqual([]);
    expect(p.download).toEqual([]);
    expect(p.known.a).toBe(entryHash(a));
  });

  it('kısmi çekim: değişmeyen fincan yeniden yüklenmez, değişen yüklenir, silinen hesapta da silinir', () => {
    const a = cup('a');
    const b = cup('b');
    const known = { a: entryHash(a), b: entryHash(b), c: entryHash(cup('c')) };
    const p = planMerge([a, cup('b', { note: 'yeni' })], [], known, true);
    expect(p.upload.map((e) => e.id)).toEqual(['b']);
    expect(p.deleteRemote).toEqual(['c']);
    expect(p.known.a).toBe(known.a);
  });
});
