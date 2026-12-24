import { cupDate } from './cupDay';
import { placeKey } from './scoring';
import type { CupEntry } from './types';

type Cup = Pick<CupEntry, 'id' | 'createdAt' | 'utcOffset' | 'method' | 'placeName' | 'venueKind' | 'score'>;

/** Fincanın tek cümlelik hikayesi (sonuç kartında puanın altında). Metni tr.cupStory verir. */
export type CupStory = { kind: 'first' } | { kind: 'firstPlace' } | { kind: 'firstMethod' } | { kind: 'monthBest' } | { kind: 'visit'; n: number };

/** Ayın en yükseği demek için o ay en az bu kadar fincan olmalı. */
const MONTH_MIN = 4;

/** Öncelik: ilk fincan → mekanda ilk → yöntemle ilk → ayın en yüksek puanı → mekanda kaçıncı. Yoksa null. Saf, testli. */
export function cupStory(entry: Cup, all: Cup[]): CupStory | null {
  const others = all.filter((e) => e.id !== entry.id);
  const earlier = others.filter((e) => e.createdAt < entry.createdAt);
  if (!earlier.length) return { kind: 'first' };
  const key = placeKey(entry);
  const visits = key ? earlier.filter((e) => placeKey(e) === key).length : 0;
  if (key && !visits) return { kind: 'firstPlace' };
  if (!earlier.some((e) => e.method === entry.method)) return { kind: 'firstMethod' };
  const d = cupDate(entry);
  const sameMonth = others.filter((e) => {
    const t = cupDate(e);
    return t.getMonth() === d.getMonth() && t.getFullYear() === d.getFullYear();
  });
  if (sameMonth.length + 1 >= MONTH_MIN && sameMonth.every((e) => e.score < entry.score)) return { kind: 'monthBest' };
  return key ? { kind: 'visit', n: visits + 1 } : null;
}
