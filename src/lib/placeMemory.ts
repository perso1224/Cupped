import { placeKey } from './scoring';
import { METHODS, type CupEntry, type Method } from './types';

/** Mekan hafızası: burada yöntem başına yıldız ortalaması, varsa açık favori ve son yazılan not. Saf, testli. */
export const PLACE_MEMORY_RULES = {
  /** "En sevdiğin" demek için o yöntemden yıldızlı fincan sayısı: tek fincan şans olabilir */
  bestMin: 2,
  /** İkinciyle ortalama farkı (yıldız): altı yuvarlama gürültüsü */
  bestLead: 0.5,
  /** Ortalaması bunun altındaki "en iyi"ye sevilen denmez */
  bestAvg: 3.5,
};

export type PlaceMethod = { method: Method; rated: number; avg: number };
export type PlaceMemory = { methods: PlaceMethod[]; best: PlaceMethod | null; note: string | null };

/** `key`: scoring.placeKey (zincirin şubeleri tek mekan). Burada yıldızlı fincan yoksa null. */
export function placeMemory(entries: readonly CupEntry[], key: string | null): PlaceMemory | null {
  if (!key) return null;
  const sums = new Map<Method, { n: number; sum: number }>();
  let note: { at: string; text: string } | null = null;
  for (const e of entries) {
    if (placeKey(e) !== key) continue;
    const text = e.note?.trim();
    if (text && (!note || e.createdAt > note.at)) note = { at: e.createdAt, text };
    if (!e.rating) continue;
    const s = sums.get(e.method) ?? { n: 0, sum: 0 };
    sums.set(e.method, { n: s.n + 1, sum: s.sum + e.rating });
  }
  if (!sums.size) return null;
  const methods = [...sums]
    .map(([method, s]) => ({ method, rated: s.n, avg: s.sum / s.n }))
    .sort((a, b) => b.avg - a.avg || b.rated - a.rated || METHODS.indexOf(a.method) - METHODS.indexOf(b.method));
  const [first, second] = methods;
  const R = PLACE_MEMORY_RULES;
  // Kıyaslanacak ikinci yöntem yoksa "en sevdiğin" denmez
  const best = second && first.rated >= R.bestMin && first.avg >= R.bestAvg && first.avg - second.avg >= R.bestLead ? first : null;
  return { methods, best, note: note?.text ?? null };
}
