// Referans kopyalar: optimizasyondan ÖNCEKİ uygulamalar. Yeni kod bunlarla birebir aynı çıktıyı vermeli.
import { describe, expect, it, vi } from 'vitest';
import { BADGE_RULES, BADGES, CAFFEINE_MG, METHOD_TYPES, NOTE_PAIR_TYPES, PALATE_RULES, SINGLE_NOTE_TYPES, WEEKLY } from '../config/scoring.config';
import { computePalateTypeId, mostCommon, palateReason, rawPalateTypeId } from './palate';
import { addDays, badgeProgress, coffeeTime, type DayPart, currentStreak, dayKey, discoveriesIn, earnedBadges, inRange, isDetailed, longestStreak, profileSummary, startOfWeek } from './progress';
import { dailyNudge } from './home';
import { insights, onThisDay, type Insight } from './insights';
import { matchChain, normalizePlace, placeKey } from './scoring';
import { tr } from '../i18n/tr';
import type { CupEntry, Method, TasteNote } from './types';

type PalateSource = Pick<CupEntry, 'method' | 'venueKind' | 'placeName' | 'notes' | 'createdAt'>;
type PalateTracker = { stable: string | null; prev: string | null };
const createPalateTracker = (): PalateTracker => ({ stable: null, prev: null });
const byDate = (a: CupEntry, b: CupEntry) => a.createdAt.localeCompare(b.createdAt);
const placeKeyOf = (e: CupEntry): string | null => placeKey(e);

function refPalateStep(t: PalateTracker, recent: PalateSource[]): string {
  const c = refRawPalateTypeId(recent);
  // İlk fincan tipi belirler; sonra tip yalnızca yeterli fincan varken ve ham sonuç art arda iki kez aynıysa değişir
  if (t.stable === null || (c === t.prev && recent.length >= PALATE_RULES.minCupsToChange)) t.stable = c;
  t.prev = c;
  return t.stable;
}

function refComputePalateTypeId(entries: PalateSource[], opts: { wholePeriod?: boolean } = {}): string {
  if (opts.wholePeriod) return refRawPalateTypeId(entries, opts);
  // Kararlı tip: ham hesap fincan fincan izlenir; tip yalnızca ham sonuç art arda iki fincanda AYNI yeni tipi
  // gösterince değişir. İki yöntem arasında gidip gelen kullanıcının tipi her fincanda değişmez.
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (sorted.length === 0) return refRawPalateTypeId(sorted);
  const t = createPalateTracker();
  for (let i = 0; i < sorted.length; i++) refPalateStep(t, sorted.slice(Math.max(0, i + 1 - PALATE_RULES.window), i + 1));
  return t.stable!;
}

function refRawPalateTypeId(entries: PalateSource[], opts: { wholePeriod?: boolean } = {}): string {
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // Profil için son N fincan; dönem raporları (Özet) için dönemin tamamı (en çok yöntemle çelişmesin).
  const recent = opts.wholePeriod ? sorted : sorted.slice(-PALATE_RULES.window);
  if (recent.length === 0) return METHOD_TYPES.filter.out;

  // 1) Tat notları: sadece fincanların yeterli kısmında not varsa (tek bir detaylı fincan tipi değiştirmesin)
  const notes: TasteNote[] = recent.flatMap((e) => e.notes);
  const withNotes = recent.filter((e) => e.notes.length > 0).length;
  if (notes.length > 0 && withNotes / recent.length >= PALATE_RULES.notesShare) {
    const ranked = mostCommon(notes);
    if (ranked.length >= 2) {
      const [a, b] = ranked;
      const pair = NOTE_PAIR_TYPES.find(
        (p) => (p.notes[0] === a && p.notes[1] === b) || (p.notes[0] === b && p.notes[1] === a),
      );
      if (pair) return pair.typeId;
    }
    return SINGLE_NOTE_TYPES[ranked[0]];
  }

  // 2) Çok farklı mekan → Kafe Göçebesi
  const w = PALATE_RULES.nomadWindow;
  const ends = opts.wholePeriod && recent.length > w ? recent.map((_, i) => i + 1).filter((n) => n >= w) : [recent.length];
  const nomad = ends.filter((n) => new Set(recent.slice(Math.max(0, n - w), n).map((e) => placeKey(e)).filter(Boolean)).size >= PALATE_RULES.nomadDistinctPlaces);
  if (nomad.length * 2 >= ends.length) return 'cafe_nomad';

  // 3) En sık yöntem
  const method: Method = mostCommon(recent.map((e) => e.method))[0];
  if (method === 'filter') {
    const filters = recent.filter((e) => e.method === 'filter');
    const atHome = filters.filter((e) => e.venueKind === 'home').length;
    return atHome * 2 >= filters.length ? METHOD_TYPES.filter.home : METHOD_TYPES.filter.out;
  }
  return METHOD_TYPES[method];
}

function refPalateReason(entries: PalateSource[]): ReturnType<typeof palateReason> {
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const stable = refComputePalateTypeId(sorted);
  if (refRawPalateTypeId(sorted) !== stable) return sorted.length + 1 < PALATE_RULES.minCupsToChange ? null : { kind: 'settling' };
  const recent = sorted.slice(-PALATE_RULES.window);
  const notes: TasteNote[] = recent.flatMap((e) => e.notes);
  const withNotes = recent.filter((e) => e.notes.length > 0).length;
  if (notes.length > 0 && withNotes / recent.length >= PALATE_RULES.notesShare) return { kind: 'notes', notes: mostCommon(notes).slice(0, 2) };
  const nomadSlice = recent.slice(-PALATE_RULES.nomadWindow);
  const places = new Set(nomadSlice.map((e) => placeKey(e)).filter((k): k is string => !!k));
  if (places.size >= PALATE_RULES.nomadDistinctPlaces) return { kind: 'nomad', places: places.size, of: nomadSlice.length };
  const method: Method = mostCommon(recent.map((e) => e.method))[0];
  const ofMethod = recent.filter((e) => e.method === method);
  const atHome = ofMethod.filter((e) => e.venueKind === 'home').length;
  return { kind: 'method', method, home: method === 'filter' ? atHome * 2 >= ofMethod.length : null };
}

function refDiscoveriesIn(entries: CupEntry[], start: Date, end: Date): { places: string[]; methods: Method[] } {
  const seenPlaces = new Set<string>();
  const seenMethods = new Set<Method>();
  const places: string[] = [];
  const methods: Method[] = [];
  for (const e of [...entries].sort(byDate)) {
    const key = placeKeyOf(e);
    const inside = inRange(e, start, end);
    if (key && !seenPlaces.has(key)) {
      seenPlaces.add(key);
      if (inside) places.push(e.placeName!);
    }
    if (!seenMethods.has(e.method)) {
      seenMethods.add(e.method);
      if (inside) methods.push(e.method);
    }
  }
  return { places, methods };
}

function refBadgeProgress(entries: CupEntry[], now: Date = new Date()): ReturnType<typeof badgeProgress> {
  const sorted = [...entries].sort(byDate);
  const best = new Map<string, number>();
  const bump = (id: string, v: number) => best.set(id, Math.max(best.get(id) ?? 0, v));

  // Sadık Fincan: art arda N gün, her gün en az bir kez AYNI yöntem (o gün başka kahve de içilebilir)
  const dayMethods = new Map<string, Set<Method>>();
  for (const e of sorted) {
    const k = dayKey(new Date(e.createdAt));
    dayMethods.set(k, (dayMethods.get(k) ?? new Set()).add(e.method));
  }
  const days = [...dayMethods.keys()].sort();
  let liveRoutine = 0;
  for (const m of new Set(sorted.map((e) => e.method))) {
    let run = 0;
    let prev: string | null = null;
    for (const k of days) {
      if (!dayMethods.get(k)!.has(m)) {
        run = 0;
        prev = k;
        continue;
      }
      const consecutive = prev !== null && dayKey(addDays(new Date(`${prev}T00:00:00`), 1)) === k;
      run = consecutive && run > 0 ? run + 1 : 1;
      prev = k;
      bump('routine', run);
      if (k === dayKey(now) || k === dayKey(addDays(now, -1))) liveRoutine = Math.max(liveRoutine, run);
    }
  }

  // Kafe Kaşifi
  bump('third_wave_refugee', new Set(sorted.filter((e) => e.venueKind === 'independent').map(placeKeyOf).filter(Boolean)).size);

  // Müdavim: aynı zincire art arda N ziyaret (en uzun seri)
  let chainRun = 0;
  let lastChain: string | null = null;
  for (const e of sorted) {
    const chain = e.venueKind === 'chain' && e.placeName ? matchChain(e.placeName) : null;
    if (!placeKeyOf(e)) continue; // ev/ofis seriyi bozmaz
    chainRun = chain && chain === lastChain ? chainRun + 1 : chain ? 1 : 0;
    lastChain = chain;
    bump('chain_loyal', chainRun);
  }

  // Ev Baristası
  bump('pourover_patience', sorted.filter((e) => e.method === 'filter' && e.venueKind === 'home').length);

  // Geisha Anı
  bump('first_geisha', sorted.some((e) => e.origin && /gei?sha/.test(normalizePlace(e.origin))) ? 1 : 0);

  // Şehir Gezgini (en iyi ay)
  const seen = new Set<string>();
  const perMonth = new Map<string, number>();
  for (const e of sorted) {
    const key = placeKeyOf(e);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const d = new Date(e.createdAt);
    const month = `${d.getFullYear()}-${d.getMonth()}`;
    perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
    bump('five_new_month', perMonth.get(month)!);
  }

  // Derinlik
  bump('depth', sorted.filter(isDetailed).length);

  // Yeni rozetler (22 Kas)
  bump('first_turkish', sorted.some((e) => e.method === 'turkish') ? 1 : 0);
  bump('first_coldbrew', sorted.some((e) => e.method === 'coldbrew') ? 1 : 0);
  bump('ten_places', new Set(sorted.map(placeKeyOf).filter(Boolean)).size);
  bump('streak30', longestStreak(sorted));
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
  const live: Record<string, number> = { routine: liveRoutine, chain_loyal: chainRun, streak30: currentStreak(sorted, now), five_new_month: perMonth.get(`${now.getFullYear()}-${now.getMonth()}`) ?? 0 };
  return BADGES.map((badge) => {
    const target = targets[badge.id] ?? 1;
    const earned = (best.get(badge.id) ?? 0) >= target;
    return { badge, current: earned ? target : Math.min(live[badge.id] ?? best.get(badge.id) ?? 0, target), target, earned };
  });
}

function refEarnedBadges(entries: CupEntry[]): ReturnType<typeof earnedBadges> {
  return refBadgeProgress(entries)
    .filter((p) => p.earned)
    .map((p) => p.badge);
}


function refProfileSummary(entries: CupEntry[], today: Date = new Date()): ReturnType<typeof profileSummary> {
  return {
    cups: entries.length,
    avg: entries.length ? Math.round(entries.reduce((s, e) => s + e.score, 0) / entries.length) : 0,
    places: new Set(entries.map(placeKeyOf).filter(Boolean)).size,
    methods: new Set(entries.map((e) => e.method)).size,
    streak: currentStreak(entries, today),
    palateTypeId: entries.length ? refComputePalateTypeId(entries) : null,
  };
}


const METHOD_NAMES: Record<Method, string> = {
  espresso: 'espresso',
  filter: 'filtre kahve',
  coldbrew: 'soğuk demleme',
  milk: 'sütlü kahve',
  turkish: 'Türk kahvesi',
};
function refDailyNudge(entries: CupEntry[], now: Date = new Date()): ReturnType<typeof dailyNudge> {
  if (!entries.length) return null;
  const options: NonNullable<ReturnType<typeof dailyNudge>>[] = [];
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  // Denenmemiş yöntem
  const tried = new Set(sorted.map((e) => e.method));
  const untried = (Object.keys(METHOD_NAMES) as Method[]).filter((m) => !tried.has(m));
  if (untried.length) {
    const m = untried[now.getDate() % untried.length];
    options.push({ emoji: '🧪', text: `Hiç ${METHOD_NAMES[m]} denemedin. İlk denemene +10 Keşif.` });
  }

  const badges = refBadgeProgress(entries, now);
  // Son 3 gün aynı yöntem → hafif takılma
  const last3 = [0, 1, 2].map((d) => {
    const k = dayKey(addDays(now, -d));
    const day = sorted.filter((e) => dayKey(new Date(e.createdAt)) === k);
    return day.length ? day[day.length - 1].method : null;
  });
  if (last3.every((m) => m && m === last3[0]) && !badges.find((p) => p.badge.id === 'routine')!.earned) {
    options.push({ emoji: '🔁', text: `3 gündür ${METHOD_NAMES[last3[0]!]}. Yarın farklı bir şey? Ya da seriye devam, rozet yakın 😉` });
  }

  // Haftalık keşif hedefi
  const ws = startOfWeek(now);
  const disc = refDiscoveriesIn(entries, ws, addDays(ws, 7));
  const done = disc.places.length + disc.methods.length;
  if (done < WEEKLY.discoveryGoal) {
    const left = WEEKLY.discoveryGoal - done;
    options.push({ emoji: '🧭', text: `Bu hafta ${left} yeni keşif daha: yeni bir kafe ya da yeni bir yöntem.` });
  }

  // Yakın rozet (%40 ve üstü ilerlemiş, kazanılmamış)
  const near = badges
    .filter((p) => !p.earned && p.target > 1 && p.current / p.target >= 0.4)
    .sort((a, b) => b.current / b.target - a.current / a.target)[0];
  if (near) options.push({ emoji: '🏅', text: `${near.badge.name}: ${near.current}/${near.target}. ${near.badge.howTo}.` });

  // Detay modu hiç kullanılmadıysa
  if (!sorted.some((e) => e.notes.length || e.origin)) {
    options.push({ emoji: '👃', text: "Bir sonraki fincanda 'Detay ekle' ile 2 tat notu seç; damak tipin netleşsin." });
  }

  if (!options.length) {
    const b = BADGES[now.getDate() % BADGES.length];
    return { emoji: '☕', text: `Bugün için bir fikir: ${lowerFirst(b.howTo)}.` };
  }
  // Her gün farklı öneri (gün numarasına göre döner)
  const dayIndex = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return options[dayIndex % options.length];
}
function lowerFirst(t: string): string {
  return t ? t.charAt(0).toLocaleLowerCase('tr-TR') + t.slice(1) : t;
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const PART_LABEL: Record<DayPart, string> = {
  morning: 'sabahları',
  noon: 'öğle saatlerinde',
  afternoon: 'öğleden sonraları',
  evening: 'akşamları',
  night: 'gece yarısından sonra',
};
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function refInsights(entries: CupEntry[], now: Date = new Date()): Insight[] {
  const out: Insight[] = [];
  const ws = startOfWeek(now);
  const thisWeek = entries.filter((e) => inRange(e, ws, addDays(ws, 7)));
  const lastWeek = entries.filter((e) => inRange(e, addDays(ws, -7), ws));

  // 0) Anı: geçen yıl ya da geçen ay bugün içilen fincan (en üstte; hafızayı tazeleyen küçük bir sürpriz)
  const memory = onThisDay(entries, now);
  if (memory) {
    const e = memory.entry;
    const where = e.venueKind === 'home' ? 'evde' : e.venueKind === 'office' ? 'ofiste' : e.placeName ? (matchChain(e.placeName) ?? e.placeName) : null;
    out.push({
      id: 'memory',
      icon: 'calendar',
      title: memory.ago === 'year' ? 'Geçen yıl bugün' : 'Geçen ay bugün',
      text: `${where ? `${where.charAt(0).toLocaleUpperCase('tr-TR')}${where.slice(1)}, ` : ''}${tr.methods[e.method]}. Tadım puanı ${e.score}.`,
    });
  }

  // 1) Bu hafta vs geçen hafta (yarım hafta tek fincanla tam haftayla kıyaslanmasın: en az 3 fincan)
  if (thisWeek.length >= 3 && lastWeek.length >= 2) {
    const diff = Math.round(avg(thisWeek.map((e) => e.score))) - Math.round(avg(lastWeek.map((e) => e.score)));
    const d = diff;
    out.push({
      id: 'trend',
      icon: d > 0 ? 'trending-up' : d < 0 ? 'trending-down' : 'remove',
      title: 'Haftalık trend',
      text:
        d > 0
          ? `Bu hafta ortalaman geçen haftadan ${d} puan yüksek.`
          : d < 0
            ? `Bu hafta ortalaman geçen haftadan ${-d} puan düşük. Yeni bir yer denemeye ne dersin?`
            : 'Ortalaman geçen haftayla aynı. İstikrar da bir yetenek.',
    });
  }

  // 2) En sık içilen gün dilimi (en az 4 fincan)
  if (entries.length >= 4) {
    const t = coffeeTime(entries); // ana sayfadaki Favoriler kartıyla aynı hesap
    if (t) out.push({ id: 'time', icon: 'time', title: 'Kahve saatin', text: `En çok ${PART_LABEL[t.part]} içiyorsun.` });
  }

  // 3) En sadık olunan mekan (en az 2 ziyaret)
  const places = new Map<string, { name: string; n: number }>();
  for (const e of [...entries].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    if (!e.placeName || e.venueKind === 'home' || e.venueKind === 'office') continue;
    // Skor ve Favoriler kartıyla aynı mekan kimliği: zincirin şubeleri tek mekan sayılır
    const k = placeKey(e)!;
    const p = places.get(k);
    if (p) p.n++;
    else places.set(k, { name: matchChain(e.placeName) ?? e.placeName.trim(), n: 1 });
  }
  const top = [...places.values()].sort((a, b) => b.n - a.n)[0];
  if (top && top.n >= 2) {
    out.push({ id: 'place', icon: 'location', title: 'Favori mekanın', text: `${top.name}: ${top.n} ziyaret.` });
  }

  // 4) Haftalık kafein ortalaması (günlük)
  if (thisWeek.length) {
    // Uygulamayı hafta ortasında kullanmaya başlayan için ilk fincandan önceki günler ortalamayı düşürmesin
    const first = entries.reduce((m, e) => (e.createdAt < m ? e.createdAt : m), entries[0].createdAt);
    const firstDay = new Date(first);
    const from = firstDay > ws ? new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate()) : ws;
    const days = Math.max(1, Math.min(7, Math.floor((now.getTime() - from.getTime()) / 86_400_000) + 1));
    const mg = Math.round(thisWeek.reduce((s, e) => s + CAFFEINE_MG[e.method], 0) / days);
    out.push({ id: 'caffeine', icon: 'flash', title: 'Kafein', text: `Bu hafta günde ortalama ~${mg} mg.` });
  }

  // 5) En yüksek skorların günü (en az 7 fincan)
  if (entries.length >= 7) {
    const byDay = WEEKDAYS.map((_, d) => entries.filter((e) => new Date(e.createdAt).getDay() === d).map((e) => e.score));
    const datesOf = WEEKDAYS.map((_, d) => new Set(entries.map((e) => new Date(e.createdAt)).filter((x) => x.getDay() === d).map((x) => dayKey(x))).size);
    const best = byDay.map((xs, i) => (datesOf[i] >= 2 ? avg(xs) : -1));
    const d = best.indexOf(Math.max(...best));
    if (best[d] > 0 && best.filter((x) => x >= 0).length >= 2) out.push({ id: 'day', icon: 'calendar', title: 'En iyi günün', text: `En yüksek tadım puanların ${WEEKDAYS[d]} günleri.` });
  }

  return out;
}

// ---------- Rastgele geçmiş üretici (sabit tohum: tekrarlanabilir) ----------

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const METHODS: Method[] = ['espresso', 'filter', 'coldbrew', 'milk', 'turkish'];
const NOTES = ['fruity', 'chocolate', 'nutty', 'floral', 'caramel', 'bright'] as unknown as TasteNote[];
const PLACES = ['Starbucks Kadıköy', 'Starbucks Beşiktaş', 'Kahve Dünyası Moda', 'Petra Roasting', 'Kronotrop', 'Mavi Kafe', 'Ünlü Çay Evi', 'Ç', '  ', 'Coffee Lab', 'Walter\'s', 'Gloria Jean\'s Beyoğlu'];
const ORIGINS = [null, null, null, 'Panama Geisha', 'Etiyopya', ' ', 'Kolombiya'];
const KINDS = ['home', 'office', 'independent', 'chain', 'other'] as unknown as CupEntry['venueKind'][];

function gen(r: () => number, n: number, order: 'sorted' | 'shuffled' | 'ties' | 'nearly'): CupEntry[] {
  const out: CupEntry[] = [];
  let t = new Date(2023, 0, 1, 8).getTime();
  for (let i = 0; i < n; i++) {
    t += order === 'ties' ? Math.floor(r() * 2) * 3_600_000 : Math.floor(r() * 30 * 3_600_000);
    const kind = KINDS[Math.floor(r() * KINDS.length)];
    const home = kind === 'home' || kind === 'office';
    const notes: TasteNote[] = [];
    if (r() < 0.45) for (let k = Math.floor(r() * 4); k >= 0; k--) notes.push(NOTES[Math.floor(r() * NOTES.length)]);
    const o = ORIGINS[Math.floor(r() * ORIGINS.length)];
    out.push({
      id: String(i),
      createdAt: new Date(t).toISOString(),
      photoUri: null,
      method: METHODS[Math.floor(r() * METHODS.length)],
      placeName: home || r() < 0.1 ? null : PLACES[Math.floor(r() * PLACES.length)],
      venueKind: kind,
      notes,
      origin: o,
      brew: r() < 0.2 ? { doseG: 18, waterMl: null, grind: null } : null,
      note: r() < 0.1 ? 'not' : null,
      score: 40 + Math.floor(r() * 60),
      parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 },
      palateTypeId: 'x',
    } as CupEntry);
  }
  if (order === 'shuffled') for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  if (order === 'nearly' && out.length > 3) { const i = Math.floor(r() * (out.length - 1)); [out[i], out[i + 1]] = [out[i + 1], out[i]]; }
  return out;
}

const ORDERS = ['sorted', 'shuffled', 'ties', 'nearly'] as const;
function histories(seed: number, count: number, maxN: number) {
  const r = rng(seed);
  const list: CupEntry[][] = [[], gen(r, 1, 'sorted')];
  for (let i = 0; i < count; i++) list.push(gen(r, Math.floor(r() * (maxN + 1)), ORDERS[i % ORDERS.length]));
  return list;
}
// Aynı createdAt'li fincanlar: sıralamanın kararlılığı (eşit zamanda özgün sıra korunmalı)
const sameTs = (): CupEntry[] => gen(rng(7), 40, 'sorted').map((e, i) => ({ ...e, createdAt: i < 20 ? '2025-03-01T09:00:00.000Z' : '2025-03-02T09:00:00.000Z' }));

// Ağır karşılaştırma (binlerce örnek): başka kontrollerle aynı anda çalışınca 5 sn sınırı yetmiyor
vi.setConfig({ testTimeout: 30_000 });

describe('performans optimizasyonu: çıktı birebir aynı', () => {
  const hs = [...histories(1, 400, 300), sameTs()];
  const nows = [new Date(2025, 5, 15, 14), new Date(2024, 2, 31, 10), new Date()];

  it('computePalateTypeId (kararlı ve wholePeriod)', () => {
    for (const h of hs) {
      expect(computePalateTypeId(h)).toEqual(refComputePalateTypeId(h));
      expect(computePalateTypeId(h, { wholePeriod: true })).toEqual(refComputePalateTypeId(h, { wholePeriod: true }));
      expect(rawPalateTypeId(h)).toEqual(refRawPalateTypeId(h));
      expect(rawPalateTypeId(h, { wholePeriod: true })).toEqual(refRawPalateTypeId(h, { wholePeriod: true }));
    }
  });
  it('girdi dizisi değişmez', () => {
    const h = gen(rng(3), 50, 'shuffled');
    const copy = JSON.stringify(h);
    computePalateTypeId(h); palateReason(h); badgeProgress(h); dailyNudge(h); insights(h); profileSummary(h);
    expect(JSON.stringify(h)).toBe(copy);
  });
  it('palateReason', () => {
    for (const h of hs) expect(palateReason(h)).toEqual(refPalateReason(h));
  });
  it('badgeProgress / earnedBadges', () => {
    for (const h of hs) {
      expect(badgeProgress(h)).toEqual(refBadgeProgress(h));
      expect(earnedBadges(h)).toEqual(refEarnedBadges(h));
    }
  });
  it('profileSummary', () => {
    for (const h of hs) for (const n of nows) expect(profileSummary(h, n)).toEqual(refProfileSummary(h, n));
  });
  it('discoveriesIn', () => {
    for (const h of hs) {
      const ws = startOfWeek(nows[0]);
      expect(discoveriesIn(h, ws, addDays(ws, 7))).toEqual(refDiscoveriesIn(h, ws, addDays(ws, 7)));
      expect(discoveriesIn(h, new Date(2023, 0, 1), new Date(2030, 0, 1))).toEqual(refDiscoveriesIn(h, new Date(2023, 0, 1), new Date(2030, 0, 1)));
    }
  });
  it('dailyNudge', () => {
    for (const h of hs) for (const n of nows) expect(dailyNudge(h, n)).toEqual(refDailyNudge(h, n));
    // bugün/dün/evvelsi gün fincanlı geçmişler (3 gün aynı yöntem dalı)
    const r = rng(11);
    for (let i = 0; i < 100; i++) {
      const now = new Date(2025, 5, 15, 14);
      const h = gen(r, 5 + Math.floor(r() * 20), 'sorted').map((e, k) => ({ ...e, method: r() < 0.7 ? 'filter' : e.method, createdAt: new Date(2025, 5, 15 - (k % 4), 7 + Math.floor(r() * 10)).toISOString() }) as CupEntry);
      if (i % 2) h.reverse();
      expect(dailyNudge(h, now)).toEqual(refDailyNudge(h, now));
    }
  });
  it('insights', () => {
    for (const h of hs) for (const n of nows) expect(insights(h, n)).toEqual(refInsights(h, n));
    const r = rng(5);
    for (let i = 0; i < 100; i++) {
      const now = new Date(2025, 5, 15, 14);
      const h = gen(r, 4 + Math.floor(r() * 40), 'sorted').map((e) => ({ ...e, createdAt: new Date(2025, 5, 15 - Math.floor(r() * 20), Math.floor(r() * 24)).toISOString() }) as CupEntry);
      expect(insights(h, now)).toEqual(refInsights(h, now));
    }
  });
});
