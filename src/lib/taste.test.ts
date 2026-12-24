import { describe, expect, it } from 'vitest';
import { computeTaste, normalCdf } from './taste';
import { METHODS, NOTES, type CupEntry, type Method, type TasteNote } from './types';

let at = 0;
const cup = (method: Method, rating: number | null, notes: TasteNote[] = [], origin: string | null = null) =>
  ({ id: `t${at}`, createdAt: new Date(Date.UTC(2026, 0, 1) + at++ * 3_600_000).toISOString(), method, rating, notes, origin }) as CupEntry;
const many = (n: number, f: (i: number) => CupEntry) => Array.from({ length: n }, (_, i) => f(i));

describe('tat motoru', () => {
  it('normal dağılım', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.6449)).toBeCloseTo(0.95, 4);
    expect(normalCdf(-1.6449)).toBeCloseTo(0.05, 4);
  });

  it('az yıldızla bir şey söylemez, kaç fincan kaldığını söyler; yıldızsız fincan sayılmaz', () => {
    const t = computeTaste([cup('milk', 5), cup('filter', 1), cup('filter', null)]);
    expect(t).toMatchObject({ rated: 2, favorite: { kind: 'learning', left: 3 }, note: null, origin: null, next: null, accuracy: null });
    expect(computeTaste([]).favorite).toEqual({ kind: 'learning', left: 5 });
  });

  it('en çok sütlü içer ama filtreye daha çok yıldız verir', () => {
    const t = computeTaste([...many(10, (i) => cup('milk', i % 2 ? 3 : 2)), ...many(5, () => cup('filter', 5))]);
    expect(t.favorite).toEqual({ kind: 'other', method: 'filter', habit: 'milk' });
    expect(['milk', 'filter']).not.toContain(t.next!.method); // ikisi de kartta zaten yazıyor
  });

  it('en çok içtiği en sevdiğiyse bunu söyler; sevmediğini önermez', () => {
    const t = computeTaste([...many(8, () => cup('espresso', 5)), ...many(4, () => cup('milk', 1))]);
    expect(t.favorite).toEqual({ kind: 'same', method: 'espresso' });
    expect(['espresso', 'milk']).not.toContain(t.next!.method);
    expect(t.next!.stars).toBeNull();
  });

  it('denenmiş ve sevilen üçüncü yöntem önerilir, beklenen yıldızı söylenir', () => {
    const t = computeTaste([...many(9, () => cup('milk', 2)), ...many(6, () => cup('filter', 5)), ...many(6, () => cup('turkish', 5)), cup('espresso', 1), cup('coldbrew', 1)]);
    expect(['filter', 'turkish']).toContain(t.next!.method);
    expect(t.next!.stars).toBeGreaterThan(3.8);
  });

  it('yıldızları rastgele oynayan kişide susar', () => {
    const t = computeTaste(many(16, (i) => cup(METHODS[i % 2], [5, 1, 1, 5, 5, 2, 1, 4][i % 8])));
    expect(t.favorite).toEqual({ kind: 'unsure' });
  });

  it('hep aynı yıldızı verende ve tek yıldızda favori uydurmaz', () => {
    expect(computeTaste(many(20, (i) => cup(METHODS[i % 3], 4))).favorite).toEqual({ kind: 'unsure' });
    expect(computeTaste([...many(6, () => cup('milk', 3)), cup('filter', 5)]).favorite).toEqual({ kind: 'oneMethod' });
  });

  it('her zamankine yıldız vermeyene "yakın" demez, onu puanlamasını ister', () => {
    const t = computeTaste([...many(6, () => cup('filter', null)), ...many(3, () => cup('espresso', 5)), ...many(3, () => cup('milk', 1))]);
    expect(t.favorite).toEqual({ kind: 'rateHabit', habit: 'filter' });
  });

  it('sevilen not ve menşei; yazım farkı aynı menşei sayılır, her fincanda olan not söylenmez', () => {
    const t = computeTaste(many(16, (i) => (i % 2 ? cup('filter', 5, ['fruity', 'bold'], i % 4 === 1 ? 'Etiyopya ' : 'etiyopya') : cup('filter', 2, ['bold'], 'Brezilya'))));
    expect(t.note).toEqual({ key: 'fruity', cups: 8 });
    expect(t.origin).toEqual({ key: 'Etiyopya', cups: 8 });
  });

  it('kayıt sırası sonucu değiştirmez; tahmin hatası ancak yeterli fincanla gösterilir', () => {
    const list = many(20, (i) => cup(METHODS[i % 2], i % 2 ? 4 : 3));
    expect(computeTaste([...list].reverse())).toEqual(computeTaste(list));
    expect(computeTaste(list).accuracy!.cups).toBe(15);
    expect(computeTaste(list).accuracy!.error).toBeLessThan(0.5);
    expect(computeTaste(list.slice(0, 14)).accuracy).toBeNull();
  });

  // Zevki bilinen sanal kişiler: kurulan "bunu daha çok seviyorsun" cümlelerinin çoğu doğru olmalı
  it('sanal kişilerde kurduğu cümleler en az %85 doğru', () => {
    let seed = 7;
    const u = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
    let said = 0, right = 0;
    for (let p = 0; p < 1000; p++) {
      const base = 3.7 + 0.4 * g();
      const like = METHODS.map(() => 0.5 * g());
      const noteLike = NOTES.map(() => 0.3 * g());
      const habit = like.map((x) => Math.exp(0.8 * x + g()));
      const total = habit.reduce((a, b) => a + b, 0);
      const t = computeTaste(
        many(20, () => {
          let r = u() * total, m = 0;
          while (m < 4 && (r -= habit[m]) > 0) m++;
          const n = Math.floor(u() * NOTES.length);
          return cup(METHODS[m], Math.max(1, Math.min(5, Math.round(base + like[m] + noteLike[n] + 0.7 * g()))), u() < 0.6 ? [NOTES[n]] : []);
        }),
      );
      if (t.favorite.kind !== 'other') continue;
      said++;
      if (like[METHODS.indexOf(t.favorite.method)] > like[METHODS.indexOf(t.favorite.habit)]) right++;
    }
    expect(said).toBeGreaterThan(80);
    expect(right / said).toBeGreaterThan(0.85);
  });

  it('5.000 fincanda hızlı', () => {
    const list = many(5000, (i) => cup(METHODS[i % 5], 1 + (i % 5), [NOTES[i % 7]], `m${i % 12}`));
    const t0 = performance.now();
    computeTaste(list);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
