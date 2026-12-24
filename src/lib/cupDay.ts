import type { CupEntry } from './types';

/**
 * Fincanın günü, içildiği yerin saatiyle. `createdAt` tek başına yalnız anı söyler; gün telefonun O ANKİ dilimiyle
 * hesaplanınca seyahatte (ve dönüşte) eski fincanlar başka güne kayıyor, seri kopuyordu.
 */
export type CupTime = Pick<CupEntry, 'createdAt' | 'utcOffset'>;

/** Yeni fincana yazılan fark: o anda bu telefonda UTC'den kaç dakika ileride (İstanbul 180, New York -300). */
export const utcOffsetAt = (iso: string): number => -new Date(iso).getTimezoneOffset();

/**
 * Yerel alanları (yıl, ay, gün, saat) fincanın içildiği yerin saatini veren tarih. Gün, saat ve hafta/ay sınırı
 * hesapları bunu kullanır; iki an arasındaki süre ve sıralama için `createdAt` kullanılır.
 * Fark yazılmamışsa (eski fincan), geçersizse ya da bu telefonunkiyle aynıysa new Date(createdAt) ile birebir aynıdır.
 */
export function cupDate(e: CupTime): Date {
  const d = new Date(e.createdAt);
  const off = e.utcOffset;
  if (typeof off !== 'number' || !(Math.abs(off) <= 900) || off === -d.getTimezoneOffset()) return d;
  const w = new Date(d.getTime() + off * 60_000);
  return new Date(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes(), w.getUTCSeconds(), w.getUTCMilliseconds());
}
