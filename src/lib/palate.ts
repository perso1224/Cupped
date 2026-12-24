import {
  METHOD_TYPES,
  NOTE_PAIR_TYPES,
  PALATE_RULES,
  PALATE_TYPES,
  SINGLE_NOTE_TYPES,
  type PalateType,
} from '../config/scoring.config';
import { placeKey } from './scoring';
import type { CupEntry, Method, TasteNote } from './types';

type PalateSource = Pick<CupEntry, 'method' | 'venueKind' | 'placeName' | 'notes' | 'createdAt'>;

export function mostCommon<T extends string>(items: T[]): T[] {
  // Tek geçişte sayı + son görülme sırası (lastIndexOf'u sıralamada tekrar tekrar çağırmamak için)
  const counts = new Map<T, number>();
  const last = new Map<T, number>();
  for (let i = 0; i < items.length; i++) {
    counts.set(items[i], (counts.get(items[i]) ?? 0) + 1);
    last.set(items[i], i);
  }
  // En sık olan önce; eşitlikte en son görülen önce gelsin (güncel zevk ağır basar).
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || last.get(b)! - last.get(a)!);
}

/**
 * createdAt karşılaştırması: localeCompare ile AYNI sonuç, ama ISO tarihlerde (aynı uzunluk, ilk farklı
 * karakter rakam) ICU'ya girmeden hızlı karar verir. Başka bir durumda localeCompare'a düşer.
 */
export function cmpCreated(a: string, b: string): number {
  if (a.length === b.length) {
    for (let i = 0; i < a.length; i++) {
      const x = a.charCodeAt(i);
      const y = b.charCodeAt(i);
      if (x === y) continue;
      if (x >= 48 && x <= 57 && y >= 48 && y <= 57) return x - y;
      break;
    }
    if (a === b) return 0;
  }
  return a.localeCompare(b);
}

/**
 * Tarih sırasına dizilmiş görünüm. Girdi zaten kronolojikse (O(n) kontrol) kopyalamaz/sıralamaz, aynı diziyi döner;
 * en yeni önceyse (bellekteki liste) yalnız ters çevrilir; değilse kararlı sıralanmış kopya döner. Dönen diziyi DEĞİŞTİRMEYİN.
 */
export function sortedByDate<T extends { createdAt: string }>(entries: readonly T[]): readonly T[] {
  let asc = true;
  let desc = true; // kesin azalan: eşit tarih varsa ters çevirmek kararlı sıralamadan farklı olurdu
  for (let i = 1; i < entries.length && (asc || desc); i++) {
    const c = cmpCreated(entries[i - 1].createdAt, entries[i].createdAt);
    if (c > 0) asc = false;
    else desc = false;
  }
  if (asc) return entries;
  return desc ? [...entries].reverse() : [...entries].sort((x, y) => cmpCreated(x.createdAt, y.createdAt));
}

/** En yeni önce dizilmiş kopya (kararlı; zaten sıralıysa yalnız kopyalar). */
export function newestFirst<T extends { createdAt: string }>(entries: readonly T[]): T[] {
  const out = [...entries];
  for (let i = 1; i < out.length; i++) {
    if (cmpCreated(out[i - 1].createdAt, out[i].createdAt) < 0) return out.sort((x, y) => cmpCreated(y.createdAt, x.createdAt));
  }
  return out;
}

/**
 * Damak tipini son fincanlardan hesaplar.
 * Tat notu varsa (detay modu) notlardan, yoksa yöntem + mekan türünden.
 */
export function computePalateTypeId(entries: PalateSource[], opts: { wholePeriod?: boolean } = {}): string {
  if (opts.wholePeriod) return rawPalateTypeId(entries, opts);
  return stablePalateTypeId(sortedByDate(entries));
}

/** Kararlı tip (girdi zaten tarih sıralı). */
function stablePalateTypeId(sorted: readonly PalateSource[]): string {
  // Kararlı tip: ham hesap fincan fincan izlenir; tip yalnızca ham sonuç art arda iki fincanda AYNI yeni tipi
  // gösterince değişir. İki yöntem arasında gidip gelen kullanıcının tipi her fincanda değişmez.
  if (sorted.length === 0) return METHOD_TYPES.filter.out;
  const t = createPalateTracker();
  for (let i = 0; i < sorted.length; i++) {
    // Pencere kopyalanmaz: dizi üzerinde [from, i+1) aralığı okunur
    const from = Math.max(0, i + 1 - PALATE_RULES.window);
    stepRaw(t, rawRange(sorted, from, i + 1), i + 1 - from);
  }
  return t.stable!;
}

/** Kararlı damak tipini fincan fincan izleyen durum (toplu yeniden puanlamada da kullanılır). */
export type PalateTracker = { stable: string | null; prev: string | null };
export function createPalateTracker(): PalateTracker {
  return { stable: null, prev: null };
}
function stepRaw(t: PalateTracker, c: string, recentLen: number): string {
  // İlk fincan tipi belirler; sonra tip yalnızca yeterli fincan varken ve ham sonuç art arda iki kez aynıysa değişir
  if (t.stable === null || (c === t.prev && recentLen >= PALATE_RULES.minCupsToChange)) t.stable = c;
  t.prev = c;
  return t.stable;
}
/** Bir fincan ilerletir. `recent`: bu fincanla biten son N fincan (tarih sırasıyla). Kararlı tipi döner. */
export function palateStep(t: PalateTracker, recent: PalateSource[]): string {
  return stepRaw(t, rawPalateTypeId(recent), recent.length);
}

/** Damak tipinin ham hesabı (son N fincan; dönem raporunda dönemin tamamı). */
export function rawPalateTypeId(entries: PalateSource[], opts: { wholePeriod?: boolean } = {}): string {
  const sorted = sortedByDate(entries);
  // Profil için son N fincan; dönem raporları (Özet) için dönemin tamamı (en çok yöntemle çelişmesin).
  return rawRange(sorted, opts.wholePeriod ? 0 : Math.max(0, sorted.length - PALATE_RULES.window), sorted.length, !!opts.wholePeriod);
}

/** Ham hesap: sıralı dizinin [from, to) aralığı ("son N fincan"). Kopya/slice yok. */
function rawRange(a: readonly PalateSource[], from: number, to: number, whole = false): string {
  const n = to - from;
  if (n <= 0) return METHOD_TYPES.filter.out;

  // 1) Tat notları: sadece fincanların yeterli kısmında not varsa (tek bir detaylı fincan tipi değiştirmesin)
  let noteCount = 0;
  let withNotes = 0;
  for (let i = from; i < to; i++) {
    const k = a[i].notes.length;
    noteCount += k;
    if (k > 0) withNotes++;
  }
  if (noteCount > 0 && withNotes / n >= PALATE_RULES.notesShare) {
    const notes: TasteNote[] = [];
    for (let i = from; i < to; i++) for (const x of a[i].notes) notes.push(x);
    const ranked = mostCommon(notes);
    if (ranked.length >= 2) {
      const [x, y] = ranked;
      const pair = NOTE_PAIR_TYPES.find(
        (p) => (p.notes[0] === x && p.notes[1] === y) || (p.notes[0] === y && p.notes[1] === x),
      );
      if (pair) return pair.typeId;
    }
    return SINGLE_NOTE_TYPES[ranked[0]];
  }

  // 2) Çok farklı mekan → Kafe Göçebesi (son nomadWindow fincan; küçük dizi, Set kurulmaz)
  // Dönem özetinde (whole) dönemin geneline bakılır: yıl sonundaki 6 fincanlık bir gezi bütün yılı "göçebe" yapmasın
  const w = PALATE_RULES.nomadWindow;
  let nomad = 0;
  let windows = 0;
  for (let end = whole ? Math.min(to, from + w) : to; end <= to; end++) {
    const places: string[] = [];
    for (let i = Math.max(from, end - w); i < end; i++) {
      const k = placeKey(a[i]); // zincirin şubeleri tek mekan
      if (k && places.indexOf(k) < 0) places.push(k);
    }
    windows++;
    if (places.length >= PALATE_RULES.nomadDistinctPlaces) nomad++;
  }
  if (nomad * 2 >= windows) return 'cafe_nomad';

  // 3) En sık yöntem (eşitlikte en son görülen önce; mostCommon ile aynı kural). Birkaç yöntem: paralel diziler.
  const ms: Method[] = [];
  const cnt: number[] = [];
  const lastAt: number[] = [];
  let filters = 0;
  let atHome = 0;
  for (let i = from; i < to; i++) {
    const m = a[i].method;
    let j = ms.indexOf(m);
    if (j < 0) {
      j = ms.length;
      ms.push(m);
      cnt.push(0);
      lastAt.push(0);
    }
    cnt[j]++;
    lastAt[j] = i;
    if (m === 'filter') {
      filters++;
      if (a[i].venueKind === 'home') atHome++;
    }
  }
  let bj = 0;
  for (let j = 1; j < ms.length; j++) if (cnt[j] > cnt[bj] || (cnt[j] === cnt[bj] && lastAt[j] > lastAt[bj])) bj = j;
  const method = ms[bj];
  if (method === 'filter') return atHome * 2 >= filters ? METHOD_TYPES.filter.home : METHOD_TYPES.filter.out;
  return METHOD_TYPES[method];
}

export function getPalateType(id: string): PalateType {
  return PALATE_TYPES.find((t) => t.id === id) ?? PALATE_TYPES[0];
}

/**
 * Damak tipinin gerekçesi (tek satır): "En sık tat notların: Meyvemsi ve Parlak-ekşi" gibi.
 * Gösterilen (kararlı) tip, son fincanların ham sonucundan farklıysa genel bir cümle döner.
 */
export type PalateReason =
  | { kind: 'notes'; notes: TasteNote[] }
  | { kind: 'nomad'; places: number; of: number }
  | { kind: 'method'; method: Method; home: boolean | null }
  | { kind: 'settling' };
export function palateReason(entries: PalateSource[]): PalateReason | null {
  if (!entries.length) return null;
  const sorted = sortedByDate(entries);
  const stable = stablePalateTypeId(sorted);
  if (rawRange(sorted, Math.max(0, sorted.length - PALATE_RULES.window), sorted.length) !== stable) {
    // "Bir fincan daha aynı yöndeyse değişir" sözü: tip ancak yeterli fincanla değişir, erken söz verilmez
    return sorted.length + 1 < PALATE_RULES.minCupsToChange ? null : { kind: 'settling' };
  }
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
