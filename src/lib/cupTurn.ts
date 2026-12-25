import { cupDate } from './cupDay';
import { placeKey } from './scoring';
import type { CupEntry, Method, VenueKind } from './types';

type Cup = Pick<CupEntry, 'id' | 'createdAt' | 'utcOffset' | 'method' | 'placeName' | 'venueKind' | 'score'>;

/**
 * "Fincanı kapat": telvenin altında yazan tek cümle. Hepsi günlükten sayılır, tahmin yoktur. Metni tr.cupTurn.fact verir.
 * Tarihler fincanın içildiği yerin saatiyledir (cupDate); minutes gün içindeki dakikadır.
 */
export type TurnFact =
  | { kind: 'few'; total: number }
  | { kind: 'yearAgo'; years: number; today: boolean; method: Method; place: string | null; venue: VenueKind; date: Date }
  | { kind: 'start'; after: number }
  | { kind: 'gap'; days: number }
  | { kind: 'round'; n: number; first: Date }
  | { kind: 'back'; place: string; days: number; n: number }
  | { kind: 'firstMethod'; method: Method; after: number; nth: number }
  | { kind: 'earliest' | 'latest'; minutes: number }
  | { kind: 'weekday'; day: number; k: number; n: number; place: string }
  | { kind: 'visit'; place: string; n: number; after: number; first: Date }
  | { kind: 'method'; method: Method; n: number; first: Date }
  | { kind: 'ordinal'; n: number; first: Date };

/** Bu kadar fincana kadar geçmişten söz edilmez; bunu açıkça söyleriz. */
export const FEW_CUPS = 3;
const GAP_MIN_DAYS = 7;
const BACK_MIN_DAYS = 30;
const CLOCK_MIN_CUPS = 10;
/** "En erken / en geç" için gün 04.00'te başlar: 01.30'daki fincan en erken değil, en geçtir. */
const DAY_START = 4 * 60;

const dayNo = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
const isRound = (n: number) => n === 10 || n === 25 || n === 50 || (n >= 100 && n % 100 === 0);

/** Bu fincan için söylenebilecek doğru cümleler, en ilgincinden en sıradanına. En az bir tane; 4+ fincanda en az iki tane. */
export function turnFacts(entry: Cup, all: Cup[], now: Date = new Date()): TurnFact[] {
  const list = all.some((e) => e.id === entry.id) ? [...all] : [...all, entry];
  if (list.length <= FEW_CUPS) return [{ kind: 'few', total: list.length }];
  list.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
  const dates = list.map((e) => cupDate(e));
  const at = list.findIndex((e) => e.id === entry.id);
  const cup = list[at];
  const date = dates[at];
  const key = placeKey(cup);
  const place = cup.placeName?.trim() || '';
  const facts: TurnFact[] = [];

  // Önceki yıllarda aynı gün: en yakın yıl, o gün birden fazlaysa en yüksek puanlı
  let past = -1;
  for (let i = 0; i < at; i++) {
    const d = dates[i];
    if (d.getMonth() !== date.getMonth() || d.getDate() !== date.getDate() || d.getFullYear() >= date.getFullYear()) continue;
    if (past < 0 || d.getFullYear() > dates[past].getFullYear() || (d.getFullYear() === dates[past].getFullYear() && list[i].score > list[past].score)) past = i;
  }
  if (past >= 0) {
    const p = list[past];
    facts.push({
      kind: 'yearAgo',
      years: date.getFullYear() - dates[past].getFullYear(),
      today: dayNo(now) === dayNo(date),
      method: p.method,
      place: placeKey(p) ? p.placeName!.trim() : null,
      venue: p.venueKind,
      date: dates[past],
    });
  }

  if (at === 0) facts.push({ kind: 'start', after: list.length - 1 });

  // En uzun ara: tek başına en uzun olmalı; son fincandan bugüne süren ara daha uzunsa söylenmez
  if (at > 0) {
    const gap = (i: number) => dayNo(dates[i]) - dayNo(dates[i - 1]);
    const mine = gap(at);
    let longest = mine >= GAP_MIN_DAYS && mine > dayNo(now) - dayNo(dates[list.length - 1]);
    for (let i = 1; longest && i < list.length; i++) if (i !== at && gap(i) >= mine) longest = false;
    if (longest) facts.push({ kind: 'gap', days: mine });
  }

  if (isRound(at + 1)) facts.push({ kind: 'round', n: at + 1, first: dates[0] });

  const here = key ? list.flatMap((e, i) => (placeKey(e) === key ? [i] : [])) : [];
  const visit = here.indexOf(at) + 1;
  if (visit > 1) {
    const days = dayNo(date) - dayNo(dates[here[visit - 2]]);
    if (days >= BACK_MIN_DAYS) facts.push({ kind: 'back', place, days, n: visit });
  }

  const same = list.flatMap((e, i) => (e.method === cup.method ? [i] : []));
  const nthMethod = same.indexOf(at) + 1;
  if (nthMethod === 1 && at > 0) {
    facts.push({ kind: 'firstMethod', method: cup.method, after: same.length - 1, nth: new Set(list.slice(0, at + 1).map((e) => e.method)).size });
  }

  if (list.length >= CLOCK_MIN_CUPS) {
    const clock = dates.map((d) => (d.getHours() * 60 + d.getMinutes() - DAY_START + 1440) % 1440);
    const minutes = date.getHours() * 60 + date.getMinutes();
    if (clock.every((c, i) => i === at || c > clock[at])) facts.push({ kind: 'earliest', minutes });
    else if (clock.every((c, i) => i === at || c < clock[at])) facts.push({ kind: 'latest', minutes });
  }

  if (key) {
    const day = date.getDay();
    const n = dates.filter((d) => d.getDay() === day).length;
    const k = here.filter((i) => dates[i].getDay() === day).length;
    if (n >= 4 && k >= 3 && k / n >= 0.6) facts.push({ kind: 'weekday', day, k, n, place });
    if (here.length > 1) facts.push({ kind: 'visit', place, n: visit, after: here.length - visit, first: dates[here[0]] });
  }

  if (nthMethod > 1) facts.push({ kind: 'method', method: cup.method, n: nthMethod, first: dates[same[0]] });
  if (at > 0 && !isRound(at + 1)) facts.push({ kind: 'ordinal', n: at + 1, first: dates[0] });
  // İlk fincanda ikinci bir cümle her zaman bulunsun (yeniden kapatınca aynısı çıkmasın)
  if (at === 0) facts.push({ kind: 'firstMethod', method: cup.method, after: same.length - 1, nth: 1 });
  return facts;
}

const SHOWN_MAX = 60;
const mark = (id: string, f: TurnFact) => `${id}|${f.kind}`;
const kindOf = (m: string) => m.slice(m.lastIndexOf('|') + 1);

/**
 * Gösterilecek cümle: art arda aynı tür çıkmaz (başka fincanda bile); bu fincanda henüz söylenmemiş en ilginci seçilir,
 * hepsi söylendiyse en eskiden söyleneni. shown: eskiden yeniye gösterilenler.
 */
export function pickTurnFact(id: string, facts: TurnFact[], shown: string[]): TurnFact {
  const last = shown.length ? kindOf(shown[shown.length - 1]) : null;
  const other = facts.filter((f) => f.kind !== last);
  const pool = other.length ? other : facts;
  const seenAt = (f: TurnFact) => shown.lastIndexOf(mark(id, f));
  return pool.find((f) => seenAt(f) < 0) ?? pool.reduce((a, b) => (seenAt(b) < seenAt(a) ? b : a));
}

export const addShown = (shown: string[], id: string, f: TurnFact): string[] => [...shown, mark(id, f)].slice(-SHOWN_MAX);

/** Saklanan liste bozuksa boş sayılır. */
export function parseShown(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
