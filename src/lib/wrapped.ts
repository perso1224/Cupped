import { CUP_VOLUME_ML, WRAPPED_RULES } from '../config/scoring.config';
import { cmpCreated, computePalateTypeId, mostCommon } from './palate';
import { discoveriesIn, inRange, longestStreak } from './progress';
import { levelForXp } from './home';
import { matchChain, placeKey } from './scoring';
import type { CupEntry, Method } from './types';

/** Damak Özeti (Spotify Wrapped tarzı) hikayesinin slaytları. Sadece veri; görünüm ekranda. */
export type WrappedSlide =
  | { kind: 'intro' }
  | { kind: 'cups'; cups: number; ml: number }
  | { kind: 'method'; method: Method; count: number; pct: number }
  | { kind: 'place'; name: string; visits: number }
  | { kind: 'home'; count: number; pct: number }
  | { kind: 'discover'; places: number; methods: number }
  /** Yalnız yıl özetinde: en çok içilen ay (o ayın ilk günü) ve yılın en uzun serisi */
  | { kind: 'busyMonth'; monthStart: string; cups: number; streak: number }
  /** Yalnız yıl özetinde: yılın fotoğrafları (4, 6 ya da 9 kare) */
  | { kind: 'photos'; photos: string[] }
  | { kind: 'best'; entry: CupEntry }
  | { kind: 'score'; avg: number; level: string }
  | { kind: 'type'; typeId: string }
  | {
      kind: 'summary';
      typeId: string;
      method: Method;
      place: string | null;
      cups: number;
      avg: number;
      best: number;
    };

function topBy<T>(items: T[], key: (t: T) => string): { item: T; count: number } | null {
  const counts = new Map<string, { item: T; count: number }>();
  for (const it of items) {
    const k = key(it);
    const cur = counts.get(k);
    if (cur) cur.count++;
    else counts.set(k, { item: it, count: 1 });
  }
  let best: { item: T; count: number } | null = null;
  for (const v of counts.values()) if (!best || v.count > best.count) best = v;
  return best;
}

/** Yıl özetine özel slaytlar. `list`: yılın fincanları, eskiden yeniye. */
function yearSlides(list: CupEntry[]): WrappedSlide[] {
  const out: WrappedSlide[] = [];
  const monthOf = (e: CupEntry) => new Date(e.createdAt).getMonth();
  const counts = Array.from({ length: 12 }, () => 0);
  for (const e of list) counts[monthOf(e)]++;
  const top = Math.max(...counts);
  // En az iki ay içilmişse ve tek bir ay öndeyse (eşitlikte rastgele ay seçilmesin)
  if (top >= 3 && counts.filter((c) => c > 0).length >= 2 && counts.filter((c) => c === top).length === 1) {
    const first = new Date(list[0].createdAt);
    out.push({ kind: 'busyMonth', monthStart: new Date(first.getFullYear(), counts.indexOf(top), 1).toISOString(), cups: top, streak: longestStreak(list) });
  }
  // En yüksek puanlı fotoğraflar, tarih sırasıyla
  const withPhoto = list.filter((e) => e.photoUri);
  const n = withPhoto.length >= 9 ? 9 : withPhoto.length >= 6 ? 6 : withPhoto.length >= 4 ? 4 : 0;
  if (n) {
    const pick = new Set([...withPhoto].sort((a, b) => b.score - a.score).slice(0, n));
    out.push({ kind: 'photos', photos: withPhoto.filter((e) => pick.has(e)).map((e) => e.photoUri!) });
  }
  return out;
}

/** Alışkanlık slaytları (yöntem, mekan, keşif) için haftada en az bu kadar fincan. */
export const MIN_PATTERN_CUPS = 3;

export function buildWrapped(entries: CupEntry[], start: Date, end: Date): WrappedSlide[] {
  const list = entries
    .filter((e) => inRange(e, start, end))
    .sort((a, b) => cmpCreated(a.createdAt, b.createdAt));
  if (list.length === 0) return [];

  const cups = list.length;
  const ml = list.reduce((s, e) => s + CUP_VOLUME_ML[e.method], 0);
  // En sık yöntem: damak tipiyle aynı eşitlik kuralı (eşitlikte en son içilen)
  const topMethod = mostCommon(list.map((e) => e.method))[0];
  const method = { item: { method: topMethod }, count: list.filter((e) => e.method === topMethod).length };
  const outside = list.filter((e) => e.placeName && (e.venueKind === 'chain' || e.venueKind === 'independent'));
  const place = topBy(outside, (e) => placeKey(e)!); // zincir şubeleri tek mekan
  const homeCount = list.filter((e) => e.venueKind === 'home').length;
  const disc = discoveriesIn(entries, start, end);
  const best = list.reduce((b, e) => (e.score > b.score ? e : b));
  const avg = Math.round(list.reduce((s, e) => s + e.score, 0) / cups);
  const typeId = computePalateTypeId(list, { wholePeriod: true });

  const slides: WrappedSlide[] = [
    { kind: 'intro' },
    { kind: 'cups', cups, ml },
  ];
  // "En sadık olduğun yöntem": ancak bir yöntem gerçekten öndeyse (eşitlikte rastgele biri seçilmesin)
  // Çok az fincanla "en sadık yöntemin (%100)", "keşif modu" gibi alışkanlık slaytları anlamsız: atlanır
  const enough = cups >= MIN_PATTERN_CUPS;
  const methodCounts = [...new Set(list.map((e) => e.method))].map((m) => list.filter((e) => e.method === m).length).sort((a, b) => b - a);
  if (enough && (methodCounts.length === 1 || methodCounts[0] > methodCounts[1])) {
    slides.push({ kind: 'method', method: method.item.method, count: method.count, pct: Math.round((method.count / cups) * 100) });
  }
  if (enough && homeCount / cups >= WRAPPED_RULES.homeShare) {
    slides.push({ kind: 'home', count: homeCount, pct: Math.round((homeCount / cups) * 100) });
  } else if (enough && place && place.count >= 2) {
    slides.push({ kind: 'place', name: matchChain(place.item.placeName!) ?? place.item.placeName!, visits: place.count });
  }
  // Keşif yoksa (0 yeni mekan, 0 yeni yöntem) slayt hiç gösterilmez.
  if (enough && disc.places.length + disc.methods.length > 0) {
    slides.push({ kind: 'discover', places: disc.places.length, methods: disc.methods.length });
  }
  if (end.getTime() - start.getTime() > 100 * 86400000) slides.push(...yearSlides(list));
  slides.push(
    { kind: 'best', entry: best },
    // Seviye: dönem sonuna kadar biriken kahve puanı (asla düşmez)
    { kind: 'score', avg, level: levelForXp(entries.filter((e) => e.createdAt < end.toISOString()).reduce((s, e) => s + Math.max(0, e.score), 0)) },
    { kind: 'type', typeId },
    {
      kind: 'summary',
      typeId,
      method: method.item.method,
      place: place ? (matchChain(place.item.placeName!) ?? place.item.placeName!) : null,
      cups,
      avg,
      best: best.score,
    },
  );
  return slides;
}
