import { cupDate } from './cupDay';
import { dayKey } from './progress';
import type { CupEntry } from './types';

/** Ayın takvim satırları: Pazartesi başlar, ayın dışındaki kutular null. `month`: yıl*12+ay. */
export function monthWeeks(month: number): (string | null)[][] {
  const y = Math.floor(month / 12);
  const m = month - y * 12;
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(dayKey(new Date(y, m, d)));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const monthOf = (d: Date) => d.getFullYear() * 12 + d.getMonth();
export const monthDate = (month: number) => new Date(Math.floor(month / 12), month % 12, 1);

/** Güne göre fincanlar; her günde en yüksek puanlı fincan başta. */
export function cupsByDay(list: CupEntry[]): Map<string, CupEntry[]> {
  const out = new Map<string, CupEntry[]>();
  for (const e of list) {
    const k = dayKey(cupDate(e));
    const day = out.get(k);
    if (day) day.push(e);
    else out.set(k, [e]);
  }
  for (const day of out.values()) day.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  return out;
}
