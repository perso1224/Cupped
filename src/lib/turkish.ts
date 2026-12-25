import { SUGARS, type CupEntry, type Sugar } from './types';

/**
 * Türk kahvesinin isteğe bağlı şekeri. Saf fonksiyonlar, testli.
 * `sugar` alanı utcOffset gibi entries.ts'te "bilinen alan" DEĞİLDİR: olduğu gibi taşınır. Böylece bu alanı bilmeyen
 * eski sürüm onu silmez ve aynı özeti (entryHash) üretir. Geçerli olup olmadığına burada, okurken bakılır.
 */

type Cup = Pick<CupEntry, 'method' | 'venueKind' | 'sugar' | 'rating' | 'note' | 'brew'>;

const known = (v: unknown): v is Sugar => SUGARS.includes(v as Sugar);

/** Fincanın geçerli şekeri; Türk kahvesi değilse (ör. eski sürümde yöntemi değiştirildiyse) ya da seçilmediyse null. */
export function sugarOf(e: Pick<CupEntry, 'method'> & { sugar?: unknown }): Sugar | null {
  return e.method === 'turkish' && known(e.sugar) ? e.sugar : null;
}

/**
 * Kayda formdaki seçimi yazar. Seçim yoksa alan hiç eklenmez (eski fincanların özeti değişmesin).
 * Daha yeni bir sürümün yazdığı, burada tanınmayan değer yeni seçim yapılmadıkça korunur.
 */
export function withSugar(entry: CupEntry, chosen: Sugar | null): CupEntry {
  const { sugar: raw, ...rest } = entry;
  if (entry.method !== 'turkish') return rest;
  if (chosen) return { ...rest, sugar: chosen };
  return raw == null || known(raw) ? rest : entry;
}

/** Yeni Türk kahvesinde hazır gelen şeker: son Türk kahvesininki. `history` en yeni önce. */
export function lastSugar(history: readonly Cup[]): Sugar | null {
  const last = history.find((e) => e.method === 'turkish');
  return last ? sugarOf(last) : null;
}

/** Ortalama söylemek için aynı şekerde en az bu kadar yıldızlı fincan gerekir. */
export const SUGAR_MIN_RATED = 5;

/** Bu fincanın şekeriyle içilen yıldızlı Türk kahveleri: sayı ve ortalama. Yeterli değilse null. */
export function sugarAverage(entry: Cup, all: readonly Cup[]): { sugar: Sugar; cups: number; avg: number } | null {
  const sugar = sugarOf(entry);
  if (!sugar) return null;
  const stars = all.flatMap((e) => (e.rating && sugarOf(e) === sugar ? [e.rating] : []));
  if (stars.length < SUGAR_MIN_RATED) return null;
  return { sugar, cups: stars.length, avg: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 };
}

/** Aynı yöntemle evde yapılan son fincanın kendine bıraktığı not; o fincanda not yoksa null (daha eskisine bakılmaz). */
export function lastHomeNote(history: readonly Cup[], method: string | null): { doseG: number | null; rating: number | null; note: string } | null {
  const last = history.find((e) => e.venueKind === 'home' && e.method === method);
  const note = last?.note?.trim().replace(/\s+/g, ' ');
  return last && note ? { doseG: last.brew?.doseG ?? null, rating: last.rating ?? null, note } : null;
}
