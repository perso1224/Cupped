import { describe, expect, it } from 'vitest';
import { entryHash, planMerge, stableStringify } from './syncMerge';
import { normalizeEntry } from './entries';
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

  it('yedekten geri yüklenen fotoğrafsız fincan, girişte hesaptaki fotoğrafı silmez', () => {
    const inAccount = cup('a', { photoUri: 'photos/a.jpg' });
    const same = planMerge([cup('a')], [remote(inAccount)], {});
    expect(same.upload).toEqual([]);
    expect(same.download.map((e) => e.photoUri)).toEqual(['photos/a.jpg']);
    // Bilgiler farklıysa telefondaki bilgi + hesaptaki fotoğraf iki tarafa da yazılır
    const edited = planMerge([cup('a', { score: 75 })], [remote(inAccount)], {});
    expect(edited.upload).toEqual(edited.download);
    expect(edited.upload[0]).toMatchObject({ score: 75, photoUri: 'photos/a.jpg' });
    // Sonraki eşitlemede iki taraf aynı
    const again = planMerge(edited.download, [remote(edited.upload[0])], edited.known);
    expect([again.upload, again.download]).toEqual([[], []]);
    // Uygulamada fotoğraf kaldırılamaz: başka cihazda eklenen fotoğraf, burada yapılan düzenlemeyle de silinmez
    const both = planMerge([cup('a', { rating: 5 })], [remote(inAccount)], { a: entryHash(cup('a')) });
    expect(both.upload[0]).toMatchObject({ rating: 5, photoUri: 'photos/a.jpg' });
  });

  it('dosyası bu telefonda olmayan eski fotoğraf hesaptaki yenisini ezmez; dosyası varsa telefon kazanır', () => {
    const newer = cup('a', { photoUri: 'photos/a-2.jpg' });
    const mine = cup('a', { photoUri: 'photos/a.jpg', rating: 5 });
    const known = { a: entryHash(cup('a', { photoUri: 'photos/a.jpg' })) };
    const missing = planMerge([mine], [remote(newer)], known, false, () => false);
    expect(missing.upload[0]).toMatchObject({ rating: 5, photoUri: 'photos/a-2.jpg' });
    expect(missing.download).toEqual(missing.upload);
    const here = planMerge([mine], [remote(newer)], known, false, () => true);
    expect(here.upload[0].photoUri).toBe('photos/a.jpg');
    expect(here.download).toEqual([]);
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

describe('stableStringify/entryHash: eski gerçekleme ile birebir aynı', () => {
  // Eski (iyileştirme öncesi) gerçekleme: kalıcı saklanan özetler değişmemeli.
  const oldStable = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.map(oldStable).join(',')}]`;
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      return `{${Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${oldStable(o[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(v ?? null);
  };
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  const keys = ['a', 'b', 'id', 'z', 'é', 'k"q', 'notes', '1', '10', '2'];
  const gen = (d: number): unknown => {
    const t = Math.floor(rnd() * (d > 3 ? 8 : 10));
    switch (t) {
      case 0: return null;
      case 1: return undefined;
      case 2: return Math.floor(rnd() * 1000) / (rnd() < 0.5 ? 1 : 7);
      case 3: return [0, -0, NaN, Infinity, -1.5e-9, 1e21][Math.floor(rnd() * 6)];
      case 4: return rnd() < 0.5;
      case 5: return ['', 'x', 'ü\n"\\', ' '][Math.floor(rnd() * 4)];
      case 6: return 'cups/' + Math.floor(rnd() * 99) + '.jpg';
      case 7: return 'abc';
      case 8: return Array.from({ length: Math.floor(rnd() * 4) }, () => gen(d + 1));
      default: {
        const o: Record<string, unknown> = {};
        const n = Math.floor(rnd() * 5);
        for (let i = 0; i < n; i++) o[keys[Math.floor(rnd() * keys.length)]] = gen(d + 1);
        return o;
      }
    }
  };
  it('rastgele girdilerde aynı metin', () => {
    for (let i = 0; i < 3000; i++) {
      const v = gen(0);
      expect(stableStringify(v)).toBe(oldStable(v));
    }
  });
  it('entryHash eski özetle aynı', () => {
    const fnv = (s: string) => {
      let h = 0x811c9dc5;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return `${h.toString(36)}.${s.length.toString(36)}`;
    };
    for (let i = 0; i < 300; i++) {
      const e = cup('c' + i, { rating: (i % 5) + 1, note: i % 2 ? 'n' + i : null, photoUri: i % 3 ? `cups/c${i}.jpg` : null, brew: i % 4 ? { doseG: 18, waterMl: 250 + i, grind: 'medium' } : null });
      expect(entryHash(e)).toBe(fnv(oldStable(normalizeEntry(e) ?? e)));
    }
  });
});
