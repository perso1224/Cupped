import { describe, expect, it } from 'vitest';
import { cupStory } from './cupStory';
import type { CupEntry } from './types';

let n = 0;
const cup = (day: number, p: Partial<CupEntry> = {}) =>
  ({ id: String(++n), createdAt: new Date(2026, 10, day, 9).toISOString(), method: 'filter', placeName: null, venueKind: 'home', score: 60, ...p }) as CupEntry;
const cafe = (day: number, placeName: string, p: Partial<CupEntry> = {}) => cup(day, { placeName, venueKind: 'independent', ...p });

describe('fincanın hikayesi', () => {
  it('ilk fincan', () => {
    const a = cup(1);
    expect(cupStory(a, [a])).toEqual({ kind: 'first' });
    expect(cupStory(a, [])).toEqual({ kind: 'first' }); // liste henüz okunmadıysa da çökmez
  });
  it('yeni mekan, yeni yöntemden önce gelir; zincirin şubesi yeni sayılmaz', () => {
    const a = cafe(1, 'Starbucks Moda');
    const b = cafe(2, 'Petra', { method: 'espresso' });
    const c = cafe(3, 'Starbucks Kadıköy');
    expect(cupStory(b, [a, b, c])).toEqual({ kind: 'firstPlace' });
    expect(cupStory(c, [a, b, c])).toEqual({ kind: 'visit', n: 2 });
  });
  it('yeni yöntem', () => {
    const a = cup(1);
    const b = cup(2, { method: 'turkish' });
    expect(cupStory(b, [a, b])).toEqual({ kind: 'firstMethod' });
  });
  it('ayın en yükseği: en az 4 fincan ve tek başına en yüksek', () => {
    const l = [cup(1), cup(2), cup(3), cup(4, { score: 80 })];
    expect(cupStory(l[3], l)).toEqual({ kind: 'monthBest' });
    expect(cupStory(l[2], l.slice(0, 3))).toBeNull();
    const tie = [...l, cup(5, { score: 80 })];
    expect(cupStory(tie[4], tie)).toBeNull();
  });
  it('sonradan eklenen eski fincanda ziyaret sayısı o güne göre', () => {
    const l = [cafe(1, 'Petra'), cafe(5, 'Petra'), cafe(3, 'Petra')];
    expect(cupStory(l[2], l)).toEqual({ kind: 'visit', n: 2 });
  });
});
