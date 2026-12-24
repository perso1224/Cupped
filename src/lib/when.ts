/** Fincan ne zaman içildi: unutulan fincan son 7 günden birine de eklenebilsin (seri bozulmasın). */
export type When = 'now' | 'yesterday' | 2 | 3 | 4 | 5 | 6;
/** Kaç gün öncesine kadar geriye eklenebilir (dün dahil). */
export const BACKFILL_DAYS = [2, 3, 4, 5, 6] as const;

/** "Dün" = dün aynı saat; sayı = o kadar gün önce aynı saat. */
export function whenToDate(w: When, now: Date = new Date()): Date {
  if (w === 'now') return now;
  const d = new Date(now);
  d.setDate(d.getDate() - (w === 'yesterday' ? 1 : w));
  return d;
}

/**
 * Galeri fotoğrafının çekildiği gün ("2026:12:23 14:05:00"): dün ya da son 6 günse o gün, yoksa null.
 * Ekran görüntüsünde ve internetten inen resimde tarih olmaz; bugünkü, eski ve ileri tarihli fotoğraf günü değiştirmez.
 */
export function whenFromPhoto(exif: Record<string, unknown> | null | undefined, now: Date = new Date()): When | null {
  const m = /^(\d{4}):(\d\d):(\d\d) /.exec(String(exif?.DateTimeOriginal ?? ''));
  if (!m) return null;
  const day = (w: When) => {
    const d = whenToDate(w, now);
    return d.getFullYear() === Number(m[1]) && d.getMonth() + 1 === Number(m[2]) && d.getDate() === Number(m[3]);
  };
  return (['yesterday', ...BACKFILL_DAYS] as const).find(day) ?? null;
}
