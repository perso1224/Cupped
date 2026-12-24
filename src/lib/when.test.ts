import { describe, expect, it } from 'vitest';
import { whenFromPhoto, whenToDate } from './when';

describe('ne zaman', () => {
  it('şimdi aynı an, dün bir önceki gün aynı saat', () => {
    const now = new Date(2026, 2, 1, 0, 30); // ay başı gece yarısından sonra
    expect(whenToDate('now', now)).toBe(now);
    const y = whenToDate('yesterday', now);
    expect([y.getFullYear(), y.getMonth(), y.getDate(), y.getHours(), y.getMinutes()]).toEqual([2026, 1, 28, 0, 30]);
  });
});

describe('geriye ekleme (son 7 gün)', () => {
  it('sayı: o kadar gün önce aynı saat', () => {
    const now = new Date(2026, 10, 25, 9, 30);
    expect(whenToDate(3, now)).toEqual(new Date(2026, 10, 22, 9, 30));
    expect(whenToDate(6, new Date(2026, 11, 2, 8))).toEqual(new Date(2026, 10, 26, 8));
  });
});

describe('fotoğrafın günü', () => {
  const now = new Date(2027, 0, 2, 0, 30);
  const at = (v?: unknown) => whenFromPhoto({ DateTimeOriginal: v }, now);
  it('son günler seçilir; bugün, eski, ileri ve bozuk tarih seçilmez', () => {
    expect(at('2027:01:01 23:50:00')).toBe('yesterday');
    expect(at('2026:12:31 09:00:00')).toBe(2);
    expect(at('2026:12:27 09:00:00')).toBe(6);
    for (const v of ['2027:01:02 00:10:00', '2026:12:26 09:00:00', '2027:01:03 09:00:00', '0000:00:00 00:00:00', '', undefined, 5]) expect(at(v)).toBeNull();
    expect(whenFromPhoto(null, now)).toBeNull();
  });
});
