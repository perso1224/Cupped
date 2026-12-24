import { BADGE_RULES, BADGES, WEEKLY, type Badge } from '../config/scoring.config';
import { cmpCreated, computePalateTypeId, mostCommon, sortedByDate } from './palate';
import { matchChain, normalizePlace, placeKey } from './scoring';
import { LANG } from '../i18n/lang';
import type { CupEntry, Method, TasteNote } from './types';

// ---------- Tarih yardımcıları (telefonun yerel saatiyle) ----------

export function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Haftanın başlangıcı: Pazartesi 00:00. */
export function startOfWeek(d: Date): Date {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7));
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Dönem aralığı. offset 0 = bu hafta/ay, -1 = geçen hafta/ay. */
export function periodRange(kind: 'week' | 'month' | 'year', offset: number, now: Date = new Date()): { start: Date; end: Date } {
  if (kind === 'year') {
    const start = new Date(now.getFullYear() + offset, 0, 1);
    return { start, end: new Date(start.getFullYear() + 1, 0, 1) };
  }
  if (kind === 'week') {
    const start = addDays(startOfWeek(now), 7 * offset);
    return { start, end: addDays(start, 7) };
  }
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 1) };
}

export function inRange(e: Pick<CupEntry, 'createdAt'>, start: Date, end: Date): boolean {
  const t = new Date(e.createdAt).getTime();
  return t >= start.getTime() && t < end.getTime();
}

const byDate = (a: CupEntry, b: CupEntry) => cmpCreated(a.createdAt, b.createdAt);

/** ISO tarihten yerel gün anahtarı; art arda aynı günde dayKey'i yeniden kurmaz (sonuç dayKey(new Date(iso)) ile aynı). */
function dayKeyer(): (iso: string) => string {
  let y = NaN, m = NaN, dd = NaN, key = '';
  return (iso) => {
    const d = new Date(iso);
    const ny = d.getFullYear(), nm = d.getMonth(), nd = d.getDate();
    if (ny !== y || nm !== m || nd !== dd || key === '') {
      y = ny; m = nm; dd = nd;
      key = dayKey(d);
    }
    return key;
  };
}

/** Skorla aynı mekan kimliği: zincir şubeleri tek mekan, Latin dışı adlar da boş anahtar olmaz. */
const placeKeyOf = (e: CupEntry): string | null => placeKey(e);

/** Detay modu kullanılmış mı? (tat notu, menşei, tarif ya da not) */
export function isDetailed(e: Pick<CupEntry, 'notes' | 'origin' | 'brew' | 'note'>): boolean {
  const b = e.brew;
  return (
    e.notes.length > 0 ||
    !!(e.origin && e.origin.trim()) ||
    !!(b && (b.doseG || b.waterMl || b.grind)) ||
    !!(e.note && e.note.trim())
  );
}

/** Kahve:su oranı, ör. 15 g / 250 ml → "1:16.7" yerine yuvarlanmış "1:17". */
export function brewRatio(doseG: number | null | undefined, waterMl: number | null | undefined): string | null {
  if (!doseG || !waterMl || doseG <= 0 || waterMl <= 0) return null;
  // Yarımda yuvarlanır, Türkçede ondalık virgülüyle: 1:16 ya da 1:13,5
  const r = Math.round((waterMl / doseG) * 2) / 2;
  return `1:${trNum(r)}`;
}

/** Sayıyı arayüz dilinde yazar: Türkçe 18.5 → "18,5", İngilizce "18.5". */
export function trNum(n: number, lang: 'tr' | 'en' = LANG): string {
  return lang === 'en' ? String(n) : String(n).replace('.', ',');
}

/** Yüzde: Türkçe "%43", İngilizce "43%". */
export function pctText(n: number, lang: 'tr' | 'en' = LANG): string {
  return lang === 'en' ? `${n}%` : `%${n}`;
}

// ---------- Seri ve haftalık şerit ----------

/** Bugün (ya da henüz bugün kayıt yoksa dün) biten, üst üste fincanlı gün sayısı. */
export function currentStreak(entries: CupEntry[], today: Date = new Date()): number {
  const keyOf = dayKeyer();
  const days = new Set<string>();
  for (const e of entries) days.add(keyOf(e.createdAt));
  let cursor = startOfDay(today);
  if (!days.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Seri kurtarma: dün fincan yoksa ama önceki gün bir seri varsa, bugün bitmeden dünkü fincan eklenerek
 * seri sürdürülebilir. Kurtarılabilecek serinin (dünden önce biten) gün sayısını döner; yoksa 0.
 */
export function rescuableStreak(entries: CupEntry[], today: Date = new Date()): number {
  const yesterday = addDays(startOfDay(today), -1);
  if (entries.some((e) => dayKey(new Date(e.createdAt)) === dayKey(yesterday))) return 0;
  // Dünden önceki gün biten seri (dün boş olduğundan currentStreak'e "dün" gibi o günü veririz)
  return currentStreak(entries, yesterday);
}

export type StripDay = { date: Date; key: string; best: number | null; avg: number | null; isToday: boolean; isFuture: boolean };

/** Bu haftanın 7 günü (Pzt-Paz), her gün için en yüksek skor. */
export function weekStrip(entries: CupEntry[], today: Date = new Date()): StripDay[] {
  const start = startOfWeek(today);
  const todayKey = dayKey(today);
  // Tüm liste bir kez taranır (7 gün × tüm fincanlar değil): binlerce fincanda ana sayfa akıcı kalsın
  const from = start.getTime();
  const to = addDays(start, 7).getTime();
  const byDay = new Map<string, number[]>();
  for (const e of entries) {
    const d = new Date(e.createdAt);
    const t = d.getTime();
    if (t < from || t >= to) continue;
    const k = dayKey(d);
    const list = byDay.get(k);
    if (list) list.push(e.score);
    else byDay.set(k, [e.score]);
  }
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const key = dayKey(date);
    const scores = byDay.get(key) ?? [];
    return {
      date,
      key,
      best: scores.length ? Math.max(...scores) : null,
      avg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      isToday: key === todayKey,
      isFuture: date.getTime() > startOfDay(today).getTime(),
    };
  });
}

// ---------- Haftalık Damak Skoru ----------

export function weeklyPalateScore(weekEntries: CupEntry[]): number {
  const methods = new Set(weekEntries.map((e) => e.method)).size;
  const places = new Set(weekEntries.map(placeKeyOf).filter(Boolean)).size;
  const notes = new Set(weekEntries.flatMap((e) => e.notes)).size;
  const cups = Math.min(weekEntries.length, WEEKLY.maxCupsCounted);
  const raw = methods * WEEKLY.perMethod + places * WEEKLY.perPlace + notes * WEEKLY.perNote + cups * WEEKLY.perCup;
  return Math.min(WEEKLY.max, raw);
}

/** Dönem içindeki keşifler: ilk kez gidilen mekanlar ve ilk kez denenen yöntemler. */
export function discoveriesIn(entries: CupEntry[], start: Date, end: Date): { places: string[]; methods: Method[] } {
  const seenPlaces = new Set<string>();
  const seenMethods = new Set<Method>();
  const places: string[] = [];
  const methods: Method[] = [];
  for (const e of sortedByDate(entries)) {
    const key = placeKeyOf(e);
    // Yalnızca yeni mekan/yöntemde dönem kontrolü yapılır (her fincanda tarih ayrıştırılmaz)
    if (key && !seenPlaces.has(key)) {
      seenPlaces.add(key);
      if (inRange(e, start, end)) places.push(e.placeName!);
    }
    if (!seenMethods.has(e.method)) {
      seenMethods.add(e.method);
      if (inRange(e, start, end)) methods.push(e.method);
    }
  }
  return { places, methods };
}

// ---------- Haftalık / aylık rapor ----------

export type PeriodReport = {
  start: Date;
  end: Date;
  cups: number;
  avg: number;
  best: CupEntry | null;
  places: number;
  methods: number;
  newPlaces: number;
  topMethod: Method | null;
  palateTypeId: string | null;
  palateScore: number;
};

export function periodReport(entries: CupEntry[], start: Date, end: Date): PeriodReport {
  const list = entries.filter((e) => inRange(e, start, end)).sort(byDate);
  const counts = new Map<Method, number>();
  for (const e of list) counts.set(e.method, (counts.get(e.method) ?? 0) + 1);
  const topMethod = list.length ? mostCommon(list.map((e) => e.method))[0] : null;
  return {
    start,
    end,
    cups: list.length,
    avg: list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : 0,
    best: list.reduce<CupEntry | null>((b, e) => (!b || e.score > b.score ? e : b), null),
    places: new Set(list.map(placeKeyOf).filter(Boolean)).size,
    methods: counts.size,
    newPlaces: discoveriesIn(entries, start, end).places.length,
    topMethod,
    palateTypeId: list.length ? computePalateTypeId(list, { wholePeriod: true }) : null,
    palateScore: weeklyPalateScore(list),
  };
}

// ---------- Damak Pasaportu ----------

export type PassportPlace = { key: string; name: string; visits: number; firstVisit: string };

export type Passport = {
  methods: Method[];
  places: PassportPlace[];
  palateTypeIds: string[];
  badges: Badge[];
};

export function passport(entries: CupEntry[]): Passport {
  const sorted = sortedByDate(entries) as CupEntry[];
  const methods = [...new Set(sorted.map((e) => e.method))];
  const places = new Map<string, PassportPlace>();
  for (const e of sorted) {
    const key = placeKeyOf(e);
    if (!key) continue;
    const p = places.get(key);
    if (p) p.visits++;
    else places.set(key, { key, name: matchChain(e.placeName!) ?? e.placeName!, visits: 1, firstVisit: e.createdAt });
  }
  return {
    methods,
    places: [...places.values()].sort((a, b) => b.visits - a.visits || a.firstVisit.localeCompare(b.firstVisit)),
    palateTypeIds: [...new Set(sorted.map((e) => e.palateTypeId))],
    // Rozetler pahalı: yalnızca okunduğunda hesaplanır (mekan listesi isteyenler boşuna ödemesin)
    get badges() {
      return earnedBadges(sorted);
    },
  };
}

export type BadgeProgress = { badge: Badge; current: number; target: number; earned: boolean };

/**
 * Her rozet için ilerleme (ör. 2/5). Kilitli rozetler hedef gösterebilsin diye.
 * Kazanıldı mı: bugüne kadarki en iyi. Kazanılmamış seri/ay rozetlerinde gösterilen sayı ŞU ANKİ seri/ay
 * (yoksa haftalar önce kopan 25 günlük seri "25/30" görünüyordu).
 */
export function badgeProgress(entries: CupEntry[], now: Date = new Date()): BadgeProgress[] {
  const sorted = sortedByDate(entries);
  const best = new Map<string, number>();
  const bump = (id: string, v: number) => best.set(id, Math.max(best.get(id) ?? 0, v));

  // Tek geçişte her fincan bir kez ayrıştırılır: gün/ay anahtarları, mekan, zincir, sayaçlar
  const dayMethods = new Map<string, Set<Method>>();
  const keyOf = dayKeyer();
  const chainOf = new Map<string, string | null>(); // matchChain pahalı: mekan adı başına bir kez
  const independent = new Set<string>();
  const allPlaces = new Set<string>();
  const perMonth = new Map<string, number>();
  const methodsSeen = new Set<Method>();
  let chainRun = 0;
  let lastChain: string | null = null;
  let homeFilters = 0;
  let geisha = false;
  const origins = new Set<string>(); // aynı çekirdek adı yüzlerce fincanda geçer: ad başına bir kez bakılır
  let detailed = 0;
  let turkish = false;
  let coldbrew = false;
  for (const e of sorted) {
    const k = keyOf(e.createdAt);
    let set = dayMethods.get(k);
    if (!set) dayMethods.set(k, (set = new Set()));
    set.add(e.method);
    methodsSeen.add(e.method);

    const key = placeKeyOf(e);
    if (key) {
      if (e.venueKind === 'independent') independent.add(key);
      // Şehir Gezgini (en iyi ay): her mekanın ilk görüldüğü ay
      if (!allPlaces.has(key)) {
        allPlaces.add(key);
        const d = new Date(e.createdAt);
        const month = `${d.getFullYear()}-${d.getMonth()}`;
        const c = (perMonth.get(month) ?? 0) + 1;
        perMonth.set(month, c);
        bump('five_new_month', c);
      }
    }

    // Müdavim: aynı zincire art arda N ziyaret (en uzun seri)
    let chain: string | null = null;
    if (e.venueKind === 'chain' && e.placeName) {
      chain = chainOf.get(e.placeName) ?? null;
      if (!chainOf.has(e.placeName)) chainOf.set(e.placeName, (chain = matchChain(e.placeName)));
    }
    // Evde/ofiste içilen kahve mekan ziyareti değildir: seriyi bozmaz, başka bir mekan bozar
    if (key) {
      chainRun = chain && chain === lastChain ? chainRun + 1 : chain ? 1 : 0;
      lastChain = chain;
      if (chainRun > 0) bump('chain_loyal', chainRun);
    }

    if (e.method === 'filter' && e.venueKind === 'home') homeFilters++;
    if (!geisha && e.origin && !origins.has(e.origin)) {
      origins.add(e.origin);
      geisha = /gei?sha/.test(normalizePlace(e.origin));
    }
    if (isDetailed(e)) detailed++;
    if (e.method === 'turkish') turkish = true;
    if (e.method === 'coldbrew') coldbrew = true;
  }

  // Sadık Fincan: art arda N gün, her gün en az bir kez AYNI yöntem (o gün başka kahve de içilebilir)
  const days = [...dayMethods.keys()].sort();
  // Ardışık gün kontrolü her gün için bir kez (yönteme bağlı değil)
  const nextOfPrev = days.map((k, i) => i > 0 && dayKey(addDays(new Date(`${days[i - 1]}T00:00:00`), 1)) === k);
  const today = dayKey(now);
  const yesterday = dayKey(addDays(now, -1));
  let liveRoutine = 0; // bugün ya da dün biten (hâlâ süren) en uzun aynı yöntem serisi
  for (const m of methodsSeen) {
    let run = 0;
    for (let i = 0; i < days.length; i++) {
      if (!dayMethods.get(days[i])!.has(m)) {
        run = 0;
        continue;
      }
      run = nextOfPrev[i] && run > 0 ? run + 1 : 1;
      bump('routine', run);
      if (days[i] === today || days[i] === yesterday) liveRoutine = Math.max(liveRoutine, run);
    }
  }
  // En uzun seri (longestStreak ile aynı hesap, gün listesi hazır)
  let longest = 0;
  let streakRun = 0;
  for (let i = 0; i < days.length; i++) {
    streakRun = nextOfPrev[i] ? streakRun + 1 : 1;
    longest = Math.max(longest, streakRun);
  }

  bump('third_wave_refugee', independent.size); // Kafe Kaşifi
  bump('pourover_patience', homeFilters); // Ev Baristası
  bump('first_geisha', geisha ? 1 : 0); // Geisha Anı
  bump('depth', detailed); // Derinlik
  // Yeni rozetler (22 Kas)
  bump('first_turkish', turkish ? 1 : 0);
  bump('first_coldbrew', coldbrew ? 1 : 0);
  bump('ten_places', allPlaces.size);
  bump('streak30', longest);
  bump('hundred_cups', sorted.length);

  const targets: Record<string, number> = {
    routine: BADGE_RULES.routineDays,
    third_wave_refugee: BADGE_RULES.independentPlaces,
    chain_loyal: BADGE_RULES.chainStreak,
    pourover_patience: BADGE_RULES.homeFilters,
    first_geisha: 1,
    five_new_month: BADGE_RULES.newPlacesInMonth,
    depth: BADGE_RULES.detailedCups,
    first_turkish: 1,
    first_coldbrew: 1,
    ten_places: BADGE_RULES.places,
    streak30: BADGE_RULES.streakDays,
    hundred_cups: BADGE_RULES.cups,
  };
  const live: Record<string, number> = {
    routine: liveRoutine,
    chain_loyal: chainRun,
    five_new_month: perMonth.get(`${now.getFullYear()}-${now.getMonth()}`) ?? 0,
    streak30: currentStreak(sorted as CupEntry[], now),
  };
  return BADGES.map((badge) => {
    const target = targets[badge.id] ?? 1;
    const top = best.get(badge.id) ?? 0;
    const earned = top >= target;
    return { badge, current: earned ? target : Math.min(live[badge.id] ?? top, target), target, earned };
  });
}

export function earnedBadges(entries: CupEntry[]): Badge[] {
  return badgeProgress(entries)
    .filter((p) => p.earned)
    .map((p) => p.badge);
}

// ---------- Profil / Damak Kartı özeti ----------

export type ProfileSummary = {
  cups: number;
  avg: number;
  places: number;
  methods: number;
  streak: number;
  palateTypeId: string | null;
};

/** Farklı mekan sayısı (zincirin şubeleri tek mekan). */
function countDistinct(entries: CupEntry[]): number {
  const keys = new Set<string>();
  for (const e of entries) {
    const k = placeKeyOf(e);
    if (k) keys.add(k);
  }
  return keys.size;
}

export function profileSummary(entries: CupEntry[], today: Date = new Date()): ProfileSummary {
  return {
    cups: entries.length,
    avg: entries.length ? Math.round(entries.reduce((s, e) => s + e.score, 0) / entries.length) : 0,
    places: countDistinct(entries),
    methods: new Set(entries.map((e) => e.method)).size,
    streak: currentStreak(entries, today),
    palateTypeId: entries.length ? computePalateTypeId(entries) : null,
  };
}

/** "Tüm fincanlar" filtresi: bir mekan (placeKey) ya da yöntem. */
export function filterEntries(entries: CupEntry[], f: { place?: string; method?: Method }): CupEntry[] {
  return entries.filter((e) => (!f.place || placeKeyOf(e) === f.place) && (!f.method || e.method === f.method));
}

export type MethodStat = { method: Method; cups: number; avg: number; lastAt: string | null };

/** Her demleme yöntemi için fincan sayısı, ortalama skor ve son fincan tarihi (Koleksiyon > Yöntemler). */
export function methodStats(entries: CupEntry[], methods: readonly Method[]): MethodStat[] {
  return methods.map((method) => {
    const list = entries.filter((e) => e.method === method);
    const avg = list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : 0;
    const lastAt = list.reduce<string | null>((m, e) => (m === null || e.createdAt > m ? e.createdAt : m), null);
    return { method, cups: list.length, avg, lastAt };
  });
}

export type TrendRange = '1m' | '3m' | '1y' | 'all';
export type TrendPoint = { t: number; avg: number };
export type ScoreTrend = { points: TrendPoint[]; change: number | null; avg: number | null };

/**
 * İlerleme grafiği: seçilen aralıkta skorun gidişatı.
 * 1A: gün başına ortalama; 3A/1Y/Tümü: hafta başına ortalama (nokta sayısı makul, çizgi okunur kalsın).
 * change: aralığın ikinci yarısının ortalaması − ilk yarısının ortalaması (en az 2 nokta gerekir).
 */
export function scoreTrend(entries: CupEntry[], range: TrendRange, now: Date = new Date()): ScoreTrend {
  const end = addDays(startOfDay(now), 1);
  const days = range === '1m' ? 30 : range === '3m' ? 91 : range === '1y' ? 365 : null;
  const start = days ? addDays(end, -days) : null;
  const weekly = range !== '1m';
  const buckets = new Map<number, number[]>();
  const list: CupEntry[] = [];
  // Tek geçiş: aralık süzme ve gün/hafta kovaları birlikte (kova dizileri kopyalanmaz)
  for (const e of entries) {
    const d = new Date(e.createdAt);
    if (d >= end || (start && d < start)) continue;
    list.push(e);
    const t = (weekly ? startOfWeek(d) : startOfDay(d)).getTime();
    const b = buckets.get(t);
    if (b) b.push(e.score);
    else buckets.set(t, [e.score]);
  }
  const points = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, s]) => ({ t, avg: Math.round(s.reduce((x, y) => x + y, 0) / s.length) }));
  // Aralığın ortalaması: fincanların ortalaması (gün/hafta ortalamalarının ortalaması değil)
  const avg = list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : null;
  if (points.length < 2) return { points, change: null, avg };
  const half = Math.floor(points.length / 2);
  const mean = (p: TrendPoint[]) => p.reduce((s, x) => s + x.avg, 0) / p.length;
  return { points, change: Math.round(mean(points.slice(points.length - half)) - mean(points.slice(0, half))), avg };
}

/** Bu haftanın günleri: o gün fincan var mı (seri kartındaki işaretler). */
export function weekDots(entries: CupEntry[], today: Date = new Date()): { key: string; done: boolean; isToday: boolean; isFuture: boolean }[] {
  return weekStrip(entries, today).map((d) => ({ key: d.key, done: d.best !== null, isToday: d.isToday, isFuture: d.isFuture }));
}

/** Şimdiye kadarki en uzun seri (art arda fincan eklenen gün sayısı). */
export function longestStreak(entries: CupEntry[]): number {
  const keyOf = dayKeyer();
  const days = [...new Set(entries.map((e) => keyOf(e.createdAt)))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of days) {
    run = prev !== null && dayKey(addDays(new Date(`${prev}T00:00:00`), 1)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

export type NoteShare = { note: TasteNote; count: number; pct: number };

/** Tat notlarının dağılımı (damak haritası): en sık olandan, yüzdeler toplam not sayısına göre. */
export function noteShares(entries: CupEntry[]): NoteShare[] {
  const counts = new Map<TasteNote, number>();
  for (const e of entries) for (const n of e.notes ?? []) counts.set(n, (counts.get(n) ?? 0) + 1);
  const total = [...counts.values()].reduce((s, x) => s + x, 0);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([note, count]) => ({ note, count, pct: Math.round((count / total) * 100) }));
}

export type Favorites = { place: string | null; method: Method | null; origin: string | null; hour: number | null; part: DayPart | null; loved: { name: string; avg: number } | null };

/** Favorilerin: en sık mekan, yöntem, çekirdek (menşei metninin ilk parçası) ve kahve saati. */
export function favorites(entries: CupEntry[]): Favorites {
  if (!entries.length) return { place: null, method: null, origin: null, hour: null, part: null, loved: null };
  const sorted = sortedByDate(entries) as CupEntry[];
  const p = passport(sorted).places[0];
  const origins = sorted.map((e) => e.origin?.split(' · ')[0]?.trim()).filter((o): o is string => !!o);
  const time = coffeeTime(sorted);
  return {
    place: p ? p.name : null,
    method: mostCommon(sorted.map((e) => e.method))[0] ?? null,
    origin: origins.length ? mostCommon(origins)[0] : null,
    hour: time?.hour ?? null,
    part: time?.part ?? null,
    loved: lovedPlace(sorted),
  };
}

/** Mekan başına kişisel yıldız ortalaması (sadece yıldız verilen fincanlar). Anahtar: placeKey. */
export function placeRatings(entries: CupEntry[]): Map<string, { avg: number; count: number }> {
  const sums = new Map<string, { sum: number; count: number }>();
  for (const e of entries) {
    const k = placeKeyOf(e);
    if (!k || !e.rating) continue;
    const cur = sums.get(k) ?? { sum: 0, count: 0 };
    sums.set(k, { sum: cur.sum + e.rating, count: cur.count + 1 });
  }
  return new Map([...sums].map(([k, v]) => [k, { avg: Math.round((v.sum / v.count) * 10) / 10, count: v.count }]));
}

/** En sevdiğin mekan: yıldız ortalaması en yüksek olan; eşitlikte daha çok yıldız verilen. */
function lovedPlace(entries: CupEntry[]): { name: string; avg: number } | null {
  const r = placeRatings(entries);
  let best: { key: string; avg: number; count: number } | null = null;
  for (const [key, v] of r) if (!best || v.avg > best.avg || (v.avg === best.avg && v.count > best.count)) best = { key, ...v };
  if (!best) return null;
  const p = passport(entries).places.find((x) => x.key === best.key);
  return p ? { name: p.name, avg: best.avg } : null;
}

export type DayPart = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
export const DAY_PARTS: { key: DayPart; from: number; to: number }[] = [
  { key: 'morning', from: 5, to: 11 },
  { key: 'noon', from: 11, to: 14 },
  { key: 'afternoon', from: 14, to: 18 },
  { key: 'evening', from: 18, to: 24 },
  { key: 'night', from: 0, to: 5 },
];

/**
 * Kahve saati (uygulamanın her yerinde aynı hesap): en çok içilen gün dilimi ve o dilimdeki en sık saat.
 * Ana sayfa Favoriler kartı ve Öne Çıkanlar bunu kullanır; birbirini tutmayan mesaj çıkmaz.
 */
export function coffeeTime(entries: CupEntry[]): { part: DayPart; hour: number } | null {
  if (!entries.length) return null;
  return coffeeTimeOfHours(entries.map((e) => new Date(e.createdAt).getHours()));
}

/** coffeeTime'ın saat listesinden hesabı (saatler önceden ayrıştırılmışsa tekrar tarih ayrıştırılmaz). */
export function coffeeTimeOfHours(hours: number[]): { part: DayPart; hour: number } | null {
  const counts = DAY_PARTS.map(() => 0);
  for (const h of hours) for (let j = 0; j < DAY_PARTS.length; j++) if (h >= DAY_PARTS[j].from && h < DAY_PARTS[j].to) counts[j]++;
  const i = counts.indexOf(Math.max(...counts));
  // Eşitlikte belirli bir kahve saati yok ("sabah kahvecisisin" denmesin)
  if (counts.lastIndexOf(counts[i]) !== i) return null;
  const inPart = hours.filter((h) => h >= DAY_PARTS[i].from && h < DAY_PARTS[i].to).map(String);
  return { part: DAY_PARTS[i].key, hour: Number(mostCommon(inPart)[0]) };
}

export type WallDay = { key: string; month: number; day: number; best: CupEntry | null; future: boolean };

/**
 * Fincan Duvarı: yılın her günü için o günün en yüksek skorlu fincanı (12 ay × gün sayısı).
 * future: bugünden sonraki günler (posterde soluk).
 */
export function yearWall(entries: CupEntry[], year: number, today: Date = new Date()): WallDay[][] {
  const byDay = new Map<string, CupEntry>();
  for (const e of entries) {
    const d = new Date(e.createdAt);
    if (d.getFullYear() !== year) continue;
    const k = dayKey(d);
    const cur = byDay.get(k);
    if (!cur || e.score > cur.score) byDay.set(k, e);
  }
  const todayKey = dayKey(today);
  return Array.from({ length: 12 }, (_, m) => {
    const days = new Date(year, m + 1, 0).getDate();
    return Array.from({ length: days }, (_, i) => {
      const key = dayKey(new Date(year, m, i + 1));
      return { key, month: m, day: i + 1, best: byDay.get(key) ?? null, future: key > todayKey };
    });
  });
}

/**
 * Fincan Duvarı afişi: Aralık boyunca "hazırlanıyor" (kalan gün), 31 Aralık–7 Ocak "tamamlandı".
 * O yıl hiç fincan yoksa gösterilmez.
 */
/** Yıllık Damak Özeti ne zaman sunulur: Aralık boyunca bu yıl, Ocak'ın ilk 14 günü geçen yıl (o yıl fincan varsa). */
export function yearWrappedFor(entries: CupEntry[], now: Date = new Date()): { year: number; offset: 0 | -1 } | null {
  const m = now.getMonth();
  const offset: 0 | -1 | null = m === 11 ? 0 : m === 0 && now.getDate() <= 14 ? -1 : null;
  if (offset === null) return null;
  const year = now.getFullYear() + offset;
  return entries.some((e) => new Date(e.createdAt).getFullYear() === year) ? { year, offset } : null;
}

/** İlerleme'deki duvar satırının açacağı yıl: Ocak başında yıl özetiyle aynı (biten) yıl, sonra son fincanın yılı (boş duvar açılmasın). */
export function wallYear(entries: CupEntry[], now: Date = new Date()): number {
  const wrap = yearWrappedFor(entries, now);
  if (wrap) return wrap.year;
  return entries.reduce((y, e) => Math.max(y, new Date(e.createdAt).getFullYear()), 0) || now.getFullYear();
}

export function wallBanner(entries: CupEntry[], now: Date = new Date()): { kind: 'building'; daysLeft: number; year: number } | { kind: 'done'; year: number } | null {
  const m = now.getMonth();
  const d = now.getDate();
  const year = m === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const has = entries.some((e) => new Date(e.createdAt).getFullYear() === year);
  if (!has) return null;
  if (m === 11 && d < 31) return { kind: 'building', daysLeft: 31 - d, year };
  if ((m === 11 && d === 31) || (m === 0 && d <= 7)) return { kind: 'done', year };
  return null;
}
