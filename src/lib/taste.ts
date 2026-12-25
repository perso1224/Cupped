import { TASTE_RULES as R } from '../config/scoring.config';
import { sortedByDate } from './palate';
import { matchChain, placeKey } from './scoring';
import { METHODS, NOTES, type CupEntry, type Method, type TasteNote } from './types';

/**
 * Tat motoru: yıldızlardan "gerçekten neyi seviyorsun" hesabı (telefonda, internetsiz; saf, testli).
 *
 * Damak tipi en çok İÇİLENİ söyler, burası SEVİLENİ. Yıldız = kişinin genel cömertliği + yöntemin etkisi +
 * menşein etkisi + notların etkisi + yerin etkisi + şans (Bayes doğrusal modeli). Her yıldız inancı biraz günceller; az veride
 * etkiler sıfıra yakın ve belirsiz kalır. Bir cümle ancak doğru olma olasılığı eşiği geçerse kurulur.
 * Bir yöntem hep sevilen bir mekanda içiliyorsa yıldızın sebebi yöntem mi yer mi hiçbir hesapla ayrılamaz:
 * o zaman ikisi birlikte söylenir ('tied').
 */

type Named<K> = { key: K; cups: number };
/** Fincanın içildiği yer: ev, ofis, adı yazılmış tek mekan ya da farklı mekanlar ("dışarıda") */
export type TastePlace = { kind: 'home' | 'office' | 'out' } | { kind: 'cafe'; name: string };
export type Favorite =
  | { kind: 'learning'; left: number }
  /** Kıyas için ikinci bir yönteme de yıldız gerekiyor */
  | { kind: 'oneMethod' }
  /** Her zamankinin yıldızı az: onunla kıyaslanamıyor */
  | { kind: 'rateHabit'; habit: Method }
  | { kind: 'unsure' }
  | { kind: 'same'; method: Method }
  | { kind: 'other'; method: Method; habit: Method }
  /** Yıldızlar bunu gösteriyor ama hep bu yerde içilmiş, kıyaslananlar burada hiç içilmemiş */
  | { kind: 'tied'; method: Method; habit: Method; place: TastePlace };
export type Taste = {
  rated: number;
  favorite: Favorite;
  note: Named<TasteNote> | null;
  origin: Named<string> | null;
  /** `stars`: denenmiş yöntemde beklenen yıldız (denenmemişte null) */
  next: { method: Method; stars: number | null } | null;
  /** Her fincanın yıldızı, o fincan görülmeden tahmin edilseydi ortalama kaç yıldız şaşılırdı */
  accuracy: { error: number; cups: number } | null;
};

/** "Etiyopya · Guji" ile "Etiyopya" aynı menşei sayılır (Favoriler kartındaki gibi). */
const originName = (s: string | null | undefined) => (s ?? '').split(' · ')[0].trim();
const originKey = (s: string | null | undefined) => originName(s).toLocaleLowerCase('tr');

/** Standart normal dağılımın birikimli olasılığı (Abramowitz-Stegun 26.2.17). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

/** Katsayılar üzerinde Gauss inancı: m = tahmin, P = belirsizlik. Her özellik 0/1; `on` = açık olanların sırası. */
class Belief {
  readonly m: number[];
  readonly P: number[][];
  private readonly drift: number[];
  constructor(
    sds: number[],
    readonly noise2: number,
  ) {
    this.m = sds.map((_, i) => (i === 0 ? R.priorStars : 0));
    this.P = sds.map((s, i) => sds.map((_, j) => (i === j ? s * s : 0)));
    this.drift = sds.map((s, i) => (i === 0 ? 0 : (R.drift * s) ** 2));
  }
  mean(on: number[]) {
    return on.reduce((s, i) => s + this.m[i], 0);
  }
  /** Döndürdüğü: sürprizin beklenene oranı (kare). Yıldızları modelin sandığı kadar oynayan kişide ortalaması 1. */
  learn(on: number[], stars: number): number {
    const g = this.P.map((row) => on.reduce((s, j) => s + row[j], 0));
    const err = stars - this.mean(on);
    const S = on.reduce((s, i) => s + g[i], 0) + this.noise2;
    for (let i = 0; i < g.length; i++) {
      if (g[i] === 0) continue;
      this.m[i] += (g[i] * err) / S;
      for (let j = 0; j < g.length; j++) this.P[i][j] -= (g[i] * g[j]) / S;
    }
    // Zevk zamanla değişir: her fincanda bilinenler biraz belirsizleşir, yeni fincanlar daha çok ağır basar
    for (let i = 1; i < g.length; i++) this.P[i][i] += this.drift[i];
    return (err * err) / S;
  }
  /** a'nın etkisi b'ninkinden büyük olma olasılığı (b yoksa sıfırdan) */
  above(a: number, b?: number) {
    const mean = this.m[a] - (b === undefined ? 0 : this.m[b]);
    const v = this.P[a][a] + (b === undefined ? 0 : this.P[b][b] - 2 * this.P[a][b]);
    return normalCdf(mean / Math.sqrt(Math.max(v, 1e-9)));
  }
}

export function computeTaste(entries: readonly CupEntry[]): Taste {
  const sorted = sortedByDate(entries);
  const allRated = sorted.filter((e) => e.rating);
  const cups = allRated.slice(-R.window);
  // "En çok içtiğin", sayılar ve düz ortalamalar yakın dönemden; eşitlikte en son içilen kazanır
  const recentFrom = Math.max(0, cups.length - R.recent);
  const since = recentFrom > 0 ? cups[recentFrom].createdAt : '';
  const drunk = new Map<Method, number>();
  let habit: Method | null = null;
  for (const e of sorted) if (e.createdAt >= since) drunk.set(e.method, (drunk.get(e.method) ?? 0) + 1);
  const most = Math.max(0, ...drunk.values());
  for (const e of sorted) if (drunk.get(e.method) === most) habit = e.method;

  // En sık yazılan menşeiler; gerisi hesaba girmez (tek seferlik yazımlar modeli şişirmesin)
  const originCups = new Map<string, { name: string; n: number }>();
  for (const e of cups) {
    const k = originKey(e.origin);
    if (!k) continue;
    const o = originCups.get(k);
    if (o) o.n++;
    else originCups.set(k, { name: originName(e.origin), n: 1 });
  }
  const origins = [...originCups].filter(([, o]) => o.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, R.maxOrigins);
  const oAt = new Map(origins.map(([k], i) => [k, 1 + METHODS.length + NOTES.length + i]));
  const { places, placesOf } = placeFeatures(cups);
  const firstPlace = 1 + METHODS.length + NOTES.length + origins.length;
  const pAt = new Map(places.map((k, i) => [k, firstPlace + i]));
  const mAt = (m: Method) => 1 + METHODS.indexOf(m);
  const nAt = (n: TasteNote) => 1 + METHODS.length + NOTES.indexOf(n);

  const sds = [R.sdPerson, ...METHODS.map(() => R.sdMethod), ...NOTES.map(() => R.sdNote), ...origins.map(() => R.sdOrigin), ...places.map(() => R.sdPlace)];
  const seen = cups.map((e) => {
    const notes = [...new Set(e.notes ?? [])];
    const o = oAt.get(originKey(e.origin));
    return { method: e.method, notes, stars: e.rating!, on: [0, mAt(e.method), ...notes.map(nAt), ...(o === undefined ? [] : [o]), ...placesOf(e).map((k) => pAt.get(k)!)] };
  });
  // Yıldızları çok oynayan kişide (aynı kahveye bir 5 bir 2) daha temkinli olunur: önce bir tur atılıp oynaklık ölçülür
  const start = (ons: number[][]) => {
    const trial = new Belief(sds, R.noise ** 2);
    const surprise = seen.reduce((s, c, i) => s + trial.learn(ons[i], c.stars), 0);
    const swing = Math.max(1, (R.noiseTrust + surprise) / (R.noiseTrust + seen.length));
    return new Belief(sds, R.noise ** 2 * swing);
  };
  const belief = start(seen.map((c) => c.on));
  const byMethod = new Map<Method, { n: number; sum: number }>();
  const byNote = new Map<TasteNote, number>();
  const sumAt = new Map<number, number>(); // özellik sırası → yıldız toplamı
  const cupsAt = new Map<number, number>(); // özellik sırası → fincan sayısı (toplamla aynı dönemden)
  let errSum = 0;
  let errN = 0;
  for (const [i, { method, notes, stars, on }] of seen.entries()) {
    if (i >= R.minRated) {
      errSum += Math.abs(stars - clampStars(belief.mean(on)));
      errN++;
    }
    belief.learn(on, stars);
    if (i < recentFrom) continue;
    const bm = byMethod.get(method) ?? { n: 0, sum: 0 };
    byMethod.set(method, { n: bm.n + 1, sum: bm.sum + stars });
    for (const k of on) {
      sumAt.set(k, (sumAt.get(k) ?? 0) + stars);
      cupsAt.set(k, (cupsAt.get(k) ?? 0) + 1);
    }
    for (const n of notes) byNote.set(n, (byNote.get(n) ?? 0) + 1);
  }

  const enough = cups.length >= R.minRated;
  const recentCups = cups.length - recentFrom;

  /** Olumlu etkisi en kesin olan not/menşei */
  const surest = <K,>(xs: { key: K; cups: number; at: number }[]): Named<K> | null => {
    if (!enough) return null;
    let best: (Named<K> & { p: number }) | null = null;
    for (const x of xs) {
      if (x.cups < R.minCupsForNote || x.cups === recentCups) continue; // hepsinde varsa kıyas yok
      // Kişi kendi yıldızlarına bakınca da görmeli: o fincanların ortalaması genel ortalamanın üstünde
      if (sumAt.get(x.at)! / x.cups <= sumAt.get(0)! / recentCups) continue;
      const p = belief.above(x.at);
      if (p >= R.sureNote && (!best || p > best.p)) best = { key: x.key, cups: x.cups, p };
    }
    return best && { key: best.key, cups: best.cups };
  };

  const favorite = honest();
  return {
    rated: allRated.length,
    favorite,
    note: surest(NOTES.map((n) => ({ key: n, cups: byNote.get(n) ?? 0, at: nAt(n) }))),
    origin: surest(origins.map(([k, o]) => ({ key: o.name, cups: cupsAt.get(oAt.get(k)!) ?? 0, at: oAt.get(k)! }))),
    next: enough ? nextMethod() : null,
    accuracy: errN >= R.minForAccuracy ? { error: errSum / errN, cups: errN } : null,
  };

  function favoriteOf(b: Belief): Favorite {
    if (!enough) return { kind: 'learning', left: R.minRated - cups.length };
    const known = METHODS.filter((m) => (byMethod.get(m)?.n ?? 0) >= R.minCupsPerMethod);
    if (known.length < 2) return { kind: 'oneMethod' };
    if (habit && !known.includes(habit)) return { kind: 'rateHabit', habit };
    const best = known.reduce((x, m) => (b.m[mAt(m)] > b.m[mAt(x)] ? m : x));
    const rivals = best === habit ? known.filter((m) => m !== best) : [habit!];
    const mean = (m: Method) => byMethod.get(m)!.sum / byMethod.get(m)!.n;
    // Kişi kendi yıldızlarına bakınca da aynı şeyi görmeli: düz ortalama tersini söylüyorsa cümle kurulmaz
    if (rivals.some((r) => b.above(mAt(best), mAt(r)) < R.sureMethod || mean(best) <= mean(r)) || known.some((m) => mean(m) > mean(best))) return { kind: 'unsure' };
    return best === habit ? { kind: 'same', method: best } : { kind: 'other', method: best, habit: habit! };
  }

  /** Yöntemle yer hep birlikte geçtiyse (kıyaslananlar orada hiç içilmemiş) ikisi birlikte söylenir; değilse yalnız emin olunan. */
  function honest(): Favorite {
    const f = favoriteOf(belief);
    if (!places.length || (f.kind !== 'unsure' && !('method' in f))) return f;
    if ('method' in f && rivalsOf(f).every((m) => comparable(f.method, m))) return f;
    // Yer sayılmadan net önde olan var mı?
    const ons = seen.map((c) => c.on.filter((k) => k < firstPlace));
    const plain = start(ons);
    seen.forEach((c, i) => plain.learn(ons[i], c.stars));
    const p = favoriteOf(plain);
    if (!('method' in p)) return { kind: 'unsure' };
    const mine = cups.filter((e) => e.method === p.method);
    const theirs = cups.filter((e) => rivalsOf(p).includes(e.method));
    const place = (key: (e: CupEntry) => string) => mine.every((e) => key(e) === key(mine[0])) && !theirs.some((e) => key(e) === key(mine[0]));
    const tied = (at: TastePlace): Favorite => ({ kind: 'tied', method: p.method, habit: habit!, place: at });
    const name = mine[mine.length - 1].placeName?.trim();
    if (place(spotOf)) {
      const group = groupOf(mine[0]);
      return tied(group === 'out' && name ? { kind: 'cafe', name: matchChain(name) ?? name } : { kind: group });
    }
    return place(groupOf) ? tied({ kind: groupOf(mine[0]) }) : { kind: 'unsure' };
  }

  function rivalsOf(f: { method: Method }): Method[] {
    return f.method === habit ? [...byMethod.keys()].filter((m) => m !== f.method && byMethod.get(m)!.n >= R.minCupsPerMethod) : [habit!];
  }

  /** İki yöntem ortak bir yerde (ya da ortak yerleri olan başka yöntemler üzerinden) kıyaslanabiliyor mu? */
  function comparable(a: Method, b: Method): boolean {
    const spots = new Set<number>();
    const linked = new Set<Method>([a]);
    for (let size = 0; size < linked.size + spots.size; ) {
      size = linked.size + spots.size;
      for (const c of seen) {
        const spot = c.on[c.on.length - 1];
        if (linked.has(c.method)) spots.add(spot);
        else if (spots.has(spot)) linked.add(c.method);
      }
    }
    return linked.has(b);
  }

  /** Sıradaki öneri: her zamanki dışında, favorisi dışında, sevme ihtimali yüksek ya da henüz bilinmeyen yöntem. */
  function nextMethod(): Taste['next'] {
    let best: { method: Method; value: number } | null = null;
    for (const m of METHODS) {
      if (m === habit || ('method' in favorite && m === favorite.method)) continue; // kartta zaten yazıyor
      const at = mAt(m);
      if (byMethod.has(m) && belief.above(at) < R.skipBelow) continue; // denemiş, pek sevmemiş
      const value = belief.m[at] + R.curiosity * Math.sqrt(belief.P[at][at]);
      if (!best || value > best.value) best = { method: m, value };
    }
    if (!best) return null;
    // Beklenen yıldız, o yöntemin içildiği yerlerin ortalamasıyla
    const usualPlace = (m: Method) => {
      const mine = seen.slice(recentFrom).filter((c) => c.method === m);
      return mine.reduce((s, c) => s + belief.mean(c.on.filter((k) => k >= firstPlace)), 0) / mine.length;
    };
    return { method: best.method, stars: (byMethod.get(best.method)?.n ?? 0) >= R.minCupsPerMethod ? clampStars(belief.mean([0, mAt(best.method)]) + usualPlace(best.method)) : null };
  }
}

export type TasteReply = { kind: 'favorite'; method: Method; place?: TastePlace } | { kind: 'hit' } | { kind: 'miss' } | { kind: 'left'; left: number };

/** Bir fincana yıldız verilince motorun tek satırlık cevabı; söyleyecek yeni bir şey yoksa null. */
export function tasteReply(entries: readonly CupEntry[], id: string, stars: number, nowMs: number): TasteReply | null {
  const cup = entries.find((e) => e.id === id);
  if (!cup) return null;
  const fav = (t: Taste) => ('method' in t.favorite ? t.favorite.method : null);
  const with_ = (rating: number | null) => computeTaste(entries.map((e) => (e.id === id ? { ...e, rating } : e)));
  const after = with_(stars);
  const now = fav(after);
  if (now && now !== fav(with_(null))) return { kind: 'favorite', method: now, ...(after.favorite.kind === 'tied' && { place: after.favorite.place }) };
  // Fincan içilmeden önceki öneri bu, kişinin henüz tanınmadığı yöntem miydi?
  // (yalnız yeni içilen son fincanda: sonradan yıldızlanan eski fincana o gün böyle bir öneri gösterilmemiştir)
  const fresh = nowMs - Date.parse(cup.createdAt) < 48 * 3_600_000 && !entries.some((e) => e.createdAt > cup.createdAt);
  const next = fresh ? computeTaste(entries.filter((e) => e.createdAt < cup.createdAt)).next : null;
  if (next?.method === cup.method && next.stars === null && stars !== 3) return { kind: stars > 3 ? 'hit' : 'miss' };
  return after.rated < R.minRated ? { kind: 'left', left: R.minRated - after.rated } : null;
}

/** Karttan yıldızlanabilecek fincan: son 7 günün en yeni yıldızsızı; kıyas için ikinci yöntem gerekiyorsa önce ondan. */
export function cupToRate(entries: readonly CupEntry[], favorite: Favorite, now: number): CupEntry | null {
  if (favorite.kind !== 'learning' && favorite.kind !== 'oneMethod' && favorite.kind !== 'rateHabit') return null;
  const rated = new Map<Method, number>();
  for (const e of sortedByDate(entries).filter((x) => x.rating).slice(-R.recent)) rated.set(e.method, (rated.get(e.method) ?? 0) + 1);
  const useful = (e: CupEntry) => (favorite.kind === 'rateHabit' ? e.method === favorite.habit : favorite.kind === 'learning' || (rated.get(e.method) ?? 0) < R.minCupsPerMethod);
  let best: CupEntry | null = null;
  for (const e of entries) {
    const at = Date.parse(e.createdAt);
    if (e.rating || !useful(e) || at > now || now - at > 7 * 86_400_000) continue;
    if (!best || e.createdAt > best.createdAt) best = e;
  }
  return best;
}

type Spot = Pick<CupEntry, 'placeName' | 'venueKind'>;
const groupOf = (e: Spot) => (e.venueKind === 'home' || e.venueKind === 'office' ? e.venueKind : 'out');
/** Zincirin şubeleri tek yer; adı olmayan mekanlar birbirinden ayrılamaz */
const spotOf = (e: Spot) => placeKey(e) ?? groupOf(e);

/** Modele giren yerler: ev, ofis, dışarısı ve en az iki kez gidilen mekanlar. Hepsi tek yerdeyse kıyas yok, hiçbiri girmez. */
function placeFeatures(cups: readonly CupEntry[]) {
  const n = new Map<string, number>();
  for (const e of cups) n.set(spotOf(e), (n.get(spotOf(e)) ?? 0) + 1);
  if (n.size < 2) return { places: [], placesOf: () => [] };
  const groups = [...new Set(cups.map(groupOf))].sort();
  const cafes = [...n].filter(([k, c]) => c >= 2 && !['home', 'office', 'out'].includes(k)).sort((a, b) => b[1] - a[1]).slice(0, R.maxPlaces).map(([k]) => `@${k}`);
  const known = new Set(cafes);
  return { places: [...groups, ...cafes] as string[], placesOf: (e: Spot): string[] => [groupOf(e), ...(known.has(`@${spotOf(e)}`) ? [`@${spotOf(e)}`] : [])] };
}

const clampStars = (x: number) => Math.max(1, Math.min(5, x));
