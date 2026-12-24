import { describe, expect, it } from 'vitest';
import { dailyNudge } from './home';
import { rawPalateTypeId } from './palate';
import { badgeProgress } from './progress';
import type { CupEntry } from './types';

let n = 0;
const cup = (at: Date, p: Partial<CupEntry> = {}) =>
  ({ id: String(++n), createdAt: at.toISOString(), method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, score: 60, ...p }) as CupEntry;
const of = (l: CupEntry[], id: string, now: Date) => badgeProgress(l, now).find((p) => p.badge.id === id)!;

describe('rozet ilerlemesi şu anki duruma göre', () => {
  it('haftalar önce kopan seri "25/30" görünmez', () => {
    const l = Array.from({ length: 25 }, (_, i) => cup(new Date(2026, 9, 1 + i, 9)));
    l.push(cup(new Date(2026, 10, 20, 9)));
    expect(of(l, 'streak30', new Date(2026, 10, 20, 12)).current).toBe(1);
  });
  it('kazanılan rozet seri kopunca geri gitmez', () => {
    const l = Array.from({ length: 30 }, (_, i) => cup(new Date(2026, 9, 1 + i, 9)));
    expect(of(l, 'streak30', new Date(2026, 11, 20)).earned).toBe(true);
    expect(of(l, 'routine', new Date(2026, 11, 20)).earned).toBe(true);
  });
  it('yeni mekan rozeti bu ayı sayar', () => {
    const l = [1, 2, 3, 4].map((d) => cup(new Date(2026, 10, d, 9), { venueKind: 'independent', placeName: `Kasım ${'abcd'[d - 1]}${d}` }));
    l.push(cup(new Date(2026, 11, 2, 9), { venueKind: 'independent', placeName: 'Aralık yeri' }));
    expect(of(l, 'five_new_month', new Date(2026, 11, 3)).current).toBe(1);
  });
  it('evde içilen kahve Müdavim serisini bozmaz, başka mekan bozar', () => {
    const sb = (d: number) => cup(new Date(2026, 10, d, 9), { venueKind: 'chain', placeName: 'Starbucks Moda' });
    const now = new Date(2026, 10, 9);
    expect(of([sb(1), cup(new Date(2026, 10, 2, 9)), sb(3), cup(new Date(2026, 10, 4, 9)), sb(5)], 'chain_loyal', now).earned).toBe(true);
    expect(of([sb(1), sb(2), cup(new Date(2026, 10, 3, 9), { venueKind: 'independent', placeName: 'Petra' }), sb(4)], 'chain_loyal', now).current).toBe(1);
  });
  it('"Gesha" yazımı da Geisha rozetini kazandırır', () => {
    expect(of([cup(new Date(2026, 10, 1), { origin: 'Panama Gesha' })], 'first_geisha', new Date(2026, 10, 2)).earned).toBe(true);
  });
  it('Sadık Fincan kazanıldıysa "rozet yakın" denmez', () => {
    const l = Array.from({ length: 13 }, (_, i) => cup(new Date(2026, 10, 1 + i, 9)));
    for (let d = 0; d < 6; d++) expect(dailyNudge(l, new Date(2026, 10, 13, 20 - d))?.emoji).not.toBe('🔁');
  });
});

describe('dönem özetinde damak tipi', () => {
  it('yıl sonundaki kısa gezi bütün yılı "Kafe Göçebesi" yapmaz', () => {
    const l = Array.from({ length: 60 }, (_, i) => cup(new Date(2026, 0, 1 + i, 9), { method: 'milk', venueKind: 'chain', placeName: 'Starbucks' }));
    for (let i = 0; i < 6; i++) l.push(cup(new Date(2026, 5, 1 + i, 9), { method: 'milk', venueKind: 'independent', placeName: `Gezi ${'abcdef'[i]}` }));
    expect(rawPalateTypeId(l, { wholePeriod: true })).not.toBe('cafe_nomad');
    expect(rawPalateTypeId(l)).toBe('cafe_nomad');
  });
});
