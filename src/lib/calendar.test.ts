import { describe, expect, it } from 'vitest';
import { cupsByDay, monthDate, monthOf, monthWeeks } from './calendar';
import type { CupEntry } from './types';

describe('takvim', () => {
  it('Aralık 2026 Salı başlar, 31 gün, 5 satır', () => {
    const w = monthWeeks(2026 * 12 + 11);
    expect(w).toHaveLength(5);
    expect(w[0].slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(w[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  });
  it('artık yıl şubatı ve her ay: günler eksiksiz ve sıralı', () => {
    expect(monthWeeks(2028 * 12 + 1).flat().filter(Boolean)).toHaveLength(29);
    for (let m = 2024 * 12; m < 2030 * 12; m++) {
      const days = monthWeeks(m).flat().filter(Boolean) as string[];
      expect(days).toEqual([...new Set(days)].sort());
      expect(days).toHaveLength(new Date(monthDate(m).getFullYear(), monthDate(m).getMonth() + 1, 0).getDate());
      expect(monthOf(monthDate(m))).toBe(m);
    }
  });
  it('gün içinde en yüksek puanlı fincan başta', () => {
    const c = (id: string, h: number, score: number) => ({ id, score, createdAt: new Date(2026, 11, 5, h).toISOString() }) as CupEntry;
    expect(cupsByDay([c('a', 9, 50), c('b', 12, 80)]).get('2026-12-05')!.map((e) => e.id)).toEqual(['b', 'a']);
  });
});
