import { tr } from '../i18n/tr';
import type { CupEntry } from './types';

const norm = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i');

/** Fincan araması: mekan, çekirdek, not, yöntem ve tat notlarında; aksan ve büyük harf önemsiz, her kelime geçmeli. */
export function searchCups(list: CupEntry[], query: string): CupEntry[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const where = e.venueKind === 'home' ? tr.venue.home : e.venueKind === 'office' ? tr.venue.office : e.placeName;
    const hay = norm([where, e.origin, e.note, tr.methods[e.method], ...(e.notes ?? []).map((n) => tr.notes[n])].filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
  });
}
