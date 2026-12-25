import { describe, expect, it } from 'vitest';
import type { CupEntry, Method, VenueKind } from './types';
import { clearUsual, rankUsual, USUAL_RULES, usualNow } from './usual';

let n = 0;
const cup = (at: Date, method: Method = 'filter', venueKind: VenueKind = 'home', placeName: string | null = null, extra: Partial<CupEntry> = {}): CupEntry => ({
  id: `c${n++}`, createdAt: at.toISOString(), photoUri: null, method, placeName, venueKind, notes: [], origin: null,
  score: 60, parts: { base: 60, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x', ...extra,
});
// 2026-06-19 Cuma
const day = (back: number, h: number, m = 0) => new Date(2026, 5, 19 - back, h, m);
const mornings = (k = 12) => Array.from({ length: k }, (_, i) => cup(day(i + 1, 8, 15)));

describe('her zamanki', () => {
  it('alışılmış saatte o kahveyi önerir', () => {
    const u = usualNow(mornings(), day(0, 8, 30));
    expect(u).toMatchObject({ method: 'filter', where: { kind: 'home' } });
    expect(u!.share).toBe(1);
  });
  it('sabah ve öğleden sonra ayrı alışkanlıktır; son fincana bakmaz', () => {
    const list = [...mornings(), ...Array.from({ length: 12 }, (_, i) => cup(day(i + 1, 15), 'milk', 'independent', 'Moc'))];
    expect(usualNow(list, day(0, 8, 30))!.method).toBe('filter');
    expect(usualNow(list, day(0, 15, 10))!.where).toEqual({ kind: 'place', name: 'Moc' });
  });
  it('hafta içi ofis, hafta sonu ev', () => {
    const list = Array.from({ length: 28 }, (_, i) => {
      const d = day(i + 1, 9);
      return d.getDay() % 6 === 0 ? cup(d) : cup(d, 'espresso', 'office');
    });
    expect(clearUsual(list, day(0, 9), USUAL_RULES.rowShare)!.where.kind).toBe('office'); // Cuma
    expect(clearUsual(list, new Date(2026, 5, 20, 9), USUAL_RULES.rowShare)!.where.kind).toBe('home'); // Cumartesi
  });
  it('az fincan, bölünmüş alışkanlık ve alışılmadık saatte susar', () => {
    expect(usualNow([], day(0, 8))).toBeNull();
    expect(usualNow(mornings(7), day(0, 8))).toBeNull();
    const split = Array.from({ length: 16 }, (_, i) => cup(day(i + 1, 8), i % 2 ? 'filter' : 'espresso'));
    expect(usualNow(split, day(0, 8))).toBeNull();
    expect(usualNow(mornings(30), day(0, 3))).toBeNull();
    expect(usualNow(mornings(30), day(0, 20))).toBeNull();
  });
  it('günün bu bölümünde eklendiyse ya da az önce fincan yazıldıysa susar', () => {
    const list = mornings();
    expect(usualNow([...list, cup(day(0, 7))], day(0, 10))).toBeNull();
    expect(usualNow([...list, cup(day(0, 8), 'espresso', 'office')], day(0, 8, 30))).toBeNull();
    expect(usualNow([...list, cup(day(0, 6), 'espresso', 'office')], day(0, 8, 30))?.method).toBe('filter');
  });
  it('içilen kahve günün sonraki bölümünde ve gece yarısından sonra yeniden sorulmaz; aynı kahve öğleden sonra da içiliyorsa sorulur', () => {
    const list = [...mornings(30), cup(day(0, 8, 30))];
    for (const h of [10, 11, 12, 13]) expect(usualNow(list, day(0, h, 5))).toBeNull();
    expect(usualNow(mornings(30), day(0, 11, 5))?.method).toBe('filter'); // henüz içilmediyse sorulur
    const late = [...Array.from({ length: 20 }, (_, i) => cup(day(i + 1, 23, 40), 'turkish')), cup(day(0, 22, 50), 'turkish')];
    expect(usualNow(late, day(-1, 0, 10))).toBeNull();
    const twice = [...list, ...Array.from({ length: 20 }, (_, i) => cup(day(i + 1, 16)))];
    expect(usualNow(twice, day(0, 16))?.method).toBe('filter');
  });
  it('ekranın "şimdi"si az önceki fincandan eskiyse de susar', () => {
    expect(usualNow([...mornings(), cup(day(0, 8, 31), 'espresso', 'office')], day(0, 8, 30))).toBeNull();
  });
  it('gece yarısının iki yanı yakındır', () => {
    const list = Array.from({ length: 12 }, (_, i) => cup(day(i + 1, 23, 40), 'turkish'));
    expect(rankUsual(list, day(0, 0, 10))[0].weight).toBeGreaterThan(3);
  });
  it('başka saat dilimindeki sabah kahvesi içildiği yerin saatiyle sayılır', () => {
    const here = -day(0, 8).getTimezoneOffset();
    // 8 saat batıda yerel 08:15: bu telefonun saatiyle 16:15
    const list = Array.from({ length: 12 }, (_, i) => cup(day(i + 1, 16, 15), 'filter', 'home', null, { utcOffset: here - 480 }));
    expect(clearUsual(list, day(0, 8, 30), USUAL_RULES.rowShare)?.method).toBe('filter');
    expect(clearUsual(list, day(0, 16, 15), USUAL_RULES.rowShare)).toBeNull();
  });
  it('zincirin şubeleri tek mekan; ad en son yazılan. Eski ve ileri tarihli fincan sayılmaz', () => {
    const list = Array.from({ length: 10 }, (_, i) => cup(day(i + 1, 9), 'milk', 'chain', i === 0 ? 'Starbucks Moda' : 'Starbucks'));
    expect(clearUsual(list, day(0, 9), USUAL_RULES.rowShare)!.where).toEqual({ kind: 'place', name: 'Starbucks Moda' });
    expect(rankUsual([cup(day(-3, 9)), cup(day(200, 9))], day(0, 9))).toEqual([]);
  });
});
